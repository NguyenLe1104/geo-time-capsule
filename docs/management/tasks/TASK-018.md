# TASK-018 · Buổi 62 · Bến trên Expo

## 1. Overview
Áp dụng phương án 2 đã được chủ dự án chọn vào sản phẩm thật. Giữ bốn tab, hành động tạo ở giữa và toàn bộ chức năng hiện có.

## 2. Owner
Mobile UI · Primary Owner Codex · Reviewer phiên độc lập · Approver chủ dự án

## 3. Scope
Bộ chữ Manrope, màu #1067AD, điều hướng, tài khoản, trang chủ, khám phá, hộp thư, hộ chiếu, đọc và tạo hộp, màn phụ, chuyển động. Dùng dữ liệu hiện có, không đưa dữ liệu demo hoặc ảnh riêng vào bundle. Giữ nguyên định danh, API, DB, quyền thiết bị và phiên.
Chỉ máy chủ xác nhận quyền, thời gian, bán kính. Không để lộ tâm radar, dữ liệu trước mở, URL media hoặc dữ liệu từ tài khoản khác. Giữ lần gửi dở trên cùng, bước xác nhận công khai và khả năng phục hồi.

## 4. Files / Modules
- src/app/, src/presentation/, src/domain/journal.ts, assets/fonts/, assets/ben/, app.config.ts
- scripts/ben-ui.test.mjs, scripts/mobile-regressions.test.mjs, scripts/ux-mobile.test.mjs, scripts/community-ui.test.mjs, scripts/android-e2e/, scripts/android-e2e.mjs, .maestro/
- docs/management/tasks/TASK-018.md, docs/management/TASK_BOARD.md, docs/management/CHANGELOG.md, PROJECT_STATUS.md
- Chỉ đọc backend, API client, thiết bị, schema và cấu hình môi trường.

## 5. Dependencies
TASK-017 đã tích hợp tại e50629d. Expo 58, React Native SVG và Reanimated đã cài. Không thêm phụ thuộc.

## 6. Acceptance Criteria
- Bốn tab, tạo bốn bước, màn phụ, đăng nhập và các trạng thái dùng chung hệ màu và chữ. Không thay đường dẫn hoặc bỏ chức năng. Chữ dài được xuống dòng.
- Ưu tiên lượt gửi dở, trạng thái hộp theo máy chủ. Có phương án khi chưa có ảnh, chưa cấp quyền hoặc không có cấu hình Maps.
- Xem, nghe và gửi đáp lại sau khi mở, giữ được nháp và quyền riêng tư. Phản hồi chạm, tôn trọng giảm chuyển động.

## 7. Verification
Kiểm tra hồi quy Node, verify.ps1 -Export, xuất iOS, kiểm tra lab Android tùy thiết bị. Ghi rõ phần chưa kiểm trên máy thật.

## 8. Status
REVIEW

## 9. Completion Report
- Áp dụng Bến trên các tuyến Expo, thay biểu tượng khởi động và dùng Manrope đóng gói. Trang chủ dùng tối đa một ảnh từ hộp đã mở khi màn hình có tiêu điểm. Hộ chiếu tìm trong các trang đã tải và có chế độ danh sách. Quanh đây dùng sơ đồ điểm khi không có bản đồ nền.
- Node 128/128, verify.ps1 -Export 8/8 qua Go trong Docker, xuất iOS và smoke lab đạt. Kiểm tra bố cục 360 × 700 với dữ liệu mẫu tách khỏi ứng dụng. Xem PROJECT_STATUS.md và [PR #13](https://github.com/NguyenLe1104/geo-time-capsule/pull/13) để đối chiếu bản cài với mã được đánh giá.
- Sau review độc lập, ẩn con dấu khi xem toàn ảnh, nhắc điều kiện vị trí ở cả hai danh sách, bổ sung kiểm tra ảnh nổi bật khi mất tiêu điểm, ảnh lỗi hoặc chưa tải.
- GeoQA50 Android 9, APK x86_64 ký bằng EAS local. Đạt 7/7 bước quyền, 16/16 bước luồng chính trên lab riêng và 8/8 bước geofence có bộ thu GPS hỗ trợ. Các lần dừng vì dữ liệu cũ và vị trí cuộn được ghi trong PROJECT_STATUS.md.
- Giữ nguyên API, DB, định danh ứng dụng, phiên và quyền. Cần cài bản mới để nhận biểu tượng. Chưa nghiệm thu trên Android thật, iPhone, TalkBack và bản đồ có khóa dịch vụ.
