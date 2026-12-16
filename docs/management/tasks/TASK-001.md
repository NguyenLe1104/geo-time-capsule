# TASK-001 · API tài khoản và an toàn
## 1. Overview
Buổi 37–41, 43 trong kế hoạch phát hành công khai. Phạm vi do chủ dự án yêu cầu ngày 15/12/2026.

## 2. Owner
- Track — Backend
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Xóa tài khoản theo yêu cầu có xác nhận, dọn DB và phiên bản tệp. Chặn người gửi, hạn chế lời mời, xử lý báo cáo với quyền vận hành. Cung cấp trang riêng tư, hỗ trợ, xóa và bộ đếm lỗi. Không xuất bản lên store hoặc dùng dữ liệu người dùng thật để thử.

## 4. Files / Modules
`backend/`, `src/domain/`, `src/data/api.ts`, `scripts/smoke*.mjs`, `scripts/release*.mjs`. Tài liệu quản lý do điều phối viên cập nhật.

## 5. Dependencies
Không có. Docker lab và tài khoản tạm cho kiểm thử.

## 6. Acceptance Criteria
Người ngoài bị từ chối, báo cáo và quyết định lặp an toàn. Kiểm tra dữ liệu sau xóa, quyền truy cập, giới hạn đồng thời và trang công khai. Giữ bất biến AGENTS.md và ghi rõ tương thích.

## 7. Testing
Kiểm tra ca thành công, lỗi và biên. Chạy verify.ps1 -Smoke -Export toàn nhánh. Ghi riêng các ca cần máy thật.

## 8. Status
`REVIEW`

## 9. Completion Report
- **Triển khai** — API gồm xóa tài khoản, báo cáo, chặn, quota và endpoint vận hành. Đã thêm ba trang web và tín hiệu lỗi render.
- **Tệp** — backend/internal/{capsule,store,transport,worker}, backend/cmd/capsule/main.go, backend/openapi.yaml, src/domain/safety.ts, src/data/api.ts, scripts/release-lab.mjs, backend/internal/transport/delete-account.js
- **Quyết định** — Xem [ADR-008](../DECISIONS.md) và [runbook](../../RELEASE_RUNBOOK.md).
- **Kiểm thử** — `verify.ps1 -Smoke -Export` qua 9/9. node scripts/release-lab.mjs qua quyền báo cáo, 26 yêu cầu, xóa ba tài khoản, hai phiên bản MinIO, link cũ và token cũ.
- **Còn chờ** — Cần SMTP, support email và phân quyền IAM thật. Cấu hình operator phải cấp riêng.
- **Tương thích** — Migration cộng thêm, backend mới chạy trước app. API cũ không có các endpoint an toàn.
- **Tiếp theo** — TASK-002 và TASK-003
- **Review độc lập** — Vòng 1 yêu cầu sửa xác minh xóa Keycloak và chặn cuộc hẹn hai chiều. Đã kiểm tra endpoint admin riêng, thử lỗi gateway và tra cứu xác nhận giao dịch. Vòng 2 đã xác nhận hai điểm này được xử lý.
