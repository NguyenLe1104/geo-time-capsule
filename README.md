# Geo-fenced Time Capsule

Ứng dụng React Native cho phép chôn lời nhắn, ảnh và audio, sau đó mở bằng hai điều kiện vị trí và thời gian. Backend Go chạy cùng Keycloak, PostgreSQL/PostGIS, Redis GEO, Asynq, Kafka, MinIO, Prometheus và Grafana.

Nếu tiếp tục dự án từ một bản clone mới, đọc [kế hoạch tổng thể](PROJECT_PLAN.md) để nắm mục tiêu và kiến trúc, rồi xem [trạng thái bàn giao](PROJECT_STATUS.md) để chọn bước tiếp theo.

## Chạy backend trên máy phát triển

Yêu cầu Docker Compose và Node.js 24. Go 1.26 dùng khi chạy test ngoài container.

```powershell
Copy-Item .env.example .env
docker compose up -d --build --wait --wait-timeout 240
docker compose run --rm seed
node scripts/smoke.mjs
```

Lần đầu Compose dựng MinIO từ bản phát hành nguồn ghim phiên bản. Các tài khoản lab là `alice`, `bob`, `charlie` và dùng mật khẩu `capsule-demo`. Hộp riêng tư seed thuộc về Bob. Đặt `DEMO_LAT`, `DEMO_LNG` theo nơi thử nghiệm trước khi seed. Công cụ seed tạo ID cố định để giữ nguyên dữ liệu khi chạy lại với cùng tọa độ.

| Dịch vụ | Địa chỉ mặc định |
|---|---|
| Go API | `http://localhost:18080/readyz` |
| Keycloak | `http://localhost:18081/realms/capsules` |
| S3 | `http://localhost:19000` |
| Grafana | `http://localhost:13000` với `admin` / `grafana-local` |

## Chạy trên Android

1. Đặt `CAPSULE_HOST` bằng IPv4 LAN của máy Windows và `CAPSULE_BIND=0.0.0.0` trong `.env`. Thay `localhost` bằng cùng IP ở `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_OIDC_ISSUER`. Đặt máy và điện thoại trên cùng Wi-Fi riêng và cho phép thiết bị vào các cổng 18080, 18081 và 19000. Chạy lại `docker compose up -d` sau khi đổi địa chỉ.
2. Chạy `npm.cmd ci` và đăng nhập bằng `npx.cmd --yes eas-cli@latest login`. Repo đã liên kết với `@nguyenle114s-team/geo-timecapsule`. Xác nhận bằng `npx.cmd --yes eas-cli@latest project:info`. Với APK chạy qua Wi-Fi, đặt `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_OIDC_ISSUER` trong môi trường `preview` trên Expo Dashboard theo địa chỉ ở bước 1. `EXPO_PUBLIC_OIDC_CLIENT_ID` mặc định là `capsule-mobile`. Thêm `GOOGLE_MAPS_API_KEY` nếu thử bản đồ.
3. Chạy `npx.cmd --yes eas-cli@latest build --platform android --profile preview-lan`. Cài APK lên thiết bị. Dùng Google Maps key giới hạn cho `com.geotimecapsule.app` và SHA-1 của keystore đã ký APK. Khi chưa có Maps key, danh sách và radar vẫn hoạt động.
4. Với development client, build profile `development`, cài app rồi chạy `npx.cmd expo start --dev-client`. Dùng lệnh `npx` trên macOS/Linux. Trên iOS, cấu hình signing và thiết bị đã đăng ký, dùng profile `development`, Apple Maps và backend HTTPS mà thiết bị truy cập được. Đặt issuer HTTPS tương ứng trong Keycloak và Go trước khi build.

Expo dùng Continuous Native Generation. Cấu hình backend được nhúng lúc bundle nên cần build lại APK standalone khi đổi địa chỉ LAN. HTTP, Keycloak chế độ dev và thông tin đăng nhập mặc định chỉ dành cho lab.

### Thử APK qua ADB với backend localhost

Giữ `.env` theo mặc định và dùng APK được build từ `preview-lan` với API và issuer `localhost`. Bật USB debugging trên Android rồi cắm cáp. Thay `ANDROID_SERIAL` bằng mã thiết bị từ `adb devices -l` và `preview-lan.apk` bằng đường dẫn APK tải về.

```powershell
adb devices -l
adb -s ANDROID_SERIAL reverse tcp:18080 tcp:18080
adb -s ANDROID_SERIAL reverse tcp:18081 tcp:18081
adb -s ANDROID_SERIAL reverse tcp:19000 tcp:19000
adb -s ANDROID_SERIAL install -r .\preview-lan.apk
```

Giữ kết nối ADB khi thử. Chạy lại ba lệnh `reverse` sau khi kết nối lại thiết bị.

## Demo và kiểm tra

