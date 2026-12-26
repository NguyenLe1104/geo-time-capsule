# TASK-020 · Buổi 65–69, nghiệm thu trước beta

## 1. Overview
Thực hiện theo yêu cầu trực tiếp của chủ dự án. Xem checklist PROJECT_PLAN.md.
## 2. Owner
Codex phụ trách, phiên độc lập review.
## 3. Scope
Rà giao diện, hướng dẫn, hiệu năng, lỗi mạng và cách ly phiên trong lab. Giữ nguyên hợp đồng và quyền phía server. Không dùng tài khoản cá nhân.
## 4. Files / Modules
- src/presentation/{first-steps,memories,home-actions,journal,auth-welcome}.tsx
- src/data/{api,session,draft-media}.ts (chủ dự án duyệt thêm xử lý lỗi mic ngày 25/12)
- scripts/{mobile-regressions,auth,ben-ui}.test.mjs, scripts/android-e2e.mjs
- PROJECT_PLAN.md, PROJECT_STATUS.md, docs/management/{TASK_BOARD,CHANGELOG}.md, tài liệu này, docs/QA_65_69.md
## 5. Dependencies
TASK-019 đã tích hợp ở 2c5acb3. Docker lab, GeoQA50. Google thật cần chủ tài khoản.
## 6. Acceptance Criteria
Kiểm chứng các mục 65–69, báo riêng các ca chưa chạy. Giữ đúng người nhận, không gửi lại sau khi hủy, không chuyển dữ liệu giữa phiên, hướng dẫn có thể bỏ qua.
## 7. Testing
Node, verify -Smoke -Export, APK lab, tải trên geo-load51.
## 8. Status
REVIEW
## 9. Completion Report
- Vòng 26/12/2026 · Nền 7906328. Đối chiếu PR #4–16, cập nhật PROJECT_PLAN.md, PROJECT_STATUS.md, docs/management/{TASK_BOARD,CHANGELOG}.md, phiếu này và [báo cáo QA](../../QA_65_69.md). Giữ quyết định quyền, thời gian, khoảng cách và media ở máy chủ. Chỉ dừng tiến trình API ở lab riêng.
- Sửa src/data/draft-media.ts và scripts/mobile-regressions.test.mjs. Kiểm thử lỗi mở camera thất bại trước sửa, đạt sau sửa. Bổ sung ca hủy rồi chọn thư viện. Sửa scripts/android-e2e.mjs khi Chrome điền sẵn tên và nút tạo hộp che hàng lời mời. Tái hiện trên GeoQA50 rồi kiểm tra lại đăng nhập và nhận QR.
- Kiểm tra bằng package-lock.json của master trong worktree tách biệt. Node 147/147, verify.ps1 -Smoke -Export 9/9 với Go Docker, export iOS đạt. Kết quả tải, DB, khôi phục, lỗi camera, giới hạn máy ảo và cấu hình thiếu tại báo cáo QA. Không đổi API, DB hoặc thư viện native. Cập nhật app để nhận thông báo mới. Chờ review độc lập, các ca thiết bị và dịch vụ còn mở.

### Vòng 25/12
- Vòng 25/12/2026 · Tiếp tục theo yêu cầu chủ dự án từ fcd93c2. Giữ kiểm tra quyền, thời gian và vị trí ở server. Không phát lại thao tác xóa.
- Sửa src/data/api.ts, thêm test scripts/mobile-regressions.test.mjs và cập nhật kế hoạch, bàn giao, bảng task, changelog và báo cáo QA. Xác minh biên nhận có hạn 30 giây kể cả đọc JSON. Không đổi API, DB hay module native. Cần cập nhật ứng dụng để nhận sửa lỗi.
- Sửa src/data/draft-media.ts để báo lỗi bắt đầu ghi âm bằng tiếng Việt và khôi phục chế độ âm thanh. Hai test hồi quy thất bại trước sửa, đạt sau sửa. Node 145/145, verify -Smoke -Export 9/9, export iOS đạt. [Bằng chứng và giới hạn](../../QA_65_69.md). Chưa đủ căn cứ đóng toàn bộ checklist, tiếp tục từ các ô trống.

### Vòng trước
- Implementation · Giao diện khi tải lỗi, hướng dẫn theo tài khoản, giới hạn chờ API và upload, xử lý refresh chậm và 401 cũ.
- Files changed · src/presentation/first-steps.tsx, home-actions.tsx, memories.tsx, src/data/api.ts, session.ts, scripts/mobile-regressions.test.mjs, kế hoạch, bàn giao, bảng task, tài liệu này và [báo cáo](../../QA_65_69.md).
- Technical decisions · Không đổi hợp đồng. Chỉ nhận kết quả đầu tiên, không tự động gửi lại thao tác ghi khi hết giờ. Lần refresh được chia sẻ có thời hạn ngắn hơn yêu cầu API.
- Verification · 143 test Node, verify 9/9 với Go Docker, chạy lại 8/8 và xuất iOS sau sửa refresh. Xem số liệu APK, Mailpit, xóa dữ liệu và tải ở báo cáo.
- Not yet verified · Nghiệm thu các ca còn trống trong PROJECT_PLAN.md, đặc biệt thiết bị thật, Apple, Google, SMTP và mạng di động.
- Compatibility · Không đổi API, DB hay phụ thuộc native. Cài bản mới để nhận thay đổi mobile.
- Next · Hoàn tất các ca chưa thử trước phát hành, chuẩn bị thông báo và thiết bị.
- Reviewer feedback · Review vòng đầu không có P0/P1. Đã bổ sung timeout refresh và test cho góp ý P2. Chờ review bản cuối.
