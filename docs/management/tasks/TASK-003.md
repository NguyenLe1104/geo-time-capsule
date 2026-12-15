# TASK-003 · Danh tính, vận hành và nghiệm thu Android
## 1. Overview
Buổi 36, 42–45 trong kế hoạch phát hành công khai. Phạm vi do chủ dự án yêu cầu ngày 15/12/2026.

## 2. Owner
- Track — Infra
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Đăng ký và khôi phục qua email lab, cấu hình production riêng, backup, khôi phục, cảnh báo và rollback. Chuẩn bị APK, tài khoản review, hồ sơ store, ghi bằng chứng Android và quyết định UI. Không xuất bản lên store hoặc dùng dữ liệu người dùng thật để thử.

## 4. Files / Modules
`infra/`, `compose*.yaml`, `.env*.example`, `.gitignore`, `scripts/` (trừ `smoke*.mjs`, `release*.mjs`, `mobile-regressions.test.mjs`), `eas.json`, `app.config.ts`, `docs/`, `README.md`, `PROJECT_STATUS.md`, `IMPLEMENTATION_PLAN.md`. Tài liệu quản lý do điều phối viên cập nhật.

## 5. Dependencies
Docker, EAS, ADB. Tích hợp TASK-001/002 trước khi dựng bản review.

## 6. Acceptance Criteria
Thử email, khôi phục vào vùng cô lập, diễn tập rollback, kiểm tra luật cảnh báo. Đối chiếu APK trên nhiều thiết bị, TalkBack, cỡ chữ và GPS nền. Tách hạng mục thiếu dịch vụ hoặc thiết bị thật. Giữ bất biến AGENTS.md và ghi rõ tương thích.

## 7. Testing
Kiểm tra ca thành công, lỗi và biên. Chạy verify.ps1 -Smoke -Export toàn nhánh. Ghi riêng các ca cần máy thật.

## 8. Status
`BLOCKED`

## 9. Completion Report
- **Triển khai** — Keycloak SMTP lab, profile review-lab, cấu hình production độc lập, kiểm tra backup, cảnh báo lỗi và tài liệu store.
- **Tệp** — compose*.yaml, infra/{prometheus,keycloak,beta}, .env.production.example, app.config.ts, eas.json, scripts/{lab-access,lab-email,erase-identity,erase-identity.test,restore-lab,rollout-lab,android-vitals,android-vitals.test}.mjs, docs, README.md, IMPLEMENTATION_PLAN.md, PROJECT_STATUS.md
- **Quyết định** — Xem [ADR-008](../DECISIONS.md) và [runbook](../../RELEASE_RUNBOOK.md).
- **Kiểm thử** — `verify.ps1 -Smoke -Export` qua 9/9. lab-email qua đăng ký và khôi phục, promtool qua 5 luật, android-vitals.test và erase-identity.test qua 4/4, restore-lab khớp 11 bảng và tệp, rollout-lab qua 4 lần khởi động.
- **Còn chờ** — Thiếu máy thật, tài khoản Play Reporting và hạ tầng thật, chưa có người thử beta. Xem hồ sơ store.
- **Tương thích** — Dùng lab-access.mjs với realm lab cũ. Production yêu cầu cấu hình URL HTTPS và dịch vụ ngoài.
- **Tiếp theo** — Xác nhận thực địa, đánh giá lại UI theo bằng chứng.
- **Review độc lập** — Vòng 2 đã xác nhận công cụ admin phân biệt lỗi gateway và không tìm thấy tài khoản. Hồ sơ nghiệm thu còn chờ thiết bị thật.
