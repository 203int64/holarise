# Active Plan — Hola v3: Max Intelligence (BM25 + Full D1 + Smart Routing) & 4-Layer Guardrail

**Trạng thái:** Hoàn thành 4/4 Sub-tasks (Lựa chọn 1 + giọng hóm hỉnh, năng động, tiếp sức)

## Nguyên tắc khóa (`AGENTS.md`)
- **Thông minh hết cỡ trong lãnh địa HolaRise:** Full D1 (`events`, live seats `registrations`, `posts`, `community_testimonials` đã duyệt, `partners_json`), Edge BM25 + mở rộng từ đồng nghĩa tiếng Việt, Smart Model Routing (`gemini-4-hydrogen` cho câu hỏi tư vấn sâu / `gemini-3.5-flash-lite` cho hỏi nhanh).
- **Khóa cứng 4 tầng chống dùng sai mục đích:** (1) 0-token Pre-LLM Input Rail chặn prompt injection & tác vụ ngoài lề; (2) Nonce XML Delimiters + Trust Hierarchy; (3) Progressive Off-Topic Lock (cả theo `history` lẫn D1 `rate_limits`, không đốt 1 xu quota); (4) Output Rail chặn rò rỉ system prompt / code block.
- **Tự nhiên, Hóm hỉnh, Năng động & Tiếp sức:** Chào hỏi/hỏi thăm đời thường (*"bạn ăn cơm chưa"*, *"cuối tuần rảnh quá"*) đáp cực kỳ có duyên và dẫn mượt về HolaRise.

## Sub-tasks
- [x] **Sub-task 1 — Full D1 + Edge BM25 + Smart Routing + 4-Layer Guardrail** (`functions/_lib/assistant.js`)
- [x] **Sub-task 2 — Server-Side Progressive Off-Topic Strike Tracking & Witty Uplifting Voice** (`functions/api/chat/assistant.js`, `functions/_lib/assistant.js`)
- [x] **Sub-task 3 — Red-Team, BM25, Testimonials, Smart Routing & Progressive Lock Tests** (`tests/assistant-chat.test.mjs`)
- [x] **Sub-task 4 — Static Build & Full 3-Gate Verification** (`python3 build.py --check --strict-copy`, `node --test tests/*.test.mjs`)
