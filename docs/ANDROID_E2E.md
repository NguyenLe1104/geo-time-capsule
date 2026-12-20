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

## Kiểm tra lại UX buổi 61

- Chạy `node --test scripts/ux-mobile.test.mjs scripts/mobile-isolation.test.mjs` để kiểm tra khi lưu nháp lỗi, đổi người nhận, phát audio, đổi tài khoản và tải lại hồ sơ.
- Luồng mặc định khôi phục phiên Alice, chọn người nhận trước khi nhập nội dung, qua bốn bước rồi xác nhận hộp riêng. Với Bob, kiểm tra hai đích sau khi nhận mã. Hộp đã chôn dẫn vào Hộp đến. Hộp cần người gửi xác nhận cho phép về trang chủ. Sau khi Alice chôn, Bob vào Hộp thư và chọn **Xem cách mở**.
- Trong lượt `--permissions`, từ chối vị trí ở Quanh đây rồi vào Hộp thư, quay lại Quanh đây và cấp quyền. Kiểm tra thêm ở tài khoản trống, trang đầu ưu tiên nhận mã và màn thông báo chỉ có một dòng trạng thái.
- Thử tạo mới, kiểm tra **Tiếp tục** chưa bật. Chọn Công khai, xem cảnh báo, dùng mẫu Sinh nhật, chọn vị trí và tới màn xác nhận. Chọn **Sửa người nhận**, đổi sang **Chỉ mình tôi**, đảm bảo nội dung còn nguyên và xác nhận đã chuyển sang riêng tư. Thoát rồi tạo hộp khác phải chọn lại đối tượng. Bỏ đúng nháp thử sau khi kiểm tra.

Để thử riêng hàng đợi, dùng tài khoản thử có Hộp đến trống. Khi đang xem lại hộp gửi cho chính mình, ngắt kết nối API của máy ảo, xác nhận rồi tạm dừng lần gửi. Khôi phục mạng, đóng hẳn ứng dụng và mở lại. Từ Trang chủ chọn **Xem lần gửi** rồi **Kiểm tra và gửi lại**. Kiểm tra Hộp đến qua API trước và sau, phải chuyển từ 0 sang 1 hộp có tiêu đề thử. Trường hợp mất phản hồi sau khi máy chủ đã nhận yêu cầu là một ca riêng trong bộ kiểm thử hàng đợi.

## Đọc kết quả

- Mỗi lượt ghi `.artifacts/android-e2e/<id>/report.json` cùng JUnit của Maestro và ảnh cục bộ. Mã thoát khác 0 là lỗi. Bước chưa chạy không được tính đạt. Ảnh và log công cụ có thể chứa dữ liệu lab, kể cả mã QR. Không tải thư mục này lên PR. Xóa sau khi đối chiếu.
- Tên hộp và nội dung mẫu thay đổi mỗi lượt. Maestro kiểm tra khôi phục phiên, chôn hộp riêng và hiển thị QR. ADB điều khiển trình duyệt và ứng dụng. Bộ thử giải mã trực tiếp từ ảnh màn hình trong bộ nhớ, rồi nhập mã vào app. Ca này chưa kiểm tra camera.
- API xác nhận quyền đọc, trạng thái Hộp đến và cô lập tài khoản. Lời mời riêng dùng một hộp đã đến giờ, do Alice tạo và xác nhận qua API. Bob nhận mã, thử mở ở xa, mở gần và đọc lại từ Hộ chiếu trên APK. Máy chủ tạo hộp nhóm và chuỗi hai chặng. Bob mở từng hộp trên APK. Các ca chuỗi ba chặng, nhận QR đồng thời và audio của cuộc hẹn chạy thêm ở tầng API.
- Khi một bước lỗi, xem tên bước và ảnh cục bộ. Nếu có phiên đang mở, quay về trang chính và đăng xuất tài khoản lab trước khi chạy lại. Không tự xóa dữ liệu app. Sau khi khởi động lại máy ảo cần thiết lập lại ba đường chuyển tiếp ADB.

## Từ chối và cấp lại quyền vị trí

Trên máy ảo Android 9 riêng đã đăng xuất, chạy `npm.cmd run test:android -- --permissions`. Lệnh thu hồi hai quyền vị trí của APK lab, dùng tài khoản Bob để chọn từ chối trên hộp thoại hệ thống, kiểm tra hướng dẫn rồi thử lại và cấp quyền. Khi thành công, ứng dụng đã có quyền vị trí. Các lệnh trên đều yêu cầu SHA-256 và kiểm tra cả hai đầu chuyển tiếp cổng ADB.

## Geofence

