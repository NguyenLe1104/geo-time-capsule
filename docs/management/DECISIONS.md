# Architecture & Process Decisions (ADR Log)

Ghi lại các quyết định kiến trúc và quy trình quan trọng của `geo-time-capsule` để mọi agent và phiên làm việc mới không tự ý thay đổi trái ngược quyết định cũ.

> Khi một task (`TASK-xxx.md`) tạo ra quyết định kiến trúc mới (đổi cấu trúc dữ liệu, cơ chế đồng bộ, thư viện native, bảo mật…), bổ sung một mục `ADR-xxx` ngắn ngay tại đây trước khi chuyển sang `REVIEW`.

---

## ADR-001 · Backend Go + PostgreSQL/PostGIS là nguồn sự thật duy nhất
- **Trạng thái:** Accepted
- **Bối cảnh:** Ứng dụng có khóa kép theo thời gian và vị trí, hộp riêng tư và đồng bộ bất đồng bộ.
- **Quyết định:** Mọi quyền đọc, kiểm tra giờ mở (`clock_timestamp()` trong PostgreSQL) và khoảng cách (`ST_DWithin` / PostGIS) đều do Go backend + PostgreSQL quyết định. Mobile chỉ hiển thị trạng thái từ API. Redis GEO, Kafka và Asynq chỉ là thành phần phụ trợ — khi gián đoạn có thể chậm hoặc cũ hơn nhưng không được trả kết quả sai.
- **Tham chiếu:** [PROJECT_PLAN.md](../../PROJECT_PLAN.md), [architecture.md](../../.agents/skills/geo-capsule-engineering/references/architecture.md)

## ADR-002 · Hexagonal / Clean Architecture cho Go backend & phân tầng chặt cho Expo Mobile
- **Trạng thái:** Accepted
- **Bối cảnh:** Cần giữ nghiệp vụ (`CanUnlock`, quyền riêng tư, trạng thái lời mời/cuộc hẹn) tách khỏi HTTP, database và giao diện để kiểm thử nhanh và tránh coupling.
- **Quyết định:**
  - Go: `backend/internal/capsule` chứa entity, rule, use case và port interface; không import `transport`, `store`, `worker`, pgx, redis, aws hay `net/http`. Bắt buộc kiểm tra tự động bằng `depguard` và `verify.ps1`.
  - Mobile: tách rõ `src/app` (route), `src/presentation` (UI/display state), `src/domain` (Zod/pure logic), `src/data` (API client, session, device). Mọi dữ liệu ngoài đi qua Zod; không gọi `fetch` trực tiếp trong màn hình. Kiểm tra tự động bằng `eslint.config.js`.
- **Tham chiếu:** [AGENTS.md](../../AGENTS.md), [architecture.md](../../.agents/skills/geo-capsule-engineering/references/architecture.md)

## ADR-003 · Xác thực OIDC/PKCE với Keycloak và lưu token an toàn
- **Trạng thái:** Accepted
- **Bối cảnh:** Cần đăng nhập an toàn trên mobile và tránh nhúng secret vào bundle Expo.
- **Quyết định:** Dùng Authorization Code + PKCE qua trình duyệt hệ thống với Keycloak; Go xác minh JWT qua JWKS (`iss`, `aud=capsule-api`, `exp`) và ánh xạ `(issuer, subject)` sang tài khoản ứng dụng. Access token chỉ giữ trong bộ nhớ, refresh token lưu trong `SecureStore`. Không đặt secret vào `EXPO_PUBLIC_*`.

## ADR-004 · Transactional Outbox + Idempotent Consumers
- **Trạng thái:** Accepted
- **Bối cảnh:** Phát sự kiện sang Kafka và đặt lịch Asynq có rủi ro dual-write và giao lại sự kiện (at-least-once).
- **Quyết định:** Ghi thay đổi trạng thái nghiệp vụ và dòng `outbox` trong cùng transaction PostgreSQL. Relay dùng `FOR UPDATE SKIP LOCKED`; consumer và job dùng `ON CONFLICT` và `TaskID` ổn định để chịu được phát lại.

## ADR-005 · Bảo vệ riêng tư & Media qua Presigned URL ngắn hạn
- **Trạng thái:** Accepted
- **Bối cảnh:** Tránh lộ sự tồn tại của hộp riêng tư, tọa độ hộp radar và tệp ảnh/audio chưa được phép mở.
- **Quyết định:** Người không phải người nhận nhận `404`. Discovery hộp radar bỏ tọa độ tâm và làm tròn khoảng cách/góc. Upload dùng presigned POST 5 phút; publish kiểm tra magic bytes và ghim `version_id`; URL đọc ký 60 giây và chỉ cấp sau khi đã có bản ghi unlock.

