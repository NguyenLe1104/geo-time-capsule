# Task Board — Geo Time Capsule

Bảng theo dõi tập trung cho quy trình phát triển đa-agent (hoặc 1 agent dự phòng). Mọi feature lớn, thay đổi DB/API hoặc công việc chia song song đều đi qua bảng này và có file chi tiết trong [`tasks/`](tasks/_TEMPLATE.md).

## Tài liệu nguồn chuẩn (không nhân bản)

- **Quy tắc bắt buộc & phân quyền:** [AGENTS.md](../../AGENTS.md) · [geo-capsule-engineering](../../.agents/skills/geo-capsule-engineering/SKILL.md) · [github-pr-autopilot](../../.agents/skills/github-pr-autopilot/SKILL.md)
- **Prompt điều phối (AI Tech Lead):** [ORCHESTRATOR.md](ORCHESTRATOR.md)
- **PRD, kiến trúc & roadmap tổng:** [PROJECT_PLAN.md](../../PROJECT_PLAN.md) · [architecture.md](../../.agents/skills/geo-capsule-engineering/references/architecture.md)
- **Lịch buổi chi tiết (01–45 + backlog):** [IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md)
- **Nhật ký build APK & nghiệm thu thiết bị:** [PROJECT_STATUS.md](../../PROJECT_STATUS.md)
- **Hợp đồng sống:** [openapi.yaml](../../backend/openapi.yaml) · [schema.sql](../../backend/internal/store/schema.sql)
- **Quyết định & lịch sử:** [DECISIONS.md](DECISIONS.md) · [CHANGELOG.md](CHANGELOG.md)

## Quy ước trạng thái

| Trạng thái | Ý nghĩa | Ai được chuyển vào |
|---|---|---|
| `BACKLOG` | Ý tưởng / hạng mục chưa phân tích chi tiết | Human (PO) / Tech Lead |
| `PLANNING` | Đang phân tích phạm vi, dependency và chia file `TASK-xxx.md` | Tech Lead (`Codex` hoặc `Antigravity`) |
| `READY` | Đã có `TASK-xxx.md` và được Human (PO) duyệt phạm vi & Acceptance Criteria | Human (PO) |
| `IN PROGRESS` | Đang triển khai bởi đúng 1 `Primary Owner`, không trùng file với task khác | Primary Owner |
| `REVIEW` | Đã hoàn tất code, qua `verify.ps1`, đã điền `Completion Report`, chờ review chéo | Primary Owner |
| `BLOCKED` | Tạm dừng do thiếu dependency, thiết bị thật hoặc dịch vụ ngoài | Primary Owner / Tech Lead |
| `DONE` | Đã qua review độc lập (`ai-reviewed`), CI `Checks` xanh, đã squash-merge vào `master` (tự động qua PR Autopilot hoặc Human PO xác nhận) | PR Autopilot (sau khi merged) / Human (PO) |

> **Chế độ dự phòng 1 agent:** Nếu không có Codex, `Antigravity` có thể đảm nhận mọi vai trò (`Tech Lead`, `Backend`, `Mobile`). Khi đó bước `REVIEW` bắt buộc chạy trong **một phiên chat mới (fresh session)** chỉ đọc `TASK-xxx.md` và `git diff`.

---

## 1. Active Board (Đang xử lý / Sắp triển khai)

*Mỗi khi đưa một mục từ Backlog sang `PLANNING`, tạo file `docs/management/tasks/TASK-xxx.md` từ [`_TEMPLATE.md`](tasks/_TEMPLATE.md) và gắn link tại cột ID.*

| ID | Task | Track | Primary Owner | Reviewer | Dependencies | Status | Ghi chú |
|---|---|---|---|---|---|---|---|
| — | *(Chưa có task mới trên board — chốt commit phần code hiện tại trên `feature/sent-drafts` rồi tạo `TASK-001`)* | — | — | — | — | — | Xem mục 2 & 3 bên dưới |

### Công việc chưa commit trên nhánh `feature/sent-drafts` (cần chốt trước khi chạy `TASK-001`)

- Tuần 4–5 (thông báo push/worker, beta HTTPS, mẫu hộp theo dịp, gửi hộp đáp lại, thẻ Polaroid) và mã nguồn Tuần 6–7 (**Hẹn mở ở hai nơi**, buổi 26–33) đang nằm trong working tree.
- Việc cần làm trước khi bắt đầu vòng task mới: chạy `verify.ps1 -Smoke`, đối chiếu trạng thái buổi 26–33 trong [IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md), rồi commit/merge sạch để làm nền sạch cho `git diff` theo task.

---

## 2. Blocked — Chờ thiết bị thật / dịch vụ ngoài

Các hạng mục mã nguồn đã triển khai nhưng cần xác nhận trên thiết bị thật, hai mạng khác nhau, nhóm thử thật hoặc cấu hình Firebase (đối chiếu [IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md) và [PROJECT_STATUS.md](../../PROJECT_STATUS.md)).

