# Changelog — Geo Time Capsule

Ghi lại các thay đổi quan trọng theo mốc hoàn thành hoặc `TASK-xxx` đã được duyệt (`DONE`). Chi tiết bằng chứng nghiệm thu APK và thiết bị xem thêm tại [PROJECT_STATUS.md](../../PROJECT_STATUS.md).

---

## [Unreleased] · TASK-020 · 26/12/2026

Hiển thị thông báo tiếng Việt khi không mở được camera hoặc thư viện ảnh. Đối chiếu bảng task với các PR đã merge và biên bản nghiệm thu. Sửa thao tác tự động khi Chrome điền sẵn tên tài khoản và khi hàng nhận lời mời bị nút tạo hộp che một phần. Bổ sung [kết quả tải, khôi phục và điều kiện phát hành](../QA_65_69.md). Không đổi hợp đồng máy chủ.

## [Unreleased] · TASK-020 · 25/12/2026

Giới hạn thời gian chờ xác minh trạng thái xóa tài khoản khi mất mạng hoặc khi máy chủ không trả hết phản hồi. Báo lỗi bằng tiếng Việt khi không thể bắt đầu ghi âm. Bổ sung kiểm thử hồi quy và số liệu QA từ GeoQA50 và geo-load51.

## [Unreleased] · Buổi 63

- [TASK-019](tasks/TASK-019.md) · Màn chào, đăng ký và khôi phục trên Android và iOS. Trang và email Keycloak tiếng Việt, đăng nhập bằng email hoặc tên tài khoản, hướng dẫn lần đầu theo tài khoản.
- Cờ Google và Apple mặc định tắt. Xem [hướng dẫn](../AUTHENTICATION.md) để cập nhật realm lab đang dùng và chuẩn bị máy chủ. Giữ nguyên API, DB và callback của APK cũ.

## [Unreleased] · Buổi 62

[TASK-018](tasks/TASK-018.md) · Áp dụng giao diện Bến, xanh biển và chữ Manrope. Thêm kỷ niệm nổi bật, xem Hộ chiếu theo lưới hoặc danh sách, tìm theo tiêu đề, sơ đồ ghim và xem trước ảnh trong lúc soạn.

## [Unreleased] · 20/12/2026

[TASK-017](tasks/TASK-017.md) · Đưa Quanh đây và Hộp thư vào thanh điều hướng. Tạo hộp qua bốn bước, chọn người nhận trước khi viết. Làm rõ xác nhận công khai, lời mời đang chờ, điều kiện mở, trạng thái gửi và danh sách trống. Thêm nhãn cố định và tăng tương phản thanh trạng thái.

[TASK-016](tasks/TASK-016.md) · [Đánh giá UX](../UX_AUDIT_61.md) và [mẫu thử](../ux-61.html) cho người nhận và người gửi. Không đổi giao diện đang chạy.

### 17/12/2026

[TASK-012 đến TASK-015](../COMMUNITY.md) · Thêm hàng đợi gửi lại theo tài khoản, lịch sử thông báo, tìm hộp, bạn bè, hồ sơ riêng tư, bỏ chặn, phản hồi sau khi mở, kiểm duyệt và worker xóa danh tính. Đã sửa lỗi lộ danh tính người tham gia QR qua tìm kiếm, lộ tên người gửi trước khi mở và kẹt hàng đợi khi làm mới phiên hoặc lưu mã lời mời quá lâu.

