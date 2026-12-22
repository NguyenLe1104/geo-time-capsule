# TASK-020 · Buổi 65–69, nghiệm thu trước beta

## 1. Overview
Thực hiện theo yêu cầu trực tiếp của chủ dự án. Xem checklist PROJECT_PLAN.md.
## 2. Owner
Codex phụ trách, phiên độc lập review.
## 3. Scope
Rà giao diện, hướng dẫn, hiệu năng, lỗi mạng và cách ly phiên trong lab. Giữ nguyên hợp đồng và quyền phía server. Không dùng tài khoản cá nhân.
## 4. Files / Modules
- src/presentation/{first-steps,memories,home-actions,journal,auth-welcome}.tsx
- src/data/{api,session}.ts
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
- Implementation · Giao diện khi tải lỗi, hướng dẫn theo tài khoản, giới hạn chờ API và upload, xử lý refresh chậm và 401 cũ.
- Files changed · src/presentation/first-steps.tsx, home-actions.tsx, memories.tsx, src/data/api.ts, session.ts, scripts/mobile-regressions.test.mjs, kế hoạch, bàn giao, bảng task, tài liệu này và [báo cáo](../../QA_65_69.md).
- Technical decisions · Không đổi hợp đồng. Chỉ nhận kết quả đầu tiên, không tự động gửi lại thao tác ghi khi hết giờ. Lần refresh được chia sẻ có thời hạn ngắn hơn yêu cầu API.
- Verification · 143 test Node, verify 9/9 với Go Docker, chạy lại 8/8 và xuất iOS sau sửa refresh. Xem số liệu APK, Mailpit, xóa dữ liệu và tải ở báo cáo.
- Not yet verified · Nghiệm thu các ca còn trống trong PROJECT_PLAN.md, đặc biệt thiết bị thật, Apple, Google, SMTP và mạng di động.
- Compatibility · Không đổi API, DB hay phụ thuộc native. Cài bản mới để nhận thay đổi mobile.
- Next · Hoàn tất các ca chưa thử trước phát hành, chuẩn bị thông báo và thiết bị.
- Reviewer feedback · Review vòng đầu không có P0/P1. Đã bổ sung timeout refresh và test cho góp ý P2. Chờ review bản cuối.