| Tham chiếu buổi | Hạng mục | Track | Owner dự kiến | Status | Blocker hiện tại |
|---|---|---|---|---|---|
| Buổi 02, 14 | Nghiệm thu APK MVP (GPS thật, camera, mic, phát audio, geofencing nền) | Mobile / QA | Human + Antigravity | `BLOCKED` | Chờ điện thoại Android thật (LDPlayer lỗi GPS & thiếu camera) |
| Buổi 10, 18–21, 25 | Chia sẻ lời mời Zalo/Messenger, thử beta HTTPS 2 máy / 2 mạng & nhóm thử mới | QA / Product | Human | `BLOCKED` | Chờ 2 điện thoại thật và người thử ngoài LAN |
| Buổi 17 | Nhận & bấm push notification Android thật | Mobile / Infra | Human + Codex | `BLOCKED` | Chờ cấu hình Firebase (`GOOGLE_SERVICES_JSON`) & FCM V1 cho EAS |
| Buổi 34–35 | Nghiệm thu **Hẹn mở ở hai nơi** trên 2 máy thật & 1 cặp mới | QA / Product | Human | `BLOCKED` | Chờ 2 thiết bị thật cài cùng APK beta HTTPS |

---

## 3. Backlog (Chuẩn bị phát hành công khai & sau buổi 45)

Nguồn gốc từ [IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md). Khi chọn làm, Tech Lead tách thành cặp `TASK-xxx` (Backend/API trước, Mobile UI sau nếu có thay đổi hợp đồng).

| Tham chiếu buổi | Hạng mục | Track dự kiến | Owner gợi ý (2 agent) | Status |
|---|---|---|---|---|
| Buổi 36 | Tự đăng ký, xác minh email và khôi phục mật khẩu qua Keycloak (giữ lời mời sau xác thực) | Infra / Mobile | Codex → Antigravity | `BACKLOG` |
| Buổi 37 | API xóa tài khoản và dữ liệu (DB + dọn media S3) | Backend / DB | Codex | `BACKLOG` |
| Buổi 38 | Luồng yêu cầu xóa tài khoản từ app & trang web, trang riêng tư & hỗ trợ | Mobile / Web | Antigravity | `BACKLOG` |
| Buổi 39 | API & dữ liệu báo cáo hộp và quyền xem báo cáo của người vận hành | Backend / DB | Codex | `BACKLOG` |
| Buổi 40 | Chặn người gửi và giới hạn tần suất gửi lời mời | Backend + Mobile | Codex → Antigravity | `BACKLOG` |
| Buổi 41 | Trọn luồng báo cáo từ người dùng đến xử lý vận hành | Fullstack | Codex + Antigravity | `BACKLOG` |
| Buổi 42 | Hạ tầng Production, tách secret/storage, diễn tập backup & restore | Infra / Backend | Codex | `BACKLOG` |
| Buổi 43 | Cảnh báo lỗi/crash, diễn tập phát hành và rollback | Infra / Mobile | Codex + Antigravity | `BACKLOG` |
| Buổi 44 | Kiểm thử Android mở rộng (chữ phóng to, TalkBack, quyền vị trí nền trên nhiều máy) | Mobile / QA | Antigravity + Human | `BACKLOG` |
| Buổi 45 | Chuẩn bị bản review store và chốt phạm vi refactor UI theo phản hồi beta | Product / Mobile | Human + Antigravity | `BACKLOG` |
| Sau buổi 45 | Ghi âm & lưu Hộ chiếu cho Hẹn mở ở hai nơi; nhắc kỷ niệm; hộp nhóm; chuỗi 2–3 điểm; QR quán/CLB; iPhone thật; refactor UI | Product | Theo ưu tiên | `BACKLOG` |

---

## 4. Mốc đã hoàn thành (Tham chiếu lịch sử)

| Mốc | Tóm tắt | Status | Bằng chứng |
|---|---|---|---|
| MVP + Tuần 1 (01, 03–05) | Nền tảng Compose, Keycloak PKCE, khóa kép PostGIS, Media MinIO, Redis GEO, Kafka/Asynq, Hộp đến v1 | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#kiểm-tra-lại-lab-và-phiên-đăng-nhập) |
| Tuần 2 (06–09) | Tài khoản beta, tạo & nhận lời mời, màn nhận lời mời qua link/mã | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-2--tài-khoản-beta-và-lời-mời) |
| Tuần 3 (11–13, 15) | Hộp đã gửi, xem lại trước khi chôn, lưu nháp chữ theo tài khoản, gửi lại cùng ID khi mất phản hồi | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-3--hộp-đã-gửi-bản-nháp-và-gửi-lại) |
| Tuần 4–5 (16, 22–24) | Mở & xem lại hộp, cấp lại link media, 3 mẫu theo dịp, gửi hộp đáp lại, thẻ Polaroid (qua kiểm tra lab & LDPlayer) | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-5--tạo-lý-do-để-quay-lại-và-rủ-bạn-bè) |
