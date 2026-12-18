# TASK-014 · Buổi 53 · Hàng đợi gửi khi mất mạng

## 1. Overview
Tích hợp tự động tiếp tục gửi nháp đã được xác nhận khi mạng trở lại hoặc mở app. Phục hồi khi mất phản hồi và upload gián đoạn. Ưu tiên luồng chôn hộp, giữ luồng chia sẻ riêng tư và tránh gửi nháp chưa xác nhận.

## 2. Owner
- Primary Owner · Offline
- Track · Mobile Device
- Reviewer · Fresh session
- Approver · Human (PO)

## 3. Scope
PO giao triển khai buổi 52–59. Giữ nguyên điều kiện GPS, thời gian máy chủ, quyền đọc sau mở, outbox cùng giao dịch và tính lặp an toàn. Không log token, tọa độ chính xác, nội dung. Không triển khai production.

## 4. Files / Modules
Được sửa `src/app/{drafts,create}.tsx, src/presentation/{auth,draft-editor,outbox*,offline*}.tsx, src/domain/{local-draft,outbox*,offline*,send*}.ts, src/data/{drafts,draft-media,outbox*,offline*}.ts, scripts/{outbox*,offline*}.test.mjs, docs/management/tasks/TASK-014.md`. Các file khác chỉ đọc.

## 5. Dependencies
Master 6bcd714. Tích hợp chung qua TASK-012, không sửa file của task khác. PR và kiểm thử toàn repo do Codex điều phối.

## 6. Acceptance Criteria
Không tự gửi nháp chưa xác nhận, chỉ tiếp tục đúng tài khoản và ID, retry có giới hạn, dừng được, không gửi lặp, xử lý mất mạng khi tải media và sau publish, không làm mất nháp. Có UI trạng thái và thử lại. Không thay đổi API. Không thêm thư viện.

## 7. Testing
Test thành công và lỗi. Kiểm tra chung qua verify.ps1 -Smoke -Export, Node và review độc lập. Ghi rõ ca chờ thiết bị.

## 8. Status
`REVIEW`

## 9. Completion Report

- **Luồng gửi.** Sau xác nhận, ứng dụng ghi cả nội dung đã duyệt và trạng thái gửi vào một bản ghi MMKV. Khi ứng dụng đang mở, hàng đợi xử lý từng hộp, kiểm tra tài khoản qua `/me` và đối chiếu `send-state` trước khi tạo, tải tệp hoặc chôn. Tệp đã tải thành công được đánh dấu riêng. Lời mời giữ nguyên mã, tiếp tục yêu cầu người gửi xác nhận người nhận trước khi chôn.
- **Phục hồi.** Khi mất mạng, ứng dụng tự thử lại tối đa bốn lần sau 5, 15, 60 và 180 giây. Lỗi giới hạn tần suất chờ ít nhất 60 giây. Mỗi lượt có hạn 120 giây. Hết lượt hoặc gặp lỗi vĩnh viễn thì giữ nháp để người dùng chọn thử lại. Người dùng có thể tạm dừng trong màn xem lại hoặc Bản nháp. Tạm dừng không thu hồi được yêu cầu máy chủ đã nhận. Khi vào nền hoặc đăng xuất, ứng dụng hủy lượt đang chạy và giữ tiến độ cho đúng chủ hộp.
- **Tệp đã sửa.** `src/app/drafts.tsx`, `src/presentation/{auth,draft-editor,outbox}.tsx`, `src/data/{drafts,outbox}.ts`, `src/domain/{local-draft,outbox}.ts`, `scripts/outbox.test.mjs` và phiếu này. TASK-012 thêm tham số hủy tùy chọn trong API client. TASK-013 gắn `OutboxSync` dưới QueryClient của phiên.
- **Sửa sau review.** Tái hiện hàng đợi bị kẹt khi thao tác lấy hồ sơ không trả kết quả dù đã hết 120 giây. Mỗi bước chờ giờ kết thúc khi hết hạn hoặc bị hủy. Phản hồi về trễ không tiếp tục lượt gửi. [SecureStore SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/#securestoresetitemasynckey-value-options) không hỗ trợ hủy lần ghi đã bắt đầu. Nếu ghi mã lời mời còn đang chạy, lần thử lại cùng tài khoản và ID sẽ chờ chung kết quả. Khi ghi xong, ứng dụng dọn mã nếu nháp đã bị bỏ hoặc tài khoản đã bị xóa.
- **Kiểm thử.** `node --test scripts/mobile-*.test.mjs scripts/outbox.test.mjs` đạt 71/71, gồm 16 ca mới về xác nhận, tài khoản, khởi động lại, gián đoạn ảnh/audio, mất phản hồi, lời mời, xóa tài khoản, tạm dừng và giới hạn thử lại. Ba ca sau review bao phủ hồ sơ bị treo, phản hồi chôn sau tạm dừng và SecureStore trả kết quả sau hạn chờ. `powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Scope mobile` đạt typecheck và lint. `git diff --check` đạt. Codex điều phối kiểm tra chung, smoke, export và review độc lập.
- **Chờ thiết bị.** Thử trên APK Android thật và iPhone với chế độ máy bay, đổi mạng khi tải ảnh/ghi âm, tắt hẳn rồi mở lại, đổi tài khoản, bộ nhớ đầy và mất phản hồi sau khi máy chủ đã chôn. Các ca Node dùng bộ lưu trữ và vòng đời thiết bị mô phỏng.
- **Tương thích.** Không đổi API HTTP, DB hay thư viện. Bản nháp cũ vẫn mở được và cần xác nhận thủ công để vào hàng đợi. Cần kết nối để xác minh tên người nhận riêng trước khi xem lại. Tính năng chỉ tự gửi khi ứng dụng ở phía trước, theo lịch thử lại và khi mở lại với phiên hợp lệ.
