// Private service binding for the isolated Pages preview. No public HTTP handler.
// Restrict the native send_email binding to the same single verified destination.
import { WorkerEntrypoint } from "cloudflare:workers";

export default class PreviewMail extends WorkerEntrypoint {
  async fetch(request) {
    if (request.url !== "https://mail.internal/recovery" || request.method !== "POST") return new Response(null,{status:404});
    try {
      const result=await this.send(await request.json());
      return Response.json({ok:!!result.messageId});
    } catch(e) {
      const code=String(e.code||"").match(/^E_[A-Z_]+$/)?.[0] || "E_FAILURE";
      return Response.json({code}, {status:502});
    }
  }
  async send({ to, subject, text }) {
    const en = subject === "Reset your HolaRise password";
    if (!this.env.REVIEW_RECIPIENT || to !== this.env.REVIEW_RECIPIENT ||
        (!en && subject !== "Đặt lại mật khẩu HolaRise")) {
      throw new Error("Unsupported preview message");
    }
    const match = (en ? /^Your HolaRise password reset code is (\d{6})\./ :
      /^Mã đặt lại mật khẩu HolaRise của bạn là (\d{6})\./).exec(text);
    if (!match) throw new Error("Invalid preview message");
    const body = en
      ? "Your HolaRise preview code is " + match[1] + ". It expires in 10 minutes. Do not share it. If you did not request this, ignore this email."
      : "Mã đặt lại mật khẩu cho bản thử HolaRise là " + match[1] + ". Mã có hiệu lực trong 10 phút. Đừng chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua thư.";
    const result = await this.env.OUTBOUND.send({
      from: { email: "phungsu@holarise.org", name: "HolaRise" }, to, subject, text: body
    });
    if (result?.permanentBounces?.length || result?.queued?.length === 0) {
      throw new Error("Recipient not accepted");
    }
    return { messageId: result?.messageId || "" };
  }
}
