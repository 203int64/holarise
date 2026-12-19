/**
 * Best-effort transactional email notifications for HolaRise Manager workflows:
 * - 1-Click Staff Invite (48h activation link + role & safeguarding overview)
 * - Task Assignment (Staff & Member CTV)
 * - Editorial Maker-Checker loop (submitted / changes_requested / published)
 *
 * Always non-fatal: if email provider is unconfigured, returns { ok: false, status: "skipped" }.
 */

import { escapeHtml, sendTransactionalEmail } from "./email.js";
import { getRoleMeta } from "./rbac.js";

const ORIGIN = "https://holarise.org";

function wrapCard({ kicker, heading, bodyHtml, ctaUrl, ctaLabel, footerNote = "" }) {
  return `<!DOCTYPE html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f5f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111b17;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;padding:26px;">
    <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#14532d;font-weight:700;">${escapeHtml(kicker)}</p>
    <h1 style="margin:0 0 14px;font-size:20px;line-height:1.35;color:#0b110f;">${escapeHtml(heading)}</h1>
    <div style="font-size:14px;line-height:1.65;color:#273530;">${bodyHtml}</div>
    ${
      ctaUrl
        ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:11px 18px;border-radius:9px;background:#14532d;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;">${escapeHtml(ctaLabel || "Mở HolaRise Manager")}</a></p>`
        : ""
    }
    <hr style="border:0;border-top:1px solid #eceee9;margin:22px 0 14px;">
    <p style="margin:0;font-size:12px;color:#64746e;">${escapeHtml(footerNote || "HolaRise · Cộng đồng Thanh niên Hoà Lạc · holarise.org")}</p>
  </div>
