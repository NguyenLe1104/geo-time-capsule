# Geo-fenced Time Capsule — kế hoạch tổng thể

Tài liệu này ghi lại mục tiêu, phạm vi, kiến trúc và các quyết định cần giữ khi tiếp tục dự án từ một bản clone mới. Đọc [PROJECT_STATUS.md](PROJECT_STATUS.md) để biết mốc hiện tại và việc kế tiếp. Dùng [README.md](README.md) để chạy dự án và thực hành các bài kiểm thử.

## Lộ trình từ buổi 65 đến phát hành

Đang nghiệm thu buổi 65–69. Xem [kết quả từng môi trường](docs/QA_65_69.md). Ô trống có thể đã đạt một phần. Chỉ đánh dấu khi có kết quả trong [bàn giao](PROJECT_STATUS.md) hoặc báo cáo được liên kết. Ghi rõ commit, bản cài, thiết bị, bước thử, kết quả, lỗi còn mở và ca phải chờ. Dùng dữ liệu lab, che thông tin cá nhân trong ảnh và log.

### Buổi 65 · Kiểm tra và sửa giao diện

- [x] Cài APK khớp nguồn trên máy ảo, thử hộp chữ, chọn vị trí, gửi, nhận mã QR, mở và xem lại bằng hai tài khoản.
- [x] Đổi giờ tùy chỉnh và đối chiếu trên Hộp đã gửi (GeoQA50 ngày 25/12).
- [x] Xem sơ đồ 2 km, gửi ảnh từ thư viện, mở lại từ Hộ chiếu và xem trước Polaroid trong lab.
- [ ] Kiểm tra bản đồ nền và tạo hộp ảnh/audio trên bản cài cuối.
- [x] Thử Hộp đến, Đã gửi, nháp, Hộ chiếu, Polaroid, hẹn hai nơi, nhóm, hành trình, QR và hồ sơ. Ghi màn nào chưa chạy được. Xem [phạm vi từng lượt trên GeoQA50](docs/QA_65_69.md).
- [ ] Kiểm tra chữ lớn, vùng an toàn, bàn phím, nút quay lại, hộp thoại, trạng thái tải/rỗng/lỗi và thử lại. Chụp trước và sau sửa, chạy lại ca lỗi. Đạt khi không còn lỗi giao diện chặn các luồng đã thử.

### Buổi 66 · Người dùng mới

- [x] Dùng tài khoản sạch thử hai đường vào app, tự tạo hộp đầu tiên và mở lời mời trước đăng nhập. Giữ đúng lời mời và chỉ nhận khi người dùng xác nhận.
- [ ] Rà lại hướng dẫn hiện có, tiếng Việt, bỏ qua và ghi nhớ theo tài khoản. Xin quyền khi cần GPS, camera hoặc mic. Thử từ chối, cấp lại và tiếp tục.
- [x] Xác nhận cả hai luồng hoàn tất sau khi đóng mở app và đổi tài khoản. Để buổi 74 kiểm chứng mức dễ hiểu với người mới.

### Buổi 67 · Hiệu năng

- [ ] Đo khởi động lạnh, độ trễ thao tác, cuộn danh sách dài, phân trang, API trùng, cache ảnh, giải phóng audio và GPS nền. Ghi cấu hình máy, loại build, số lần đo và dữ liệu mẫu.
- [x] Chạy kiểm thử tăng dần 5, 20, 50, 100 máy khách ở lab riêng. Ghi tải, thời lượng, P95 và tỷ lệ lỗi.
- [x] Đo khám phá liên tục trong 120 giây với 20 máy khách và ghi số liệu cuộn, khởi động Activity trên GeoQA50.
- [x] Đo truy vấn chậm dưới tải bền, tối ưu điểm nghẽn rồi đo lại cùng kịch bản. Hai lượt Khám phá ngày 26/12 chưa thấy điểm nghẽn cần sửa trong lab. Xem [phạm vi đo](docs/QA_65_69.md).
- [ ] So sánh với mục tiêu đề xuất dưới 3 giây khởi động, dưới 100 ms phản hồi nút, API thông thường P95 dưới 500 ms trong lab, cuộn gần 60 FPS, không crash hoặc gọi trùng ngoài dự kiến. Ghi rõ sai lệch và phép đo cần máy thật.

