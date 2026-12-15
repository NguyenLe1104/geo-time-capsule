# TASK-006 · Nghiệm thu đa nền tảng và QR
## 1. Overview
Backlog sau buổi 45 theo yêu cầu chủ dự án ngày 15/12/2026.

## 2. Owner
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Thêm thư viện hiển thị QR cục bộ, kiểm tra iOS, APK, chạy thử theo nhóm và chuẩn bị buổi thử tại quán/CLB. Không phát hành hoặc liên hệ bên ngoài.

## 4. Files / Modules
`docs/`, `README.md`, `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md`, `package.json`, `package-lock.json`, `eas.json`, `app.config.ts`, `infra/`, `scripts/check-platform*.mjs`, `scripts/restore-lab.mjs` (đối chiếu dữ liệu mới khi khôi phục). Điều phối viên cập nhật tài liệu.

## 5. Dependencies
TASK-004 và TASK-005, thiết bị và người tham gia thật cho nghiệm thu thực địa.

## 6. Acceptance Criteria
Xuất bundle hai nền tảng, kiểm tra thực tế phần có thiết bị. Ghi riêng bằng chứng tự động, QR, lab, máy ảo, iPhone và người thử thật. Không công bố số liệu chưa đo. Giữ kiến trúc, quyền riêng tư, tương thích app cũ.

## 7. Testing
Kiểm tra ca thành công, biên, lỗi và retry. Chạy verify.ps1 -Smoke -Export. Ghi rõ các ca thiết bị thực còn thiếu.

## 8. Status
`BLOCKED`

## 9. Completion Report
Đã build và cài APK lab, chạy QR, Hộ chiếu và hẹn lại. Đã build và kiểm tra gói iOS Simulator. Phục hồi DB và MinIO khớp. Chờ thiết bị thật, Mac và người thử QR tại quán. Chưa phát hành.

[Kết quả và lệnh đã chạy](../../../PROJECT_STATUS.md) · [Checklist nghiệm thu](../../MEMORY_TRAILS.md)
