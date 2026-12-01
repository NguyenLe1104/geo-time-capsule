# Geo-fenced Time Capsule — bàn giao để làm tiếp

Cập nhật ngày **01/12/2026**. Mốc hiện tại là **nghiệm thu Android thật ở tuần 8**. MVP đã có mã nguồn, backend đã chạy qua các bài kiểm tra tích hợp, app đã xuất bundle Expo. Việc cần làm tiếp là cài APK và thử GPS, media, thông báo nền trên điện thoại.

[PROJECT_PLAN.md](PROJECT_PLAN.md) lưu mục tiêu, kiến trúc, lộ trình đầy đủ và câu nhắc để bắt đầu phiên AI mới trên máy khác.

## Tiến độ theo kế hoạch

| Mốc | Trạng thái | Bằng chứng |
|---|---|---|
| Tuần 1–3 · Nền tảng, xác thực, khóa kép | Đã triển khai và kiểm thử backend | Compose chạy với Keycloak và PostGIS. Smoke test xác nhận đăng nhập PKCE, quyền người nhận, vị trí, giờ máy chủ và các yêu cầu mở đồng thời. |
| Tuần 4–6 · Media, discovery, lịch và Hộ chiếu | Đã triển khai và kiểm thử tích hợp | MinIO trả đúng phiên bản media và từ chối URL đã hết hạn. Worker, Kafka và Redis GEO phục hồi sau khi dừng. Hộ chiếu cập nhật từ sự kiện mở hộp. |
| Tuần 7 · Chạy nền và quan sát | Đã có mã và xác nhận dashboard | Prometheus thu metric của API và worker. Geofencing đã có trong app, chờ thử thực địa với màn hình tắt. |
| Tuần 8 · Nghiệm thu | Đã qua kiểm tra trên máy phát triển, chờ Android thật | Go tests, ESLint, TypeScript strict và Expo export đã qua. EAS CLI chưa đăng nhập. APK và video demo thiết bị còn chờ. |

Lần đo discovery trên máy lab dùng 100 hộp seed và 20 client đồng thời. Mỗi lượt có 400 yêu cầu và 0 lỗi. p95 đạt **53 ms** qua Redis GEO và **243 ms** qua PostGIS dự phòng. Các bước tái hiện ở [README](README.md). Hợp đồng REST ở [OpenAPI](backend/openapi.yaml).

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

1. Đăng nhập EAS bằng `npx.cmd --yes eas-cli@latest login`. Liên kết project và đặt các biến cho môi trường `preview` theo mục **Chạy trên Android** trong [README](README.md). Giá trị public của API và issuer phải trùng cấu hình LAN ở trên.
2. Build APK bằng `npx.cmd --yes eas-cli@latest build --platform android --profile preview-lan`. Cài APK lên điện thoại. Google Maps cần key gắn với package `com.geotimecapsule.app` và SHA-1 của khóa ký APK. Có thể thử danh sách, radar và khóa kép trước khi có key.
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