</body>
</html>`;
}

export async function notifyStaffInvite(env, { invite, inviteUrl, fetchImpl = fetch }) {
  try {
    const roleMeta = getRoleMeta(invite.role);
    const subject = `[HolaRise Manager] Lời mời tham gia ${invite.department || roleMeta.department} (${roleMeta.shortLabel})`;
    const bodyHtml = `
      <p>Chào <strong>${escapeHtml(invite.name)}</strong>,</p>
      <p><strong>${escapeHtml(invite.invitedByName || "Ban Điều Hành HolaRise")}</strong> mời bạn tham gia <strong>HolaRise Manager</strong> với vai trò <strong>${escapeHtml(roleMeta.label)}</strong> (${escapeHtml(invite.department || roleMeta.department)}).</p>
      ${invite.note ? `<p style="padding:10px 12px;background:#f7f8f5;border-radius:8px;margin:12px 0;"><em>"${escapeHtml(invite.note)}"</em></p>` : ""}
      <p>Bấm nút bên dưới để xác nhận cam kết bảo mật, tự đặt mật khẩu riêng và vào làm việc ngay (link có hiệu lực 48 giờ).</p>
    `;
    const html = wrapCard({
      kicker: "HolaRise Manager · Lời mời nhân sự",
      heading: `Chào mừng ${invite.name} đồng hành cùng ${invite.department || roleMeta.department}`,
      bodyHtml,
      ctaUrl: inviteUrl,
      ctaLabel: "Kích hoạt tài khoản & Vào làm việc →",
      footerNote: "Nếu bạn không mong đợi lời mời này, chỉ cần bỏ qua email này.",
    });
    const text = `Chào ${invite.name}, bạn được mời vào HolaRise Manager (${roleMeta.label} · ${invite.department}). Mở link để kích hoạt trong 48h: ${inviteUrl}`;
    return await sendTransactionalEmail(env, { to: invite.email, subject, html, text, fetchImpl });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}

export async function notifyTaskAssigned(env, { recipientEmail, recipientName, task, isMember = false, fetchImpl = fetch }) {
  if (!recipientEmail) return { ok: false, status: "skipped" };
  try {
    const targetUrl = isMember ? `${ORIGIN}/tham-gia/` : `${ORIGIN}/admin/?tab=tasks`;
    const subject = `[HolaRise Manager] Nhiệm vụ mới: ${task.title}`;
    const bodyHtml = `
      <p>Chào <strong>${escapeHtml(recipientName || "bạn")}</strong>,</p>
      <p>Bạn vừa được giao một nhiệm vụ mới thuộc <strong>${escapeHtml(task.department || "Ban Sự Kiện")}</strong>:</p>
      <ul style="padding-left:18px;margin:10px 0;">
        <li><strong>Nhiệm vụ:</strong> ${escapeHtml(task.title)}</li>
        ${task.eventTitle ? `<li><strong>Sự kiện:</strong> ${escapeHtml(task.eventTitle)}</li>` : ""}
        ${task.dueAt ? `<li><strong>Hạn chót:</strong> ${escapeHtml(String(task.dueAt).slice(0, 10))}</li>` : ""}
      </ul>
      ${task.description ? `<p>${escapeHtml(task.description)}</p>` : ""}
      ${task.zaloUrl ? `<p>Trao đổi nhanh tại <a href="${escapeHtml(task.zaloUrl)}">Nhóm Zalo sự kiện</a>.</p>` : ""}
    `;
    const html = wrapCard({
      kicker: isMember ? "HolaRise CTV · Phân công nhiệm vụ" : "HolaRise Manager · Giao nhiệm vụ",
      heading: task.title,
      bodyHtml,
      ctaUrl: targetUrl,
      ctaLabel: isMember ? "Mở Nhiệm vụ trên /tham-gia/ →" : "Mở bảng Nhiệm vụ →",
    });
    const text = `Nhiệm vụ mới (${task.department}): ${task.title}${task.dueAt ? ` | Hạn: ${String(task.dueAt).slice(0, 10)}` : ""} | Mở tại: ${targetUrl}`;
    return await sendTransactionalEmail(env, { to: recipientEmail, subject, html, text, fetchImpl });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}

export async function notifyPostReviewEvent(
  env,
  { recipientEmail, recipientName, post, kind = "submitted", reviewNote = "", actorName = "", fetchImpl = fetch }
) {
  if (!recipientEmail) return { ok: false, status: "skipped" };
  try {
    const isReturned = kind === "changes_requested";
    const isPublished = kind === "published";
    const subject = isReturned
      ? `[HolaRise Manager] Cần chỉnh sửa bài: ${post.title}`
      : isPublished
        ? `[HolaRise Manager] Bài viết đã xuất bản: ${post.title}`
        : `[HolaRise Manager] Có bài Hành trình chờ duyệt: ${post.title}`;

    const bodyHtml = isReturned
      ? `<p>Chào <strong>${escapeHtml(recipientName || "bạn")}</strong>,</p>
         <p><strong>${escapeHtml(actorName || "Trưởng ban Nội dung")}</strong> đã xem bài <strong>"${escapeHtml(post.title)}"</strong> và đề nghị chỉnh lại trước khi xuất bản:</p>
         <blockquote style="margin:12px 0;padding:10px 14px;border-left:3px solid #b45309;background:#fffbeb;color:#78350f;">${escapeHtml(reviewNote || "Vui lòng kiểm tra lại câu chữ và số liệu thực tế.")}</blockquote>`
      : isPublished
        ? `<p>Chào <strong>${escapeHtml(recipientName || "bạn")}</strong>,</p>
           <p>Bài viết <strong>"${escapeHtml(post.title)}"</strong> đã được <strong>${escapeHtml(actorName || "Trưởng ban Nội dung")}</strong> duyệt và xuất bản công khai trên <strong>holarise.org</strong>.</p>`
        : `<p>Chào <strong>${escapeHtml(recipientName || "Trưởng ban Nội dung")}</strong>,</p>
           <p><strong>${escapeHtml(actorName || "CTV Nội dung")}</strong> vừa gửi duyệt bài viết <strong>"${escapeHtml(post.title)}"</strong> (${escapeHtml(post.category || "")}).</p>`;

    const ctaUrl = isPublished && post.slug ? `${ORIGIN}/hanh-trinh/${post.slug}/` : `${ORIGIN}/admin/?tab=posts`;
    const ctaLabel = isPublished ? "Xem bài trên web ↗" : "Mở bài viết để xử lý →";

    const html = wrapCard({
      kicker: "HolaRise Manager · Ban Nội Dung",
      heading: post.title,
      bodyHtml,
      ctaUrl,
      ctaLabel,
    });
    const text = `${subject}${reviewNote ? `\nGhi chú: ${reviewNote}` : ""}\nLink: ${ctaUrl}`;
    return await sendTransactionalEmail(env, { to: recipientEmail, subject, html, text, fetchImpl });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}

const FEEDBACK_SOURCE_LABEL = {
  bug: "Báo lỗi kỹ thuật",
  site: "Góp ý trên web",
  event: "Góp ý sau sự kiện",
};

const FEEDBACK_CAT_LABEL = {
  "cai-thien": "Cần cải thiện",
  "dong-vien": "Lời động viên",
  "de-xuat": "Đề xuất mới",
  khac: "Góp ý khác",
};

export async function notifyAdminNewFeedback(
  env,
  { feedback, notifyEmail = "", fetchImpl = fetch }
) {
  try {
    let recipient = String(notifyEmail || "").trim();
    if (!recipient && env?.DB) {
      const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'notify_email'")
        .first()
        .catch(() => null);
      recipient = String(row?.value || "").trim();
    }
    if (!recipient) {
      recipient = "phungsu@holarise.org";
    }

    const sourceKind = feedback?.sourceKind || feedback?.source_kind || "site";
    const sourceLabel = FEEDBACK_SOURCE_LABEL[sourceKind] || "Góp ý cộng đồng";
    const topicLabel =
      feedback?.topicLabel ||
      feedback?.topic_label ||
      FEEDBACK_CAT_LABEL[feedback?.category] ||
      "Góp ý";
    const isAnon = Boolean(feedback?.isAnonymous ?? feedback?.is_anonymous);
    const authorLine = isAnon
      ? "Ẩn danh (bảo mật)"
      : `${feedback?.authorName || feedback?.author_name || "Thành viên"}${
          feedback?.authorContact || feedback?.author_contact
            ? ` · ${feedback?.authorContact || feedback?.author_contact}`
            : ""
        }`;
    const contextLabel =
      sourceKind === "event"
        ? feedback?.eventTitle || feedback?.event_title || "Sự kiện HolaRise"
        : feedback?.pageUrl || feedback?.page_url || "/";
    const hasAttachment = Boolean(feedback?.attachmentUrl || feedback?.attachment_url);
    const inboxUrl = `${ORIGIN}/admin/?tab=feedbacks`;

    const subject = `[HolaRise Góp ý] ${sourceLabel} · ${topicLabel}`;
    const bodyHtml = `
      <p>Hệ thống vừa nhận một phản hồi mới trên <strong>holarise.org</strong>:</p>
      <ul style="padding-left:18px;margin:10px 0;">
        <li><strong>Phân loại:</strong> ${escapeHtml(sourceLabel)} — ${escapeHtml(topicLabel)}</li>
        <li><strong>${sourceKind === "event" ? "Sự kiện" : "Trang gửi"}:</strong> ${escapeHtml(contextLabel)}</li>
        <li><strong>Người gửi:</strong> ${escapeHtml(authorLine)}</li>
        ${hasAttachment ? `<li><strong>Ảnh đính kèm:</strong> Có 1 ảnh đính kèm (mở trong HolaRise Manager để xem an toàn).</li>` : ""}
      </ul>
      <blockquote style="margin:14px 0;padding:12px 14px;border-left:3px solid #14532d;background:#f7f8f5;color:#111b17;white-space:pre-wrap;">${escapeHtml(feedback?.content || "")}</blockquote>
    `;

    const html = wrapCard({
      kicker: `HolaRise Manager · ${sourceLabel}`,
      heading: `${topicLabel}${sourceKind === "event" ? ` · ${contextLabel}` : ""}`,
      bodyHtml,
      ctaUrl: inboxUrl,
      ctaLabel: "Mở Hộp thư Góp ý →",
      footerNote: "Email này được gửi tự động về địa chỉ thông báo Admin (Cài đặt → Sheets & Drive).",
    });

    const text = `[HolaRise Góp ý] ${sourceLabel} (${topicLabel})\nNgữ cảnh: ${contextLabel}\nNgười gửi: ${authorLine}\n\n${feedback?.content || ""}\n\nMở Hộp thư Góp ý: ${inboxUrl}`;
    return await sendTransactionalEmail(env, { to: recipient, subject, html, text, fetchImpl });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}

/**
 * Sends a clean, actionable Shift Assignment & Run-of-Show email to an event CTV / Staff member.
 */
export async function notifyCrewAssigned(
  env,
  { recipientEmail, recipientName, event, shift, brief = null, teammates = [], fetchImpl = fetch }
) {
  if (!recipientEmail) return { ok: false, status: "skipped" };
  try {
    const timeRange = [shift.callTime, shift.endTime].filter(Boolean).join(" – ");
    const leadTag = shift.isLead ? "★ Trưởng ban · " : "";
    const targetUrl = `${ORIGIN}/admin/`;
    const subject = `[HolaRise] Phân vai ${leadTag}${shift.roleTitle} · ${event.title}`;

    const checklistHtml =
      Array.isArray(shift.checklist) && shift.checklist.length
        ? `<p style="margin:14px 0 6px;"><strong>Phần việc của bạn:</strong></p>
           <ul style="padding-left:18px;margin:0 0 12px;">
             ${shift.checklist.map((it) => `<li>${escapeHtml(it.text || it)}</li>`).join("")}
           </ul>`
        : "";

    const teammatesHtml =
      Array.isArray(teammates) && teammates.length > 1
        ? `<p style="margin:12px 0;"><strong>Đồng đội cùng ban (${teammates.length} người):</strong> ${teammates
            .map((tm) => (tm.isLead ? `★ ${escapeHtml(tm.name)} (Trưởng ban)` : escapeHtml(tm.name)))
            .join(", ")}</p>`
        : "";

    const briefHtml =
      brief?.programOutline || brief?.meetingPoint
        ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#f7f8f5;border:1px solid #e5e7eb;">
             ${brief.meetingPoint ? `<p style="margin:0 0 8px;"><strong>Điểm tập trung CTV:</strong> ${escapeHtml(brief.meetingPoint)}</p>` : ""}
             ${brief.programOutline ? `<p style="margin:0 0 4px;"><strong>Kịch bản buổi gặp:</strong></p><div style="white-space:pre-line;font-size:13px;line-height:1.55;">${escapeHtml(brief.programOutline)}</div>` : ""}
           </div>`
        : "";

    const bodyHtml = `
      <p>Chào <strong>${escapeHtml(recipientName || "bạn")}</strong>,</p>
      <p>Ban Điều Hành phân công bạn đồng hành trong <strong>${escapeHtml(event.title)}</strong>:</p>
      <ul style="padding-left:18px;margin:10px 0;">
        <li><strong>Vị trí:</strong> ${escapeHtml(leadTag + shift.roleTitle)}</li>
        ${timeRange ? `<li><strong>Giờ có mặt &amp; ca trực:</strong> ${escapeHtml(timeRange)}</li>` : ""}
        ${event.dateDisplay || event.date ? `<li><strong>Ngày &amp; giờ G:</strong> ${escapeHtml([event.dateDisplay || event.date, event.time].filter(Boolean).join(" · "))}</li>` : ""}
        ${event.location ? `<li><strong>Địa điểm:</strong> ${escapeHtml(event.location)}</li>` : ""}
      </ul>
      ${shift.note ? `<p><strong>Ghi chú phân khu:</strong> ${escapeHtml(shift.note)}</p>` : ""}
      ${teammatesHtml}
      ${checklistHtml}
      ${briefHtml}
      ${event.zaloGroupUrl ? `<p>Trao đổi nhanh tại <a href="${escapeHtml(event.zaloGroupUrl)}">Nhóm Zalo buổi gặp</a>.</p>` : ""}
      <p style="margin:12px 0 0;font-size:13px;color:#475569;"><strong>Mở Không gian NGV:</strong> Bấm nút bên dưới để vào <strong>holarise.org/admin/</strong> bằng đúng email <strong>${escapeHtml(recipientEmail)}</strong> (Google hoặc Email/SĐT + Mật khẩu trong Zalo).</p>
    `;

    const html = wrapCard({
      kicker: `HolaRise · Không gian NGV (${shift.isLead ? "Trưởng ban" : "Người Giúp Việc"})`,
      heading: `${leadTag}${shift.roleTitle}`,
      bodyHtml,
      ctaUrl: targetUrl,
      ctaLabel: shift.canCheckin ? "Vào Không gian NGV & Check-in →" : "Vào Không gian NGV & Kịch bản →",
    });

    const text = [
      `Chào ${recipientName || "bạn"}, bạn được phân vai ${leadTag}${shift.roleTitle} tại ${event.title}.`,
      timeRange ? `Giờ có mặt: ${timeRange}` : "",
      event.location ? `Địa điểm: ${event.location}` : "",
      `Mở Không gian NGV, đồng đội & Kịch bản tại: ${targetUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    return await sendTransactionalEmail(env, { to: recipientEmail, subject, html, text, fetchImpl });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}


/**
 * Renders the studio-grade editorial HTML email for NGV (Người Giúp Việc) Card & Permissions.
 */
export function renderNgvUpgradeEmailHtml({
  recipientEmail = "",
  recipientName = "bạn",
  memberCode = "",
  department = "",
  roleTitle = "",
  managerRoleLabel = "",
  canAccessMediaPortal = false,
  canViewAllMedia = false,
  actorName = "Ban Điều Hành HolaRise",
  isUpdate = false,
} = {}) {
  const portalUrl = `${ORIGIN}/admin/`;
  const logoUrl = `${ORIGIN}/assets/images/favicon-96.png?v=79a4756fc8`;
  const banList = String(department || "")
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const banDisplay = banList.length ? banList.join(" · ") : "Đội ngũ Người Giúp Việc";
  const banPillsHtml = (banList.length ? banList : ["Đội ngũ Người Giúp Việc"])
    .map(
      (b) =>
        `<span style="display:inline-block;padding:4px 11px;margin:0 6px 6px 0;border-radius:999px;background:#eef6f2;border:1px solid #b9dac9;color:#145a40;font-size:12px;font-weight:700;">★ ${escapeHtml(b)}</span>`
    )
    .join("");

  const unlocked = [
    `<strong>Không gian NGV cá nhân tại holarise.org/admin/</strong> — theo dõi lời chào, Ban đóng góp, sự kiện tham gia, đồng đội cùng ban &amp; đầu việc sắp tới`,
    ...(managerRoleLabel
      ? [`<strong>Quyền điều hành chuyên môn trên /admin/:</strong> ${escapeHtml(managerRoleLabel)}`]
      : []),
    ...(canAccessMediaPortal
      ? [`<strong>Cổng Kho Tư Liệu /media/</strong> — tải ảnh, video gốc vào hàng chờ duyệt Safeguarding`]
      : []),
    ...(canViewAllMedia ? [`<strong>Xem toàn bộ Album ảnh nội bộ</strong> của cộng đồng HolaRise`] : []),
  ];

  const subject = isUpdate
    ? `[HolaRise] Cập nhật Thẻ NGV & Phân quyền · ${banDisplay}`
    : `[HolaRise] Trao Thẻ Người Giúp Việc (NGV) · ${banDisplay}`;

  const html = `<!DOCTYPE html>
<html lang="vi">
<body style="margin:0;padding:28px 16px;background:#f3f4f1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Be Vietnam Pro',sans-serif;color:#0e1512;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e4e7e4;border-radius:18px;overflow:hidden;box-shadow:0 8px 28px rgba(11,17,15,0.06);">
    <tr>
      <td style="background:#0b110f;padding:22px 28px;border-bottom:3px solid #145a40;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="width:42px;vertical-align:middle;">
              <img src="${escapeHtml(logoUrl)}" width="34" height="34" alt="HolaRise" style="display:block;border-radius:8px;">
            </td>
            <td style="vertical-align:middle;padding-left:10px;">
              <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#86c5a9;font-weight:700;">HOLARISE · CỘNG ĐỒNG THANH NIÊN HOÀ LẠC</div>
              <div style="font-size:15px;color:#ffffff;font-weight:600;margin-top:2px;">Thẻ Người Giúp Việc (NGV)</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 28px 22px;">
        <p style="margin:0 0 8px;font-size:13px;color:#145a40;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">${isUpdate ? "Cập nhật phân quyền" : "Chào mừng đồng hành"}</p>
        <h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:#0b110f;font-weight:600;">Chào ${escapeHtml(recipientName || "bạn")}, cảm ơn bạn đã cùng HolaRise giữ nhịp</h1>
        <p style="margin:0 0 18px;font-size:14.5px;line-height:1.65;color:#33413c;">
          <strong>${escapeHtml(actorName)}</strong> vừa ${isUpdate ? "cập nhật phân quyền trên Thẻ Người Giúp Việc (NGV)" : "chính thức trao Thẻ Người Giúp Việc (NGV)"} cho tài khoản của bạn. Từ lúc này, bạn đã có không gian làm việc riêng trên cổng điều hành <strong>HolaRise Manager</strong>.
        </p>

        <!-- Embedded Digital NGV Card -->
        <div style="margin:0 0 20px;padding:18px 20px;border-radius:14px;background:#faf8f4;border:1px solid #d9e5de;border-left:4px solid #145a40;">
          <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#66736d;font-weight:700;">THẺ NGƯỜI GIÚP VIỆC${memberCode ? ` · ${escapeHtml(memberCode)}` : ""}</div>
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#0b110f;margin:5px 0 4px;">${escapeHtml(recipientName || "Thành viên HolaRise")}</div>
          ${roleTitle ? `<div style="font-size:13.5px;color:#b85d3b;font-weight:600;margin-bottom:10px;">${escapeHtml(roleTitle)}</div>` : `<div style="height:8px;"></div>`}
          <div>${banPillsHtml}</div>
        </div>

        <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#0b110f;">Quyền truy cập đã được mở cho bạn:</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;">
          ${unlocked
            .map(
              (line) => `<tr>
                <td style="width:22px;vertical-align:top;padding:4px 0;color:#145a40;font-weight:700;font-size:14px;">✓</td>
                <td style="padding:4px 0;font-size:13.5px;line-height:1.55;color:#273530;">${line}</td>
              </tr>`
            )
            .join("")}
        </table>

        <div style="margin:0 0 22px;">
          <a href="${escapeHtml(portalUrl)}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#145a40;color:#ffffff;text-decoration:none;font-weight:700;font-size:14.5px;letter-spacing:0.01em;">Vào Không gian NGV trên /admin/ →</a>
        </div>

        <div style="padding:14px 16px;border-radius:10px;background:#f7f7f5;border:1px solid #e4e7e4;font-size:13px;line-height:1.6;color:#47534e;">
          <strong style="color:#0e1512;">Hướng dẫn đăng nhập nhanh:</strong><br>
          • <strong>Trên Chrome / Safari:</strong> Mở <strong>holarise.org/admin/</strong> → bấm <em>Tiếp tục với Google</em> bằng đúng email <strong>${escapeHtml(recipientEmail)}</strong>.<br>
          • <strong>Khi mở trong Zalo:</strong> Nhập <em>Email/SĐT</em> và <em>Mật khẩu</em> tài khoản Thành viên của bạn ngay tại màn đăng nhập <code>/admin/</code>.
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px 22px;border-top:1px solid #eceee9;font-size:12px;line-height:1.55;color:#66736d;">
        Trân trọng,<br>
        <strong style="color:#0e1512;">Ban Điều Hành HolaRise</strong> · Hòa Lạc · <a href="${ORIGIN}" style="color:#145a40;text-decoration:none;">holarise.org</a>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Chào ${recipientName || "bạn"}, bạn vừa được ${isUpdate ? "cập nhật Thẻ" : "trao Thẻ"} Người Giúp Việc (NGV) tại HolaRise.`,
    `Ban đóng góp: ${banDisplay}${roleTitle ? ` · Vai trò: ${roleTitle}` : ""}`,
    managerRoleLabel ? `Quyền chuyên môn /admin/: ${managerRoleLabel}` : "",
    `Đăng nhập bằng đúng email ${recipientEmail} tại: ${portalUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

/**
 * Sends a dignified NGV (Người Giúp Việc) Card & Permissions welcome email
 * whenever an Admin upgrades a Member to NGV or updates their Ban / Role permissions.
 */
export async function notifyNgvUpgraded(env, opts = {}) {
  if (!opts?.recipientEmail) return { ok: false, status: "skipped" };
  try {
    const { subject, html, text } = renderNgvUpgradeEmailHtml(opts);
    return await sendTransactionalEmail(env, {
      to: opts.recipientEmail,
      subject,
      html,
      text,
      fetchImpl: opts.fetchImpl || fetch,
    });
  } catch (err) {
    return { ok: false, status: "failed", error: String(err?.message || err) };
  }
}
