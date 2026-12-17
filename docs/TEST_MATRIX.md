# Buổi 46 · Ma trận kiểm thử

16/12/2026 · master 160097f · Chỉ ghi kết quả của buổi này. “Lab” là kiểm thử backend qua HTTP, “Node” dùng module hoặc adapter giả, “tĩnh” là đọc mã. Không suy ra nghiệm thu APK từ ba loại bằng chứng này.

## Buổi 50 · Android tự động

Xem [cách chạy lại](ANDROID_E2E.md) và [kết quả trên APK](../PROJECT_STATUS.md#buổi-50--17122026). Các ca mô phỏng và API được ghi riêng.

## Bổ sung sau đánh giá · Buổi 47–49

- Node và Go kiểm tra lỗi kép SecureStore khi khởi động lại, thay đổi phiên, chuyển trang, giới hạn và con trỏ.
- Smoke so sánh thứ tự và quyền với API cũ. `discard-lab.mjs` kiểm tra hàng đợi và các phiên bản tệp. `recovery.mjs` xem offset Kafka cùng lịch trong Redis. `pagination-load.mjs` kiểm tra chèn giữa trang và đo tải.
- [Chi tiết và giới hạn trên thiết bị](../PROJECT_STATUS.md#buổi-4649--16122026). Các mục V1–V7 bên dưới là bằng chứng gốc.

## Nhật ký thực thi

| Mã | Lệnh hoặc phép kiểm | Kết quả |
|---|---|---|
| V1 | powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 | **FAIL**, exit 1. Go Windows 1.26.3 thiếu cgo cho race. gofmt, luật import, go vet, golangci-lint (0 issue), npx.cmd tsc --noEmit và npx.cmd expo lint qua |
| V2 | Trong backend, go test -cover -count=1 ./... | Exit 0. Coverage câu lệnh theo package bên dưới |
| V3 | Docker golang:1.26, mount backend chỉ đọc tại /src, go test -race -count=1 ./... | Container gtc46-race-b exited 0 theo docker inspect. capsule, transport, worker đều ok. store và cmd không có file test. Lần chạy race riêng với --rm cũng exit 0. Dừng lần thử lại verify -Scope backend do Docker CLI treo sau khi container gofmt kết thúc, không có kết quả tổng cho lần thử lại |
| V4 | Node 24.16.0, node --test scripts/*.test.mjs | 46/46 qua, 0 bỏ qua. Gồm cả test công cụ vận hành |
| V5 | Node đọc GET và POST /v1 trong backend/internal/transport/{http,safety}.go và backend/openapi.yaml | 40 cặp method + path mỗi bên, hiệu hai chiều rỗng. Không so toàn bộ DTO |
| V6 | Node stdin dùng typescript.transpileModule như scripts/mobile-regressions.test.mjs:10–28, nạp src/data/session.ts, api.ts và src/domain/capsule.ts | Tái hiện A46-01 và A46-04. Không ghi script vào repo. Hai lần chạy bên dưới |
| V7 | Docker Compose 5.1.4, project gtcaudit46f71, build api, up, migrate, kafka-init, storage-init, capsule seed, scripts/smoke.mjs | Các init và seed exit 0. Lần đầu fetch failed qua cổng 28080. Chạy lại smoke() thành công exit 0 qua relay nội bộ. Xem chi tiết dưới đây |
| V8 | LDPlayer9, ldconsole.exe runninglist và adb.exe devices | Không có instance chạy hoặc thiết bị kết nối. Không mở phiên cũ chưa xác định dữ liệu. Không chạy APK |

V2 đo được internal/capsule 62,2%, internal/transport 53,0%, internal/worker 26,9%, internal/store và cmd/capsule đều 0%. Không cộng coverage của smoke vào Go. Chưa đo tỷ lệ bao phủ dòng của TypeScript.

V6 dùng SecureStore bằng Map, refresh giả thành công nếu còn token, hàm hủy lịch giả, fetch giữ phản hồi cho đến sau clearSession. Với lỗi xóa khóa deletion, kết quả là `clear rejected`, `old response accepted true`, `restart restored true`. Chạy đối chứng không tiêm lỗi cho `old response accepted true`, `restart restored false`. Các bước chi tiết ở [backlog](BUG_BACKLOG.md).

V7 dùng volume riêng, Keycloak 28081, MinIO 29000, push ngoài tắt. API và worker healthy sau khởi động. Đặt CAPSULE_SMOKE_ISSUER trỏ realm capsules của lab và CAPSULE_SMOKE_API trỏ loopback 28180. Relay TCP qua `docker exec -i gtcaudit46f71-worker-1 nc api 8080`. Không kiểm chứng đường vào trực tiếp 28080 hoặc HTTPS beta. Không dùng -Smoke mặc định vì script trỏ stack 18080 có sẵn.

## Độ phủ theo luồng

| Luồng và điểm vào | Bằng chứng thực có | UX, ca biên hoặc tích hợp còn thiếu |
|---|---|---|
| AuthGate, _layout, +native-intent, invite | V7 PKCE, V4 callback OAuth giữ lời mời, V6 phiên trễ | Đăng nhập lạnh và đổi tài khoản khi browser lỗi, điều hướng quay lại sau link |
| index, explore, bản đồ và radar | V7 discovery, radar, quyền đọc, V4 logic push, tĩnh A46-02/08 | GPS kém, từ chối quyền, dữ liệu cũ khi quay lại, đếm polling |
| create, drafts, gửi lại | V7 tạo nháp, publish mất phản hồi, V4 mẫu nháp và dọn local | Force-stop giữa ghi tệp và lưu metadata, camera, mic, thiếu bộ nhớ |
| sent-invitations, invite | V7 lời mời, gửi, bỏ nháp. Tĩnh A46-05/06 | Mất ACK rồi /me lỗi, nút thử lại, kiểm tệp và object version |
| inbox, capsule/[id], trả lời | V7 12 yêu cầu mở đồng thời, trạng thái mở, phân tách người nhận, trả lời, media ký 60 giây và unsigned 403 | UX rỗng, offline, cấp lại link sau hết hạn thực. Chưa bật CAPSULE_SMOKE_EXPIRE_MEDIA |
| passport, polaroid/[id] | V7 passport qua Kafka, V4 export module Polaroid và logic audio | Lưu JPEG, chia sẻ, ẩn chi tiết, âm thanh và quyền thư viện thật |
| journeys/index và new | V4 kiểm đầu vào, V7 nhóm, ba chặng, quyền, gửi lặp và QR API | Camera quét mã thật, quán đông, QR đầy hoặc thu hồi khi offline |
| meetups/index, new, [id] | V7 thời gian, hai điểm, ghi chú bất biến, audio, 12 lượt thăm đồng thời, hết hạn và ký ức đôi | Hai người, hai mạng, lệch GPS và quay lại khi mất sóng |
| profile, báo cáo, chặn, kiểm duyệt, xóa tài khoản | V4 dọn dữ liệu, receipt và phục hồi sau restart, V2 test transport, V5 route | Chưa chạy E2E vai trò moderator, xóa Keycloak và mọi phiên bản S3, lỗi lưu trữ thật |
| Nhắc kỷ niệm, nearby-alerts, notification-routes | V4 năm nhuận, hủy lịch, đổi chủ thiết bị và hủy request. V7 đầu vào thông báo | Push thật, chạm thông báo khi khóa máy, geofence nền, reboot |
| PostgreSQL/PostGIS, outbox, Redis, Kafka, Asynq, S3 | V7 luồng kết hợp, V3 test handler. Tĩnh A46-03/05/07 | Mất Redis, backlog Kafka, redelivery sau crash, DB cũ, tải dài, khôi phục backup |
| Vận hành và khả năng tiếp cận | V4 test công cụ, V7 health nội bộ | Alert qua dịch vụ thật, TLS, rollback, TalkBack, chữ lớn, iOS, Android thật |

Nguồn kiểm thử chính là scripts/smoke.mjs:381–503, scripts/smoke-journeys.mjs:109–133, scripts/mobile-regressions.test.mjs:63–888 và backend/internal/worker/worker_test.go:62–81. Các ca thiết bị của TASK-003 và TASK-006 vẫn mở.