Trên máy ảo Android 9 có Google Play Services và Chrome, chạy riêng sau khi đăng xuất. Bật chế độ chính xác cao trước khi chạy. Các phiên bản Android có màn hình cấp quyền nền riêng cần được nghiệm thu thủ công.

```powershell
npm.cmd run test:android -- --geofence
```

Bộ thử tạo một hộp ghim tại khu vực riêng, xác nhận máy chủ chỉ trả một ghim trong 2 km rồi bật thông báo. Khi app ở nền, vị trí được chuyển từ khoảng 665 m ra xa hơn 1 km. Bài thử kiểm tra khoảng cách cập nhật sau khi mở lại. Sau khi đưa ứng dụng xuống nền và trở lại, bộ thử đếm các sự kiện Android trong 10 giây. Trên Android 9 phải có một hoặc hai lượt khôi phục màn hình chính và không có lượt thoát màn hình cấp quyền. Thiếu nhật ký cũng làm bài kiểm tra thất bại.

Lần xuống nền tiếp theo, bộ thử đưa vị trí vào vùng và đợi khoảng ba phút để kênh `nearby-capsules` có thêm đúng một thông báo trong lúc app vẫn ở nền. Không nhận được trong thời gian này thì ghi lỗi và kiểm tra lại thiết bị. Nếu kịch bản dừng giữa chừng, hãy mở lại app, tắt báo gần hộp và đăng xuất tài khoản lab trước lượt sau.

Chạy `node --test scripts/android-geofence.test.mjs` để kiểm tra callback cùng các quyền, giới hạn vùng và chống báo trùng với hệ điều hành giả lập bằng mock.

Để kiểm tra việc nhận thông báo, dùng một hộp ghim chưa mở, chỉ có một hộp gần đó. Đứng ngoài vùng nhưng trong 2 km, bật báo gần hộp và tìm quanh đây. Đưa app xuống nền, đi vào vùng, kiểm tra thông báo trên máy rồi rời và quay lại. Ghi thời gian, quyền vị trí nền, tiết kiệm pin và model. Xác minh không báo lần hai trong 24 giờ, không báo sau khi tắt. Giữ ca này mở nếu chưa nhận được sự kiện hệ điều hành trên máy thật.

### Đối chứng khi LDPlayer ngừng phát mẫu GPS

Trên máy ảo, so sánh `adb shell cat /proc/uptime` với thời điểm cập nhật cuối của GPS trong `adb shell dumpsys location`. Không chép tọa độ vào báo cáo. Nếu đồng hồ GPS đứng yên khi app ở nền, hãy giữ nguyên kết quả lỗi và chạy thêm một lượt có nguồn GPS hoạt động.

[Sampler](../scripts/android-e2e/sampler/Sampler.java) là ứng dụng thử riêng cho máy ảo Android 9. Nó yêu cầu cập nhật GPS khi ở trước màn hình, đếm số mẫu và ngừng nghe khi rời màn hình. Nó không có quyền mạng, không lưu tọa độ và không gửi sự kiện geofence cho Geo. Chỉ dùng trên máy ảo QA. Bản Geo vẫn do EAS ký. Các lệnh dưới đây dùng Android SDK với `aapt2`, `d8`, `apksigner` và Java trên PATH. Điều chỉnh phiên bản thư mục platform cho khớp SDK đã có.

```powershell
$src = (Resolve-Path scripts/android-e2e/sampler).Path
$jar = Join-Path $env:ANDROID_HOME 'platforms/android-35/android.jar'
$work = New-Item -ItemType Directory (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Push-Location $work
try {
  aapt2 link --manifest "$src/AndroidManifest.xml" -I $jar -o unsigned.apk
  javac --release 8 -classpath $jar -d . "$src/Sampler.java"
  d8 --min-api 21 --lib $jar --output . lab/geoqa/sampling/Sampler.class
  jar uf unsigned.apk classes.dex
  keytool -genkeypair -alias lab -keyalg RSA -keystore lab.jks -validity 2 -dname 'CN=Emulator QA'
  apksigner sign --ks lab.jks --out sampler.apk unsigned.apk
  adb -s $env:ANDROID_SERIAL install -g sampler.apk
} finally {
  Pop-Location
}
npm.cmd run test:android -- --geofence --sample-gps
adb -s $env:ANDROID_SERIAL uninstall lab.geoqa.sampling
```

Dùng khóa thử tạm cho Sampler. Chỉ kết luận đã nhận thông báo **khi một ứng dụng khác đang dùng GPS** nếu báo cáo có số mẫu dương và bước `background-entry` đạt. Lượt này không chứng minh hệ điều hành tự đánh thức app khi điện thoại nằm yên trong túi.
