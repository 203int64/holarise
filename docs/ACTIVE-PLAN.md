# Active Plan — /build Hola v2 (SSE Streaming, Live Seats D1, Citations & Human Handoff)

**Trạng thái:** Hoàn thành 4/4 Sub-tasks (Lựa chọn 1 đã duyệt theo Mục 0 AGENTS.md)

## Nguyên tắc khóa (`AGENTS.md`)
- **Bậc 2 Trình duyệt (`0 KB` thư viện ngoài):** Native `<dialog>`, `ReadableStream`, `TextDecoder`, `AbortController`.
- **1 vào = 1 ra & Tương thích ngược:** Nâng cấp trực tiếp tab `Hỏi Hola` / `Ask Hola` trong `#feedback-modal` và `/api/chat/assistant` (hỗ trợ cả SSE `stream: true` lẫn JSON cũ).
- **Dữ liệu thật & Bảo mật Tầng 3:** Tính số chỗ trống thật từ D1 (`events` + `registrations`), trích dẫn nguồn thật, chặn khủng hoảng 111/115 tất định trước mọi stream, `store: false` theo Nghị định 13/2023/NĐ-CP.

## Sub-tasks
- [x] **Sub-task 1 — Live Seats D1 Query, Source Citations & Gemini Interactions SSE Streamer** (`functions/_lib/assistant.js`)
- [x] **Sub-task 2 — Dual-Mode SSE / JSON Endpoint** (`functions/api/chat/assistant.js`)
- [x] **Sub-task 3 — Streaming UI, Stop Control, Smart Scroll, Citations & Handoff Card** (`assets/js/main.js`, `assets/css/styles.css`)
- [x] **Sub-task 4 — SSE & Live-Seat Tests, Static Build & 3-Gate Verification** (`tests/assistant-chat.test.mjs`, `python3 build.py --check --strict-copy`, `node --test`)
