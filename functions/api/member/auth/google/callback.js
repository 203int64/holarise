import { ensureChatAndCapabilitySchema } from "../../../../_lib/capabilities.js";
import { sendMemberWelcomeEmail } from "../../../../_lib/email.js";
import { ensureEventCrewSchema } from "../../../../_lib/event-crew.js";
import { constantTimeStringEqual } from "../../../../_lib/gate-token.js";
import { getMemberPermissions } from "../../../../_lib/media-access.js";
import { ensureManagerSchema, getRoleMeta, logAudit, normalizeRole } from "../../../../_lib/rbac.js";
import {
  buildMemberSessionCookie,
  buildSessionCookie,
  createMemberSession,
  createSession,
  ensureMemberSchema,
  generateSequentialMemberCode,
  hashPassword,
  isSoleAdminAccount,
  parseCookies,
  randomTokenHex,
  sha256Hex,
} from "../../../../_lib/security.js";

function clearOauthStateCookie(isSecure) {
  return `holarise_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecure ? "; Secure" : ""}`;
}

function redirectWithError(origin, returnTo, code) {
  const target = new URL(returnTo || "/tham-gia/", origin);
  target.searchParams.set("auth_error", code);
  const isSecure = target.protocol === "https:";
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Set-Cookie": clearOauthStateCookie(isSecure),
      "Cache-Control": "no-store",
    },
  });
}

/**
 * GET /api/member/auth/google/callback
 * Exchanges Google OAuth code -> verifies email/profile -> signs in existing member
 * OR auto-creates a new member and redirects to step-by-step onboarding (?onboarding=1).
 */
