import { queueAdminAlert } from "../../../_lib/admin-alerts.js";
import { queueAutoIndexNow } from "../../../_lib/analytics.js";
import { notifyPostReviewEvent } from "../../../_lib/manager-notify.js";
import { ensureManagerSchema, logAudit } from "../../../_lib/rbac.js";
import { serializePostRow } from "../../../_lib/render.js";
import { loadStoryTranslations, postMediaIssue, publishedStoryPaths, storyContentDate } from "../../../_lib/stories.js";
import { errorResponse, jsonResponse, readJsonBody, requireAdmin } from "../../../_lib/security.js";
import { cleanStr, encodePostContent, validatePostInput } from "../../../_lib/validation.js";
import { ensureYoutubeColumns } from "../../../_lib/youtube.js";

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { permission: "posts.read" });
  if (!auth.ok) return auth.response;

  const id = String(context.params?.id || "");
  const row = await context.env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
  if (!row) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy bài viết.");
  }
  return jsonResponse({ ok: true, item: serializePostRow(row) });
}

export async function onRequestPut(context) {
  const auth = await requireAdmin(context, { permission: "posts.draft" });
  if (!auth.ok) return auth.response;

  await ensureManagerSchema(context.env.DB);

  const id = String(context.params?.id || "");
  const existing = await context.env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy bài viết để cập nhật.");
  }

  const parsed = await readJsonBody(context.request, 256 * 1024);
  if (!parsed.ok) return parsed.response;

  const canPublish = auth.isSoleAdmin || auth.permissions.includes("posts.publish");
  const validated = validatePostInput({
    ...parsed.data,
    slug: cleanStr(parsed.data.slug, 200) || existing.slug,
    location: parsed.data.location ?? serializePostRow(existing).location,
  });
  if (!validated.ok) {
    return errorResponse(400, "VALIDATION_ERROR", "Thông tin bài viết chưa hợp lệ.", validated.fields);
  }

  const v = validated.value;
  if (!canPublish && (v.status === "published" || v.status === "changes_requested" || existing.status === "published")) {
    return errorResponse(
      403,
      "PUBLISH_FORBIDDEN",
      "CTV Nội dung không thể tự xuất bản hoặc chỉnh sửa trực tiếp bài đã công khai. Vui lòng gửi duyệt Trưởng ban Nội dung."
    );
  }

  if (v.slug !== existing.slug) {
    const previouslyPublished = existing.status === "published" || await context.env.DB.prepare(
      `SELECT 1 FROM admin_audit_logs WHERE target_type = 'post' AND target_id = ? AND
         (action = 'post.publish' OR json_extract(meta_json, '$.fromStatus') = 'published') LIMIT 1`
    ).bind(id).first();
    if (previouslyPublished) {
      return errorResponse(409, "PUBLISHED_SLUG_LOCKED", "Giữ đường dẫn đã công khai. Nếu cần đổi URL, hãy chuẩn bị chuyển hướng trước.", {
        slug: "Đường dẫn của bài đã xuất bản cần được giữ ổn định.",
      });
    }
  }

  if (v.status === "published") {
    if (!storyContentDate(v.date)) {
      return errorResponse(400, "VALIDATION_ERROR", "Vui lòng kiểm tra ngày đăng.", { date: "Ngày đăng không hợp lệ." });
    }
    const issue = await postMediaIssue(context, v);
    if (issue) {
      return errorResponse(400, "VALIDATION_ERROR", issue.image || issue.content, issue);
    }
  }

  const dup = await context.env.DB.prepare("SELECT id FROM posts WHERE slug = ? AND id != ?")
    .bind(v.slug, id)
    .first();
  if (dup) {
    return errorResponse(409, "DUPLICATE_SLUG", "Đường dẫn (slug) này đã thuộc về bài viết khác.", {
      slug: "Slug đã tồn tại.",
    });
  }

  const now = new Date().toISOString();
  const submittedBy =
    v.status === "pending_review"
      ? auth.user.name || auth.user.email
      : existing.submitted_by || "";
  const submittedById =
    v.status === "pending_review"
      ? auth.user.id || existing.submitted_by_id || ""
      : existing.submitted_by_id || "";
  const isReviewAction =
    (v.status === "published" || v.status === "changes_requested") && v.status !== existing.status;
  const reviewedBy = isReviewAction ? auth.user.name || auth.user.email : existing.reviewed_by || "";
  const reviewedAt = isReviewAction ? now : existing.reviewed_at || "";
  const incomingNote = parsed.data.reviewNote !== undefined || parsed.data.review_note !== undefined
    ? cleanStr(parsed.data.reviewNote ?? parsed.data.review_note, 600)
    : existing.review_note || "";
  const reviewNote =
    v.status === "published"
      ? ""
      : canPublish
        ? incomingNote
        : existing.review_note || "";

  let saved;
  try {
    saved = await context.env.DB.prepare(
      `UPDATE posts
       SET slug = ?, title = ?, category = ?, category_slug = ?, filters_json = ?, date = ?, date_display = ?,
           read_time = ?, author = ?, image = ?, image_alt = ?, excerpt = ?, content_json = ?, status = ?,
           submitted_by = ?, submitted_by_id = ?, reviewed_by = ?, reviewed_at = ?, review_note = ?, updated_at = ?
       WHERE id = ? AND slug = ? AND status = ? AND updated_at IS ?`
    )
      .bind(
        v.slug,
        v.title,
        v.category,
        v.category_slug,
        JSON.stringify(v.filters),
        v.date,
        v.date_display,
        v.read_time,
        v.author,
        v.image,
        v.image_alt,
        v.excerpt,
        encodePostContent(v),
        v.status,
        submittedBy,
        submittedById,
        reviewedBy,
        reviewedAt,
        reviewNote,
        now,
        id,
        existing.slug,
        existing.status,
        existing.updated_at ?? null
      )
      .run();
  } catch {
    saved = await context.env.DB.prepare(
      `UPDATE posts
       SET slug = ?, title = ?, category = ?, category_slug = ?, filters_json = ?, date = ?, date_display = ?,
           read_time = ?, author = ?, image = ?, image_alt = ?, excerpt = ?, content_json = ?, status = ?, updated_at = ?
       WHERE id = ? AND slug = ? AND status = ? AND updated_at IS ?`
    )
      .bind(
        v.slug,
        v.title,
        v.category,
        v.category_slug,
        JSON.stringify(v.filters),
        v.date,
        v.date_display,
        v.read_time,
        v.author,
        v.image,
        v.image_alt,
        v.excerpt,
        encodePostContent(v),
        v.status,
        now,
        id,
        existing.slug,
        existing.status,
        existing.updated_at ?? null
      )
      .run();
  }
  if (saved?.meta?.changes === 0) {
    return errorResponse(409, "POST_CHANGED", "Bài viết vừa được cập nhật. Tải lại trước khi lưu.");
  }

  const auditAction =
    v.status === "published" && existing.status !== "published"
      ? "post.publish"
      : v.status === "changes_requested"
        ? "post.changes_requested"
        : "post.update";

  await logAudit(context.env.DB, auth.user, {
    action: auditAction,
    targetType: "post",
    targetId: id,
    summary: `Cập nhật bài viết "${v.title}" (${existing.status} → ${v.status})${reviewNote ? ` · Ghi chú: ${reviewNote.slice(0, 80)}` : ""}`,
    meta: { fromStatus: existing.status, toStatus: v.status, reviewNote },
  });

  if (v.status === "pending_review" && existing.status !== "pending_review") {
    await queueAdminAlert(context, "post", id, id + "/" + now);
  }

  if (submittedById && (v.status === "changes_requested" || (v.status === "published" && existing.status !== "published"))) {
    const authorRow = await context.env.DB.prepare("SELECT email, name FROM admin_users WHERE id = ?")
      .bind(submittedById)
      .first()
      .catch(() => null);
    if (authorRow?.email && authorRow.email !== auth.user.email) {
      await notifyPostReviewEvent(context.env, {
        recipientEmail: authorRow.email,
        recipientName: authorRow.name,
        post: { title: v.title, slug: v.slug, category: v.category },
        kind: v.status === "changes_requested" ? "changes_requested" : "published",
        reviewNote,
        actorName: auth.user.name || auth.user.email,
      });
    }
  }

  if (parsed.data.youtubeUrl !== undefined || parsed.data.youtube_url !== undefined) {
    await ensureYoutubeColumns(context.env.DB);
    await context.env.DB.prepare("UPDATE posts SET youtube_url = ?, updated_at = ? WHERE id = ?")
      .bind(v.youtube_url, now, id)
      .run()
      .catch(() => {});
  }

  const updated = await context.env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
  if (v.status === "published" && typeof context.waitUntil === "function") {
    const catalog = await loadStoryTranslations(context.env, context.request).catch(() => ({}));
    const paths = publishedStoryPaths(v.slug, catalog);
    queueAutoIndexNow(context, [paths.vi, paths.en, "/hanh-trinh/", paths.en ? "/en/journey/" : ""]);
  }
  return jsonResponse({ ok: true, item: serializePostRow(updated) });
}

export async function onRequestDelete(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;

  const id = String(context.params?.id || "");
  const existing = await context.env.DB.prepare("SELECT id, title FROM posts WHERE id = ?").bind(id).first();
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy bài viết để xóa.");
  }
  await context.env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  await logAudit(context.env.DB, auth.user, {
    action: "post.delete",
    targetType: "post",
    targetId: id,
    summary: `Xóa bài viết "${existing.title}"`,
  });
  return jsonResponse({ ok: true, id });
}
