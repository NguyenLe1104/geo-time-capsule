# Chuẩn bị phát hành Geo Time Capsule

Tài liệu vận hành buổi 36–45 và 52, cập nhật 17/12/2026. [Biên bản nghiệm thu](../PROJECT_STATUS.md) · [Hồ sơ bản review](STORE_REVIEW.md).

## Lab trên máy phát triển

Từ thư mục gốc chạy PowerShell. Tạo nhãn cho image cũ trước khi build nếu cần diễn tập rollback. Chỉ dùng tên dự án Compose mặc định cho lab.

```powershell
docker image tag geo-time-capsule-backend:local geo-time-capsule-backend:before-release-36
docker compose up -d --build --wait --wait-timeout 180
node scripts/lab-access.mjs
node scripts/smoke.mjs
node scripts/release-lab.mjs
```

Lệnh đầu tiên chỉ áp dụng khi đã có image cũ chưa gắn nhãn. Giữ nguyên nhãn sau khi build mới. Keycloak chỉ import realm lúc khởi tạo. Chạy `lab-access.mjs` trên lab có volume cũ để bật xác minh email, khôi phục và giới hạn cú pháp tên đăng nhập. Script dùng API admin qua loopback, chỉ cấu hình realm lab. Mailpit thu thư tại [localhost:18025](http://localhost:18025), không chuyển tiếp ra Internet. Không mở cổng này ra LAN.

Để chạy kiểm thử trình duyệt, cần Chrome và Playwright Core riêng cho QA. Lệnh sau cài công cụ vào thư mục tạm, tách khỏi dependencies của app.

```powershell
$qa = Join-Path $env:TEMP 'geo-capsule-release-qa'
npm.cmd install --prefix $qa playwright-core --ignore-scripts --no-audit --no-fund
$env:NODE_PATH = Join-Path $qa 'node_modules'
node scripts/lab-email.mjs
node --test scripts/erase-identity.test.mjs scripts/erasure-worker.test.mjs scripts/android-vitals.test.mjs scripts/mobile-regressions.test.mjs scripts/draft-templates.test.mjs
powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke -Export
```

Bài thử email tạo một tài khoản ngẫu nhiên, đi qua màn đăng ký, mở link Mailpit cùng trình duyệt, đăng nhập PKCE, đổi mật khẩu và kiểm tra lại ID. `release-lab.mjs` chỉ thao tác với ba tài khoản mới do chính nó tạo. Tránh chạy khi đang diễn tập khôi phục. Báo lỗi render giả lập có thể làm cảnh báo lab bật trong 5 phút.

## Báo cáo và chặn

Người nhận vào chi tiết hộp để chọn lý do hoặc chặn người gửi. Chặn ẩn hộp cũ, chặn nhận mã mở, gửi đích danh, chôn bản nháp mới và cuộc hẹn. Vào **Hồ sơ → Đã chặn**, chọn **Bỏ chặn** rồi xác nhận. Hộp cũ có thể xuất hiện lại. Muốn kết bạn, hai người cần gửi lời mời mới. Mỗi tài khoản được cấp hoặc đổi tối đa 20 mã trong cửa sổ trượt một phút. Gửi lại cùng mã và cùng dữ liệu giữ nguyên hạn dùng.

1. Cấp riêng realm role `capsule-moderator` cho tài khoản vận hành được duyệt. Đảm bảo access token có `realm_access.roles` và audience `capsule-api`. Người dùng thường nhận 404. Chỉ dùng phiên PKCE của người vận hành.
2. Gọi `GET /v1/operator/reports` lấy tối đa 100 báo cáo chờ, cũ nhất trước. Chỉ có mã báo cáo, mã hộp, loại và thời điểm. API không cấp nội dung, vị trí, danh tính người báo cáo hoặc tệp. Khi cần kiểm tra thêm, hỏi người báo cáo qua kênh hỗ trợ với sự đồng ý của họ.
3. Gọi `POST /v1/operator/reports/{id}/resolve` với `{"decision":"remove"}` để ẩn hộp hoặc `{"decision":"dismiss"}` để đóng báo cáo. Xác nhận danh sách chờ và quyền đọc qua tài khoản thử. Gửi lại quyết định cũ an toàn. Thay quyết định đã chốt trả 409. DB lưu mã người xử lý và thời điểm. Ẩn hộp giữ dữ liệu để xử lý khiếu nại. Link tải cũ có thể còn hiệu lực tối đa một phút.

## Tiếp nhận xóa tài khoản

Có thể bắt đầu ở Hồ sơ hoặc trang `/delete-account`. Trang web có luồng đăng nhập PKCE riêng, chọn xác nhận rồi xóa. Người dùng cũng có thể gửi email đến `SUPPORT_EMAIL`. Yêu cầu từ email không tự động xóa. Xác minh chủ tài khoản qua email Keycloak đã xác minh và phiên đăng nhập lại, hướng dẫn người dùng xác nhận thao tác trong app. Với trường hợp không thể cài app, hướng dẫn tự đăng nhập trên trang xóa. Không yêu cầu người dùng gửi token hoặc mật khẩu qua thư.

- `POST /v1/account/deletion` nhận `{"confirm":"DELETE"}`, lấy chủ tài khoản từ token. 202 xác nhận DB đã xử lý. Sau khi mất phản hồi, app có thể hỏi kết quả bằng mã ngẫu nhiên qua `POST /v1/account/deletion/receipt`. Chỉ lưu mã băm trên máy chủ. DB xóa cả hộp riêng được gửi tới tài khoản, cuộc hẹn chung và tệp liên quan. Mã băm của issuer và subject chặn tái tạo tài khoản từ token cũ. Người khác có thể mất quyền truy cập các nội dung chung. Bản nháp trên thiết bị khác và tệp đã xuất không thể xóa từ xa.
- Worker xóa từng phiên bản và delete marker theo đúng object key, thử lại khi lỗi, quét lần hai sau 10 phút để xử lý vé tải lên 5 phút. Theo dõi số hàng `media_erasure`, tuổi hàng cũ nhất và `capsule_media_erasure_failures_total`. Kiểm tra object versions trong bucket trước khi xác nhận hoàn tất.
- Khi điện thoại mất phản hồi, app kiểm tra tối đa ba lần theo lịch, sau đó kiểm tra khi trở lại app. Nếu chưa có xác nhận, app giữ bản nháp. Muốn gửi lại cần chủ động chọn xóa và xác nhận lại.
- Worker vận hành riêng [xóa danh tính Keycloak](#xóa-danh-tính-keycloak) từ các yêu cầu đã ghi thành công trong PostgreSQL. Mã 202 và biên nhận xác nhận bước DB. Theo dõi riêng việc xóa tệp và danh tính.
- Trước khi mở lại sau restore, đồng bộ các yêu cầu xóa và gỡ nội dung phát sinh sau snapshot, dọn bản sao Redis, kiểm tra thời hạn lưu Kafka, backup và log. Chốt thời hạn lưu với bên vận hành và công khai trước phát hành.

### Xóa danh tính Keycloak

Chạy một tiến trình riêng với Node 24 và `psql`. Cấp biến môi trường bằng kho bí mật của máy vận hành. Giữ quyền quản trị Keycloak tách khỏi API, app và worker media.

- `PGSERVICE` trỏ tới DB ứng dụng qua TLS đã xác thực. Trên `deleted_accounts`, cấp quyền đọc `fingerprint`, `subject`, `requested_at`, `completed_at` và chỉ cho cập nhật `subject`, `completed_at`.
- `OIDC_ISSUER` là URL HTTPS khớp chính xác issuer của API, kết thúc bằng `/realms/capsules`. `ERASURE_ADMIN_REALM` là URL HTTPS nội bộ kết thúc bằng `/admin/realms/capsules`. Khi hai địa chỉ dùng host hoặc tiền tố khác nhau, đường dẫn `/realms/capsules/.well-known/openid-configuration` cùng tiền tố trên host nội bộ phải trả đúng issuer công khai.
- `ERASURE_CLIENT_ID` và `ERASURE_CLIENT_SECRET` thuộc tài khoản dịch vụ riêng của realm `capsules` có quyền xem realm, đọc và xóa người dùng. Che đường dẫn chứa ID, tiêu đề xác thực và nội dung yêu cầu trong log của proxy.

Dùng `node scripts/erasure-worker.mjs --watch` để chạy liên tục dưới trình quản lý dịch vụ. Để xử lý một đợt rồi thoát, chạy `node scripts/erasure-worker.mjs --once`. **Cả hai lệnh đều thực hiện xóa**. Mỗi đợt xử lý tuần tự tối đa `ERASURE_BATCH_SIZE` hàng (1–100, mặc định 10). Worker nghỉ 30 giây sau đợt thành công. Sau lỗi, thời gian chờ tăng từ 60 giây đến tối đa 5 phút. Vòng quét tiếp tục từ cuối đợt trước rồi quay lại hàng lỗi.

Worker chỉ lấy hàng chưa hoàn tất có dấu băm khớp issuer và subject. Trước khi xóa, worker đọc lại yêu cầu, kiểm tra realm và ID. Sau khi Keycloak xác nhận `User not found`, worker xóa subject thô và ghi `completed_at`. Dấu băm vẫn chặn token cũ. Có thể khởi động lại sau mất kết nối kể cả khi Keycloak đã xóa nhưng DB chưa ghi nhận. Công cụ cũ `erase-identity.mjs` vẫn hỗ trợ xử lý từng yêu cầu. Tránh ghi subject vào lịch sử lệnh.

Mỗi đợt ghi một dòng JSON. `pending` và `oldest_seconds` đo số lượng và tuổi hàng cũ nhất của issuer trước đợt. `completed`, `failed`, `skipped` đếm số hàng đã xóa, gặp lỗi hoặc đã được xử lý ở lượt khác. Với `--once`, mã thoát 0 là đợt thành công, 1 còn hàng lỗi, 2 báo lỗi cấu hình hoặc không đọc được hàng chờ. Cảnh báo khi tiến trình dừng, `status` khác `ok` hoặc tuổi hàng vượt thời hạn xử lý. Kiểm tra quyền DB, issuer và kết nối Keycloak, sau đó chạy lại. Đối soát tổng số hàng chờ bằng `SELECT count(*) FROM deleted_accounts WHERE completed_at IS NULL` để phát hiện hàng của issuer khác sau đổi cấu hình.

**Thử trong lab biệt lập.** Dùng [geo-load51](LOAD_TEST.md#khởi-tạo) với đúng ba biến `COMPOSE_PROJECT_NAME`, `CAPSULE_SMOKE_API`, `CAPSULE_SMOKE_ISSUER` của lab và chỉ có tài khoản mẫu. Tạo yêu cầu xóa từ tài khoản thử qua API. Chạy `node scripts/erasure-worker.mjs --once --isolated-lab` hai lần. Với đúng một yêu cầu, lượt đầu có `completed=1`, lượt sau có `pending=0`. Chế độ này từ chối stack mặc định và môi trường có `ERASURE_CLIENT_SECRET` hoặc `CAPSULE_SMOKE_PASSWORD`.

## Production

`compose.production.yaml` chạy độc lập, không ghép với Compose lab. Sao chép `.env.production.example` thành `.env.production.local` được Git bỏ qua. Dùng secret manager khi triển khai, image bất biến theo digest, danh tính riêng cho migration, runtime, API ký link, worker xóa phiên bản, và quản trị Keycloak. Không dùng lại bucket, key, mật khẩu, realm hoặc mạng của beta.

1. Cấp PostGIS, Redis riêng cho GEO và jobs, broker Kafka riêng, topic `capsule.events.v1`, bucket S3 private đã bật versioning và TLS cho endpoint tải/đọc. Bảo vệ broker trong mạng riêng hoặc qua proxy mTLS. Dùng TLS với kiểm tra chứng chỉ cho DB và Redis. Cấu hình owner/grants cho tài khoản chạy migration và runtime.
2. Dựng realm `capsules` riêng sau HTTPS gateway, yêu cầu TLS, SMTP thật và kiểm tra gửi/nhận. Bật Verify email, Register, Forgot password, chống brute force và kiểm tra tên đăng nhập như lab. Dùng public client `capsule-mobile`, PKCE S256, redirect chính xác `com.geotimecapsule.app://oauthredirect`, audience `capsule-api`. Cấp thêm public client `capsule-web-deletion` cho trang web, yêu cầu PKCE S256, audience `capsule-api`, direct grants và implicit flow tắt. Chỉ cho phép redirect URL HTTPS chính xác kết thúc bằng `/delete-account`, web origin chính xác của trang đó. Không import tài khoản demo. Không mở admin API ra ngoài.
3. Định tuyến `/v1/`, `/invite`, `/invite.js`, `/privacy`, `/support`, `/delete-account`, `/delete-account.js` đến API. Đặt mail hỗ trợ thật, giới hạn tải và tốc độ ở gateway. Che query strings, Authorization và nội dung request khỏi log. Đặt 3 biến URL công khai trên EAS production. Kiểm tra bằng `docker compose --env-file .env.production.local -f compose.production.yaml config -q`. Không in cấu hình đã nội suy.
4. Sao lưu mã hóa ngoài máy cho PostgreSQL ứng dụng và Keycloak, version snapshot media, bản cấu hình realm đã loại secret và digest image. Đặt lịch, thời hạn giữ, kiểm tra restore và quyền đọc backup. Diễn tập lab bằng `node scripts/restore-lab.mjs --offline-lab` khi không có người thử. Lệnh tạm ngừng API, worker, Keycloak và MinIO, khôi phục hai DB vào tên ngẫu nhiên và media vào container tạm, so số hàng và digest rồi khởi động lại. Bản diễn tập không được dùng làm bản backup lưu dài hạn.
5. Chạy `node scripts/rollout-lab.mjs` kiểm tra thứ tự image cũ, mới, cũ, mới bằng API tạm không mở cổng host. Trong production, chặn traffic nếu quay về bản trước chưa có chính sách xóa, chặn và gỡ nội dung. Giữ migration cộng thêm. Khôi phục bản có chính sách tương đương và kiểm tra lại quyền đọc trước mở traffic.
6. Theo dõi Prometheus nội bộ. Kiểm tra luật bằng `promtool test rules alerts.test.yaml` trong `infra/prometheus`. Cấu hình Alertmanager và kênh trực sự cố thật trước phát hành. Tín hiệu render JS chỉ hoạt động trong phiên đăng nhập có mạng. Khi có quyền Google Play Reporting, đặt lịch chạy `node scripts/android-vitals.mjs` với OAuth ngắn hạn `PLAY_REPORTING_TOKEN`. Exit 1 báo bất thường crash hoặc ANR 24 giờ, exit 2 báo không đọc được dữ liệu. Chuyển cả hai về hệ thống trực. [API bất thường Google Play](https://developers.google.com/play/developer/reporting/reference/rest/v1beta1/anomalies/list).

Không phát hành khi chưa đạt các điều kiện trong [hồ sơ review](STORE_REVIEW.md).