## ADR-006 · Expo Continuous Native Generation (CNG)
- **Trạng thái:** Accepted
- **Bối cảnh:** Dự án dùng Expo SDK 58 với cấu hình native qua `app.config.ts` và EAS build.
- **Quyết định:** Không tạo hoặc sửa tay `android/`, `ios/`, `.expo/`. Mọi thay đổi native đi qua `app.config.ts` và config plugin; cài gói mobile bằng `npx expo install` để khớp SDK.

## ADR-007 · Quy trình quản lý Task theo Vai trò (hỗ trợ 2 agent và dự phòng 1 agent)
- **Ngày:** 2026-12-14
- **Trạng thái:** Accepted
- **Bối cảnh:** Dự án cá nhân hiện dùng 2 agent (`Codex` và `Antigravity`), nhưng cần đảm bảo vẫn vận hành bình thường nếu sau này chỉ còn 1 agent, đồng thời không làm trùng lặp các tài liệu sẵn có (`PROJECT_PLAN.md`, `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md`, `openapi.yaml`, `schema.sql`).
- **Quyết định:**
  - Đặt toàn bộ quản lý task tại `docs/management/` (`TASK_BOARD.md`, `DECISIONS.md`, `CHANGELOG.md`, `ORCHESTRATOR.md`, `tasks/TASK-xxx.md`) và giữ nguyên các tài liệu gốc làm nguồn chuẩn.
  - Phân quyền mặc định theo thư mục (Backend/Contract cho `Codex`, Mobile UI/Device cho `Antigravity`), mỗi task có đúng 1 `Primary Owner` và cấm 2 agent sửa cùng file đồng thời.
  - Thiết kế theo **Vai trò (Role)** để khi chỉ còn 1 agent, agent đó đảm nhận được mọi track và dùng **phiên chat mới (fresh session)** cho bước `REVIEW` thay thế review chéo.
  - Chỉ bắt buộc tạo `TASK-xxx.md` cho feature lớn, thay đổi DB/API hoặc công việc chạy song song; việc sửa nhỏ làm trực tiếp theo [AGENTS.md](../../AGENTS.md) và `verify.ps1`.

---

## ADR-008 · Quyền đọc, báo cáo và xóa tài khoản

Ngày 15/12/2026 · TASK-001–003 · Đang review.

- PostgreSQL dùng `visible_capsules` để áp dụng cùng chính sách cho khám phá, radar, Hộp đến, Hộ chiếu, mở, đọc lại và push. Realm role `capsule-moderator` chỉ cho xem metadata báo cáo và quyết định xử lý.
- Hạn mức 20 mã thành công trong một phút tính chung tạo và đổi mã, khóa theo người gửi. Retry cùng dữ liệu không tiêu thêm lượt.
- Xóa dữ liệu quan hệ, lưu dấu băm chặn token cũ và ghi hàng đợi dọn tệp trong cùng transaction. Worker thử lại theo object key, kể cả phiên bản cũ và tải trễ. Danh tính Keycloak do công cụ vận hành đối chiếu từng yêu cầu. Không cấp quyền admin cho app.
- Rollback cần giữ chính sách quyền đọc tương đương. APK cũ thiếu các hành động an toàn. Thử lại trên máy thật trước khi phát hành.

## ADR-009 · Cấp hộp theo từng người và từng chặng

- **Ngày** 15/12/2026, TASK-004–006
- Mỗi chặng đang hoạt động là một hộp riêng dùng chung quy tắc thời gian, PostGIS, Hộp đến và Hộ chiếu. Việc mở, phát hành chặng sau và ghi outbox cùng giao dịch. Mỗi bộ hành trình, người nhận, số chặng chỉ có một hộp.
- Mã QR và lời mời có chung điểm nhận, khóa theo mã băm để tránh trùng. Khách QR không xuất hiện trong Hộp đã gửi. Chủ mã xem số liệu tổng hợp. Thu hồi dừng nhận mới, gỡ sau báo cáo ẩn cả hành trình.
- Hộ chiếu cặp đôi được đọc từ hai lượt ghé hợp lệ. Mỗi người niêm phong một phiên bản âm thanh riêng. Xóa cuộc hẹn đưa các khóa tệp vào hàng đợi dọn media. Các lịch kỷ niệm là tùy chọn trên máy và được hủy khi đăng xuất.
- Mẫu Sổ hành trình dùng chung màu xanh đậm, nền giấy sáng, điểm nhấn màu cam và biểu tượng chỉ hướng. Giữ nguyên tuyến điều hướng cũ, bổ sung trang hành trình và thẻ cặp đôi.

