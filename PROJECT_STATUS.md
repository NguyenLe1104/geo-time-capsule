# Geo-fenced Time Capsule — bàn giao để làm tiếp

Cập nhật ngày **12/12/2026**. Mốc hiện tại là **nghiệm thu Android thật**. Buổi 05 Hộp đến đã qua trên APK. Việc còn lại trong tuần 1 là cài APK và thử GPS, media, thông báo nền trên điện thoại ở buổi 02.

[PROJECT_PLAN.md](PROJECT_PLAN.md) lưu mục tiêu, kiến trúc, lộ trình đầy đủ và câu nhắc để bắt đầu phiên AI mới trên máy khác.

## Tiến độ theo kế hoạch

| Mốc | Trạng thái | Bằng chứng |
|---|---|---|
| Tuần 1–3 · Nền tảng, xác thực, khóa kép | Đã triển khai và kiểm thử backend | Compose chạy với Keycloak và PostGIS. Smoke test xác nhận đăng nhập PKCE, quyền người nhận, vị trí, giờ máy chủ và các yêu cầu mở đồng thời. |
| Tuần 4–6 · Media, discovery, lịch và Hộ chiếu | Đã triển khai và kiểm thử tích hợp | MinIO trả đúng phiên bản media và từ chối URL đã hết hạn. Worker, Kafka và Redis GEO phục hồi sau khi dừng. Hộ chiếu cập nhật từ sự kiện mở hộp. |
| Tuần 7 · Chạy nền và quan sát | Đã có mã và xác nhận dashboard | Prometheus thu metric của API và worker. Geofencing đã có trong app, chờ thử thực địa với màn hình tắt. |
| Tuần 8 · Nghiệm thu | Đã cài APK trên LDPlayer, chờ Android thật | Go race test, lint, typecheck và Expo export đã qua. APK `preview-lan` đã chạy và qua ca đăng nhập, khôi phục phiên, đăng xuất và đổi tài khoản. |

Lần đo discovery trên máy lab dùng 100 hộp seed và 20 client đồng thời. Mỗi lượt có 400 yêu cầu và 0 lỗi. p95 đạt **53 ms** qua Redis GEO và **243 ms** qua PostGIS dự phòng. Các bước tái hiện ở [README](README.md). Hợp đồng REST ở [OpenAPI](backend/openapi.yaml).

## Kiểm tra lại lab và phiên đăng nhập

Ngày **11/12/2026**, thử trên nhánh `feature/inbox-v1` với backend được dựng từ code trong workspace.

- **Lab đạt** · `docker compose build api`, `docker compose up -d --wait --wait-timeout 120 api worker` và `node scripts/smoke.mjs` đều qua. Alice chôn hộp, Bob mở đúng giờ và vị trí, Charlie chỉ thấy hộp gửi cho Charlie. Smoke cũng kiểm tra media, mở đồng thời và Hộ chiếu. Expo lint và typecheck đều qua.
- **Luồng tài khoản** · [AuthGate](src/presentation/auth.tsx) mở Keycloak qua trình duyệt và đổi mã PKCE lấy token. [Module phiên](src/data/session.ts) giữ access token trong bộ nhớ, lưu refresh token vào SecureStore và dùng refresh token khi mở lại app. [API client](src/data/api.ts) gửi token tới `/me`. [HTTP auth](backend/internal/transport/auth.go) xác minh token và ánh xạ `(issuer, subject)` sang tài khoản ứng dụng.
- **Kết quả phiên** · Trên Keycloak thật, Bob đăng nhập và làm mới phiên với cùng ID. Sau đăng xuất, refresh token của phiên bị từ chối bằng `invalid_grant`. Đăng nhập Charlie trong cùng phiên trình duyệt trả tài khoản Charlie. Access token của Bob hết hạn tự nhiên sau khoảng 5 phút và `/v1/me` trả `401`. Chạy mã phiên với SecureStore giả lập xác nhận khôi phục phiên, làm mới access token, dọn refresh token khi gặp `invalid_grant` và đổi tài khoản.
- **APK** · Đã liên kết `@nguyenle114s-team/geo-timecapsule`, bổ sung `expo-asset` cho `expo-audio` và đồng bộ dependency trong SDK 58. Expo Doctor đạt 20/20. Lint, typecheck và Android export đều qua. [Build EAS `preview-lan`](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efbdfc91-3e39-4a90-a85f-c80c1c596ce8) đã ký và hoàn tất. File trên máy là `.expo/preview-lan.apk`, phiên bản `1.0.0` (`versionCode 1`), SHA-256 `51525b6751c24471687b5fdc1ed0d448e02eb2b9d2580e2f807ff1f406d0fe16`.
- **Phiên trên APK** · Cài APK thành công trên LDPlayer Android 9 và nối API, Keycloak, MinIO bằng `adb reverse`. Đăng nhập Alice qua Keycloak, force-stop rồi mở lại vẫn hiện `@alice`. Đăng xuất rồi force-stop và mở lại về màn đăng nhập. Đăng nhập tiếp Bob và Charlie trên cùng bản cài đặt, `/v1/me` hiện đúng tài khoản ở mỗi lượt.
- **Tính năng trên APK** · Bob thấy hộp riêng trong Hộp đến, đọc lại lời nhắn của hộp đã mở và thấy các mục tương ứng trong Hộ chiếu. Sau khi đổi sang Charlie, Hộp đến hiển thị danh sách riêng của Charlie. Đã thử cấp quyền mic, ghi và dừng một đoạn trên máy ảo. Đã bật được báo hộp gần đây và tùy chọn trở về tắt sau khi đăng xuất.
- **Giới hạn thử trên LDPlayer** · Sau khi cấp quyền vị trí, Android trả `Location request failed due to unsatisfied device settings`. Trình xử lý chụp ảnh của hệ thống cũng vắng mặt. Hai việc này chặn thử chôn hộp, mở bằng GPS, chụp ảnh và nhận thông báo khi đi vào vùng trên máy ảo. Cần Android thật để nghiệm thu đầy đủ các luồng đó và kiểm tra chất lượng ghi, tải lên, phát lại audio.

