# Buổi 52–59 · Tài khoản, gửi hộp và tương tác

[Kết quả kiểm thử](../PROJECT_STATUS.md#buổi-5259--17122026) · [Hợp đồng API](../backend/openapi.yaml) · [Quy trình vận hành](RELEASE_RUNBOOK.md#xóa-danh-tính-keycloak)

## Thử từ ứng dụng

Dùng Alice làm người gửi, Bob làm người nhận và Charlie làm người ngoài. Tài khoản kiểm duyệt cần vai trò realm `capsule-moderator`. Dùng tài khoản thử riêng cho mọi thao tác xóa.

| Buổi | Cách thử | Kết quả cần thấy |
|---|---|---|
| 52 | Bob chặn Alice, vào Hồ sơ → Đã chặn rồi bỏ chặn. | Chặn cắt quan hệ bạn bè và ngăn liên hệ. Lượt chặn từ hộp chưa mở chỉ hiện thời gian chặn. Lượt chặn cũ thiếu thời gian sẽ hiện một phần mã chặn. Sau bỏ chặn cần kết bạn lại. Xóa tài khoản có biên nhận riêng trên máy chủ. |
| 53 | Khi có mạng, chọn Bob và xem lại hộp có ảnh và audio. Ngắt mạng, xác nhận gửi, mở Bản nháp rồi kết nối lại. | Thử lại bằng cùng ID. Tạm dừng giữ bản nháp. Đổi sang Charlie không được tiếp tục hộp của Alice. |
| 54 | Bob vào Thông báo trước và sau giờ mở. Chọn hộp rồi mở lại danh sách. | Hộp mới và đến giờ có dấu đọc riêng. Lịch sử vẫn dùng được khi tắt push. Đến giờ vẫn phải thỏa điều kiện vị trí. |
| 55 | Tìm trong Hộp đến và Hộp đã gửi theo một phần tiêu đề hoặc tên tài khoản chính xác. Lọc trạng thái, đảo thứ tự giờ mở. | Mỗi trang tối đa 25 mục. Chỉ hộp đã mở mới hiện và cho lọc theo tên người gửi. Charlie không tìm được hộp riêng của Bob. Chủ điểm QR không thể tìm danh tính người tham gia qua đây. |
| 56 | Alice gửi yêu cầu từ Bạn bè. Bob chấp nhận rồi tạo hộp cho Alice. Thử hủy yêu cầu, từ chối và xóa bạn. | Chỉ một quan hệ giữa hai người. Tạo hộp từ danh sách điền sẵn người nhận. |
| 57 | Trong Hồ sơ → Chỉnh sửa hồ sơ, đổi tên hiển thị, biểu tượng, phạm vi chia sẻ và quyền nhận yêu cầu. | Sáu biểu tượng có sẵn. Tên đăng nhập giữ nguyên. Hồ sơ mặc định riêng tư, có thể chia sẻ với bạn bè. |
| 58 | Bob mở hộp, chọn cảm xúc, thêm lời nhắn, thử sửa và xóa. Alice kiểm tra Hộp đã gửi. | Có bốn cảm xúc, lời nhắn tối đa 500 ký tự. Người cùng mở hộp công khai chỉ thấy phản hồi của mình. Hộp QR địa điểm không nhận phản hồi. |
| 59 | Báo cáo một hộp thử. Người kiểm duyệt vào Hồ sơ → Kiểm duyệt, xử lý báo cáo và thử hạn chế rồi khôi phục quyền gửi. | Tài khoản thường bị từ chối trên API quản trị. Người bị hạn chế vẫn có thể đọc, báo cáo, chặn hoặc xóa tài khoản. |

### Giới hạn ẩn danh khi chặn

Khi chặn từ hộp chưa mở, danh sách Đã chặn không cung cấp tên hoặc ID tài khoản người gửi. Việc chặn cũng xóa quan hệ bạn bè. Nếu hai bên đã kết bạn, người chặn có thể suy ra người gửi bằng cách so sánh danh sách bạn bè trước và sau.

### Khi mạng chập chờn

Chỉ hộp đã được xác nhận mới vào hàng đợi. Phải có mạng để kiểm tra tài khoản nhận trước bước xem lại. Lời mời đang chờ người gửi xác nhận vẫn là nháp. Hàng đợi tự chạy khi ứng dụng ở phía trước và phiên còn hợp lệ. Ứng dụng kiểm tra trạng thái máy chủ trước khi gửi lại. Tệp tải xong được ghi nhận riêng, tệp đang tải dở bắt đầu lại từ đầu.

Khi vừa mở app, mỗi lần xác định tài khoản qua `/me` có giới hạn 30 giây. Hàng đợi cần xác định đúng tài khoản trước khi gửi. Thử lại sau 5, 15, 60 và 180 giây. Khi bị giới hạn tần suất, mỗi lượt đợi ít nhất 60 giây. Sau bốn lượt hoặc khi gặp lỗi cần can thiệp, vào Bản nháp để xử lý. Tạm dừng không thu hồi yêu cầu đã tới máy chủ.

## Chạy lại kiểm thử

Mở PowerShell riêng ở thư mục gốc, dùng Node 24, Docker Compose và project `geo-load51` trống theo [hướng dẫn lab](LOAD_TEST.md#khởi-tạo). Chỉ dùng tài khoản mẫu trong lab biệt lập. Các lệnh thử có tạo và xóa tài khoản, hộp và media.

```powershell
$env:COMPOSE_PROJECT_NAME = 'geo-load51'
$env:COMPOSE_FILE = 'compose.yaml;compose.load.yaml'
$env:CAPSULE_SMOKE_API = 'http://127.0.0.1:28082'
$env:CAPSULE_SMOKE_ISSUER = 'http://127.0.0.1:28081/realms/capsules'
$env:LOAD_GEO_PORT = '6379'

node scripts/load/realm.mjs
docker compose build api minio
docker compose up -d --no-build --wait --wait-timeout 240 api worker
node --test scripts/*.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke -Export
node scripts/release-lab.mjs
npx.cmd expo export --platform ios --output-dir .expo/ci-59-ios
```

Để thử riêng worker, tạo yêu cầu xóa từ một tài khoản tạm qua ứng dụng hoặc API của lab. Chạy `node scripts/erasure-worker.mjs --once --isolated-lab` hai lần. Với một yêu cầu hợp lệ, lần đầu hoàn tất một hàng và lần sau hết việc. Chi tiết kiểm tra và cấu hình trong [hướng dẫn xóa danh tính](RELEASE_RUNBOOK.md#xóa-danh-tính-keycloak).

## Thứ tự cập nhật

1. Sao lưu rồi chạy migration bổ sung trong `backend/internal/store/schema.sql`. Cập nhật API và worker Go trước khi phát bản cài mới. Định dạng phản hồi cũ được giữ nguyên. APK cũ có thể chỉ hiện lỗi chung khi tài khoản bị hạn chế gửi.
2. Gán quyền kiểm duyệt cho tài khoản vận hành. Đặt thông tin truy cập DB và Keycloak của worker xóa bên ngoài ứng dụng. Cấu hình `node scripts/erasure-worker.mjs --watch` thành dịch vụ riêng theo hướng dẫn vận hành. Worker này thực hiện xóa thật.
3. Tạo bản cài mới trỏ vào đúng môi trường. Kiểm tra lại với hai máy và hai mạng. Export chỉ kiểm tra đóng gói JavaScript và tài nguyên. Cần thử riêng vòng đời ứng dụng, lưu trữ, quyền, GPS và media trên thiết bị.