### Buổi 68 · Mất mạng và khôi phục

- [x] Ngắt API khi khởi động, khôi phục kết nối và thử tải lại đúng tài khoản trên APK.
- [ ] Ngắt mạng khi viết, tải ảnh/audio, tắt app giữa chừng, giả lập hết dung lượng. Kiểm tra mở lại đúng nháp, báo lỗi lưu rõ ràng và không xóa tệp còn dùng.
- [x] Thử timeout, mất phản hồi sau khi server đã chôn và gửi lại cùng ID. Đối chiếu database chỉ có một hộp và một sự kiện chôn.
- [x] Bấm gửi hai lần nhanh, kiểm tra số hộp qua API. Thử mất kết nối trước gửi, tạm dừng, đóng app, nối lại và gửi lại thủ công trên APK.
- [x] Ngắt kết nối giữa lần gửi trên APK và kiểm tra tự thử lại, chỉ một hộp và một sự kiện trong DB.
- [x] Thử dừng hẳn tiến trình API giữa lần gửi trên APK ở lab biệt lập. Ngày 26/12, tự gửi lại đạt 200, DB có một hộp và một sự kiện chôn.
- [x] Kiểm tra cấp lại link ảnh sau khi hết hạn và từ chối tài khoản khác.
- [x] Kiểm tra hủy yêu cầu, giới hạn thử lại, đồng bộ khi có mạng. Đạt khi không mất nháp đã lưu hoặc tạo trùng trong các ca trên. Node kiểm tra giới hạn và giữ nháp, APK lab kiểm tra tạm dừng, nối lại và chống trùng. Ca mất mạng khi tải media và hết dung lượng ở trên vẫn mở.

### Buổi 69 · Phiên và quyền riêng tư

- [x] Thử đăng xuất, đổi Bob sang Alice, khởi động lại trên APK. Kiểm tra đặt lại mật khẩu và khôi phục biên nhận xóa bằng Chrome và Mailpit trong lab.
- [x] Thử hết hạn access/refresh token, hủy đăng xuất trình duyệt và quay lại lời mời trên APK. Tách riêng ca Google cần chủ tài khoản đăng nhập. Xem [kết quả ngày 26/12](docs/QA_65_69.md).
- [ ] Dùng Alice, Bob, Charlie đối chiếu quyền hộp riêng, chưa đến giờ, ngoài vùng, radar và media. Đảm bảo không lộ tâm radar, nội dung khóa, nháp, ảnh hoặc audio của tài khoản trước.
- [x] Thử chặn, báo cáo và xóa tài khoản lab dùng một lần, kiểm tra DB và media.
- [ ] Rà cấu hình, log và bản build phát hành để tránh lộ bí mật, tọa độ và lời nhắn. Chặn phát hành nếu còn truy cập sai quyền.

### Buổi 70–75 · Điều kiện đưa app tới người dùng

