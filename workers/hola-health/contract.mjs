import { HEALTH_MODELS } from "../../functions/_lib/assistant-models.js";

export const audience = "https://holarise.org/api/chat/health";
export const checks = HEALTH_MODELS.flatMap(model => ["desktop","mobile"].map(device => ({model,device})));
export const repo = "203int64/holarise";
export function authorized(claims) {
  return claims.repository_id === "1466361281" && claims.repository === repo &&
    claims.ref === "refs/heads/main" && claims.runner_environment === "github-hosted" &&
    claims.workflow_ref === repo+"/.github/workflows/hola-health.yml@refs/heads/main" &&
    ["push","schedule","workflow_dispatch"].includes(claims.event_name) &&
    /^\d+$/.test(claims.run_id);
}

const reasons = {
  daily:"hết lượt trong ngày", rate:"giới hạn tạm thời", timeout:"quá thời gian",
  region:"khu vực", model:"mô hình không khả dụng", thinking:"tham số suy luận",
  schema:"cấu trúc yêu cầu", revision:"phiên bản API", key:"xác thực",
  "missing-input":"thiếu câu hỏi", policy:"chính sách", length:"độ dài",
  transport:"kết nối", content:"nội dung", request:"yêu cầu", unclassified:"chưa rõ nguyên nhân",
  fallback:"trả lời dự phòng", ui:"lỗi hiển thị", browser:"lỗi trình duyệt",
  unavailable:"chưa kiểm tra", website:"lỗi website"
};
export function report(rows,runId) {
  let passed=0;
  const lines = checks.map(({model,device},i)=>{
    const row = rows?.[i];
    const status = Number.isInteger(row?.status) && row.status>=100 && row.status<=599 ? row.status : 0;
    const ok = row?.result==="gemini" && status===200;
    if (ok) passed++;
    const reason = typeof row?.result==="string" && Object.hasOwn(reasons,row.result) ? reasons[row.result] : reasons.unavailable;
    return [
      device==="desktop" ? "Máy tính (Chromium)" : "Điện thoại mô phỏng (WebKit)",
      model, status ? "HTTP "+status : "—", ok ? "Gemini trả lời" : reason
    ].join(" · ");
  });
  const score = passed+"/"+checks.length;
  const time = new Date().toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"});
  return {
    subject:"Hola AI · "+score+" lượt nhận phản hồi Gemini",
    text:["Báo cáo Hola AI · "+time+" (giờ Việt Nam)", "",
      "Kết quả trên holarise.org", ...lines, "",
      "Mỗi lượt chỉ dùng mô hình được chỉ định. Câu trả lời dự phòng không tính là đạt.",
      "Chi tiết lần chạy", "https://github.com/"+repo+"/actions/runs/"+runId].join("\n")
  };
}
