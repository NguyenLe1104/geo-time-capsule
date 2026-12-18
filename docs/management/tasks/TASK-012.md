# TASK-012 · Nghiệp vụ và hợp đồng 52–59

## 1. Overview
PostgreSQL và Go cho chặn, hồ sơ, bạn bè, thông báo, lọc hộp, phản hồi sau mở và quản trị. Hợp đồng, Zod, client và kiểm thử tích hợp.

## 2. Owner
- Primary Owner · Codex
- Track · Backend / Contract
- Reviewer · Fresh session
- Approver · Human (PO)

## 3. Scope
PO giao triển khai buổi 52–59. Giữ nguyên điều kiện GPS, thời gian máy chủ, quyền đọc sau mở, outbox cùng giao dịch và tính lặp an toàn. Không log token, tọa độ chính xác, nội dung. Không triển khai production.

## 4. Files / Modules
Được sửa `backend/internal/{capsule,store,transport}/*.go, backend/internal/store/schema.sql, backend/openapi.yaml, src/domain/community.ts, src/data/api.ts, scripts/{lab-access,smoke,smoke-community,smoke-journeys,release-lab,community.test}.mjs, docs/management/{TASK_BOARD,CHANGELOG,DECISIONS}.md, docs/management/tasks/TASK-012.md, IMPLEMENTATION_PLAN.md, PROJECT_STATUS.md, README.md, docs/COMMUNITY.md`. Các file khác chỉ đọc.

## 5. Dependencies
Master 6bcd714. Tích hợp chung qua TASK-012, không sửa file của task khác. PR và kiểm thử toàn repo do Codex điều phối.

## 6. Acceptance Criteria
Hợp đồng đồng bộ. Test quyền, chặn, gửi lại, đọc chéo, 404, moderation và dữ liệu sau xóa. Chỉ người có vai trò moderator được xử lý vi phạm.

## 7. Testing
Test thành công và lỗi. Kiểm tra chung qua verify.ps1 -Smoke -Export, Node và review độc lập. Ghi rõ ca chờ thiết bị.

## 8. Status
`REVIEW`

## 9. Completion Report
- Thêm nghiệp vụ Go trong `backend/internal/{capsule,store,transport}`, migration bổ sung trong `schema.sql`, OpenAPI, `src/domain/community.ts`, `src/data/api.ts`, test Go, smoke, release lab và tài liệu dự án. [ADR-012](../DECISIONS.md#adr-012--danh-tính-tương-tác-và-gửi-lại) ghi quyết định chung. TASK-013 đến TASK-015 ghi chi tiết màn hình, gửi lại và worker.
- `verify.ps1 -Smoke -Export` đạt 9/9, `node --test scripts/*.test.mjs` đạt 111/111, export iOS và `node scripts/release-lab.mjs` đạt. Sau review vòng đầu, chỉnh tra cứu tên theo quyền mở, dùng mã lượt chặn thay cho ID tài khoản và thêm ca kiểm thử trước khi mở. Hai lần chạy lại migration giữ nguyên 229 hộp và một lượt chặn cũ. Cả bỏ chặn cũ và chặn hộp radar chưa mở đều qua. Đã tái hiện và sửa việc tìm kiếm trả hai người nhận QR cho chủ địa điểm. Kiểm tra lại 404, chặn hai chiều, quyền quản trị, phản hồi, đọc chéo, xóa danh tính và gửi lại có kết quả tại [PROJECT_STATUS](../../../PROJECT_STATUS.md#buổi-5259--17122026).
- Bổ sung 18/12/2026. Mỗi lần tải `/me` chờ tối đa 30 giây cả khi làm mới phiên. QueryClient thử lại thành công và token trả về muộn không phát yêu cầu cũ. API tra cứu của kiểm duyệt viên từ chối `username` vắng hoặc null, nhận chuỗi rỗng để liệt kê tài khoản bị hạn chế. Đã ghi giới hạn suy đoán qua danh sách bạn bè khi chặn trong [hướng dẫn](../../COMMUNITY.md#giới-hạn-ẩn-danh-khi-chặn).
- API hiện có giữ định dạng cũ. Tài khoản bị hạn chế có thể nhận lỗi `account_restricted` khi gửi, bản cũ có thể hiện lỗi chung. Cập nhật schema và dịch vụ trước bản cài mới. Chưa chạy trên thiết bị hoặc production. Chuyển review độc lập trên PR.