- [ ] **70 · Thông báo.** Cấu hình Firebase và APNs theo nền tảng. Thử hộp mới, đến giờ, bật/tắt, từ chối quyền, mở đúng hộp khi app tắt và đổi tài khoản.
- [ ] **71 · Nhận diện.** Chủ dự án chốt tên, icon, splash và nội dung hiển thị trên cả hai hệ điều hành.
- [ ] **72 · Hồi quy.** Chạy verify với smoke và export, thử APK mới trên máy ảo, kiểm tra nâng cấp giữ dữ liệu. Lưu mã phiên bản, commit, checksum, ma trận đạt/lỗi/chưa thử.
- [ ] **73 · Hạ tầng.** Tách staging và production, HTTPS cho API/Keycloak/media, secrets riêng, giới hạn truy cập, email thật và OAuth. Thử xác minh, đặt lại mật khẩu, cảnh báo, phục hồi backup và quay lui bản phát hành. Brevo đang hoãn, có thể chọn SMTP khác.
- [ ] **74 · Beta thật.** Android và iPhone trên hai mạng, thử GPS/geofence nền, camera, mic, upload, thiếu bộ nhớ, push, TalkBack/VoiceOver và đăng nhập thực tế. Quan sát một cặp mới tự nhận, mở và gửi lại. Sửa lỗi chặn rồi thử lại.
- [ ] **75 · Phát hành.** Chuẩn bị tài khoản nhà phát triển, bản ký, trang riêng tư/hỗ trợ/xóa tài khoản, khai báo dữ liệu, ảnh store và tài khoản review. Chỉ phát hành từng nền tảng khi bản ứng viên đã qua beta, không còn lỗi chặn, mất dữ liệu hoặc sai quyền và có phương án quay lui.

## 1. Mục tiêu sản phẩm và mục tiêu học

Geo-fenced Time Capsule là ứng dụng iOS và Android để gửi một kỷ niệm gắn với địa điểm và thời gian. Người tạo đặt hộp tại một nơi có ý nghĩa và chọn khi nào hộp được phép mở. Người nhận tìm hộp bằng bản đồ hoặc radar, đi tới nơi sau giờ hẹn và lưu kỷ niệm vào Hộ chiếu Ký ức.

- **Kịch bản chính** · Bạn bè hoặc các cặp đôi gửi nhau ảnh và lời nhắn tại địa điểm quen. Người dùng cũng có thể gửi hộp cho chính mình trong tương lai.
- **Kịch bản mở rộng** · Khách du lịch để lời nhắn tại địa danh. Quán cà phê hoặc thương hiệu tổ chức hộp quà tại địa điểm thật.
- **Mục tiêu kỹ thuật** · Tự dựng và vận hành được hệ thống từ mobile tới backend, kiểm thử quyền truy cập và phục hồi sau sự cố.
- **Mục tiêu phỏng vấn** · Giải thích các quyết định về Clean Architecture, OAuth/OIDC, truy vấn không gian, idempotency, outbox, Kafka, hàng đợi hẹn giờ, object storage và observability bằng ví dụ chạy được.

Nhịp đã chọn là **8 tuần với khoảng 8–12 giờ mỗi tuần**. Đích nghiệm thu là backend Docker Compose, APK nội bộ và demo trên **Android thật**. Repo có cấu hình build iOS để tiếp tục kiểm thử thiết bị ở mốc sau.

## 2. Phạm vi và luồng MVP

1. **Đăng nhập** qua Keycloak. Tên người dùng duy nhất được dùng để tìm đúng một người nhận.
2. **Chôn hộp** ở vị trí đang đứng. Tạo draft, nhập lời nhắn hoặc đính kèm ảnh và audio, chọn giờ mở, bán kính, chế độ ghim hoặc radar và chọn hộp công khai hoặc riêng tư. Người nhận riêng tư có thể là chính người tạo.
3. **Tìm hộp** trong bán kính discovery 2 km. Hộp có ghim hiển thị trên bản đồ. Radar cập nhật hướng và khoảng cách làm tròn, rồi xoay mũi tên theo hướng điện thoại. App có tùy chọn thông báo khi đi vào một vùng đã đăng ký.
4. **Mở hộp** sau khi API xác nhận quyền, giờ máy chủ và vị trí. Người đã mở có thể xem lại lời nhắn, ảnh, audio và tìm hộp trong Hộ chiếu Ký ức.
5. **Nghiệm thu** bằng một APK nội bộ, checklist thiết bị và video demo khoảng 5 phút. Geofencing nền được thử với vùng đăng ký trước và màn hình tắt. Sau khi Android force-stop app, mở lại app để đăng ký vùng.

### Quy tắc nghiệp vụ cần giữ

