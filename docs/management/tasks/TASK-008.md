# TASK-008 · Buổi 47
## 1. Overview
Khắc phục lỗi cô lập tài khoản và xử lý sự kiện đã xóa.
## 2. Owner
Primary Owner Codex. Backend phụ trách worker, Mobile phụ trách UI, Codex sở hữu session và client. Reviewer độc lập.
## 3. Scope
A46-01 đến 04, 06, 08. Không đổi hợp đồng, DB, chính sách lưu trữ hay phân trang.
## 4. Files / Modules
- backend/internal/worker/worker.go và worker_test.go
- src/data/session.ts, src/data/api.ts
- src/app/index.tsx, src/app/profile.tsx, src/app/sent-invitations.tsx
- src/presentation/auth.tsx, src/presentation/discovery-state.ts
- scripts/mobile-regressions.test.mjs, scripts/session-isolation.test.mjs, scripts/mobile-isolation.test.mjs
- docs/management/TASK_BOARD.md, docs/management/tasks/TASK-008.md, docs/BUG_BACKLOG.md
## 5. Dependencies
TASK-007, master 160097f. PO yêu cầu tiếp tục Buổi 47.
## 6. Acceptance Criteria
Không khôi phục phiên khi xóa biên nhận lỗi. Không dùng điểm hoặc phản hồi của phiên cũ. Không bỏ nháp khi thiếu chủ. Timer bỏ qua ErrMissing, xử lý B và giữ retry lỗi tạm thời.
## 7. Testing
Test hồi quy, verify -Smoke trên lab riêng, xác nhận thiết bị khi có máy thử.
## 8. Status
REVIEW
## 9. Completion Report
Đã sửa các module trong mục 4. Xóa discovery-state.ts, đưa vị trí về Home. Đo cấu hình polling qua mock khi Home mất focus và tắt cảnh báo, trước sửa vẫn bật chu kỳ 10 giây, sau sửa ngừng. Không đo lưu lượng trên máy thật.

- node --test scripts/*.test.mjs qua 55/55, thêm 9 ca mobile gồm lỗi SecureStore, HTTP 200/403/401, upload, GPS, polling và thiếu chủ bản nháp. Thêm TestTimerSkipsDeletedCapsuleAndRetriesTransientFailure, bao gồm lỗi bọc ErrMissing, sự kiện tiếp theo và lỗi tạm thời.
- verify.ps1 qua cả 7 bước. Go Windows thiếu cgo nên dùng golang:1.26. Docker CLI treo sau khi container kết thúc, dùng hàm PowerShell tạm trong phiên chạy cùng tham số qua docker create và start rồi lấy log và exit code từ inspect. Không sửa script dự án.
- node scripts/smoke.mjs qua trên Compose biệt lập gtctask47c2b, API qua relay loopback 28180. Chạy riêng vì -Smoke kiểm tra cổng 18080 của stack khác. Lab đã dọn.
- Chưa chạy recovery.mjs, chưa đo offset Kafka thật, thử lỗi đồng thời cả ghi và xóa SecureStore trên máy, kiểm chứng GPS, geofence và upload trên APK thật. Nếu cả xóa và ghi đè token đều thất bại, không bảo đảm thu hồi cục bộ sau restart. Không đổi API, schema, native dependency hoặc yêu cầu nâng cấp APK cũ.
