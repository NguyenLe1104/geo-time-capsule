# TASK-010 · Buổi 50 · Kiểm thử Android từ đầu đến cuối
## 1. Overview
Build APK review-lab từ master d1864b9 và chạy tự động trên Android ảo. Tạo bộ kiểm thử lặp lại được và tách kết quả thiết bị, dịch vụ, mock và ca còn chờ.
## 2. Owner
Primary Owner Codex, QA và điều phối. Reviewer độc lập theo quy trình PR. PO yêu cầu thực hiện buổi 50.
## 3. Scope
Tài khoản, tạo và nhận hộp, mở và xem lại, lời mời, QR, nhóm, chuỗi, quyền vị trí và thông báo gần hộp. Dùng lab riêng và máy ảo dành cho QA. Không chỉnh môi trường beta, không gửi tin nhắn ra ngoài, không lưu token, nội dung hoặc tọa độ thật vào git. Không thay đổi hợp đồng API hay schema.
Phát hiện khi kiểm thử trên Android 9 với báo gần hộp đang bật. Việc trở lại app tạo vòng lặp yêu cầu quyền vị trí. Sửa trong phạm vi buổi 50 và kiểm tra lại bằng APK.
## 4. Files / Modules
- src/data/location.ts, src/app/index.tsx, scripts/mobile-isolation.test.mjs
- .maestro/, scripts/android-e2e.mjs, scripts/android-e2e/, scripts/android-e2e.test.mjs, scripts/android-geofence.test.mjs, .gitignore, package.json
- README.md, PROJECT_STATUS.md, IMPLEMENTATION_PLAN.md, docs/ANDROID_E2E.md, docs/TEST_MATRIX.md, docs/management/{TASK_BOARD,CHANGELOG,tasks/TASK-010}.md
## 5. Dependencies
PR #7 đã merge. Maestro, JDK, Android platform-tools, máy ảo hỗ trợ ADB, Compose, Keycloak và EAS.
## 6. Acceptance Criteria
- Cài được APK đúng commit, thử đăng nhập, khôi phục phiên, đăng xuất và đổi tài khoản trên app.
- Tạo dữ liệu riêng cho từng lượt. Xác nhận kết quả bằng UI và API. Thử nhóm, mã QR và mở theo thứ tự, từ chối ngoài vùng rồi mở đúng chỗ.
- Tự làm mới khi quay lại app không được bật hộp thoại quyền hoặc cài đặt GPS. Người dùng vẫn có thể chủ động xin quyền.
- Có báo cáo, bằng chứng lỗi khi có thể, kết quả chạy lại. Nêu rõ giới hạn thiết bị, không tính mock là nghiệm thu thực địa.
## 7. Testing
Kiểm thử Node và Go, verify.ps1, Maestro và ADB, smoke trên lab. Chạy kiểm thử thất bại có kiểm soát và chạy lại ca đã sửa.
## 8. Status
REVIEW
## 9. Completion Report
- File thay đổi theo mục 4. Hai file app xử lý GPS khi quay lại màn hình và lỗi đăng ký vùng. Bộ thử độc lập trong scripts/android-e2e giải mã QR bằng jsQR và pngjs, không thêm thư viện cho ứng dụng.
- Node 24 qua 75/75 test, gồm ca chặn hai lựa chọn kịch bản xung đột. verify.ps1 -Export qua 8 bước, gồm kiểm tra Go bằng công cụ cùng phiên bản trong container, TypeScript, lint và export. Smoke qua stack Compose riêng, kể cả media, phân trang, Kafka, chuỗi và các lượt mở đồng thời.
- Lượt đầu tái hiện vòng lặp cấp quyền. Tách đọc quyền tự động với xin quyền chủ động và giữ lỗi đăng ký vùng khi đọc GPS thành công. Tái hiện lỗi thứ hai bằng test trước khi sửa. Reviewer độc lập kiểm tra lại cả hai điểm cùng kiểm tra hash APK, mapping cổng và khoảng cách sau khi trở về.
- Android 9 LDPlayer, APK 026a07b. Qua 16/16 bước chính và 7/7 bước quyền. Ca thông báo chỉ có launcher hết thời gian chờ, có bộ đếm GPS ngoài app thì nhận được thông báo khi Geo ở nền. Giữ mục nghiệm thu Android thật mở.
- Không thay đổi DB, API, dữ liệu lưu hay yêu cầu nâng cấp bắt buộc. Cài APK mới để nhận phần sửa. [Nhật ký kiểm chứng và giới hạn](../../../PROJECT_STATUS.md#buổi-50--17122026).