| Chủ đề | Quy tắc |
|---|---|
| Quyền truy cập | Hộp riêng tư xuất hiện với người nhận đã chọn. API trả `404` khi người ngoài truy cập. Người tạo có thể quản lý draft của mình và có thể mở hộp riêng nếu đã tự chọn mình làm người nhận. |
| Thời gian | Lưu `unlock_at` bằng `timestamptz`. Mobile nhập và hiển thị giờ địa phương. PostgreSQL quyết định hộp đã tới giờ hay chưa. |
| Vị trí | Bán kính 20–500 m, mặc định 100 m. Mẫu GPS mới được lấy trong tối đa 30 giây, sai lệch thời gian tương lai tối đa 5 giây. Điều kiện qua vùng là `khoảng cách + sai số mẫu GPS ≤ bán kính`. |
| Radar | Response discovery của hộp radar bỏ tọa độ tâm. Radar trả hướng và khoảng cách làm tròn. App chỉ đăng ký vùng nền cho hộp có ghim. |
| Media | Tối đa một JPEG 8 MB và một audio M4A 3 MB. App giới hạn bản ghi 30 giây. Bucket riêng tư, upload bằng presigned POST trong 5 phút. Publish ghim phiên bản object đã kiểm tra. URL đọc ký 60 giây và chỉ cấp sau khi có quyền mở. |
| Tính nhất quán | Publish chốt nội dung, vị trí và giờ hẹn. Mỗi cặp người dùng và hộp có một bản ghi mở. Gửi lại yêu cầu mở trả kết quả đã có. Hộ chiếu đồng bộ từ Kafka sau khi quyền mở đã được ghi. |
| Thông báo | Người dùng chủ động bật. App theo dõi tối đa 20 vùng, dùng bán kính thông báo tối thiểu 150 m và gộp thông báo trùng trong 24 giờ trên thiết bị. |

GPS là dữ liệu do thiết bị cung cấp. Bước chống giả lập được thực hiện ở roadmap mở rộng sau khi có dữ liệu thử thực địa.

## 3. Kiến trúc và nơi tìm mã

| Thành phần | Quyết định đã chốt | Vị trí trong repo |
|---|---|---|
| Mobile | React Native + Expo SDK 58, Expo Router, TypeScript strict, NativeWind v4, Reanimated, TanStack Query v5, Zustand, Zod và MMKV. Route ở `src/app`. Domain, API/client và giao diện dùng các tầng riêng. | [src/app](src/app), [src/domain](src/domain), [src/data](src/data), [src/presentation](src/presentation), [app.config.ts](app.config.ts) |
| Xác thực | Keycloak chạy cùng lab. Mobile dùng Authorization Code + PKCE qua trình duyệt hệ thống. Go kiểm tra JWT bằng JWKS, issuer, audience và hạn dùng. Tài khoản ứng dụng gắn với `(issuer, subject)`. Refresh token lưu trong SecureStore và access token ở bộ nhớ. | [Keycloak realm](infra/keycloak/realm.json), [mobile session](src/data/session.ts), [Go HTTP transport](backend/internal/transport/http.go) |
| Go API và worker | Một Go module, hai tiến trình `api` và `worker`. Domain và use case giữ quy tắc nghiệp vụ. HTTP, PostgreSQL, Redis và S3 đi qua tầng adapter. Backend sử dụng Go + Keycloak, với dữ liệu ứng dụng do PostgreSQL của repo quản lý. | [Go entrypoint](backend/cmd/capsule/main.go), [domain](backend/internal/capsule), [worker](backend/internal/worker), [OpenAPI](backend/openapi.yaml) |
| PostgreSQL + PostGIS | PostgreSQL là nguồn chuẩn cho trạng thái hộp, quyền, giờ hẹn và bản ghi mở. Dùng `geography(Point, 4326)`, GiST và kiểm tra khoảng cách theo mét. | [Schema](backend/internal/store/schema.sql), [repository](backend/internal/store/postgres.go) |
| Redis GEO và Asynq | Redis GEO giữ danh sách ứng viên công khai gần người dùng. PostGIS xác nhận quyền và khoảng cách, truy vấn hộp riêng tư và phục vụ discovery khi cache gián đoạn. Asynq dùng Redis riêng có AOF cho lịch. Worker quét PostgreSQL mỗi 30 giây để xử lý mốc bị bỏ sót. | [Redis adapter](backend/internal/store/redis.go), [worker](backend/internal/worker/worker.go), [Compose](compose.yaml) |
| Kafka | Đọc sự kiện từ transactional outbox vào topic `capsule.events.v1`. Các consumer riêng cập nhật GEO, đặt lịch hoặc xây dựng Hộ chiếu. Dùng xử lý idempotent để chịu được giao lại sự kiện. | [Outbox](backend/internal/store/events.go), [worker](backend/internal/worker/worker.go) |
| S3 và observability | MinIO build từ release ghim phiên bản cho lab, dùng adapter S3 để có đường chuyển sang storage được bảo trì khi triển khai công khai. Prometheus thu metric API và worker. Grafana provision dashboard tự động. | [S3 adapter](backend/internal/store/s3.go), [MinIO Dockerfile](infra/minio/Dockerfile), [Prometheus](infra/prometheus), [Grafana](infra/grafana) |

