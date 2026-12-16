# TASK-002 · Luồng an toàn trong app
## 1. Overview
Buổi 36–41, 43–44 trong kế hoạch phát hành công khai. Phạm vi do chủ dự án yêu cầu ngày 15/12/2026.

## 2. Owner
- Track — Mobile UI
- Primary Owner — Mobile
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Giữ lời mời qua đăng nhập, giải thích đăng ký và khôi phục, mở trang trợ giúp, xác nhận xóa, báo cáo, chặn, ghi lỗi hiển thị không chứa dữ liệu riêng. Không xuất bản lên store hoặc dùng dữ liệu người dùng thật để thử.

## 4. Files / Modules
`src/app/`, `src/presentation/`, `src/data/` (trừ `api.ts`), `src/core/`, `scripts/mobile-regressions.test.mjs`. Tài liệu quản lý do điều phối viên cập nhật.

## 5. Dependencies
Giao diện đã chốt với TASK-001. `api.requestDeletion("DELETE")` trả `{status:"pending"}`, `api.reportCapsule(id, reason)` với spam, abuse hoặc other, `api.blockSender(id)` và `api.reportCrash()` đều trả `{status:"ok"}`. Trang GET `/privacy`, `/support`, `/delete-account` trên API origin. Mã lỗi account_deleted, rate_limited.

## 6. Acceptance Criteria
Chỉ xóa sau xác nhận rõ ràng, dọn dữ liệu cục bộ đúng tài khoản. Nút báo cáo và chặn hoạt động từ màn mở. Không ghi log nội dung, dùng Zod qua API. Giữ bất biến AGENTS.md và ghi rõ tương thích.

## 7. Testing
Kiểm tra ca thành công, lỗi và biên. Chạy verify.ps1 -Smoke -Export toàn nhánh. Ghi riêng các ca cần máy thật.

## 8. Status
`REVIEW`

## 9. Completion Report
- **Triển khai** — Thêm hành động an toàn trên chi tiết hộp và Hồ sơ, dọn dữ liệu theo tài khoản, điều hướng hỗ trợ và màn phục hồi lỗi.
- **Tệp** — src/app/{_layout,profile}.tsx, src/presentation/{auth,capsule-detail,capsule-safety,polaroid,support-links}.tsx, src/data/{account-deletion,drafts,push,push.native,session,support}.ts, scripts/mobile-regressions.test.mjs
- **Quyết định** — Xem [ADR-008](../DECISIONS.md) và [runbook](../../RELEASE_RUNBOOK.md).
- **Kiểm thử** — `verify.ps1 -Smoke -Export` qua 9/9. node --test scripts/mobile-regressions.test.mjs scripts/draft-templates.test.mjs qua 30/30, gồm callback OAuth, chặn, xử lý mất phản hồi và dữ liệu bản nháp.
- **Còn chờ** — Chưa có máy vật lý, không kết luận về geofence, TalkBack hoặc thông báo nền.
- **Tương thích** — APK cũ vẫn dùng được API cũ. Cài APK mới để xem các nút mới.
- **Tiếp theo** — TASK-003, nghiệm thu Android
- **Review độc lập** — Vòng 1 yêu cầu xử lý mất cả hai phản hồi và đăng ký push hoàn tất muộn. Đã bổ sung receipt theo phiên và kiểm thử đổi tài khoản. Vòng 2 yêu cầu xử lý trường hợp máy chủ chưa nhận được POST. Đã giữ bản nháp, yêu cầu xác nhận lại và giới hạn ba lần kiểm tra định kỳ. APK fe66aae5 đã thử lỗi 503 trước và sau khi server xử lý, giữ bản nháp ở lần đầu và đăng xuất ở lần hai. Chờ kết luận cuối trên PR.