- Alice đăng nhập, tạo hộp công khai có ghim và một hộp riêng tư radar cho Bob. Đăng nhập Bob để tra radar và đăng nhập Charlie để kiểm tra quyền.
- Dùng bán kính 100 m và chọn giờ mở cách hiện tại vài phút. Thử mở trước giờ, sau đó thử từ ngoài vùng và ở gần tâm với GPS tốt. Kiểm tra ảnh, audio và danh sách Hộ chiếu sau khi worker đồng bộ.
- Bật báo hộp gần đây khi còn ngoài vùng, cấp quyền vị trí nền và thông báo, rồi để app ở nền và đi vào vùng đã đăng ký. Nghiệm thu thêm trường hợp từ chối quyền và mở lại app sau force-stop.
- `node scripts/smoke.mjs` kiểm tra backend bằng Authorization Code + PKCE thật, từ tạo hộp đến version media, xác thực người nhận và Hộ chiếu. `go test ./...` trong `backend` kiểm tra khóa kép. Chạy `npx.cmd tsc --noEmit` và `npx.cmd expo lint` cho mobile.

## Dữ liệu và đường đi của sự kiện

```mermaid
erDiagram
  USERS ||--o{ CAPSULES : creates
  USERS |o--o{ CAPSULES : receives
  CAPSULES ||--o{ MEDIA : contains
  CAPSULES ||--o{ UNLOCKS : grants
  USERS ||--o{ UNLOCKS : holds
  UNLOCKS ||--o| PASSPORT : projects
  CAPSULES ||--o{ OUTBOX : publishes
```

Go API ghi trạng thái nghiệp vụ và outbox trong cùng transaction. Worker chuyển sự kiện `capsule.published`, `capsule.time_reached`, `capsule.unlocked` sang Kafka. Consumer độc lập cập nhật Redis GEO, lên lịch Asynq hoặc xây dựng Hộ chiếu. Các cập nhật dựa vào ID và khóa duy nhất để chịu được phát lại. PostGIS quyết định khoảng cách và quyền đọc. API dựa vào thời gian PostgreSQL để mở hộp. Đặc tả API nằm ở [OpenAPI](backend/openapi.yaml).

## Runbook và ôn phỏng vấn

| Tình huống | Kiểm tra và phục hồi |
|---|---|
| Redis GEO dừng | Chạy `docker compose stop redis-geo` và thử discovery. API dùng PostGIS. Chạy `docker compose start redis-geo` và chờ worker dựng lại chỉ mục trong khoảng 30 giây. |
| Kafka dừng | Dùng Grafana xem tuổi outbox khi chôn hoặc mở hộp. Khởi động Kafka để relay phát lại và kiểm tra Hộ chiếu. |
| Worker dừng qua giờ hẹn | Thử mở sau giờ hẹn. Bật lại worker và kiểm tra `capsule_schedule_delay_seconds` cùng sự kiện báo đến hạn. |
| Upload lỗi | Kiểm tra URL ký dùng host của thiết bị và cho phép cổng 19000. Tải lại tệp rồi thử chôn lại. |
| Đo discovery | Đặt `DEMO_COUNT=100` trước khi seed, chạy `node scripts/discovery-load.mjs`. Chạy lại khi Redis GEO dừng, đối chiếu p95 và số lỗi. |

`node scripts/recovery.mjs` tự diễn tập dừng và khởi động lại worker, Redis GEO và Kafka trên stack Compose cục bộ.

Lần đo ngày 01/12/2026 dùng Docker với 12 vCPU và khoảng 9,7 GiB RAM được cấp. Với 100 hộp seed, 20 client đồng thời và 400 yêu cầu mỗi lượt, p95 là **53 ms** qua Redis GEO và **243 ms** khi dùng PostGIS dự phòng. Cả hai lượt đều có 0 lỗi.

Mỗi tuần có một bài demo và một câu hỏi để luyện trình bày.

1. **Nền tảng** · Vẽ ranh giới HTTP, use case và repository. Giải thích healthcheck và migration.
2. **OIDC** · Tái hiện đăng nhập PKCE. Giải thích issuer, audience, expiry và JWKS.
3. **PostGIS** · Dùng `EXPLAIN ANALYZE` cho truy vấn lân cận. Giải thích điều gì xảy ra khi hai yêu cầu mở cùng lúc.
4. **S3** · Ghi đè một object sau khi chôn rồi đọc lại. Giải thích giao dịch giữa PostgreSQL và object store.
5. **Redis GEO** · Đo cache nóng và đường dự phòng. Nêu mức chậm cập nhật có thể chấp nhận.
6. **Asynq và Kafka** · Dừng Kafka hoặc worker. Giải thích dual write, redelivery và idempotency.
7. **Chạy nền và observability** · Thử màn hình tắt rồi mô tả tại sao app đã force-stop cần người dùng mở lại. Chọn metric để khoanh vùng lỗi.
8. **System design** · Demo 5 phút, sau đó trình bày cách hệ thống chịu tải gấp 10 và các điều kiện khôi phục dữ liệu.

Trước khi triển khai công khai, dựng HTTPS, đổi MinIO lab sang S3 được bảo trì, tạo credential riêng cho dịch vụ, thử khôi phục backup và bổ sung xóa dữ liệu cùng báo cáo nội dung. Polaroid, chuỗi nhiệm vụ và thử nghiệm tín hiệu chống giả GPS là các mốc sản phẩm tiếp theo.