Các thư mục `supabase/` còn lại là placeholder từ lần khởi tạo đầu tiên. Stack đang dùng nằm trong `compose.yaml`.

### Luồng dữ liệu và các bất biến

- **Publish** · Ghi trạng thái sealed và `capsule.published` trong cùng transaction. Worker chuyển outbox sang Kafka. Một consumer cập nhật Redis GEO, một consumer đặt tác vụ `Asynq.ProcessAt(unlock_at)` với ID ổn định theo hộp.
- **Đến giờ** · Tác vụ hoặc vòng quét bù ghi `capsule.time_reached` một lần. API đọc giờ từ PostgreSQL khi mở, nên worker có thể phục hồi sự kiện sau khi API đã cho phép mở.
- **Unlock** · Ghi quyền mở và `capsule.unlocked` cùng transaction. Consumer ghi Hộ chiếu bằng upsert. API đọc nội dung dựa trên quyền mở đã ghi, còn Hộ chiếu cập nhật khi consumer xử lý xong.
- **Định danh và quyền** · Giữ kiểm tra quyền ở Go và PostgreSQL cho mọi đường đọc nội dung. Mobile hiển thị trạng thái từ API. Thay đổi issuer OIDC có thể dẫn đến xung đột tên người dùng với dữ liệu đã seed. Xem cách dựng lab mới trong [PROJECT_STATUS.md](PROJECT_STATUS.md).

## 4. Kế hoạch 8 tuần và bài học phỏng vấn

| Tuần | Mốc kỹ thuật | Bài luyện |
|---|---|---|
| 1 · Nền tảng | Khởi động Compose trên máy mới, PostGIS, schema, healthcheck và kiểm tra lint/typecheck. | Vẽ ranh giới giữa HTTP, use case và repository. Giải thích readiness và liveness. |
| 2 · Danh tính | Keycloak PKCE, profile, tìm người nhận, draft và hộp chữ. | Giải thích verifier, JWKS, `iss`, `aud` và refresh token. |
| 3 · Khóa kép | Discovery PostGIS, từ chối sai người, giờ hoặc vị trí. Hai request đồng thời chỉ mở một lần. | Giải thích GiST, `ST_DWithin`, transaction và khóa duy nhất. |
| 4 · Media | Chụp/nén JPEG, ghi âm, upload MinIO và đọc phiên bản đã publish. | Giải thích presigned URL, thời hạn, quyền đọc và ghi đè object. |
| 5 · Bản đồ và radar | Redis GEO, fallback PostGIS, ghim và hướng radar. Đo hai đường discovery. | Phân tích cache lạnh, độ trễ cập nhật và các trường hợp dùng PostGIS. |
| 6 · Lịch và sự kiện | Asynq, outbox, Kafka và Hộ chiếu. Dừng worker qua giờ hẹn rồi phục hồi. | Phân biệt dual write, at-least-once delivery, idempotency và nguồn dữ liệu chuẩn. |
| 7 · Chạy nền và quan sát | Bật theo dõi vùng, dashboard, test quyền và trạng thái màn hình tắt. | Xác định giới hạn OS, metric cho API chậm, queue trễ và consumer lag. |
| 8 · Nghiệm thu | Dựng từ bản clone mới, build APK, thử Android thật, diễn tập sự cố và quay demo. | Trình bày kiến trúc trong 10 phút rồi thảo luận mức tải gấp 10 và điểm cần phục hồi. |

