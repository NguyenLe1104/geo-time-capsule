# Task Board — Geo Time Capsule

Bảng theo dõi tập trung cho quy trình phát triển đa-agent (hoặc 1 agent dự phòng). Mọi feature lớn, thay đổi DB/API hoặc công việc chia song song đều đi qua bảng này và có file chi tiết trong [`tasks/`](tasks/_TEMPLATE.md).

## Ưu tiên trước beta

Xem [checklist và tiêu chí nghiệm thu](../../PROJECT_PLAN.md) và [điểm tiếp tục](../../PROJECT_STATUS.md). Ưu tiên 65 giao diện → 66 người mới → 67 hiệu năng → 68 mất mạng → 69 phiên và quyền riêng tư. Tiếp theo là 70–75 chuẩn bị beta và phát hành. Trước khi triển khai, đối chiếu task cũ và lập task cho phạm vi mới theo quy trình bên dưới.

## Tài liệu nguồn chuẩn (không nhân bản)

- **Quy tắc bắt buộc & phân quyền:** [AGENTS.md](../../AGENTS.md) · [geo-capsule-engineering](../../.agents/skills/geo-capsule-engineering/SKILL.md) · [github-pr-autopilot](../../.agents/skills/github-pr-autopilot/SKILL.md)
- **Prompt điều phối (AI Tech Lead):** [ORCHESTRATOR.md](ORCHESTRATOR.md)
- **PRD, kiến trúc & roadmap tổng:** [PROJECT_PLAN.md](../../PROJECT_PLAN.md) · [architecture.md](../../.agents/skills/geo-capsule-engineering/references/architecture.md)
- **Lịch buổi chi tiết (01–61 + backlog):** [IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md)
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
| [TASK-001](tasks/TASK-001.md) | API tài khoản và an toàn | Backend | Codex | Fresh session | Lab | `DONE` | Buổi 37–41, 43 · PR #4 |
| [TASK-002](tasks/TASK-002.md) | Luồng an toàn trong app | Mobile UI | Mobile | Fresh session | TASK-001 | `DONE` | Buổi 36–41, 43–44 · PR #4 |
| [TASK-003](tasks/TASK-003.md) | Danh tính, vận hành và nghiệm thu Android | Infra | Codex | Fresh session | TASK-001 | `BLOCKED` | Buổi 36, 42–45 |
| [TASK-004](tasks/TASK-004.md) | Mở rộng hộp và Hẹn mở ở hai nơi | Backend | Codex | Fresh session | PR #4 | `DONE` | Sau buổi 45 · PR #5 |
| [TASK-005](tasks/TASK-005.md) | Mobile và giao diện sổ hành trình | Mobile | Codex | Fresh session | TASK-004 | `DONE` | Sau buổi 45 · PR #5 |
| [TASK-006](tasks/TASK-006.md) | Nghiệm thu đa nền tảng và QR | QA | Codex | Fresh session | TASK-004, TASK-005 | `BLOCKED` | Thiết bị và buổi thử QR |
| [TASK-007](tasks/TASK-007.md) | Buổi 46 · Audit toàn dự án | QA | Codex | Independent Reviewer | master 160097f | `DONE` | [Báo cáo](../AUDIT_REPORT.md) · PR #6 |
| [TASK-008](tasks/TASK-008.md) | Buổi 47 · Phiên, GPS, bản nháp và worker | Fullstack | Codex | Independent Reviewer | TASK-007 | `DONE` | PR #6 · Kiểm thử bổ sung tại TASK-009, còn nghiệm thu Android thật |
| [TASK-009](tasks/TASK-009.md) | Buổi 46–49 · Dọn nháp, phục hồi và phân trang | Fullstack | Codex | Fresh session | PR #6 | `DONE` | PR #7 · A46-05, A46-07, Kafka và CI |
| [TASK-010](tasks/TASK-010.md) | Buổi 50 · Android E2E | QA | Codex | Fresh session | PR #7 | `DONE` | PR #8 · [Kết quả APK](../../PROJECT_STATUS.md#buổi-50--17122026) · geofence độc lập chờ Android thật |
| [TASK-011](tasks/TASK-011.md) | Buổi 51 · Tải đồng thời | Backend / Infra | Codex | Fresh session | PR #8 | `DONE` | [Kết quả tải](../../PROJECT_STATUS.md#buổi-51--17122026) |
| [TASK-012](tasks/TASK-012.md) | Nghiệp vụ và hợp đồng 52–59 | Backend / Contract | Codex | Fresh session | PR #9 | `DONE` | Buổi 52–59 · PR #10 |
| [TASK-013](tasks/TASK-013.md) | Màn hình 52, 54–59 | Mobile UI | Mobile | Fresh session | PR #9 | `DONE` | Buổi 52–59 · PR #10 |
| [TASK-014](tasks/TASK-014.md) | Buổi 53 · Hàng đợi gửi khi mất mạng | Mobile Device | Offline | Fresh session | PR #9 | `DONE` | Buổi 52–59 · PR #10 |
| [TASK-015](tasks/TASK-015.md) | Buổi 52 · Tự động xử lý xóa danh tính | Infra | Erasure | Fresh session | PR #9 | `DONE` | Buổi 52–59 · PR #10 |
| [TASK-016](tasks/TASK-016.md) | Buổi 61 · Kiểm tra UX và thiết kế luồng | Product Design | Codex | Fresh session | bd95f50 | `DONE` | [Đánh giá](../UX_AUDIT_61.md) và [mẫu thử](../ux-61.html) · PR #11 |
| [TASK-017](tasks/TASK-017.md) | Buổi 61.1 · Sửa UX thực tế | Mobile | Codex | Fresh session | TASK-016 | `DONE` | Bảy điểm UX · PR #12 |
| [TASK-018](tasks/TASK-018.md) | Buổi 62 · Giao diện Bến | Mobile UI | Codex | Fresh session | TASK-017 | `DONE` | Xanh biển sâu và Manrope · PR #13 |
| [TASK-019](tasks/TASK-019.md) | Buổi 63 · Đăng nhập và đăng ký iOS, Android | Mobile, Keycloak | Codex | Fresh session | TASK-018 | `REVIEW` | [Lab và cấu hình Google, Apple](../AUTHENTICATION.md) · PR #14 · Chờ xác nhận iPhone và OAuth thật |
| [TASK-020](tasks/TASK-020.md) | Buổi 65–69 · Nghiệm thu trước beta | Mobile, QA | Codex | Fresh session | TASK-019 | `REVIEW` | [PR #15–16 · QA 26/12, còn ca chưa nghiệm thu](../QA_65_69.md) |

### Đối chiếu ngày 26/12/2026

PR #4–16 đã vào master, có ai-reviewed, automerge, CI thành công và không còn luồng nhận xét chưa xử lý. Đối chiếu mục 6 và 9 của từng phiếu với [bằng chứng QA](../QA_65_69.md). Bảng này ghi trạng thái hiện tại. Phiếu cũ giữ nguyên báo cáo ở thời điểm gửi review.

- TASK-001/002 và 004/005 hoàn tất phần triển khai. Nghiệm thu thiết bị, dịch vụ và QR thực địa tiếp tục ở TASK-003/006.
- TASK-012–015 hoàn tất phần hợp đồng, UI, hàng đợi và worker trong lab. Thử đổi mạng khi tải media và kiểm duyệt trên hai nền tảng vẫn thuộc đợt nghiệm thu.
- TASK-016–018 đã có audit, mẫu thử và kiểm tra APK. TASK-019 đã merge nhưng còn thiếu bằng chứng đăng nhập trên iPhone và nhà cung cấp thật. TASK-020 giữ REVIEW cho đợt lab, chưa đủ điều kiện phát hành.
- [Buổi 70–75](../../PROJECT_PLAN.md) đang chuẩn bị. Đã bắt đầu hồi quy và diễn tập hạ tầng. Còn chờ cấu hình push, duyệt nhận diện, môi trường HTTPS, hai máy thật, người thử và hồ sơ store.

### Nghiệm thu còn mở

Đã có APK lab và gói iOS Simulator. [Biên bản](../../PROJECT_STATUS.md) và [checklist thiết bị, store](../STORE_REVIEW.md). Chờ máy thật, phản hồi nhóm beta, dịch vụ production và danh tính Play Reporting cho TASK-003.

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

## 3. Backlog sau buổi 45

Đã triển khai trong TASK-004 và TASK-005. TASK-006 còn chờ máy Android thật, máy Mac, iPhone và người thử tại quán hoặc CLB. [Phiếu nghiệm thu](../MEMORY_TRAILS.md) · [Bằng chứng lab](../../PROJECT_STATUS.md).

---

## 4. Mốc đã hoàn thành (Tham chiếu lịch sử)

| Mốc | Tóm tắt | Status | Bằng chứng |
|---|---|---|---|
| MVP + Tuần 1 (01, 03–05) | Nền tảng Compose, Keycloak PKCE, khóa kép PostGIS, Media MinIO, Redis GEO, Kafka/Asynq, Hộp đến v1 | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#kiểm-tra-lại-lab-và-phiên-đăng-nhập) |
| Tuần 2 (06–09) | Tài khoản beta, tạo & nhận lời mời, màn nhận lời mời qua link/mã | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-2--tài-khoản-beta-và-lời-mời) |
| Tuần 3 (11–13, 15) | Hộp đã gửi, xem lại trước khi chôn, lưu nháp chữ theo tài khoản, gửi lại cùng ID khi mất phản hồi | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-3--hộp-đã-gửi-bản-nháp-và-gửi-lại) |
| Tuần 4–5 (16, 22–24) | Mở & xem lại hộp, cấp lại link media, 3 mẫu theo dịp, gửi hộp đáp lại, thẻ Polaroid (qua kiểm tra lab & LDPlayer) | `DONE` | [PROJECT_STATUS.md](../../PROJECT_STATUS.md#tuần-5--tạo-lý-do-để-quay-lại-và-rủ-bạn-bè) |