## ADR-010 · Hạn dọn nháp và phiên đăng nhập

- TASK-009, 16/12/2026. Mốc triển khai được chọn là 24 giờ từ lần bỏ đầu tiên. Với dấu bỏ có sẵn, thời hạn bắt đầu khi chạy migration. Trong thời gian này nháp vẫn bị ẩn và không thể chôn. Worker dọn theo lô 25, chỉ khớp ID và chủ của hộp chưa chôn, giữ dấu chống tạo lại. Dữ liệu, lời mời và việc xóa mọi phiên bản tệp trong media_erasure được xử lý cùng giao dịch. Lượt quét tiếp theo sau 10 phút xử lý upload trễ.
- MMKV chỉ lưu cờ chặn khôi phục. Phiên mới phải lưu thành công trong SecureStore và vẫn là phiên hiện tại để gỡ cờ. Nếu cả hai kho trên máy đều không ghi được, không có bảo đảm sau khi tiến trình bị tắt.

## ADR-011 · Phân trang tương thích APK cũ

- TASK-009, 16/12/2026. Không tham số vẫn trả mảng. Dùng limit từ 1 đến 50 để lấy items và next_cursor. App mới lấy 25 mục mỗi lần và đọc được mảng cũ. Luồng xóa tài khoản vẫn cần đủ mã lời mời.
- Hộp đến sắp theo giờ mở tăng dần. Đã gửi dùng giờ chôn, lời mời và hành trình dùng giờ tạo giảm dần. ID tăng dần phân biệt các hàng trùng giờ. Con trỏ chứa đường dẫn, thời gian và UUID. Máy chủ luôn xác định quyền từ phiên. Truy vấn lấy dư một hàng và chỉ tổng hợp tiến độ cho hành trình được chọn.

## ADR-012 · Danh tính, tương tác và gửi lại

- TASK-012 đến TASK-015, 17/12/2026. Giữ tên đăng nhập ổn định. Hồ sơ mặc định riêng tư, bạn bè chỉ thấy phần được chia sẻ. Mỗi cặp chỉ có một quan hệ. Chặn xóa quan hệ và bỏ chặn không khôi phục quan hệ cũ.
- Chỉ hiện hoặc lọc theo người gửi trong Hộp đến sau khi người nhận mở hộp. Mã lượt chặn là UUID ngẫu nhiên, tách khỏi ID người gửi. Lượt chặn cũ và lượt chặn từ hộp chưa mở không có tên hiển thị. Lịch sử thông báo dựa trên hộp còn được phép xem và đồng hồ máy chủ. Chỉ lưu dấu đã đọc. Phản hồi yêu cầu lượt mở, giới hạn giữa người mở và chủ hộp. Loại hộp QR địa điểm khỏi tìm kiếm của chủ địa điểm và luồng phản hồi để giữ ẩn danh.
- Hàng đợi lưu bản đã xác nhận theo chủ hộp, dùng lại ID và đối chiếu trạng thái máy chủ. Chỉ đồng bộ khi ứng dụng ở phía trước. Ghi tiến độ theo tệp hoàn tất nên tệp đang dở phải tải lại từ đầu.
- API kiểm tra quyền kiểm duyệt trên máy chủ. Tách thông tin đăng nhập quản trị Keycloak sang worker riêng, chỉ xử lý yêu cầu xóa đã commit và khớp danh tính. Xem [quy trình vận hành](../RELEASE_RUNBOOK.md#xóa-danh-tính-keycloak).

## Mẫu thêm quyết định mới

```markdown
## ADR-XXX · <Tiêu đề ngắn>
- **Ngày:** YYYY-MM-DD
- **Task:** TASK-XXX (nếu có)
- **Trạng thái:** Proposed | Accepted | Superseded by ADR-YYY
- **Bối cảnh:** <Vấn đề cần giải quyết>
- **Quyết định:** <Giải pháp đã chọn và phạm vi áp dụng>
- **Hệ quả / Đánh đổi:** <Tác động lên kiến trúc, tương thích APK/DB/API>
```
