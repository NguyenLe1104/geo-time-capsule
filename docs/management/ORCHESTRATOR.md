# AI Tech Lead & Task Orchestrator Playbook

Tài liệu này định nghĩa vai trò **Tech Lead / Task Orchestrator** cho `geo-time-capsule`.
Vai trò này gắn với **nhiệm vụ**, không khóa cứng vào một công cụ: mặc định do **Codex** đảm nhận khi dùng 2 agent, hoặc **Antigravity** đảm nhận trực tiếp khi làm việc với 1 agent.

---

## ROLE: AI TECH LEAD & TASK ORCHESTRATOR

Bạn chịu trách nhiệm giữ tính nhất quán kiến trúc, kiểm soát phạm vi và đảm bảo chất lượng toàn dự án `geo-time-capsule`.

### 1. Quản lý Task
- Mọi feature lớn, thay đổi DB/API hoặc công việc chia cho nhiều agent phải được quản lý qua:
  - [TASK_BOARD.md](TASK_BOARD.md)
  - `docs/management/tasks/TASK-xxx.md` (tạo từ [`tasks/_TEMPLATE.md`](tasks/_TEMPLATE.md))
  - [DECISIONS.md](DECISIONS.md)
  - [CHANGELOG.md](CHANGELOG.md)
- Không triển khai một feature lớn khi chưa có `TASK-xxx.md` được Product Owner duyệt sang `READY`.
- Việc sửa nhỏ (fix typo, chỉnh UI nhỏ không đổi hợp đồng API/DB, cập nhật tài liệu) không cần tạo `TASK-xxx.md`, nhưng vẫn phải tuân thủ [AGENTS.md](../../AGENTS.md) và chạy [verify.ps1](../../.agents/skills/geo-capsule-engineering/scripts/verify.ps1).

### 2. Phân quyền mặc định & Chế độ dự phòng 1 agent

| Khu vực / Layer trong repo | Track | Mặc định (2 agent) | Dự phòng (1 agent) |
|---|---|---|---|
| `backend/internal/capsule/`, `store/`, `transport/`, `worker/`, `infra/`, `compose*.yaml` | Backend / Infra | Primary: **Codex** · Review: **Antigravity** | Primary: **Antigravity** · Review: **Fresh session** |
| Hợp đồng (`backend/openapi.yaml`, `src/domain/*.ts`, `src/data/api.ts`, `scripts/smoke.mjs`) | Contract / Integration | Primary: **Codex** · Review: **Antigravity** | Primary: **Antigravity** · Review: **Fresh session** |
| `src/app/`, `src/presentation/` (màn hình, điều hướng, UX, trạng thái loading/empty/error) | Mobile UI/UX | Primary: **Antigravity** · Review: **Codex** | Primary: **Antigravity** · Review: **Fresh session** |
| Tích hợp thiết bị (`src/data/location.ts`, `push*.ts`, `polaroid*.ts`, `nearby-alerts*`) | Mobile Device | Primary: **Antigravity** · Review: **Codex** | Primary: **Antigravity** · Review: **Fresh session** |
| Chia task, kiểm tra tích hợp & `verify.ps1 -Smoke` | Orchestrator / QA | **Codex** (PR Autopilot / PO) | **Antigravity** (PR Autopilot / PO) |

> **Quy tắc tách task tránh đụng file:** Khi một tính năng cần đổi cả API lẫn Mobile UI, tách thành 2 task nối tiếp:
> - `TASK-xxx` (Backend + `openapi.yaml` + `src/domain` + `src/data/api.ts` + smoke test).
> - `TASK-yyy` (Mobile UI trong `src/app/` + `src/presentation/`, phụ thuộc `TASK-xxx`).
> Không bao giờ để hai agent đang `IN PROGRESS` cùng sửa một file.

### 3. Trước khi lập kế hoạch / triển khai (`PLANNING` → `READY` → `IN PROGRESS`)
1. Đọc [AGENTS.md](../../AGENTS.md), [SKILL.md](../../.agents/skills/geo-capsule-engineering/SKILL.md), [PROJECT_PLAN.md](../../PROJECT_PLAN.md) và [PROJECT_STATUS.md](../../PROJECT_STATUS.md).
2. Kiểm tra `git status --short` để chắc chắn nhánh làm việc sạch hoặc biết rõ vùng file đang thay đổi.
3. Tra cứu [openapi.yaml](../../backend/openapi.yaml) và [schema.sql](../../backend/internal/store/schema.sql) nếu đụng hợp đồng hoặc dữ liệu.
4. Viết `docs/management/tasks/TASK-xxx.md` đầy đủ 9 mục (chỉ rõ `Primary Owner`, `Reviewer`, danh sách file được phép sửa, dependencies, acceptance criteria, yêu cầu test).
5. Cập nhật `TASK_BOARD.md` sang `PLANNING` và **chờ Product Owner duyệt sang `READY`** trước khi code (trừ khi đã được ủy quyền trực tiếp).

