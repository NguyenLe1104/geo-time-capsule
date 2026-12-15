# Nghiệm thu Sổ hành trình

## Mở bản lab

| Bản ngày 15/12/2026 | Cách dùng |
| --- | --- |
| [APK review-lab](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/00502ba3-977b-4482-b173-49d898b045b7) | LDPlayer hoặc Android nối ADB vào máy có Compose |
| [iOS review-ios-simulator](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/e97182b7-b382-4100-a54e-15edcbde65ad) | Giải nén rồi cài thư mục .app vào Simulator trên Mac chạy lab |

Hai bản dùng localhost. Sau khi dựng [lab](../README.md), cấu hình ADB cho từng Android. Cần dùng APK beta HTTPS khi thử ngoài quán trên mạng di động.

```powershell
adb reverse tcp:18080 tcp:18080
adb reverse tcp:18081 tcp:18081
adb reverse tcp:19000 tcp:19000
```

Cài mới hoặc nâng cấp backend trước khi cài app. Schema bổ sung các bảng riêng, giữ nguyên hộp và lời hẹn cũ. APK cũ còn đọc được các hộp riêng sinh từ hành trình. Cần bản mới để dùng màn tạo, quét QR, ghi âm lời hẹn và nhắc kỷ niệm. Khi quay lại backend cũ, tạm dừng mở chuỗi và xử lý xóa tài khoản cho tới khi backend mới được khôi phục. Backend cũ chưa biết cấp chặng kế tiếp.

## Chạy lại các ca tự động

```powershell
node --test scripts/*.test.mjs
powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke -Export
node scripts/journey-lab.mjs
npx.cmd expo export --platform ios --output-dir "$env:TEMP/geo-capsule-ios-export"
```

- Smoke sử dụng Alice, Bob và Charlie. Các hộp nhóm, chặng, lời hẹn và QR trong lab dùng dữ liệu tổng hợp. Hạn mức mời là 20 lượt mỗi phút theo người gửi, mỗi người trong nhóm tốn một lượt. Một lần gửi lại cùng ID và cùng nội dung không tốn thêm lượt.
- `journey-lab.mjs` yêu cầu Keycloak và MinIO của Compose cục bộ. Script tạo tài khoản tạm, thử hai chặng tự gửi, xử lý chỗ cuối của QR bằng 49 bản ghi giả lập và hai yêu cầu thật tới API. Sau đó kiểm tra gỡ nội dung, chặn, xóa tài khoản và dọn tệp theo phiên bản. Chỉ dùng trên lab.
- `node scripts/restore-lab.mjs --offline-lab` tạm dừng các dịch vụ lab. Bản phục hồi nằm trong cơ sở dữ liệu và vùng tệp tạm, có đối chiếu bảng của hành trình và ghi âm.
- [Kết quả đã chạy](../PROJECT_STATUS.md) phân biệt thử qua API với thao tác trên APK.

## Các luồng trên điện thoại

1. Trong **Hành trình của tôi → Hộp nhóm**, nhập 2–12 tài khoản khác nhau, có thể bao gồm chính mình. Xem lại rồi gửi. Mỗi người nhận có một hộp riêng. Chỉ người đã mở xem được bản của họ. Không đưa tên cả nhóm vào lời nhắn nếu chưa được đồng ý.
2. Trong **Chuỗi điểm**, chọn một tài khoản và hai hoặc ba điểm. Các vùng mở phải cách nhau, không được chạm nhau. Kiểm tra Hộp đến trước và sau mỗi lượt mở. Thử mở sai vị trí, gửi lại khi mất mạng và kiểm tra không có chặng trùng.
3. Sau khi chấp nhận **Hẹn mở ở hai nơi**, viết lời nhắn rồi tùy chọn ghi âm, nghe thử, thay hoặc bỏ tệp. Mỗi bên có thể ghi tối đa 30 giây trong app, giới hạn tệp trên máy chủ là 3 MiB. Chỉ sau hai lượt ghé mới xem được cặp kỷ niệm trong **Hộ chiếu Ký ức → Cặp đôi**. Chờ hơn một phút rồi phát lại mỗi bản ghi.
4. Từ một hộp đã mở của người khác, bấm **Hẹn mở ở hai nơi**. Kiểm tra tên đã điền sẵn. Với một cặp kỷ niệm, chọn **Hẹn lại**. Đây là cuộc hẹn mới với giờ và vị trí được chọn lại.
5. Bật nhắc trên từng kỷ niệm. Lịch trên thiết bị dùng ngày giờ địa phương lúc lập lịch, quy ngày 29/2 về 28/2. Thử từ chối quyền, bật lại, tắt từng lịch rồi đăng xuất. Thông báo chung không chứa tên người, lời nhắn hay tọa độ. Đăng xuất hủy các lịch của app về ngày kỷ niệm.