Sau mỗi chặng, lưu một quyết định kỹ thuật, một lỗi đã tái hiện và cách xác nhận bản sửa. Hướng dẫn thực hành và lệnh tái hiện nằm trong [README.md](README.md). Kết quả đã chạy và tình trạng riêng của từng mốc nằm trong [PROJECT_STATUS.md](PROJECT_STATUS.md).

## 5. Tiêu chí chốt MVP

- **Backend từ bản clone mới** · Tạo `.env` từ mẫu, khởi động Compose, seed và chạy `node scripts/smoke.mjs`. Kiểm tra dữ liệu riêng tư, khóa kép, URL media, request mở đồng thời và Hộ chiếu.
- **Kiểm tra code** · `go test ./...` trong `backend`, `npx.cmd expo lint` và `npx.cmd tsc --noEmit` ở root trên Windows. CI có kiểm tra Go, mobile và smoke trên Compose. Khi đổi API, cập nhật OpenAPI, schema Zod và test liên quan.
- **Vận hành tại lab** · Diễn tập dừng worker, Kafka và Redis GEO với `node scripts/recovery.mjs`. Dashboard quan sát p95 HTTP, lượt từ chối mở theo lý do, tuổi outbox, consumer lag và độ trễ lịch. Đo discovery với 100 hộp seed và 20 client, mục tiêu p95 dưới 300 ms trong lab.
- **Android thật** · Cài APK `preview-lan`, chạy checklist [bàn giao Android](PROJECT_STATUS.md#việc-kế-tiếp-trên-android-thật), lưu kết quả theo thiết bị và quay demo. Expo export kiểm tra việc đóng gói JavaScript. Tiêu chí thiết bị được xác nhận bằng APK đã cài và thử thực địa.

## 6. Roadmap sau MVP

1. **Giữ chân người dùng** · Bổ sung hiệu ứng mở hộp. Xuất thẻ ảnh Polaroid từ kỷ niệm đã mở, cho người dùng chọn hiển thị thời điểm và vị trí trước khi chia sẻ qua hệ điều hành, ví dụ tới Instagram hoặc TikTok. Thêm chuỗi 2–3 hộp, trong đó API chỉ mở đường tới chặng tiếp theo sau khi chặng trước được mở. Thử các luồng cốt lõi trên iPhone thật.
2. **Staging trước khi mở công khai** · Dựng HTTPS cho API, Keycloak và media. Chuyển lab MinIO sang S3 được bảo trì qua cùng adapter, dùng thông tin xác thực dịch vụ riêng. Thử backup/restore, xóa dữ liệu hoặc tài khoản, báo cáo và quản lý nội dung trước khi mở đăng ký.
3. **Mở rộng sản phẩm** · Thử sổ lưu bút địa điểm, rồi chạy thử chiến dịch trả phí cho quán hoặc thương hiệu với hộp quà và mã ưu đãi. Theo dõi tỷ lệ tìm thấy → đến nơi → mở hộp. Đánh giá tín hiệu chống giả GPS và chuyển động bất thường trên dữ liệu thực địa trước khi quyết định ngưỡng hoặc chế tài.

### Hẹn mở ở hai nơi

Hai người ở xa nhau có thể hẹn trao đổi kỷ niệm. Mỗi người chọn một địa điểm có ý nghĩa và niêm phong một lời nhắn. Họ có thể ghé vào các thời điểm khác nhau trong cùng một khung giờ hẹn. Khi máy chủ xác nhận cả hai đã ghé đúng nơi trong khung giờ đó, mỗi người nhận được lời nhắn của người kia. App chỉ hiển thị trạng thái đã ghé của đối phương.

```mermaid
stateDiagram-v2
    [*] --> ChoNhan: Tạo hẹn với một tài khoản khác
    ChoNhan --> NiemPhong: Người được mời chấp nhận
    NiemPhong --> NiemPhong: Một người chọn điểm và niêm phong
    NiemPhong --> ChoGio: Đủ hai lời nhắn trước giờ
    NiemPhong --> SanSang: Đủ hai lời nhắn trong giờ
    ChoGio --> SanSang: Bắt đầu khung giờ
    SanSang --> DaGhe: Có một lượt ghé hợp lệ
    DaGhe --> DaMo: Người còn lại ghé hợp lệ
    ChoNhan --> HetHen: Đến giờ kết thúc
    NiemPhong --> HetHen: Đến giờ kết thúc
    DaGhe --> HetHen: Đến giờ kết thúc
    SanSang --> HetHen: Đến giờ kết thúc
    DaMo --> [*]
    HetHen --> [*]
```

Mỗi tài khoản niêm phong một lần, gồm lời nhắn và điểm riêng có bán kính 20–500 m. Khoảng cách giữa hai tâm phải lớn hơn tổng hai bán kính để không thể xác nhận cả hai lượt ở cùng một chỗ. Cả giờ PostgreSQL và thời điểm lấy mẫu GPS phải nằm trong khoảng từ lúc bắt đầu đến trước lúc kết thúc. Áp dụng cùng quy tắc sai số và độ mới như mở hộp. Mỗi người có tối đa một lượt ghé. Gửi lại yêu cầu đã thành công trả cùng ID. Hai lượt hợp lệ cho phép đọc lại sau giờ kết thúc. API chỉ trả tọa độ điểm của chính tài khoản đang xem và chỉ cấp lời nhắn của đối phương sau khi mở.

Đã kiểm tra đến lệch giờ, hết hẹn và xác nhận đồng thời trên lab và beta HTTPS. Cần [nghiệm thu ở hai nơi](README.md#thử-cuộc-hẹn-ở-hai-địa-điểm) trên hai thiết bị và với một cặp mới. Ghi âm và lưu cặp kỷ niệm vào Hộ chiếu thuộc vòng tiếp theo.

## 7. Bắt đầu phiên AI mới

1. Đọc [AGENTS.md](AGENTS.md), tài liệu này và [PROJECT_STATUS.md](PROJECT_STATUS.md).
2. Xem `git status --short` và đọc [README.md](README.md) để dựng đúng môi trường của máy mới. Git chuyển mã nguồn và tài liệu. `.env`, Docker volume, tài khoản đăng nhập EAS và APK cần được thiết lập lại tùy máy.
3. Tiếp tục mục chưa đánh dấu gần nhất trong file trạng thái. Mốc ưu tiên hiện tại là nghiệm thu Android thật. Sau khi có kết quả, cập nhật file trạng thái bằng lệnh đã chạy, bằng chứng và lỗi còn lại.
4. Giữ Expo Router và Continuous Native Generation. Tra tài liệu đúng Expo SDK trong `package.json` khi sửa Expo, EAS hoặc React Native. Dùng `expo install` cho dependency mobile và chạy lint/typecheck sau thay đổi.

> Hãy đọc AGENTS.md, PROJECT_PLAN.md, PROJECT_STATUS.md và README.md. Tôi đang tiếp tục Geo-fenced Time Capsule từ bản clone ở máy cá nhân. Hãy kiểm tra trạng thái repo rồi giúp tôi hoàn thành mục chưa đánh dấu gần nhất trong checklist Android. Giữ các quyết định kiến trúc đã ghi và cập nhật PROJECT_STATUS.md theo kết quả kiểm tra thực tế.
