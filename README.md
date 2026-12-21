# Geo-fenced Time Capsule

[Đăng nhập Android và iOS, Mailpit, HTTPS, Google và Apple](docs/AUTHENTICATION.md) · [Hướng dẫn lab và vận hành buổi 36–45](docs/RELEASE_RUNBOOK.md) · [Hồ sơ Android review](docs/STORE_REVIEW.md).

Với realm lab cũ, chạy `docker compose up -d --wait keycloak mailpit` rồi `node scripts/lab-access.mjs` để cập nhật giao diện, đăng nhập bằng email, xác minh và khôi phục tài khoản qua [Mailpit](http://127.0.0.1:18025).

Ứng dụng React Native cho phép chôn lời nhắn, ảnh và audio, sau đó mở bằng hai điều kiện vị trí và thời gian. Backend Go chạy cùng Keycloak, PostgreSQL/PostGIS, Redis GEO, Asynq, Kafka, MinIO, Prometheus và Grafana.

Nếu tiếp tục dự án từ một bản clone mới, đọc [kế hoạch tổng thể](PROJECT_PLAN.md) để nắm mục tiêu và kiến trúc, rồi xem [trạng thái bàn giao](PROJECT_STATUS.md) để chọn bước tiếp theo.

[Thử Sổ hành trình](docs/MEMORY_TRAILS.md) để tạo hộp nhóm, chuỗi 2–3 điểm và mã QR, nghe lại lời hẹn trong Hộ chiếu, bật nhắc kỷ niệm và xem cách nghiệm thu trên Android hoặc iOS.

[Thử buổi 52–59](docs/COMMUNITY.md) để kiểm tra gửi lại khi mất mạng, bạn bè, hồ sơ, thông báo, tìm hộp, phản hồi và kiểm duyệt.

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

## Tài khoản beta và lời mời

Trong Keycloak Admin Console, chọn realm `capsules`, vào **Users → Add user** và tạo một tài khoản riêng cho mỗi người thử. Giữ tự đăng ký tắt. Đặt mật khẩu tạm ở **Credentials** hoặc dùng luồng đặt mật khẩu qua email nếu đã cấu hình SMTP. Tài khoản ứng dụng được tạo khi người dùng đăng nhập vào app lần đầu. Mục **Hồ sơ và cài đặt** hiển thị tên dùng để nhận hộp. [Keycloak Server Administration Guide](https://www.keycloak.org/docs/latest/server_admin/#proc-creating-user_server_administration_guide)

1. Người gửi vào **Chôn hộp mới**, chọn **Riêng tư qua lời mời** và điền tên người nhận nếu đã biết. Chọn **Xem lại trước khi chôn** rồi **Tạo lời mời**.
2. Vào **Hộp đã gửi → Lời mời đang quản lý** và chọn **Chia sẻ lời mời**. Tin chia sẻ gồm link và mã. Khi người nhận chưa có APK, họ giữ mã, cài app, đăng nhập rồi dán mã vào **Nhận lời mời**.
3. Người nhận mở link hoặc dán mã, rồi bấm **Nhận lời mời**. Link đã mở trong app được lưu qua bước đăng nhập. Hạn nhận mặc định là 72 giờ.
4. Người gửi bấm **Cập nhật**, chọn **Xem lại trước khi chôn**, kiểm tra `@username` và chọn **Xác nhận chôn**. Sau bước này hộp xuất hiện trong **Hộp đến** của tài khoản đó. Khi hộp còn là bản nháp, người gửi có thể thu hồi lời mời, tạo mã mới hoặc bỏ bản nháp.

Để link bấm được từ ứng dụng nhắn tin trên các mạng khác nhau, dựng API và Keycloak sau HTTPS. Đặt `EXPO_PUBLIC_INVITE_BASE_URL` bằng origin HTTPS phục vụ `GET /invite` và `GET /invite.js`, rồi build APK với các địa chỉ public tương ứng. Trang đích dùng mã trong fragment URL để hiện nút mở app và cho sao chép mã. Bản lab mặc định chia sẻ link scheme của app kèm mã để dán tay.

## Bản nháp và hộp đã gửi

- **Bản nháp** lưu nội dung, cài đặt, ảnh đã chọn và audio đã ghi trên thiết bị theo tài khoản. Đóng app hoặc đăng xuất rồi quay lại cùng tài khoản để chỉnh sửa tiếp. Khi đổi máy, dùng **Hộp đã gửi** để xem hộp đã chôn và quản lý lời mời trên server.
- **Xem lại trước khi chôn** hiển thị người nhận, quyền riêng tư, giờ mở theo giờ trên máy, vị trí chôn, bán kính và chế độ ghim hoặc radar. Có thể dùng GPS hiện tại hoặc nhập tọa độ điểm chôn. Khi người nhận mở hộp, máy chủ vẫn kiểm tra vị trí của họ.
- Khi mạng mất giữa lúc gửi, mở **Bản nháp → Xem lần gửi → Kiểm tra và gửi lại**. App dùng ID đã lưu để kiểm tra trạng thái trên server trước khi thử lại. Bản nháp được dọn trên máy sau khi app xác nhận đã chôn hoặc đã tạo lời mời.
- **Bỏ bản nháp** xóa dữ liệu trên thiết bị. Nếu bản nháp đã được gửi lên server, bước này cần mạng để khóa ID và vô hiệu hóa lời mời. Các đối tượng media đã tải lên server cần được dọn theo chính sách lưu giữ dữ liệu.

## Mẫu hộp, gửi đáp lại và thẻ Polaroid

- Trong **Chôn hộp mới → Chọn mẫu theo dịp**, chọn **Sinh nhật**, **Hẹn ở quán cũ** hoặc **Gửi mình một năm sau**. Bạn có thể chỉnh tiêu đề, lời nhắn và giờ mở. Mẫu gửi mình tự chọn tài khoản hiện tại làm người nhận của hộp riêng.
- Trong hộp đã mở, chọn **Gửi hộp đáp lại** để tạo một bản nháp riêng tư với tên người gửi được điền sẵn. Xem lại người nhận, giờ mở và vị trí trước khi chôn.
- Trong hộp đã mở, chọn **Tạo thẻ Polaroid**. Dùng ảnh trong hộp, chọn ảnh từ thư viện hoặc ẩn ảnh. Bạn có thể ẩn ngày mở và tự điền tên địa điểm. Xem trước thẻ rồi lưu JPEG vào thư viện hoặc mở bảng chia sẻ của máy.

## Hẹn mở ở hai nơi

1. Hai người đăng nhập ít nhất một lần để có tài khoản trong app. Từ trang chính, chọn **Hẹn mở ở hai nơi → Tạo cuộc hẹn**, nhập tên tài khoản của người kia và chọn giờ bắt đầu, kết thúc theo giờ trên máy.
2. Người được mời vào **Hẹn mở ở hai nơi**, chọn **Xem cuộc hẹn → Chấp nhận lời hẹn**. Danh sách tải lại khi quay về và sau mỗi 15 giây khi đang xem. Bấm **Cập nhật danh sách** để kiểm tra ngay.
3. Mỗi người dùng vị trí hiện tại hoặc nhập tọa độ điểm riêng, chọn bán kính 20–500 m, viết lời nhắn và xác nhận niêm phong. Hai vùng phải tách biệt. Ví dụ, nếu mỗi người chọn 100 m, hai tâm cần cách nhau hơn 200 m. Kiểm tra kỹ trước khi xác nhận vì cả điểm, bán kính và lời nhắn sẽ cố định.
4. Khi cả hai đã niêm phong, mỗi người bấm **Xác nhận đã ghé** ở điểm của mình trong giờ hẹn. Hai người có thể ghé lệch giờ. Máy chủ kiểm tra thời gian và vị trí kèm sai số GPS. Đúng giờ kết thúc thì đã quá hạn.
5. Màn chi tiết tự cập nhật mỗi 10 giây khi đang xem cuộc hẹn còn hiệu lực. Có thể bấm **Cập nhật tiến độ** ngay sau khi người kia thao tác. Khi cả hai đã ghé, mỗi người đọc được lời nhắn của đối phương và có thể xem lại sau giờ kết thúc. Nếu thiếu một lượt ghé lúc hết hẹn, cả hai lời nhắn vẫn đóng.

[Sơ đồ trạng thái](PROJECT_PLAN.md#hẹn-mở-ở-hai-nơi) · [Kết quả kiểm thử](PROJECT_STATUS.md#tuần-67--hẹn-mở-ở-hai-nơi)

### Kiểm thử hồi quy màn hẹn

- **Hai vùng trùng nhau**. A niêm phong, B dùng vị trí gần như trùng với A. Xác nhận B nhận hướng dẫn chọn điểm khác, lời nhắn vẫn còn và trạng thái B chưa niêm phong. Chọn điểm tách biệt rồi thử lại.
- **Danh sách sau khi hết hẹn**. Tạo hẹn ngắn, cho một người ghé và giữ màn chi tiết của người còn lại tới khi hiện **Đã hết hẹn**. Quay về danh sách, đợi tải xong. Cùng cuộc hẹn phải hiện **Đã hết hẹn** ngay cả khi không bấm cập nhật.
- **Danh sách sau khi mở**. Giữ danh sách ở máy A sau khi A ghé. B ghé từ máy khác. Sau một chu kỳ tải lại và thời gian truyền mạng, A thấy **Đọc lời nhắn**. Mở hẹn, kiểm tra người gửi và đăng nhập lại để xem lần nữa.

## Demo và kiểm tra

- Alice đăng nhập, tạo hộp công khai có ghim và một hộp riêng tư radar cho Bob. Đăng nhập Bob để tra radar và đăng nhập Charlie để kiểm tra quyền.
- Dùng bán kính 100 m và chọn giờ mở cách hiện tại vài phút. Thử mở trước giờ, sau đó thử từ ngoài vùng và ở gần tâm với GPS tốt. Kiểm tra ảnh, audio và danh sách Hộ chiếu sau khi worker đồng bộ.
- Bật báo hộp gần đây khi còn ngoài vùng, cấp quyền vị trí nền và thông báo, rồi để app ở nền và đi vào vùng đã đăng ký. Nghiệm thu thêm trường hợp từ chối quyền và mở lại app sau force-stop.
- [Bộ kiểm thử Android buổi 50](docs/ANDROID_E2E.md) hướng dẫn cài APK `review-lab`, cấu hình máy ảo riêng và chạy `npm run test:android` bằng Maestro và ADB.
- `node scripts/smoke.mjs` kiểm tra backend bằng Authorization Code + PKCE thật, từ tạo hộp đến version media, xác thực người nhận và Hộ chiếu. `go test ./...` trong `backend` kiểm tra khóa kép. Chạy `npx.cmd tsc --noEmit` và `npx.cmd expo lint` cho mobile.

## Beta HTTPS

Môi trường beta dùng Compose project riêng và realm Keycloak chỉ cấp tài khoản theo lời mời. TLS kết thúc tại tunnel hoặc reverse proxy TLS, trỏ tới gateway `127.0.0.1:18480`. Gateway chuyển API và trang nhận lời mời, Keycloak dưới `/auth`, cùng các yêu cầu media đã ký. Quản trị Keycloak thực hiện qua `docker compose exec keycloak` trong project beta. [Keycloak reverse proxy](https://www.keycloak.org/server/reverseproxy) · [ngrok CLI](https://ngrok.com/docs/gateway/endpoints/agent-cli-quickstart)

1. Tạo `.env.beta.local` với `BETA_ORIGIN` là origin HTTPS công khai. Tạo giá trị ngẫu nhiên riêng cho `BETA_POSTGRES_PASSWORD`, `BETA_KEYCLOAK_DB_PASSWORD`, `BETA_KEYCLOAK_ADMIN_PASSWORD`, `BETA_S3_ACCESS_KEY` và `BETA_S3_SECRET_KEY`. Dùng mật khẩu chỉ gồm chữ và số cho database để phù hợp với URL kết nối.
2. Khởi động Compose và tunnel. Chạy `docker compose build api` trước khi cập nhật ứng dụng.

   ```powershell
   docker compose --env-file .env.beta.local -p geo-time-capsule-beta -f compose.yaml -f compose.beta.yaml up -d --wait api worker gateway
   ngrok http http://127.0.0.1:18480 --inspect=false
   ```

3. Kiểm tra `/readyz` và `/auth/realms/capsules/.well-known/openid-configuration` qua HTTPS. Tạo tài khoản riêng trong realm `capsules`. Nếu tunnel dùng ngrok miễn phí, trình duyệt có thể yêu cầu xác nhận truy cập ở lượt đầu. [Trang xác nhận ngrok](https://ngrok.com/docs/faq/browser-warning)
4. Đặt `GEO_BETA_ORIGIN` ở môi trường Expo `preview` và build `npx.cmd eas-cli@latest build --platform android --profile beta-https`. Nếu đổi hostname của beta, cập nhật cấu hình server và build lại APK tương ứng. [Biến môi trường Expo](https://docs.expo.dev/eas/environment-variables/usage/)

### Thông báo hộp mới và đến giờ

Trong **Hồ sơ và cài đặt**, bật từng loại và cấp quyền thông báo cho app. Hai loại phát theo sự kiện của hộp riêng và dùng thông báo chung trên màn hình khóa. Bấm thông báo mở đúng hộp theo tài khoản đang đăng nhập, rồi API xác nhận quyền và trạng thái.

Để gửi push Android, đăng ký package `com.geotimecapsule.app` trong Firebase. Cấu hình `GOOGLE_SERVICES_JSON` dạng file ở môi trường Expo `preview`, thêm FCM V1 credential cho dự án EAS, rồi build lại APK. Bật `EXPO_PUSH_ENABLED=true` trong môi trường worker sau khi cấu hình. Nếu đã bật bảo vệ Expo Push API bằng access token, đặt `EXPO_PUSH_ACCESS_TOKEN` trong env của server. [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) · [Gửi push và đọc biên nhận](https://docs.expo.dev/push-notifications/sending-notifications/)

### Phiếu nghiệm thu cho hai người

- Ghi model, Android, SHA-256 của APK và mạng của mỗi máy. Dùng hai tài khoản riêng và thực hiện từ Wi-Fi và dữ liệu di động.
- Người gửi tạo hộp có ảnh và audio, thử mất mạng khi gửi rồi gửi lại. Người nhận mở link lời mời từ ứng dụng nhắn tin và kiểm tra chỉ thấy một hộp trong Hộp đến sau khi người gửi xác nhận.
- Thử nhận hai loại thông báo, tắt lần lượt từng loại, từ chối quyền và đổi tài khoản. Kiểm tra bấm thông báo đưa vào đúng hộp.
- Thử trước giờ, ngoài vùng, GPS yếu và thiếu quyền. Mở thành công, đối chiếu Hộp đến và Hộ chiếu, rồi đăng nhập lại để xem ảnh và audio.

### Phiếu ghi kết quả nhóm thử mới

Ghi ngày thử, bản APK và số người được mời. Dùng mã như `N01` cho mỗi người nhận. Đánh dấu mỗi bước một lần sau khi quan sát. Để người nhận tự quyết định có gửi hộp tiếp theo. Ghi bước họ cần trợ giúp hoặc lỗi có thể tái hiện.

| Mã người thử | Mở lời mời | Thấy đúng hộp trong Hộp đến | Mở thành công | Chủ động gửi hộp tiếp theo | Bước cần trợ giúp hoặc lỗi |
|---|---|---|---|---|---|
| N01 | | | | | |
| Tổng số người | | | | | |
- Để hai người tự thao tác. Ghi bước cần trợ giúp, kết quả mong đợi, kết quả thực tế và một lỗi chặn có thể tái hiện nếu phát hiện.

### Thử cuộc hẹn ở hai địa điểm

Dùng hai máy thật cài cùng APK beta HTTPS, hai tài khoản thử và hai nơi an toàn có vùng xác nhận tách biệt. Bật ngày giờ tự động và vị trí chính xác. Ghi mã ca, loại máy, phiên bản APK, mạng và các bước tái hiện. Giữ kín tọa độ, nội dung, tên tài khoản và token.

| Ca | Thao tác | Kết quả cần thấy | Kết quả thực tế và lần thử lại |
|---|---|---|---|
| 34A | Thử trước giờ, từ chối quyền vị trí, cấp lại rồi thử ngoài vùng | Không ghi nhận lượt ghé sai, người dùng biết bước cần làm | Chờ thử |
| 34B | A ghé trước, B ghé sau vài phút trên mạng khác. Mở lại app | Trước lượt B chỉ có tiến độ. Sau lượt B mỗi máy đọc đúng lời nhắn bên kia, không thấy điểm của nhau | Chờ thử |
| 34C | Tạo hẹn khác, hai máy xác nhận gần như đồng thời. Thử lại sau khi ngắt mạng | Cả hai cùng mở, mỗi tài khoản chỉ có một lượt | Chờ thử |
| 34D | Một hẹn chỉ có A ghé đến hết giờ. Xem lại cả hẹn đã mở ở 34B | Hẹn thiếu lượt hết hạn, hẹn đã mở đọc lại được | Chờ thử |
| 35 | Đưa cho một cặp mới tự tạo, nhận, chọn điểm, ghé và đọc | Ghi từng bước tự làm được, chỗ dừng, lời trợ giúp và kết quả sau khi thử lại | Chờ cặp mới |

Nếu gặp lỗi, ghi bước đầu tiên bị sai, điều mong đợi và điều quan sát được. Sau khi sửa, chạy lại cùng ca trên hai máy và ghi kết quả vào cột cuối.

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
| Tải đồng thời | Dùng [lab buổi 51](docs/LOAD_TEST.md) để đo 5–100 tài khoản riêng, thử Redis treo hoặc mất kết nối, đối soát lượt mở và Hộ chiếu. |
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