export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const cookies = parseCookies(request);
  let stored = null;
  try {
    stored = cookies.holarise_oauth_state ? JSON.parse(decodeURIComponent(cookies.holarise_oauth_state)) : null;
  } catch {
    stored = null;
  }

  const mode = stored?.mode === "admin" ? "admin" : "member";
  const defaultReturn = mode === "admin" ? "/admin/" : "/tham-gia/";
  const returnTo =
    stored?.returnTo && stored.returnTo.startsWith("/") && !stored.returnTo.startsWith("//")
      ? stored.returnTo
      : defaultReturn;

  const oauthErr = url.searchParams.get("error");
  if (oauthErr) {
    return redirectWithError(url.origin, returnTo, "google_cancelled");
  }

  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state || !stored?.state || !constantTimeStringEqual(String(stored.state), state)) {
    return redirectWithError(url.origin, returnTo, "google_state_invalid");
  }

  const clientId = String(env?.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(env?.GOOGLE_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret || !env?.DB) {
    return redirectWithError(url.origin, returnTo, "google_not_configured");
  }

  try {
    const redirectUri = `${url.origin}/api/member/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      return redirectWithError(url.origin, returnTo, "google_token_failed");
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await userRes.json().catch(() => ({}));
    const email = String(profile.email || "").trim().toLowerCase();
    if (!userRes.ok || !email || profile.email_verified === false || (mode === "admin" && profile.email_verified !== true)) {
      return redirectWithError(url.origin, returnTo, "google_email_unavailable");
    }

    // Admin / Staff Google Sign-In mode:
    // 1) Active admin_users -> sign into /admin/
    // 2) Pending non-expired staff_invites -> hand off directly to /admin/?invite=<token> (preserving NĐ 13 consent)
    // 3) Assigned Event CTV / NGV member -> sign into Member session & redirect to /tham-gia/#hop-thoai
    // 4) Otherwise reject with google_not_staff (NEVER auto-create an admin_users account)
    if (mode === "admin") {
      const adminRow = await env.DB.prepare(
        "SELECT id, email, name, role, is_active FROM admin_users WHERE LOWER(TRIM(email)) = ? ORDER BY is_active DESC LIMIT 1"
      )
        .bind(email)
        .first();

      const hasActiveAdmin = Boolean(adminRow && Number(adminRow.is_active || 0) === 1);

      if (!hasActiveAdmin) {
        const now = new Date().toISOString();
        await ensureManagerSchema(env.DB);
        const pendingInvite = await env.DB.prepare(
          `SELECT id, email, name, role, department, expires_at
           FROM staff_invites
           WHERE LOWER(TRIM(email)) = ? AND status = 'pending' AND (expires_at = '' OR expires_at > ?)
           ORDER BY created_at DESC LIMIT 1`
        )
          .bind(email, now)
          .first()
          .catch(() => null);

        if (pendingInvite) {
          const freshToken = randomTokenHex(24);
          const freshHash = await sha256Hex(freshToken);
          await env.DB.prepare("UPDATE staff_invites SET token_hash = ?, updated_at = ? WHERE id = ?")
            .bind(freshHash, now, pendingInvite.id)
            .run()
            .catch(() => {});
          const inviteDest = new URL("/admin/", url.origin);
          inviteDest.searchParams.set("invite", freshToken);
          return new Response(null, {
            status: 302,
            headers: {
              Location: inviteDest.toString(),
              "Set-Cookie": clearOauthStateCookie(url.protocol === "https:"),
              "Cache-Control": "no-store",
            },
          });
        }

        // Smart Handoff for Event Crew / NGV Members who clicked Google Login on /admin/
        await Promise.all([
          ensureMemberSchema(env.DB),
          ensureEventCrewSchema(env.DB),
          ensureChatAndCapabilitySchema(env.DB),
        ]);
        const crewMember = await env.DB.prepare(
          "SELECT * FROM members WHERE LOWER(TRIM(email)) = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1"
        )
          .bind(email)
          .first()
          .catch(() => null);

        if (crewMember) {
          const [perms, hasShift, hasCap, hasTask] = await Promise.all([
            getMemberPermissions(env.DB, crewMember.id).catch(() => ({ isNgv: false, canAccessMediaPortal: false })),
            env.DB.prepare(
              "SELECT id FROM event_crew_assignments WHERE assignee_type = 'member' AND assignee_id = ? LIMIT 1"
            )
              .bind(crewMember.id)
              .first()
              .catch(() => null),
            env.DB.prepare(
              "SELECT id FROM member_capabilities WHERE member_id = ? AND status IN ('active', 'pending_accept') LIMIT 1"
            )
              .bind(crewMember.id)
              .first()
              .catch(() => null),
            env.DB.prepare(
              "SELECT id FROM ops_tasks WHERE assignee_type = 'member' AND assignee_id = ? LIMIT 1"
            )
              .bind(crewMember.id)
              .first()
              .catch(() => null),
          ]);

          if (perms?.isNgv || perms?.canAccessMediaPortal || hasShift || hasCap || hasTask) {
            const [{ rawToken: memberToken }] = await Promise.all([
              createMemberSession(env.DB, crewMember.id),
              env.DB.prepare("UPDATE members SET last_login_at = ?, updated_at = ? WHERE id = ?")
                .bind(now, now, crewMember.id)
                .run()
                .catch(() => {}),
            ]);
            const crewDest = new URL("/admin/", url.origin);
            const headers = new Headers({
              Location: crewDest.toString(),
              "Cache-Control": "no-store",
            });
            headers.append("Set-Cookie", clearOauthStateCookie(url.protocol === "https:"));
            headers.append("Set-Cookie", buildSessionCookie("", request, true));
            headers.append("Set-Cookie", buildMemberSessionCookie(memberToken, request));
            return new Response(null, { status: 302, headers });
          }
        }

        if (adminRow && !adminRow.is_active) {
          return redirectWithError(url.origin, "/admin/", "account_disabled");
        }
        return redirectWithError(url.origin, "/admin/", "google_not_staff");
      }

      const canonicalRole = normalizeRole(adminRow.role) || adminRow.role;
      const isSole = isSoleAdminAccount(adminRow, env);
      if (canonicalRole === "super_admin" && !isSole) {
        return redirectWithError(url.origin, "/admin/", "google_not_staff");
      }

      const now = new Date().toISOString();
      const [{ rawToken }] = await Promise.all([
        createSession(env.DB, adminRow.id),
        env.DB.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").bind(now, adminRow.id).run(),
        env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run(),
      ]);

      const roleMeta = getRoleMeta(canonicalRole);
      await logAudit(env.DB, adminRow, {
        action: "auth.google_login",
        targetType: "admin_user",
        targetId: adminRow.id,
        summary: `${adminRow.name} (${roleMeta.shortLabel}) đăng nhập bằng Google`,
      });

      const dest = new URL("/admin/", url.origin);
      const headers = new Headers({
        Location: dest.toString(),
        "Cache-Control": "no-store",
      });
      headers.append("Set-Cookie", clearOauthStateCookie(url.protocol === "https:"));
      headers.append("Set-Cookie", buildSessionCookie(rawToken, request, false));
      return new Response(null, { status: 302, headers });
    }

    const displayName = String(profile.name || email.split("@")[0] || "Thành viên Hola").trim().slice(0, 120);
    const pictureUrl =
      typeof profile.picture === "string" && profile.picture.startsWith("https://")
        ? profile.picture.slice(0, 500)
        : "";

    await ensureMemberSchema(env.DB);
    const now = new Date().toISOString();

    let memberRow = await env.DB.prepare("SELECT * FROM members WHERE email = ?").bind(email).first();
    let isNewMember = false;

    if (memberRow) {
      if (Number(memberRow.is_active) !== 1) {
        return redirectWithError(url.origin, returnTo, "account_disabled");
      }
      // Refresh last_login_at (and fill Google avatar if member has none yet)
      const nextAvatar = memberRow.avatar_url || pictureUrl;
      await env.DB.prepare("UPDATE members SET avatar_url = ?, last_login_at = ?, updated_at = ? WHERE id = ?")
        .bind(nextAvatar, now, now, memberRow.id)
        .run();
    } else {
      isNewMember = true;
      const memberId = `mbr-${crypto.randomUUID()}`;
      const randomSecret = crypto.randomUUID() + crypto.randomUUID();
      const { hash, salt } = await hashPassword(randomSecret);

      let inserted = false;
      const nowDate = new Date();
      for (let attempt = 0; attempt < 8; attempt++) {
        const memberCode = await generateSequentialMemberCode(env.DB, nowDate, attempt);
        try {
          await env.DB.prepare(
            `INSERT INTO members
             (id, member_code, email, phone_norm, phone_display, name, organization, pillar_choice,
              avatar_url, avatar_media_key, password_hash, password_salt, is_active, created_at, updated_at, last_login_at)
             VALUES (?, ?, ?, NULL, '', ?, '', 'holaheart', ?, '', ?, ?, 1, ?, ?, ?)`
          )
            .bind(memberId, memberCode, email, displayName, pictureUrl, hash, salt, now, now, now)
            .run();
          inserted = true;
          break;
        } catch (err) {
          if (!String(err?.message || "").includes("member_code")) throw err;
        }
      }
      if (!inserted) {
        return redirectWithError(url.origin, returnTo, "google_create_failed");
      }
      memberRow = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
    }

    const { rawToken } = await createMemberSession(env.DB, memberRow.id);

    if (isNewMember && memberRow?.email) {
      const welcomeLang = String(returnTo || "").startsWith("/en") ? "en" : "vi";
      const welcomePromise = sendMemberWelcomeEmail(env, { member: memberRow, lang: welcomeLang });
      if (typeof context.waitUntil === "function") {
        context.waitUntil(welcomePromise);
      } else {
        await welcomePromise;
      }
    }

    const dest = new URL(isNewMember ? "/tham-gia/?onboarding=1" : returnTo, url.origin);

    const headers = new Headers({
      Location: dest.toString(),
      "Cache-Control": "no-store",
    });
    headers.append("Set-Cookie", clearOauthStateCookie(url.protocol === "https:"));
    headers.append("Set-Cookie", buildMemberSessionCookie(rawToken, request));

    return new Response(null, { status: 302, headers });
  } catch (_err) {
    return redirectWithError(url.origin, returnTo, "google_exchange_error");
  }
}
