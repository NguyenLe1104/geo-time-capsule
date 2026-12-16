# TASK-009 · Buổi 46–49 · Dọn nháp, kiểm thử phục hồi và phân trang
## 1. Overview
Hoàn tất A46-05, A46-07 và phần phục hồi của TASK-008. Chạy lại tự động các ca rủi ro trong CI và đo chi phí danh sách theo quy mô.
## 2. Owner
Primary Owner Codex (Fullstack). Mobile phụ trách các màn hình. Reviewer độc lập, PO yêu cầu triển khai buổi 46–49.
## 3. Scope
Chỉ dọn nháp người dùng đã bỏ, giữ dấu chặn gửi lại. Bảo toàn quyền đọc, thứ tự, JSON của APK cũ và thời gian máy chủ. Không xóa dữ liệu người dùng trên hệ thống đang chạy. Chặn tự khôi phục khi SecureStore lỗi cả xóa và ghi. Giữ nguyên OIDC, push và native dependencies.
## 4. Files / Modules
- Backend và hợp đồng của Codex gồm backend/internal/{capsule,transport,store}/ (Go, test, schema.sql), backend/openapi.yaml, src/data/api.ts, src/data/session.ts, src/domain/pagination.ts
- Mobile gồm src/app/inbox.tsx, src/app/sent-invitations.tsx, src/app/journeys/index.tsx, src/presentation/journey-card.tsx, src/presentation/list-pages.tsx, scripts/mobile-isolation.test.mjs, scripts/mobile-pagination.test.mjs và scripts/mobile-regressions.test.mjs
- Codex phụ trách scripts/{smoke,recovery,discard-lab,pagination-load,pagination.test}.mjs, .github/workflows/checks.yaml, .agents/skills/geo-capsule-engineering/scripts/verify.ps1
- Codex phụ trách PROJECT_STATUS.md, IMPLEMENTATION_PLAN.md, docs/{AUDIT_REPORT,BUG_BACKLOG,TEST_MATRIX}.md, docs/management/{TASK_BOARD,DECISIONS,CHANGELOG,tasks/TASK-009}.md
## 5. Dependencies
TASK-007 và TASK-008 đã vào master qua PR #6. Lab Compose riêng với ảnh backend riêng, Android thật cho nghiệm thu cảm biến.
## 6. Acceptance Criteria
- Dọn theo hạn 24 giờ, hàng đợi bền vững, upload trễ, lặp lại, đua với publish, không tác động hộp đã chôn.
- Kiểm tra offset Kafka sau sự kiện bị xóa và lịch kế tiếp. CI chạy Node, smoke và diễn tập phục hồi.
- Bốn danh sách có trang giới hạn, giữ thứ tự thời gian và ID, thử trùng giờ, chèn giữa trang, sai cursor và quyền. Đo 100 và 10.000 mục. Màn hình tải thêm, thử lại và cập nhật.
## 7. Testing
Node, verify.ps1 -Smoke -Export, migration lặp, lab MinIO/Kafka, đo API. Ghi riêng hạn chế máy ảo.
## 8. Status
REVIEW
## 9. Completion Report
- Đã sửa A46-05 và A46-07, thêm chặn khôi phục sau lỗi kép SecureStore, thêm kiểm tra tích hợp vào Checks. Thay đổi các module mục 4. Test UI nằm trong hai bộ mobile hiện có.
- ADR-010 và ADR-011 ghi hạn dọn 24 giờ và phân trang tự chọn. APK cũ vẫn nhận mảng. Không thêm thư viện native. Chạy migration trước khi nâng worker. Dấu bỏ cũ nhận 24 giờ kể từ migration.
- Trước sửa, test Go nhận HTTP 200 cho limit sai, lab chưa có hạn dọn, module đăng nhập khôi phục A khi cả hai thao tác SecureStore lỗi. Sau sửa, Node qua 62/62 và verify.ps1 -Smoke -Export qua 9/9. Đã chạy lại migration trên DB có dữ liệu. OpenAPI đọc được 44 đường dẫn.
- discard-lab, recovery, pagination-load --check và đo tải đủ hai quy mô đều đạt trong Compose riêng. [Số đo, lệnh và phạm vi xác minh](../../../PROJECT_STATUS.md#buổi-4649--16122026).
- Còn nghiệm thu Android thật, thao tác APK mới và tải nhiều người đồng thời. Giả lập lỗi SecureStore chưa bao phủ trường hợp cả MMKV và SecureStore đều mất khả năng ghi.
- PR #7, vòng 1 tại 3472ea4 được reviewer độc lập duyệt, không có P0/P1. Đã xử lý hai góp ý P2 về khóa khi dọn nháp và đối chiếu phân vùng Kafka. Vòng 2 tại 503d46f được duyệt. Đã bổ sung ca xóa tài khoản người nhận giữ khóa lời mời của người gửi khác và cho worker bỏ qua lời mời đang bị khóa. Kết luận cuối xem tại [PR #7](https://github.com/NguyenLe1104/geo-time-capsule/pull/7).
