# TASK-013 · Màn hình 52, 54–59

## 1. Overview
Nối hồ sơ, avatar, quyền riêng tư, bỏ chặn, thông báo đọc/chưa đọc, tìm kiếm và lọc hai chiều, bạn bè, reaction kèm phản hồi, dashboard moderator. UI tối giản bằng tiếng Việt.

## 2. Owner
- Primary Owner · Mobile
- Track · Mobile UI
- Reviewer · Fresh session
- Approver · Human (PO)

## 3. Scope
PO giao triển khai buổi 52–59. Giữ nguyên điều kiện GPS, thời gian máy chủ, quyền đọc sau mở, outbox cùng giao dịch và tính lặp an toàn. Không log token, tọa độ chính xác, nội dung. Không triển khai production.

## 4. Files / Modules
Được sửa `src/app/{index,profile,_layout,inbox,sent-invitations,notifications,friends,library,admin,blocks,edit-profile}.tsx, src/presentation/{capsule-safety,capsule-detail,community*,feedback*,friend*,profile*,library*,moderation*,notice*,admin*}.tsx, src/app/capsule/[id].tsx, scripts/{community-ui,mobile-regressions}.test.mjs, docs/management/tasks/TASK-013.md`. Các file khác chỉ đọc.

## 5. Dependencies
Master 6bcd714. Tích hợp chung qua TASK-012, không sửa file của task khác. PR và kiểm thử toàn repo do Codex điều phối.

## 6. Acceptance Criteria
Đường vào từ ứng dụng. Tải/rỗng/lỗi/thử lại, không rò dữ liệu khi đổi phiên, không để tài khoản thường xử lý báo cáo. Gắn OutboxSync của TASK-014 trong QueryClientProvider của phiên hiện tại, không sửa auth.tsx.

## 7. Testing
Test thành công và lỗi. Kiểm tra chung qua verify.ps1 -Smoke -Export, Node và review độc lập. Ghi rõ ca chờ thiết bị.

## 8. Status
`REVIEW`

## 9. Completion Report
- Từ trang chính có thể mở thông báo và bạn bè. Hồ sơ có sáu biểu tượng đại diện, cài đặt riêng tư, danh sách đã chặn và lối vào kiểm duyệt cho người có quyền. Màn kiểm duyệt kiểm tra lại quyền khi mở bằng liên kết trực tiếp.
- Tìm hộp từ Hộp đến hoặc Hộp đã gửi theo tiêu đề, tên tài khoản, trạng thái và thứ tự giờ mở. Người nhận có thể gửi, sửa và xóa phản hồi sau khi mở. Người gửi xem phản hồi ngay trên thẻ hộp đã gửi. API trả 404 thì không hiển thị ô phản hồi và không tự thử lại, kể cả với hộp QR ẩn danh.
- Dữ liệu truy vấn nằm trong phiên hiện tại. Khi chặn, bỏ chặn hoặc gỡ hộp, ứng dụng xóa kết quả lưu tạm có liên quan. Gắn `OutboxSync` của TASK-014 trong cùng phiên.
- Sau review, thẻ Hộp đến giữ kín tên người gửi trước khi mở. Bộ lọc theo người gửi chỉ tìm trong hộp đã mở. Danh sách và hộp thoại bỏ chặn cho biết thời điểm chặn hoặc tám ký tự đầu của mã lượt chặn nếu dữ liệu cũ thiếu thời điểm. Ứng dụng gửi mã lượt chặn đầy đủ sau khi xác nhận. Hai ca hồi quy tại `scripts/community-ui.test.mjs` đã tái hiện lỗi trước sửa và qua sau sửa.
- Tệp đã sửa gồm `src/app/{_layout,index,profile,inbox,sent-invitations,notifications,friends,library,admin,blocks,edit-profile}.tsx`, `src/presentation/{capsule-detail,capsule-safety,community,community-cache,feedback,friend-card,profile-editor,library,moderation,notice}.tsx`, `scripts/{community-ui,mobile-regressions}.test.mjs` và phiếu này.
- `node --test scripts/community-ui.test.mjs scripts/mobile-regressions.test.mjs scripts/mobile-isolation.test.mjs` qua 68/68, gồm 12 ca với bộ mô phỏng giao diện. Ca khởi động với `QueryClient` thật và bộ nhớ đệm trống đã tái hiện lỗi trước sửa và qua sau sửa. Khi chờ token quá 30 giây, truy vấn hồ sơ kết thúc với lỗi, thử lại thành công và token cũ trả về muộn không tạo thêm yêu cầu HTTP.
- `npx.cmd eslint scripts/community-ui.test.mjs src/app/blocks.tsx src/presentation/library.tsx`, `npx.cmd eslint src/data/api.ts scripts/mobile-regressions.test.mjs scripts/smoke-community.mjs`, `git diff --check` và `verify.ps1 -Scope mobile` qua TypeScript và Expo lint. Codex điều phối smoke, export toàn bộ và review độc lập.
- Cần thử trên APK Android và iOS việc đổi tài khoản, quay lại từ màn thông báo, bàn phím và cuộn danh sách, hộp QR, phản hồi qua hai tài khoản và quyền kiểm duyệt. Không thêm thư viện hoặc quyền thiết bị. Cần API TASK-012 để dùng các chức năng mới. Luồng xóa tài khoản vẫn có thể dùng danh tính từ `/me` nếu tải hồ sơ gặp lỗi.
