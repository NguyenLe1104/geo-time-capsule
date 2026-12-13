# Geo-fenced Time Capsule — bàn giao để làm tiếp

Cập nhật ngày **12/12/2026**. Tuần 3 đã triển khai Hộp đã gửi, bản nháp và gửi lại. Buổi 11–13 và 15 đã kiểm tra trên APK. Buổi 14 qua trên LDPlayer và còn nghiệm thu media trên Android thật. Buổi 02 còn kiểm tra ngoài thực địa, buổi 10 còn gửi lời mời qua ứng dụng nhắn tin trên hai điện thoại.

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

## Tuần 2 · Tài khoản beta và lời mời

~~~mermaid
stateDiagram-v2
    state "Chờ nhận" as ChoNhan
    state "Đã nhận" as DaNhan
    state "Hết hạn" as HetHan
    state "Thu hồi" as ThuHoi
    state "Đã chôn" as DaChon
    [*] --> ChoNhan: Lưu bản nháp và tạo mã
    ChoNhan --> DaNhan: Đúng tài khoản nhận mã
    ChoNhan --> HetHan: Hết hạn nhận
    ChoNhan --> ThuHoi: Chủ hộp thu hồi
    DaNhan --> ThuHoi: Chủ hộp từ chối tài khoản đã nhận
    ThuHoi --> ChoNhan: Tạo mã mới
    HetHan --> ChoNhan: Tạo mã mới
    DaNhan --> DaChon: Chủ hộp xác nhận và chôn
    DaChon --> [*]: Người nhận thấy hộp trong Hộp đến
~~~

Tạo lời mời và lưu bản nháp trong cùng transaction. PostgreSQL giữ SHA-256 của mã, kiểm tra người nhận và hạn dùng. Khóa hàng hộp dùng chung cho các thao tác nhận, thu hồi, đổi mã và chôn. Publish chỉ thành công khi người gửi xác nhận đúng tài khoản đã nhận. Gán người nhận, niêm phong hộp và ghi sự kiện publish diễn ra trong cùng transaction.

- **Tài khoản beta** · Đã cấp hai tài khoản mới trong realm Keycloak của lab và kiểm tra cả hai qua Authorization Code + PKCE và `/v1/me`. Đã tạo bản nháp trước khi tài khoản nhận tồn tại, cấp tài khoản nhận, nhận mã, xác nhận người nhận và kiểm tra đúng hộp xuất hiện trong Hộp đến.
- **API và dữ liệu** · Đã dựng lại Compose, chạy migration hai lần trên volume hiện tại và chạy lại seed. Smoke test thử nhận lại, sai tài khoản, yêu cầu đồng thời, thu hồi, đổi mã, hết hạn và chặn chôn khi chưa xác nhận.
- **Link** · Đã kiểm tra nhận dạng mã dán tay, scheme của app, link HTTPS mang fragment và tài nguyên trang đích. Cấu hình và cách cấp tài khoản nhóm thử ở [README](README.md#tài-khoản-beta-và-lời-mời).

### Nghiệm thu APK tuần 2

Ngày **12/12/2026**, cài thành công APK `preview-lan` 1.0.0 (`versionCode 1`) trên LDPlayer Android 9 bằng `adb install -r`. APK nối Compose qua `adb reverse`. SHA-256 là `811ce676218fad4d597cf4450bcb5f01dcc468ca598578d292fdd41615dea84a`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efd997de-4c92-48a1-b5d0-62c62b1a16a9)

| Ca kiểm tra | Kết quả |
|---|---|
| Đăng nhập lần đầu | Tài khoản beta mới dùng mật khẩu tạm, đổi mật khẩu theo yêu cầu Keycloak, vào trang chính và thấy đúng tên trong Hồ sơ và cài đặt. |
| Mở link khi chưa đăng nhập | Mở link từ Android, force-stop rồi khởi động lại app từ launcher. Sau khi đăng nhập, app đưa về đúng lời mời và nhận được hộp đang chờ xác nhận. |
| Xác nhận trong app | Hộp đến của người nhận ban đầu rỗng. Alice thấy đúng tên người nhận trong “Lời mời của tôi”, bấm xác nhận chôn và API trả đúng hộp cho người nhận. |
| Nhập lại mã | Đăng nhập lại với tài khoản nhận và nhập mã trong màn Nhận lời mời. App nhận diện lời mời đã dùng và hiện đúng hộp trong Hộp đến. |
| Đổi mã và chia sẻ | Alice đổi mã, app mở bảng chia sẻ Android, rồi người gửi thu hồi và thấy trạng thái “Đã thu hồi”. |
| Mất kết nối | Tạm ngắt cổng API khỏi máy ảo, khởi động lại app và thấy thông báo tiếng Việt hướng dẫn kiểm tra mạng. Đã khôi phục kết nối ADB. |

Bản nháp dùng để thử trên APK được tạo qua API trong lab. Cần điện thoại để thử thao tác tạo mới bằng GPS thật. Buổi 10 chờ hai điện thoại và môi trường beta HTTPS để thử mở link từ Zalo hoặc Messenger tới Hộp đến. Migration thêm bảng và chỉ mục, API cũ tiếp tục phục vụ APK trước đó. Triển khai migration cùng bản API mới và cập nhật APK để có màn lời mời.

## Tuần 3 · Hộp đã gửi, bản nháp và gửi lại

