# TASK-XXX: <Tên task ngắn gọn, rõ mục tiêu>

## 1. Overview
<Mô tả 2–4 câu: giải quyết bài toán gì, thuộc buổi/mốc nào trong `IMPLEMENTATION_PLAN.md` và giá trị cho người dùng hoặc hệ thống.>

## 2. Owner
- **Track:** Backend | Contract | Mobile UI | Mobile Device | Infra | Fullstack
- **Primary Owner:** Codex | Antigravity | Human
- **Reviewer:** Antigravity | Codex | Fresh session (1-agent fallback)
- **Approver:** Human (Product Owner)

## 3. Scope
**Trong phạm vi (In scope):**
- <Hành vi / yêu cầu cụ thể 1>
- <Hành vi / yêu cầu cụ thể 2>

**Ngoài phạm vi (Out of scope):**
- <Những gì KHÔNG làm trong task này để tránh code lan man>

## 4. Files / Modules
*Chỉ được sửa các file/thư mục liệt kê dưới đây. Nếu cần mở rộng, báo Product Owner trước khi sửa.*

**Được phép sửa / tạo mới:**
- `<path/to/module-or-file>`

**Chỉ đọc để tham chiếu (không sửa):**
- `backend/openapi.yaml` *(chuyển lên mục trên nếu task có đổi API)*
- `backend/internal/store/schema.sql` *(chuyển lên mục trên nếu task có migration)*

## 5. Dependencies
- <Ví dụ: `TASK-001` đã `DONE`, hoặc "Không có">
- <Điều kiện môi trường nếu cần: Docker Compose, Keycloak, Firebase, APK thật…>

## 6. Acceptance Criteria
- [ ] <Tiêu chí nghiệp vụ 1 — kiểm chứng được>
- [ ] <Tiêu chí lỗi / biên / bảo mật — ví dụ trả `404` cho người ngoài, idempotent khi gửi trùng>
- [ ] Không phá vỡ bất biến kiến trúc trong `AGENTS.md` và `architecture.md`
- [ ] Tương thích ngược với dữ liệu/APK cũ (hoặc ghi rõ tác động nâng cấp nếu có)

## 7. Testing
- [ ] Unit test (Go `*_test.go` cho case thành công + biên/lỗi, hoặc pure test cho `src/domain`)
- [ ] Smoke / Integration test (`scripts/smoke.mjs` nếu đổi luồng API)
- [ ] `verify.ps1` (thêm `-Smoke` nếu đụng API/DB, `-Export` nếu đụng bundle/native config)
- [ ] Kiểm tra thiết bị thật / APK (ghi rõ "N/A" nếu chỉ là backend/logic thuần, hoặc liệt kê ca còn chờ Android thật)

## 8. Status
`PLANNING` <!-- Các giá trị hợp lệ: BACKLOG | PLANNING | READY | IN PROGRESS | REVIEW | BLOCKED | DONE -->

## 9. Completion Report
*(Primary Owner điền đầy đủ trước khi chuyển sang `REVIEW`; Reviewer bổ sung mục `Reviewer feedback`.)*

- **Implementation:** <Tóm tắt 1–3 câu những gì đã triển khai>
- **Files changed:**
  - `<file>`
- **Technical decisions:** <Quyết định kỹ thuật hoặc "Không có ADR mới" / "Đã thêm ADR-XXX">
- **Verification & Tests:**
  - `<lệnh đã chạy>` → `<pass/fail>`
- **Not yet verified / Known issues:** <Ví dụ: GPS/push trên Android thật, hoặc "Không có">
- **Compatibility impact:** <Tác động API/DB/APK hoặc "None">
- **Next dependent tasks:** <Ví dụ: `TASK-002` sẵn sàng sang `READY`>
- **Reviewer feedback:** <Nhận xét của Reviewer và kết luận: Approve for PO / Request changes>