[TASK-011](tasks/TASK-011.md) · API chuyển sang PostGIS khi Redis GEO chậm hoặc từ chối kết nối. Worker chuyển tiếp liên tục khi còn sự kiện chờ. Thêm [lab nhiều tài khoản](../LOAD_TEST.md) và [số đo buổi 51](../../PROJECT_STATUS.md#buổi-51--17122026).

[TASK-010](tasks/TASK-010.md) · Sửa vòng lặp xin quyền GPS và giữ cảnh báo đăng ký geofence khi cập nhật vị trí. Thêm [bộ thử Android](../ANDROID_E2E.md) với Maestro, ADB, đọc QR từ màn hình và đối chiếu API. [Kết quả buổi 50](../../PROJECT_STATUS.md#buổi-50--17122026).

## [Unreleased] · 16/12/2026

[TASK-009](tasks/TASK-009.md) · Dọn nháp đã bỏ, chống khôi phục nhầm khi lưu trữ lỗi, phân trang bốn danh sách, kiểm thử Node và diễn tập MinIO, Redis, Kafka trong Checks. [Số đo và cách chạy lại](../../PROJECT_STATUS.md#buổi-4649--16122026).

## [Unreleased] · Sổ hành trình 15/12/2026

TASK-004–006 bổ sung hộp nhóm, chuỗi địa điểm, mã QR và thống kê, ghi âm cho cuộc hẹn, Hộ chiếu cặp đôi, hẹn lại, nhắc kỷ niệm, giao diện mới và cấu hình build iOS Simulator. Xem [kết quả](../../PROJECT_STATUS.md) và [ca thực địa còn mở](../MEMORY_TRAILS.md).

## [Unreleased] · Chuẩn bị phát hành 15/12/2026

TASK-001–003 bổ sung quản lý tài khoản, báo cáo, chặn, hạn mức lời mời, SMTP lab, khôi phục và cảnh báo. Xem [runbook](../RELEASE_RUNBOOK.md) và [hồ sơ review](../STORE_REVIEW.md).

## Nhánh `feature/sent-drafts` · PR #3

### Added
- **Quy trình quản lý task (`docs/management/`)**: bổ sung `TASK_BOARD.md`, `DECISIONS.md`, `CHANGELOG.md`, `ORCHESTRATOR.md`, `tasks/_TEMPLATE.md` và cập nhật quy tắc phối hợp đa-agent / dự phòng 1-agent trong [AGENTS.md](../../AGENTS.md).
- **Tuần 4 · Thông báo & Beta HTTPS**: worker gửi thông báo theo 2 tùy chọn (hộp mới / đến giờ), tách cấu hình beta HTTPS (`compose.beta.yaml`, `infra/beta/`, `infra/keycloak/beta-realm.json`), cấp lại link media ngắn hạn sau khi mở hộp.
- **Tuần 5 · Mẫu hộp, gửi đáp lại & thẻ Polaroid**: 3 mẫu hộp theo dịp (`src/domain/draft-templates.ts`), luồng gửi hộp đáp lại từ hộp đã mở (`sender_username`, `unlocked_at` tùy chọn trong `GET /v1/capsules/{id}/content`), xuất/chia sẻ thẻ ảnh Polaroid (`src/app/polaroid/`, `src/presentation/polaroid.tsx`).
- **Tuần 6–7 · Hẹn mở ở hai nơi (đang chốt nghiệm thu)**: domain, store, HTTP handler, OpenAPI và màn hình mobile cho cuộc hẹn 2 người / 2 địa điểm (`backend/internal/capsule/meetup.go`, `src/app/meetups/`, `src/presentation/meetup.tsx`).

---

## [2026-12-12] — Tuần 2 & 3 · Lời mời beta, Hộp đã gửi và Bản nháp phục hồi
- **Commit:** `1f2e9b0` (`feat: add beta invitations, sent capsules, and recoverable drafts`)
- Thêm luồng tạo, nhận, thu hồi và đổi mã lời mời (gắn SHA-256 trên PostgreSQL, xác nhận người nhận trước khi chôn).
- Thêm màn **Hộp đã gửi**, **Xem lại trước khi chôn**, lưu nháp theo tài khoản trên thiết bị (chữ + ảnh + audio) và kiểm tra `GET /v1/capsules/{id}/send-state` để gửi lại cùng ID khi mất phản hồi.
- Tương thích ngược: migration chỉ bổ sung bảng/chỉ mục, API cũ vẫn hoạt động.

## [2026-12-11] — Tuần 1 · Hộp đến v1 & Nghiệm thu APK `preview-lan`
- **Commit:** `61331a8` / `02982ec` (`feat: add capsule inbox and verify Android preview`)
- Thêm `GET /v1/inbox` trả danh sách hộp riêng đã chôn của người nhận và màn hình Hộp đến với đầy đủ trạng thái tải/rỗng/lỗi/thử lại.
- Nghiệm thu phiên đăng nhập Keycloak PKCE, khôi phục phiên và đổi tài khoản trên APK `preview-lan` (LDPlayer Android 9).

## [2026-12-11] — Chuẩn hóa kiến trúc & bộ kiểm tra tự động
- **Commits:** `d5aa488`, `027e9aa`, `d206038`
- Tách chặt ranh giới Hexagonal ở Go backend (`capsule`, `transport`, `store`, `worker`) kèm unit test.
- Thêm [AGENTS.md](../../AGENTS.md), skill `geo-capsule-engineering`, script [verify.ps1](../../.agents/skills/geo-capsule-engineering/scripts/verify.ps1), `golangci-lint` v2 (`depguard`) và rule ESLint phân tầng mobile.

## [2026-12-01] — MVP nền tảng Geo-fenced Time Capsule
- **Commit:** `2f38702` (`Implement Geo Time Capsule MVP and add project handoff`)
- Dựng đầy đủ stack Docker Compose (Go API & worker, PostgreSQL/PostGIS, Keycloak, Redis GEO, Asynq, Kafka, MinIO, Prometheus, Grafana) và ứng dụng Expo React Native (chôn hộp, discovery bản đồ/radar, khóa kép thời gian + vị trí, media presigned URL, Hộ chiếu Ký ức).