Triển khai ngày **12/12/2026** trên `feature/inbox-v1`. **Hộp đã gửi** có phần hộp đã chôn và phần quản lý lời mời. Chủ hộp có thể bỏ bản nháp hoặc thu hồi lời mời khi hộp còn chưa chôn. Bản nháp tự lưu văn bản và tệp trong vùng dữ liệu riêng của app, theo tài khoản trên thiết bị. Màn xem lại hiển thị giờ mở, điểm chôn, bán kính, ghim hoặc radar, quyền riêng tư và người nhận.

App lưu ID hộp và dữ liệu đã xác nhận trước khi bắt đầu gửi. Nếu phản hồi bị mất, app dùng `GET /v1/capsules/{id}/send-state` để kiểm tra ID đó. Trên PostgreSQL, thao tác bỏ bản nháp khóa cùng hàng với thao tác chôn. Dấu bỏ nháp chặn yêu cầu đến muộn kể cả khi hàng hộp chưa được tạo. Sự kiện chôn được ghi một lần cùng transaction.

| Kiểm tra | Kết quả |
|---|---|
| Build, khởi động Compose và migration | API và worker báo healthy. Migration áp dụng hai lần trên volume hiện có; seed chạy lại thành công. |
| `verify.ps1 -Smoke` | Gofmt, kiểm tra phụ thuộc, Go vet, golangci-lint, Go race tests, TypeScript, Expo lint và Compose smoke đều qua. Go chạy trong Docker. |
| Smoke bổ sung cho tuần 3 | Kiểm tra Hộp đã gửi theo chủ hộp, chặn đọc trạng thái hộp của người khác, bỏ nháp và dùng lại ID đã bỏ, bỏ nháp cạnh tranh với tạo hoặc chôn, mời và thu hồi. Relay ngắt kết nối sau khi API trả publish `200`. Gửi lại giữ nguyên `sealed_at` và chỉ có một hộp trong Hộp đã gửi và Hộp đến. |
| Logic bản nháp mobile | Kiểm tra độc lập bằng dữ liệu mô phỏng cho xác thực form, đọc lại nháp sau khi khởi tạo lại module, cô lập theo tài khoản, giữ đúng ảnh và audio đã thay, và dò trạng thái bằng cùng ID sau mất phản hồi. |
| Expo export Android | Tạo bundle Android thành công. |

### Nghiệm thu APK tuần 3

Đã cài đè APK `preview-lan` 1.0.0 (`versionCode 1`) lên APK tuần 2 trên LDPlayer Android 9. Phiên Alice được khôi phục sau khi cập nhật. APK dùng Compose qua `adb reverse`. SHA-256 là `a3550c897cdc9862614b4abacd54e1f8a57a6846ae985ea36fc2aab3397aa909`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/db6c48f1-fd19-468d-9af5-e9b8ede9ecbd)

| Buổi | Kết quả trên APK |
|---|---|
| 11 · Hộp đã gửi | Đã thấy @bob, giờ mở và trạng thái lời mời. Tạo lời mời từ app, kiểm tra Hộp đến chưa có hộp trước xác nhận. Thử chôn sau khi người nhận đã nhận lời mời, thu hồi lời mời đang chờ, bỏ bản nháp đã lên server và bỏ nháp trên máy rồi mở lại app. Đối chiếu Hộp đã gửi, danh sách lời mời và Hộp đến qua API. |
| 12 · Xem lại trước khi chôn | Đổi ngày và giờ bằng bộ chọn Android, nhập tọa độ thử, đặt bán kính 135 m, chọn riêng tư cho @bob và kiểm tra chế độ radar. Đã thấy chế độ ghim ở bản xem lại lời mời. |
| 13 · Lưu nháp chữ | Alice tạo bản nháp, force-stop APK, mở lại và thấy đúng bản nháp. Bob đăng nhập cùng máy và thấy danh sách trống. Đăng nhập lại Alice lấy được cả tiêu đề, lời nhắn và thiết lập đã lưu. |
| 14 · Lưu nháp media | Chọn hai ảnh mẫu khác nhau từ thư viện Android và kiểm tra ảnh thay thế. Ghi âm, bấm nghe thử và thấy điều khiển chuyển sang tạm dừng. Ghi lại, xóa ảnh và audio, gắn lại rồi force-stop. App mở được ảnh và audio đã lưu. PostgreSQL ghi nhận cả hai loại media sau khi gửi. Còn nghiệm thu chất lượng mic, camera và phát media trên điện thoại thật. |
| 15 · Gửi lại cùng ID | ADB định tuyến cổng API của APK qua relay lab. Relay đợi API trả publish `200` rồi ngắt phản hồi. APK hiện lỗi mạng và giữ lần gửi. Force-stop, mở **Bản nháp → Xem lần gửi → Kiểm tra và gửi lại**. Relay ghi nhận `GET send-state` cho cùng ID. Alice và Bob đều thấy hộp trong danh sách tương ứng trên APK. API xác nhận mỗi bên có đúng một mục, Charlie không thấy hộp, còn `sealed_at` giữ nguyên. PostgreSQL có một sự kiện publish và hai loại media. |

Máy lab hiện kết nối LDPlayer. GPS thực địa và chất lượng thu, phát media còn chờ điện thoại Android. Ca buổi 10 còn chờ hai máy và môi trường beta HTTPS.

Migration và hợp đồng API được bổ sung để hỗ trợ APK tuần 3. API tuần 1–2 vẫn hoạt động với schema mới. Bỏ nháp chặn truy cập dữ liệu đã gửi trên server và dọn tệp trên máy. Các blob media đã tải lên server còn cần chính sách dọn theo thời hạn lưu trữ.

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