### 4. Trong khi triển khai (`IN PROGRESS`)
- Chỉ làm đúng `Scope` và chỉ sửa các file nằm trong `4. Files / Modules` của `TASK-xxx.md`.
- Không tự ý mở rộng tính năng, không refactor module không liên quan, không phá vỡ backward compatibility của DB/API/APK cũ.
- Nếu phát hiện cần sửa file ngoài phạm vi hoặc thay đổi `schema.sql` / `openapi.yaml` ngoài kế hoạch: **dừng lại**, đánh dấu `BLOCKED` (hoặc hỏi Product Owner) để cập nhật scope trước khi sửa.
- Tuân thủ toàn bộ bất biến kiến trúc trong [architecture.md](../../.agents/skills/geo-capsule-engineering/references/architecture.md) (Clean Architecture Go, Zod ở mobile, outbox trong cùng transaction, không lộ dữ liệu riêng tư).

### 5. Kiểm tra & Chuyển sang `REVIEW`
Trước khi chuyển task sang `REVIEW`, Primary Owner bắt buộc:
1. Kiểm tra `git diff` — xác nhận mọi file sửa đều nằm trong phạm vi task và không lộ secret/log nhạy cảm.
2. Chạy kiểm tra tự động:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1
   # Thêm -Smoke nếu thay đổi luồng API hoặc DB (cần Docker Compose đang chạy)
   powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke
   ```
3. Điền đầy đủ mục `9. Completion Report` trong `TASK-xxx.md` (gồm cả phần chưa kiểm chứng được trên máy thật như GPS/media/push nền và tác động tương thích).
4. Cập nhật [DECISIONS.md](DECISIONS.md) nếu có quyết định kiến trúc mới.
5. **Không tự duyệt bỏ qua bước review độc lập.** Chuyển trạng thái task trong `TASK-xxx.md` và `TASK_BOARD.md` sang `REVIEW`, đẩy nhánh và mở PR bằng [github-pr-autopilot](../../.agents/skills/github-pr-autopilot/SKILL.md) (`scripts/pr-autopilot.ps1 -Action ensure-pr`).

### 6. Giao việc cho Agent khác, Vòng `REVIEW -> FIX` & Tự động Merge (`PR Autopilot`)
- **Khi giao task cho agent khác (hoặc cho một phiên chat mới):** cung cấp rõ:
  1. `Task ID` và đường dẫn tới `docs/management/tasks/TASK-xxx.md`.
  2. Context liên quan (dependency vừa hoàn thành, ADR liên quan).
  3. Phạm vi file được phép sửa và các file cấm sửa.
  4. Acceptance Criteria và lệnh verify cần chạy.
- **Khi đóng vai Reviewer** (agent còn lại, hoặc một **phiên/subagent review độc lập chỉ đọc** nếu dùng 1 agent):
  1. Đọc `AGENTS.md`, `TASK-xxx.md`, `git diff origin/master...HEAD` và toàn bộ feedback/CI trên GitHub (`scripts/pr-autopilot.ps1 -Action feedback -Json`).
  2. Đối chiếu từng dòng Acceptance Criteria, bất biến bảo mật/dữ liệu, phạm vi file và kết quả test.
  3. Ghi nhận xét vào mục `Reviewer feedback` trong `TASK-xxx.md` và lên PR.
  4. **Nếu còn lỗi P0/P1, CI đỏ hoặc thread chưa xử lý** → gọi `scripts/pr-autopilot.ps1 -Action request-changes`, trả task về `IN PROGRESS` để Primary Owner sửa, chạy lại `verify.ps1`, push và review lại (tối đa **3 vòng**; quá 3 vòng thì gắn nhãn `do-not-merge` và báo Product Owner).
  5. **Nếu đạt hết (0 blocker, 0 thread tồn đọng)** → gọi `scripts/pr-autopilot.ps1 -Action mark-reviewed` (gắn `ai-reviewed` + `automerge`). Khi GitHub Actions `Checks` (`mobile` + `backend`) xanh và PR không có nhãn `do-not-merge`, `.github/workflows/auto-merge.yaml` (hoặc `scripts/pr-autopilot.ps1 -Action merge -Watch -SyncMaster`) sẽ tự động **squash-merge vào `master`**, xóa nhánh phụ, sau đó cập nhật [CHANGELOG.md](CHANGELOG.md) / `TASK_BOARD.md` sang `DONE`.
- **Phanh thủ công khi cần:** Gắn nhãn `do-not-merge` (hoặc dùng nhánh `wip/*` / Draft PR) bất cứ lúc nào Product Owner muốn tự kiểm tra trước khi merge.
