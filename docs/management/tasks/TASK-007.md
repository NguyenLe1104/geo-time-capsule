# TASK-007 — Buổi 46 · Full project audit
## 1. Overview
Kiểm tra master 160097f ngày 16/12/2026 theo yêu cầu trực tiếp của PO.
## 2. Owner
Primary Owner là Codex. Backend đọc Go và dữ liệu, Mobile đọc UI và thiết bị, QA chạy lab, Independent Reviewer đối chiếu báo cáo. Codex kiểm tra phiên, API client và tổng hợp.
## 3. Scope
Chỉ audit và tài liệu. Không sửa nghiệp vụ, dùng dữ liệu giả, không triển khai buổi 47.
## 4. Files / Modules
- docs/management/tasks/TASK-007.md
- docs/management/TASK_BOARD.md
- docs/AUDIT_REPORT.md
- docs/BUG_BACKLOG.md
- docs/TEST_MATRIX.md
## 5. Dependencies
Đối chiếu TASK-001 đến TASK-006 trên master. Không yêu cầu đóng các ca thiết bị trước audit.
## 6. Acceptance Criteria
Mỗi finding có bằng chứng, cách thử, kỳ vọng, thực tế, nguyên nhân, hướng sửa và test. Phân loại độ chắc chắn và có phản biện độc lập.
## 7. Testing
verify.ps1, Go coverage và race, Node, Compose biệt lập, kiểm tra khả dụng LDPlayer.
## 8. Status
REVIEW
## 9. Completion Report
Đã tổng hợp [báo cáo](../../AUDIT_REPORT.md), [8 finding](../../BUG_BACKLOG.md) và [ma trận](../../TEST_MATRIX.md), cập nhật board và phiếu này. Không thay đổi nghiệp vụ hay tương thích API, DB, APK.

verify.ps1 trên Windows exit 1 do thiếu cgo. Lint, typecheck và các bước còn lại qua. Race riêng trong Docker exit 0, Go coverage và 46 test Node qua. Smoke lab qua relay. Hai probe phiên chạy tạm, không thêm test vào mã nguồn. Chưa nghiệm thu APK, push thật, tải và vận hành production. Chưa thực hiện buổi 47.
