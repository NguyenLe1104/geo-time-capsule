# TASK-011 · Buổi 51 · Tải đồng thời và độ trễ Hộ chiếu

## 1. Overview
Tiếp tục theo yêu cầu của PO ngày 17/12/2026 sau buổi 50. Đo tải với nhiều tài khoản thật trong lab cô lập. Tái hiện và sửa lỗi có bằng chứng, ghi rõ giới hạn trước phát hành.

## 2. Owner
- **Track** Backend / Infra
- **Primary Owner** Codex
- **Reviewer** Fresh session
- **Approver** Human (Product Owner)

## 3. Scope
- Dựng Compose và dữ liệu tổng hợp riêng. Đo nhiều mức tải, đối chiếu PostgreSQL, Redis GEO, xử lý sự kiện và Hộ chiếu.
- Mỗi hộp chỉ mở một lần cho mỗi người. Người ngoài nhận 404. Radar ẩn tâm. PostGIS và đồng hồ DB quyết định quyền mở. Outbox cùng giao dịch và xử lý lặp an toàn. Không ghi token, vị trí chính xác hoặc nội dung.
- Ngoài phạm vi có triển khai production, thay đổi hợp đồng, migration, APK và thử thiết bị.

## 4. Files / Modules
- `.gitignore`, `compose.load.yaml`, `scripts/load/*.mjs`, `scripts/load.test.mjs`.
- `backend/internal/store/*.go`, `backend/internal/worker/*.go`, `backend/cmd/capsule/main.go`, `backend/internal/capsule/service*.go` chỉ khi có lỗi tái hiện được.
- `README.md`, `PROJECT_STATUS.md`, `IMPLEMENTATION_PLAN.md`, `docs/LOAD_TEST.md`, `docs/management/TASK_BOARD.md`, `docs/management/CHANGELOG.md`, `docs/management/tasks/TASK-011.md`.
- Chỉ đọc `backend/openapi.yaml`, `backend/internal/store/schema.sql`, `scripts/smoke.mjs`, `scripts/recovery.mjs`.

## 5. Dependencies
PR #8 đã merge vào master. Docker Compose, Node và Keycloak lab. PO chỉ định Codex tiếp tục buổi 51.

## 6. Acceptance Criteria
- [x] Đo p95 và lỗi đến 100 phiên riêng, kiểm tra mốc Khám phá 20 client / 100 hộp dưới 300 ms khi có Redis và khi dự phòng.
- [x] Đối chiếu quyền, mở lại, nội dung, số sự kiện và Hộ chiếu. Có kiểm thử hồi quy cho lỗi đã sửa.
- [x] Giữ bất biến ở mục 3, tương thích dữ liệu và APK hiện có. Ghi rõ giới hạn số đo và điều kiện cho production.

## 7. Testing
- [x] Node tests, kiểm thử đồng thời và đối chiếu DB.
- [x] verify.ps1 -Smoke. Bước diễn tập recovery.mjs chạy trong job backend của Checks trên máy CI riêng.
- Thiết bị thật không thuộc phạm vi.

## 8. Status
`REVIEW`

## 9. Completion Report
- Đã sửa giới hạn chờ Redis GEO trong API và nhịp chuyển tiếp outbox ở worker. Không đổi hợp đồng, DB hay APK. Cần triển khai lại API và worker để nhận sửa đổi. Không có ADR mới.
- File thay đổi theo mục 4, gồm main.go, worker.go, worker_test.go, compose.load.yaml, ba script trong scripts/load, scripts/load.test.mjs, .gitignore và các tài liệu. Không đổi store hoặc service.
- Node qua 77/77. TestRelayPending tái hiện giới hạn 50 sự kiện và lỗi tiếp tục sau khi hủy, sau sửa qua cả bốn ca. Bài stalled từ 5.009 xuống 227 ms. Khi mất kết nối có lần 304 ms trước khi bỏ thử lại, sau sửa cả ba lượt dưới 300 ms.
- verify.ps1 -Smoke qua 8 bước, Go 1.26 trong Docker. Bốn đợt tải cuối qua 2.490 yêu cầu. Đối soát đúng 175 lượt mở và 525 sự kiện. [Bằng chứng, so sánh và giới hạn](../../../PROJECT_STATUS.md#buổi-51--17122026).
- Chưa triển khai production. Cần thử tải kéo dài trên hạ tầng thật, media và thiết bị trước khi phát hành. Theo dõi xử lý hàng đợi và tải PostGIS khi Redis gặp sự cố.
- Review độc lập và kết quả CI được ghi trên PR của nhánh perf/session-51-load.
