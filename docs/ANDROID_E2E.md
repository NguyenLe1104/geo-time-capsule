# Kiểm thử Android từ đầu đến cuối

Chạy từ thư mục gốc trên máy ảo dành riêng cho QA. Bộ thử tạo dữ liệu cho Alice, Bob và Charlie trong lab, cấp quyền vị trí, thay đổi vị trí giả lập và đăng xuất. Không dùng APK beta/production hoặc thiết bị chứa tài khoản cá nhân. Không chạy hai lượt trên cùng một máy ảo.

## Chuẩn bị

1. Dùng Node 24, Java 21, Maestro CLI, Android platform-tools và Docker Compose. Đưa `adb` và `maestro` vào PATH. Cài phụ thuộc dự án như trong [README](../README.md). Hai thư viện đọc ảnh PNG và giải mã QR chỉ nằm trong thư mục kiểm thử.
2. Mở Chrome trên máy ảo một lần và hoàn tất màn hình chào. Bật dịch vụ vị trí và chế độ chính xác cao trên máy ảo. Nếu Google Play Services yêu cầu thiết lập, hoàn tất trước lượt chạy. Bắt đầu ở trạng thái đã đăng xuất khỏi ứng dụng và Keycloak.
3. Dùng APK `review-lab` build từ cùng mã nguồn với lab. Nếu cần build mới, chạy `npx.cmd eas-cli@latest build --profile review-lab --platform android`. Kiểm tra commit trên EAS và lưu SHA-256 của APK. Chọn đúng serial từ `adb devices -l`. Cấu hình bên dưới minh họa LDPlayer thứ hai, chỉ số 1. Với Android Emulator chuẩn, bỏ hai biến `GEO_LD_*` để dùng `adb emu geo fix`.

```powershell
npm.cmd ci --prefix scripts/android-e2e --ignore-scripts
docker compose up -d --build
node scripts/smoke.mjs
adb devices -l
$env:ANDROID_SERIAL = 'emulator-5556'
$env:GEO_LD_CONSOLE = 'C:\LDPlayer\LDPlayer9\ldconsole.exe'
$env:GEO_LD_INDEX = '1'
$env:GEO_QA_DEVICE = 'disposable'
$env:GEO_QA_SHA256 = (Get-FileHash .\review-lab.apk -Algorithm SHA256).Hash
adb -s $env:ANDROID_SERIAL install -r .\review-lab.apk
foreach ($p in 18080,18081,19000) { adb -s $env:ANDROID_SERIAL reverse "tcp:$p" "tcp:$p" }
npm.cmd run test:android
```

## Đọc kết quả

- Mỗi lượt ghi `.artifacts/android-e2e/<id>/report.json` cùng JUnit của Maestro và ảnh cục bộ. Mã thoát khác 0 là lỗi. Bước chưa chạy không được tính đạt. Ảnh và log công cụ có thể chứa dữ liệu lab, kể cả mã QR. Không tải thư mục này lên PR. Xóa sau khi đối chiếu.
- Tên hộp và nội dung mẫu thay đổi mỗi lượt. Maestro kiểm tra khôi phục phiên, chôn hộp riêng và hiển thị QR. ADB điều khiển trình duyệt và ứng dụng. Bộ thử giải mã trực tiếp từ ảnh màn hình trong bộ nhớ, rồi nhập mã vào app. Ca này chưa kiểm tra camera.
- API xác nhận quyền đọc, trạng thái Hộp đến và cô lập tài khoản. Lời mời riêng dùng một hộp đã đến giờ, do Alice tạo và xác nhận qua API. Bob nhận mã, thử mở ở xa, mở gần và đọc lại từ Hộ chiếu trên APK. Máy chủ tạo hộp nhóm và chuỗi hai chặng. Bob mở từng hộp trên APK. Các ca chuỗi ba chặng, nhận QR đồng thời và audio của cuộc hẹn chạy thêm ở tầng API.
- Khi một bước lỗi, xem tên bước và ảnh cục bộ. Nếu có phiên đang mở, quay về trang chính và đăng xuất tài khoản lab trước khi chạy lại. Không tự xóa dữ liệu app. Sau khi khởi động lại máy ảo cần thiết lập lại ba đường chuyển tiếp ADB.

## Geofence

Chạy `node --test scripts/android-geofence.test.mjs` để kiểm tra callback cùng các quyền, giới hạn vùng và chống báo trùng với hệ điều hành giả lập bằng mock.

Để kiểm tra việc nhận thông báo, dùng một hộp ghim chưa mở, chỉ có một hộp gần đó. Đứng ngoài vùng nhưng trong 2 km, bật báo gần hộp và tìm quanh đây. Đưa app xuống nền, đi vào vùng, kiểm tra thông báo trên máy rồi rời và quay lại. Ghi thời gian, quyền vị trí nền, tiết kiệm pin và model. Xác minh không báo lần hai trong 24 giờ, không báo sau khi tắt. Giữ ca này mở nếu chưa nhận được sự kiện hệ điều hành trên máy thật.