## Nghiệm thu màn Hộp đến

Ngày **12/12/2026**, thử bản APK `preview-lan` 1.0.0 (`versionCode 1`) trên LDPlayer Android 9 với backend Docker Compose. Dùng hai tài khoản lab và tạo độ trễ cùng phản hồi `503` qua một proxy localhost chỉ nối với máy ảo.

| Ca kiểm tra | Kết quả trên APK |
|---|---|
| Đang tải | Trì hoãn phản hồi thật của `GET /v1/inbox`. Màn hình hiện vòng tải và tạm khóa nút cập nhật. Khi phản hồi tới, danh sách Bob hiện tiêu đề, giờ mở và trạng thái. |
| Danh sách rỗng | Đăng nhập Alice sau Bob. API trả `200` với `[]`. Màn hình hiện “Bạn chưa nhận được hộp nào.” |
| HTTP `503` | Lần tải đầu và lần tự thử lại đều nhận `503`. App hiện thông báo máy chủ gặp lỗi và nút “Thử lại”. |
| Thử lại | Bấm “Thử lại” sau khi proxy chuyển về API thật. App tải được danh sách Bob và ẩn thông báo lỗi. |
| Mất kết nối | Ngắt đường ADB tới API. App hiện thông báo kết nối gốc của Android và nút “Thử lại”. Nối lại cổng `18080`, bấm nút và app trở về danh sách rỗng của Alice. |
| Mở đúng hộp | Bob bấm “Xem hộp”, vào màn “Mở hộp” và đọc lại lời nhắn của hộp đã mở. Yêu cầu nội dung trả `200` với đúng `capsule_id` đã chọn trong danh sách. |

Typecheck, Expo lint và smoke test Compose đều qua. Sau thử nghiệm đã khôi phục đường ADB trực tiếp tới lab.

## Lưu vào Git trước khi đổi máy

Tại thời điểm bàn giao, mã MVP đang nằm trong cây làm việc của nhánh `master` và repository chưa có remote. Trong diff, `app.json` bị xóa vì cấu hình đã chuyển sang `app.config.ts`. Kiểm tra danh sách file trước khi stage. `.env`, `.env.local` và bundle trong `.expo` thuộc máy phát triển và đã được Git bỏ qua.

```powershell
git status --short
git add -A
git diff --cached --check
git diff --cached --stat
git commit -m "Implement Geo Time Capsule MVP and document Android acceptance"
```

Để clone ở nhà, tạo repository Git trống rồi thay giá trị mẫu bằng URL thật.

```powershell
git remote add origin 'URL_REPOSITORY'
git push -u origin HEAD
```

Nếu chuyển máy bằng file, sau khi commit chạy `git bundle create ../geo-time-capsule.bundle --all`. Chép file bundle sang máy ở nhà rồi chạy `git clone .\geo-time-capsule.bundle geo-time-capsule` từ thư mục chứa file.

## Khởi động lại ở nhà

