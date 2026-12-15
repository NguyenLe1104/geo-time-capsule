# Bản review Android · Geo Time Capsule

Ngày 15/12/2026 · Bản nội bộ. Chưa gửi Google Play.

## Thông tin cửa hàng dự kiến

**Tên ứng dụng**  Geo Time Capsule

**Mô tả ngắn**  Gửi lời nhắn để người thân mở đúng nơi, đúng lúc.

**Mô tả đầy đủ**

Đặt một lời nhắn ở quán quen, gửi ảnh cho một người bạn hoặc để lại kỷ niệm cho chính mình. Chọn vị trí, bán kính và thời gian mở. Hộp riêng xuất hiện trong Hộp đến của người nhận ngay khi được chôn. Khi đã tới giờ, hãy ghé đúng nơi để mở hộp và xem lại kỷ niệm trong Hộ chiếu.

Bạn cũng có thể tạo một cuộc hẹn ở hai nơi. Mỗi người niêm phong một lời nhắn. Cả hai cùng đọc được sau khi mỗi người đã ghé điểm hẹn của mình trong thời gian đã chọn.

Ứng dụng cần mạng, tài khoản và vị trí chính xác để xác nhận lượt ghé. Camera, micro và nhắc gần hộp được dùng khi bạn chọn tính năng tương ứng. Bạn có thể báo cáo hộp, chặn người gửi và yêu cầu xóa tài khoản trong Hồ sơ.

**Ghi chú phiên bản**  Thêm đăng ký và khôi phục bằng email ở môi trường đã cấu hình, trang trợ giúp, chặn người gửi và xử lý báo cáo.

## Hướng dẫn review nội bộ

- [EAS review-lab](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/fe66aae5-c8b8-4b6d-b383-54dea1b6c105) dùng localhost, cần lab riêng và ADB reverse. Bản này bật HTTP để kiểm thử nội bộ.
- Chạy `node scripts/lab-access.mjs --review` đúng một lần khi chưa có `.env.review.local`. Hai tài khoản thường có email đã xác minh. Đọc thông tin từ tệp bị Git bỏ qua trên máy lab. Không đính kèm tệp vào PR. Không dùng các tài khoản này trên store.
- Sau khi cài APK trên một máy, chạy `adb reverse tcp:18080 tcp:18080`, `adb reverse tcp:18081 tcp:18081` và `adb reverse tcp:19000 tcp:19000`. Khi có nhiều máy, thêm `-s <serial>` cho từng máy.
- Dùng người gửi tạo hộp tại điểm người nhận đang đứng, đặt giờ mở sớm nhất và gửi riêng. Dùng người nhận kiểm tra Hộp đến, mở, xem Hộ chiếu, thử báo cáo rồi chặn. Kiểm tra Hồ sơ, liên kết web và hộp thoại xác nhận xóa. Dùng tài khoản tạm riêng nếu thực sự thực hiện xóa.
- Tài khoản review bên ngoài cần được cấp trên HTTPS riêng. Chuẩn bị hai tài khoản không có quyền vận hành và một hộp đã mở có thể xem lại trong Hộ chiếu để người đánh giá không phải đến địa điểm định sẵn. Cung cấp thông tin đăng nhập qua mục App access được bảo vệ và xoay vòng sau review.

## Điều kiện phát hành còn mở

- [ ] Phê duyệt nội dung về quyền riêng tư, thời hạn lưu, quy trình hỗ trợ và email liên hệ. Xác nhận URL công khai `/privacy`, `/support` và `/delete-account` hoạt động bên ngoài LAN và có người trực xử lý yêu cầu web.
- [ ] Đối chiếu khai báo Data safety với email, tên tài khoản, vị trí, nội dung, ảnh, audio, mã thông báo thiết bị, chẩn đoán và dịch vụ bên thứ ba. Kiểm tra giải thích quyền nền, thông báo, giới hạn độ tuổi, nội dung do người dùng tạo, quy trình khiếu nại và xóa dữ liệu.
- [ ] Kiểm thử máy thật Android 10–11 và 13 trở lên trên hai mạng. Mỗi lượt ghi model, OS, APK, cỡ chữ mặc định và 150–200%, TalkBack, thứ tự focus và nhãn nút, cho phép/từ chối/thu hồi vị trí nền, GPS, push, camera, mic. Xác nhận chữ lớn không che nút xác nhận và hủy. Đính kèm ảnh chụp đã che thông tin riêng.
- [ ] Thu ảnh thật các màn tạo, Hộp đến, mở hộp, Hộ chiếu, hẹn và Hồ sơ. Bổ sung ảnh nổi bật, biểu tượng cửa hàng và thông tin liên hệ đã duyệt.
- [ ] Bật giám sát thực, thử backup từ hạ tầng đích và rollback an toàn. Tăng versionCode, cấp cấu hình production trên EAS và build AAB bằng `npx eas-cli@latest build --platform android --profile production` sau khi nghiệm thu.
- [ ] Cấp tài khoản review HTTPS rồi kiểm tra lại hướng dẫn trên máy mới trước khi nộp.

## Quyết định UI sau beta

Chưa có số liệu quan sát nhóm thật. Tạm giữ bố cục và luồng cốt lõi. Đo số người mở link, nhận đúng hộp, mở thành công, gửi tiếp và các bước phải nhờ trợ giúp. Ưu tiên sửa lỗi cản trở hoặc gây nhầm quyền riêng tư ở bước có bằng chứng. Chốt phạm vi thay template sau phiên beta.

Tài liệu đối chiếu gồm [hướng dẫn xóa tài khoản Google Play](https://support.google.com/googleplay/android-developer/answer/13327111) và [bản APK nội bộ Expo](https://docs.expo.dev/build-reference/apk/).
