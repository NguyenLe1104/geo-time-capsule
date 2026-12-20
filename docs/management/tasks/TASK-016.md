# TASK-016 · Kiểm tra UX và thiết kế luồng chính

## 1. Overview
Buổi 61 theo yêu cầu của chủ sản phẩm. Tìm chỗ khó nhận, tìm, mở và gửi một kỷ niệm. Đưa ra phương án để thử trước khi sửa màn hình Expo.

## 2. Owner
- Track — Product Design và QA
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Chủ sản phẩm

## 3. Scope
Đối chiếu điều hướng và trạng thái với mã nguồn, APK lab và bằng chứng buổi 60. Đề xuất cách tổ chức màn hình, nội dung, khả năng tiếp cận và cách đo. Tạo bản mẫu HTML độc lập bằng dữ liệu hư cấu. Không thay đổi ứng dụng, dịch vụ hay cấu hình phát hành.

## 4. Files / Modules
- `docs/UX_AUDIT_61.md`, `docs/ux-61.html`
- `docs/management/tasks/TASK-016.md`, `docs/management/TASK_BOARD.md`, `docs/management/CHANGELOG.md`
- `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md`

Chỉ đọc các tệp khác. Bằng chứng cục bộ từ tài khoản thử không đưa vào Git.

## 5. Dependencies
Bản tích hợp `bd95f50` và kiểm thử buổi 60. Dùng APK x86_64 trên GeoQA50 nếu sẵn sàng. Không cần cấu hình production.

## 6. Acceptance Criteria
- [x] Bao quát các route, nêu bằng chứng, giả thuyết tác động, thứ tự ưu tiên và điều kiện kiểm tra lại.
- [x] Có đường vào, điều hướng ngược, trạng thái chờ và phục hồi lỗi. Giữ điều kiện mở, riêng tư, quyền chủ nháp và gửi lại cùng ID.
- [x] Bản mẫu bấm được cho luồng nhận, mở và tạo. Có cách chạy thử, đo và quyết định phạm vi buổi sau.
- [x] Phân biệt đề xuất với tính năng đang phát hành, đánh giá nội bộ với thử người thật.

## 7. Testing
- [x] Đối chiếu route, liên kết tài liệu và nguồn.
- [x] Thử bản mẫu trên trình duyệt với khung nhìn điện thoại và máy tính.
- [x] Chạy `verify.ps1`, kiểm tra diff. Không đổi API, DB hoặc bundle.

## 8. Status
`REVIEW`

## 9. Completion Report
- **Implementation** · Rà 21 màn hình, cổng đăng nhập và đường chuyển hướng. Có 7 phát hiện, bản mẫu 4 tình huống và kịch bản thử người dùng.
- **Files changed** · 7 tệp tại mục 4.
- **Technical decisions** · Đề xuất UX cho giai đoạn sau, chưa có thay đổi kiến trúc hay ADR.
- **Verification & Tests** · APK GeoQA50, 13 màn hoặc trạng thái, 15 ảnh cục bộ. Đối chiếu 41 liên kết và 21 tên màn trong Stack. Playwright trên Chrome qua 4 tình huống ở 4 kích thước, thử thêm chữ 150% ở 320 px. Không phát yêu cầu mạng. Đã sửa đường quay lại trong bản mẫu sau khi cấp lại quyền và sau khi đến gần rồi dừng radar. `verify.ps1` qua 7/7 bằng Go trong Docker, gồm lint và typecheck.
- **Not yet verified** · Chưa thử với người dùng, điện thoại thật hoặc trình đọc màn hình. Không có thay đổi ứng dụng cần kiểm thử API hay native.
- **Compatibility impact** · Không đổi APK, dữ liệu hoặc hợp đồng API.
- **Next dependent tasks** · Buổi 62 thử phương án trước khi áp dụng cho Expo.
- **Reviewer feedback** · Đã xử lý hai góp ý về cảnh báo khoảng cách cũ và nội dung còn sót khi rời trình tạo rồi mở một lượt mới. Xem kết quả review bản cuối trên PR.