1. Mở repo với Docker Compose, Node.js 24 và Go 1.26 nếu muốn chạy Go tests ngoài container. Tạo `.env` từ `.env.example`. Chọn **IP LAN của máy chạy Docker trước khi seed hoặc đăng nhập**. Điện thoại và máy tính dùng cùng Wi-Fi riêng.
2. Đặt `CAPSULE_HOST` bằng IP LAN, `CAPSULE_BIND=0.0.0.0` và thay `localhost` bằng IP đó trong `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_OIDC_ISSUER`. Đặt `DEMO_LAT` và `DEMO_LNG` gần nơi thử trước khi seed. Điện thoại cần truy cập cổng 18080, 18081 và 19000.
3. Dựng backend, seed và chạy smoke. Đoạn lệnh dưới đây dùng IP mẫu. Thay bằng cùng IP đã điền trong `.env`.

```powershell
npm.cmd ci
docker compose up -d --build --wait --wait-timeout 240
docker compose run --rm seed

$capsuleLanHost = '192.168.1.42'
$env:CAPSULE_SMOKE_API = "http://${capsuleLanHost}:18080"
$env:CAPSULE_SMOKE_ISSUER = "http://${capsuleLanHost}:18081/realms/capsules"
node scripts/smoke.mjs
```

**Nếu máy ở nhà đã có volume từng chạy với `localhost` hoặc IP khác**, ưu tiên dùng một Compose project riêng cho lab Android. Đổi host làm đổi OIDC issuer. Tài khoản cũ vẫn gắn với issuer trước đó và tên người dùng duy nhất có thể dẫn tới lỗi `409`. Dừng project cũ bằng `docker compose down` để giải phóng cổng và giữ volume, sau đó đặt `$env:COMPOSE_PROJECT_NAME = 'geo-time-capsule-home'` trước khi dựng lại stack lab. Khi IP thay đổi, cập nhật đồng thời cấu hình Compose, EAS và APK preview.

## Việc kế tiếp trên Android thật

1. Dùng `.expo/preview-lan.apk` trên máy hoặc tải từ [bản build EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efbdfc91-3e39-4a90-a85f-c80c1c596ce8). APK này dùng backend `localhost` và cần [nối cổng qua ADB](README.md#thử-apk-qua-adb-với-backend-localhost). Để thử qua Wi-Fi, cấu hình địa chỉ LAN trong môi trường `preview` rồi build theo mục **Chạy trên Android** trong [README](README.md#chạy-trên-android).
2. Cài APK lên điện thoại. Google Maps cần key gắn với package `com.geotimecapsule.app` và SHA-1 của khóa ký APK. Có thể thử danh sách, radar và khóa kép trước khi có key.
3. Thực hiện checklist dưới đây. Ghi model máy, phiên bản Android, bản APK, kết quả và lỗi tái hiện được. Ưu tiên sửa lỗi tái hiện trên máy thật rồi chạy lại smoke và các kiểm tra liên quan.

- [ ] Đăng nhập Alice, Bob và Charlie, rồi thử đăng xuất và đổi tài khoản.
- [ ] Alice chôn một hộp công khai có ghim và một hộp radar riêng cho Bob. Kiểm tra chụp ảnh, ghi âm, upload và bản đồ.
- [ ] Bob thấy hộp riêng và dò được hướng. Charlie không thấy hộp riêng trong discovery.
- [ ] Mở trước giờ bị từ chối. Sau giờ hẹn, mở ngoài vùng bị từ chối. Đứng đủ gần với GPS chính xác thì mở thành công.
- [ ] Sau khi mở, xem ảnh, phát audio và kiểm tra hộp xuất hiện trong Hộ chiếu.
- [ ] Bật báo hộp gần đây khi đứng ngoài vùng thông báo và trong phạm vi discovery. Khóa màn hình rồi đi vào vùng đã đăng ký. Thử thêm trường hợp từ chối quyền nền và mở lại app sau khi bị force-stop.
- [ ] Quay video demo khoảng 5 phút sau khi các ca trên đạt.

Nếu app đăng nhập được nhưng upload lỗi, kiểm tra cổng `19000` và host trong URL MinIO đã ký. Nếu app không kết nối được ngay từ đầu, thử mở `http://<IP-LAN>:18080/readyz` và trang discovery OIDC của Keycloak từ trình duyệt điện thoại để kiểm tra kết nối LAN.

## Sau nghiệm thu

Chốt kết quả Android và dùng buổi demo để luyện phỏng vấn. Trình bày vì sao PostgreSQL giữ quyền mở và giờ hẹn, Redis GEO giúp discovery, rồi giải thích cách outbox và khóa duy nhất xử lý việc phát lại sự kiện. Các mốc sản phẩm sau đó gồm Polaroid, chuỗi nhiệm vụ và thử iOS thật. Khi chuẩn bị staging, ưu tiên HTTPS, S3 được bảo trì, khôi phục backup và luồng quản lý nội dung.