## Phiếu thử QR tại quán hoặc CLB

Mỗi lượt thử dùng một mã riêng. Chọn chỗ an toàn, có sự đồng ý của địa điểm. Chỉ dùng lời nhắn phù hợp để mọi người có mã cùng đọc. Mã có thể được chuyển tiếp. Không yêu cầu người tham gia cung cấp tên hoặc tọa độ cho người quan sát.

1. Chủ buổi thử tạo mã trên máy của mình. Đặt giờ mở trong thời gian diễn ra buổi thử. Chọn **Hiện mã QR**. App sinh mã cục bộ và lưu trên máy đã tạo. Máy chủ giữ mã băm. Mã có hiệu lực 7 ngày và nhận tối đa 50 tài khoản hiện có.
2. Người tham gia vào **Nhận lời mời → Quét mã QR**, xác nhận nhận, vào Hộp đến hoặc Khám phá rồi mở tại chỗ. Nếu camera bị từ chối, dùng mã chữ. Người quan sát đánh dấu lần phải hướng dẫn, kể cả khi cần hỗ trợ cài app hoặc đăng nhập.
3. Chủ buổi thử cập nhật thống kê. Mỗi tài khoản chỉ tính một lần cho mỗi cột. **Nhận** là đã có bản riêng. **Tìm thấy** là lần đầu hộp được trả về trong Khám phá hoặc radar trong 2 km, hoặc khi mở thành công. **Hoàn tất** là đã mở chặng cuối. Đây là tín hiệu từ máy chủ. Muốn biết người dùng có tự làm được hay không cần ghi riêng số lượt phải giúp.
4. Ghi số liệu trước khi kết thúc buổi và trước khi có người xóa tài khoản. Thu hồi QR để ngăn người mới nhận. Các hộp đã nhận còn dùng được. Nếu có báo cáo hợp lệ, thao tác gỡ của người vận hành sẽ ẩn toàn bộ hành trình và ngừng cấp bản sao.

| Buổi | Người tham gia | Nhận | Tìm thấy | Hoàn tất | Tự làm trọn luồng | Bước cần hỗ trợ |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Quán hoặc CLB thực tế | — | — | — | — | — | Chưa tổ chức |

## Nghiệm thu trên iPhone

Trên Mac có Simulator, chạy `npx eas-cli@latest build:run --platform ios --id e97182b7-b382-4100-a54e-15edcbde65ad` với lab hoạt động. Nếu cần tạo lại, dùng `npx eas-cli@latest build --platform ios --profile review-ios-simulator`.

Để nghiệm thu trên iPhone cần bản ký cho thiết bị, máy đã đăng ký và dịch vụ beta HTTPS. Ghi model, phiên bản iOS, ID bản build, mạng, bước tái hiện và kết quả. Không đưa mã mời, địa chỉ media hoặc lời nhắn vào biên bản.

- [ ] Đăng nhập, khôi phục lời mời từ link, thoát hẳn rồi mở lại và đổi tài khoản.
- [ ] Chôn hộp kèm ảnh và audio, thử từ chối và cấp lại quyền. Quét QR bằng camera thật.
- [ ] Thử trước giờ, ngoài vùng, GPS yếu, vào đúng vùng rồi mở và xem lại trong Hộ chiếu.
- [ ] Thử hai người ở hai điểm, phát lại cả hai lời nhắn sau một phút. Kiểm tra nhận thông báo kỷ niệm và hủy khi đăng xuất.
- [ ] Kiểm tra chữ lớn, VoiceOver, tương phản và thao tác khi bàn phím đang mở.
