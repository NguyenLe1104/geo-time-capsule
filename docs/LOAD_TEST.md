# Buổi 51 · Tải đồng thời trong lab

Chạy ở thư mục gốc bằng **PowerShell riêng**, Node 24 và Docker Compose hỗ trợ `!override`. Đã thử với Compose 5.1.4. Lab `geo-load51` dùng ảnh backend, mạng, volume và cổng loopback riêng. Push ra ngoài bị tắt. Dùng dữ liệu demo có sẵn, không truyền mật khẩu hoặc cấu hình production vào phiên này. Xem [kết quả và giới hạn](../PROJECT_STATUS.md#buổi-51--17122026).

## Khởi tạo

Dùng project trống cho một lần đo mới. Keycloak chỉ nạp realm khi tạo lần đầu. File tạo ra trong `.artifacts/load/` chứa tài khoản demo và được Git bỏ qua. Không đưa file này lên máy chủ.

```powershell
$env:COMPOSE_PROJECT_NAME = 'geo-load51'
$env:COMPOSE_FILE = 'compose.yaml;compose.load.yaml'
$env:CAPSULE_SMOKE_API = 'http://127.0.0.1:28082'
$env:CAPSULE_SMOKE_ISSUER = 'http://127.0.0.1:28081/realms/capsules'
$env:LOAD_GEO_PORT = '6379'

node scripts/load/realm.mjs
docker compose build api minio
docker compose up -d --no-build --wait --wait-timeout 240 api worker
docker compose run --rm --no-deps seed
docker compose ps
docker compose exec -T redis-geo redis-cli ZCARD capsules:public:geo
```

Chờ có 99 hộp công khai trong chỉ mục. Hộp thứ 100 của seed chỉ dành cho Bob. API dùng cổng 28082, Keycloak 28081 và MinIO 29000. Dừng tại bước gặp lỗi. Không dùng kết quả nếu chưa nạp đủ dữ liệu.

## Đo và kiểm tra quyền

```powershell
node --test scripts/load.test.mjs
node scripts/load/run.mjs --isolated-lab discovery
node scripts/load/run.mjs --isolated-lab stalled
foreach ($n in 5,20,50,100) {
  node scripts/load/run.mjs --isolated-lab flow $n
  if ($LASTEXITCODE) { throw "Lỗi ở mức $n" }
}
```

- `discovery` chạy 20 tài khoản × 20 lượt. Mỗi phản hồi phải khớp toàn bộ 40 thẻ của lần đọc đầu tiên và p95 dưới 300 ms. So sánh SHA-256 giữa các lượt cùng dữ liệu.
- `stalled` tạm giữ lệnh Redis GEO trong lab tối đa 8 giây, tự khôi phục kể cả khi script bị ngắt. Ngưỡng hồi quy cho 5 yêu cầu là p95 dưới 1 giây. Ngưỡng này giúp bắt lỗi chờ socket 5 giây.
- `flow` đăng nhập Keycloak qua PKCE theo nhóm 5 trước khi đo. Mỗi người chôn một hộp radar cho người kế tiếp rồi thử gửi lại. Mọi người cùng kiểm tra Hộp đến, Khám phá, 404 của người ngoài, 403 trước mở, mở hộp, mở lại, đọc nội dung và chờ Hộ chiếu. Tọa độ là dữ liệu tổng hợp. Mỗi nhóm dùng một mã ngẫu nhiên riêng.
- PostgreSQL phải có đúng một lượt mở và một mục Hộ chiếu của đúng người nhận cho mỗi hộp, cùng ba sự kiện đã chuyển đi gồm chôn, đến giờ và mở. Kiểm tra trong khoảng 30 lượt, cách nhau một giây. Sai điều kiện, lỗi HTTP ngoài dự kiến hoặc vượt ngưỡng làm lệnh trả mã lỗi.
- Số liệu tính từ lần gửi đến khi đọc xong JSON. Phân vị lấy mẫu theo thứ hạng gần nhất, làm tròn lên mili giây. Tốc độ tính từ yêu cầu đầu tới phản hồi cuối, gồm thời gian chờ giữa các lần đọc Hộ chiếu. Độ trễ hiển thị Hộ chiếu tính từ phản hồi mở, gồm yêu cầu mở lại, đọc nội dung và thăm dò mỗi 500 ms. Không tính đăng nhập, đọc hồ sơ, làm nóng và truy vấn đối soát.

## Thử mất kết nối Redis

Chuyển riêng API lab sang cổng Redis không có dịch vụ. Worker tiếp tục chạy. Chạy trước smoke để dữ liệu công khai không thay đổi giữa các lần đo.

```powershell
try {
  $env:LOAD_GEO_PORT = '6380'
  docker compose up -d --no-build --no-deps --wait api
  if ($LASTEXITCODE) { throw 'Không khởi động được API' }
  node scripts/load/run.mjs --isolated-lab discovery
  if ($LASTEXITCODE) { throw 'Kiểm tra PostGIS thất bại' }
} finally {
  $env:LOAD_GEO_PORT = '6379'
  docker compose up -d --no-build --no-deps --wait api
}
```

## Kiểm tra và dọn lab

```powershell
powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke
```

Kiểm tra `docker compose ls -a` trước khi dọn. Lệnh sau xóa cả dữ liệu tổng hợp của **riêng geo-load51**. Đóng phiên PowerShell sau đó để bỏ các biến lab.

```powershell
docker compose -p geo-load51 -f compose.yaml -f compose.load.yaml down --volumes
```
