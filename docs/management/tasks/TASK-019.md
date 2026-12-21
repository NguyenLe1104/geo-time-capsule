# TASK-019 · Buổi 63 · Đăng nhập và đăng ký trên iOS và Android

## 1. Overview
Hoàn thiện trải nghiệm tài khoản từ màn chào tới hồ sơ và lời mời, đồng bộ với thiết kế buổi 62.

## 2. Owner
Codex · Primary Owner theo yêu cầu chủ dự án · đánh giá độc lập ở phiên mới

## 3. Scope
Ứng dụng, trang xác thực và thư Keycloak, cấu hình nhà cung cấp, kiểm thử lab và hướng dẫn triển khai. Giữ nguyên quyền truy cập, issuer và subject, hợp đồng API và DB. Không thu mật khẩu trong Expo, không nhúng WebView. Giữ PKCE S256, trạng thái OAuth, refresh token trong SecureStore, access token trong bộ nhớ. Hoàn tất đăng nhập không đồng nghĩa nhận lời mời. Beta mặc định chỉ cho người được mời. Không đưa bí mật nhà cung cấp vào ứng dụng.

## 4. Files / Modules
- src/presentation/auth.tsx, auth-welcome.tsx, first-steps.tsx, home-actions.tsx, support-links.tsx, journal.tsx, src/app/(journal)/index.tsx, src/app/_layout.tsx, src/app/+native-intent.tsx
- src/domain/auth*.ts, src/data/auth*.ts, src/data/invitations.ts, src/data/account-deletion.ts, src/core/config/env.ts, app.config.ts, eas.json, .env.example
- infra/keycloak/, compose.yaml, compose.beta.yaml, compose.load.yaml, scripts/lab-access.mjs, scripts/lab-email.mjs, scripts/auth*.mjs, scripts/android-e2e.mjs, scripts/android-e2e/, scripts/*test.mjs, .maestro/
- PROJECT_STATUS.md, docs/AUTHENTICATION.md, docs/management/TASK_BOARD.md, docs/management/tasks/TASK-019.md, docs/management/CHANGELOG.md, docs/management/DECISIONS.md, README.md

## 5. Dependencies
TASK-018 tích hợp ở ca3b2c3. Expo SDK 58, Keycloak 26.6.1, Mailpit. Cần cấu hình OAuth của chủ sở hữu và HTTPS hợp lệ để thử Google và Apple ngoài lab. iOS thực cần thiết bị hoặc macOS và bản ký phù hợp.

## 6. Acceptance Criteria
- Hai nền tảng cùng hỗ trợ giao diện đăng nhập, đăng ký và quên mật khẩu trực tiếp khi được cho phép. Có trạng thái chờ, hủy, lỗi, thử lại.
- Tùy biến trang đăng nhập, xác minh, đăng ký, đổi mật khẩu và email theo tiếng Việt. Cho dùng email hoặc tên đăng nhập. Giữ người dùng cũ.
- Google và Apple qua Keycloak khi được cấu hình, không có nút chết hoặc thông tin đăng nhập xã hội trong mã nguồn. Không vô tình mở beta.
- Hướng dẫn lần đầu, khôi phục phiên và lời mời đúng sau xác thực. Ghi rõ kiểm thử được và chưa thể thực hiện.

## 7. Testing
Node, verify.ps1 -Smoke -Export, xuất iOS, trình duyệt và email lab, APK nếu có máy ảo.

## 8. Status
REVIEW

## 9. Completion Report
- Đã nối màn chào, xác thực PKCE, hướng dẫn lần đầu, theme Keycloak và email tiếng Việt. Quyền đăng ký theo môi trường. Giữ nguyên API, DB, client, callback và dữ liệu cũ. Realm lab có sẵn cần cập nhật theo [hướng dẫn](../../AUTHENTICATION.md).
- `node --test scripts/*.test.mjs` qua 138 bài. `verify.ps1 -Smoke -Export` qua 9 bước kể cả kiểm tra Go, lint, typecheck, export Android và smoke Compose. `npx expo export --platform ios` qua. `node scripts/lab-access.mjs` chạy lặp lại được. `node scripts/lab-email.mjs` qua đăng ký, xác minh, đăng nhập cả tên và email, khôi phục, từ chối mật khẩu cũ, kiểm tra ID, xóa tài khoản web. Kiểm tra giao diện ở chiều rộng 360, 390 và 1024.
- Kiểm tra bổ sung sau review phát hiện màn chào chưa phản ánh lời mời khi đang mở và phiên trình duyệt có thể tồn tại sau khi hủy xác minh. Đã sửa bằng cách theo dõi thay đổi sau ghi SecureStore và cho người dùng xác nhận đăng xuất khỏi trình duyệt. Kiểm tra lại PKCE S256, callback duy nhất, cập nhật thông báo lời mời và đăng xuất không có ID token bằng Node và Chrome.
- EAS local lab, chữ ký hợp lệ, SHA-256 khớp sau cài vào GeoQA50. Thử nút đăng ký và khôi phục, đăng nhập với lời mời, đối chiếu trạng thái pending trước xác nhận và claimed sau đó, bỏ qua hướng dẫn, đóng mở lại app và đăng xuất. `node scripts/android-e2e.mjs --permissions` qua 7 bước. Chi tiết tại [PROJECT_STATUS](../../../PROJECT_STATUS.md).
- Vòng 2 trên Android đã thử đăng ký, xác minh qua trình duyệt khác, đăng nhập email và đặt mật khẩu mới cùng ID. Mở link khi màn chào đang hiển thị, thử lại sau khi đổi tài khoản. Vòng 3 dịch bước xác nhận trên trình duyệt thứ hai và bổ sung thử lại khi hủy đăng xuất. Đã kiểm tra bằng Chrome, Mailpit và kiểm thử hồi quy. Trường hợp bỏ dở khi xác minh ngay trong tab đăng ký có thể cần đăng nhập lại đúng tài khoản rồi đăng xuất trong Hồ sơ. Đã ghi hướng dẫn xử lý.
- Kiểm tra Google đến bước chuyển hướng của Keycloak độc lập với ID thử. Google, Apple mặc định ẩn và chưa nghiệm thu với nhà cung cấp. Chưa có bộ kết nối Apple, thông tin OAuth, tên miền, SMTP thật, iPhone hoặc máy Android thật. Bản thử x86_64 chỉ dành cho máy ảo. Chờ review độc lập.
