# TASK-015 · Buổi 52 · Tự động xử lý xóa danh tính

## 1. Overview
Tự động nhận việc từ hàng chờ xóa đã xác nhận trong DB theo đúng realm bằng worker vận hành riêng. Tận dụng erase-identity.mjs, hướng dẫn chạy và kiểm thử.

## 2. Owner
- Primary Owner · Erasure
- Track · Infra
- Reviewer · Fresh session
- Approver · Human (PO)

## 3. Scope
PO giao triển khai buổi 52–59. Giữ nguyên điều kiện GPS, thời gian máy chủ, quyền đọc sau mở, outbox cùng giao dịch và tính lặp an toàn. Không log token, tọa độ chính xác, nội dung. Không triển khai production.

## 4. Files / Modules
Được sửa `scripts/{erase-identity*,erasure*}.mjs, docs/RELEASE_RUNBOOK.md, docs/management/tasks/TASK-015.md, infra/erasure/*`. Các file khác chỉ đọc.

## 5. Dependencies
Master 6bcd714. Tích hợp chung qua TASK-012, không sửa file của task khác. PR và kiểm thử toàn repo do Codex điều phối.

## 6. Acceptance Criteria
Worker có thể chạy lặp tự động, chạy một lượt, giới hạn mỗi đợt, có retry và giám sát, không log định danh/bí mật. Chỉ xử lý subject của đúng realm gắn yêu cầu DB đã commit. Không truyền quyền admin vào API. Test lỗi và lặp. Không xóa người thật, không thao tác stack cũ.

## 7. Testing
Test thành công và lỗi. Kiểm tra chung qua verify.ps1 -Smoke -Export, Node và review độc lập. Ghi rõ ca chờ thiết bị.

## 8. Status
`REVIEW`

## 9. Completion Report
- Worker chạy một đợt hoặc liên tục, giới hạn 1–100 hàng, chuyển tiếp qua hàng lỗi và tăng thời gian chờ khi cần thử lại. Đối chiếu dấu băm của issuer và subject trong hàng đã commit, xác minh Keycloak trước khi gỡ subject thô, ghi số liệu tổng hợp.
- Tệp thay đổi gồm `scripts/erase-identity.mjs`, `scripts/erase-identity.test.mjs`, `scripts/erasure-worker.mjs`, `scripts/erasure-worker.test.mjs`, [hướng dẫn vận hành](../../RELEASE_RUNBOOK.md#xóa-danh-tính-keycloak) và biên bản này.
- `node --test scripts/erase-identity.test.mjs scripts/erasure-worker.test.mjs` qua 7/7. Đã kiểm tra sai realm, issuer, ID, 404 giả, giới hạn đợt, hàng đã xử lý, lỗi truy vấn, mất xác nhận sau xóa, thử lại và dữ liệu log. ESLint trên bốn tệp script và `git diff --check` đạt.
- Codex đã chạy `node scripts/erasure-worker.mjs --once --isolated-lab` ba lần với `ERASURE_BATCH_SIZE=1` trên hai tài khoản tạm của `geo-load51`. Số hàng chờ 2 → 1 → 0, hoàn tất 1 → 1 → 0, không có lỗi. Keycloak trả 404 cho cả hai ID. PostgreSQL giữ cả hai biên nhận, đã ghi thời điểm hoàn tất và xóa subject.
- Kiểm tra chung do TASK-012 điều phối. Lần chạy sớm `verify.ps1 -Scope mobile` gặp lỗi import `feedback` và kiểu dữ liệu `outbox` trong hai task đang phát triển. Chờ kết quả `verify.ps1 -Smoke -Export` trên bản tích hợp và review độc lập.
- Không thay đổi schema, API hoặc APK. Không cần thiết bị cho worker. Chưa triển khai production. Luồng HTTPS qua tài khoản dịch vụ được thử bằng phản hồi mô phỏng. Nếu dùng host quản trị riêng, cần bật OIDC discovery nội bộ trả đúng issuer.
