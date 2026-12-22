// Only Pages holds the Resend key and has access to the inbox and D1.
export default {
  async scheduled(_controller, env) {
    if (!env.ADMIN_ALERTS_TOKEN) throw new Error("Missing scheduler token");
    const response = await fetch("https://holarise.org/api/ops/admin-alerts", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.ADMIN_ALERTS_TOKEN },
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
    if (response.status !== 204) throw new Error("Admin alert schedule failed: " + response.status);
  },
};
