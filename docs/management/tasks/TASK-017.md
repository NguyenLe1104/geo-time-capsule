# TASK-017 · Sửa trải nghiệm sau buổi 61

## 1. Overview
Chủ sản phẩm yêu cầu áp dụng [bảy phát hiện](../../UX_AUDIT_61.md) trên app Expo. Cần giảm nguy cơ gửi nhầm và cho người nhận biết bước tiếp theo.

## 2. Owner
- Track — Mobile UI và kiểm thử thiết bị
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Chủ sản phẩm

## 3. Scope
Sửa giao diện thực, giữ Sổ hành trình và các URL hiện tại. Không đổi backend, DB, cấu hình phát hành, định dạng nháp đã lưu, cơ chế lấy vị trí hay hàng đợi gửi.

## 4. Files / Modules
- `src/app/{_layout,index,inbox,passport,explore,invite,drafts,notifications,create}.tsx`, `src/app/(journal)/*.tsx`
- `src/presentation/{journal,ui,notice,draft-editor,draft-steps,outbox,capsule-detail,library,community,home-actions}.tsx`
- `src/domain/{local-draft,mailbox}.ts`
- `scripts/{mobile-isolation,community-ui,mobile-regressions,ux-mobile}.test.mjs`, `scripts/android-e2e.mjs`, `scripts/android-e2e/{device,alerts}.mjs`, `.maestro/{create-private,display-venue}.yaml`
- `docs/UX_AUDIT_61.md`, `docs/ANDROID_E2E.md`, `docs/management/{tasks/TASK-017,TASK_BOARD,CHANGELOG}.md`, `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md`

## 5. Dependencies
TASK-016 đã vào master tại 1a1795f. Cần Docker lab và máy ảo riêng cho bước kiểm tra APK.

## 6. Acceptance Criteria
- [x] Chọn đối tượng trước, bốn bước có thể sửa, xác nhận công khai rõ ràng, giữ nháp cũ và đáp lại.
- [x] Lời mời chờ xác nhận có lối về trang chủ, hộp đã chôn dẫn vào Hộp đến.
- [x] Quanh đây luôn có lối vào từ trang chính, không tự xin quyền. Giữ quyền theo phiên và kiểm tra giờ, GPS ở máy chủ.
- [x] Phân biệt ba trạng thái ngay trên thẻ hộp. Bảo vệ người gửi trước khi mở.
- [x] Trạng thái gửi trên máy, đường trở lại đúng nháp. Giữ ID và phạm vi tài khoản.
- [x] Phân biệt lỗi, trống, trang sau và đã đọc. Ưu tiên nhập mã khi chưa có hộp.
- [x] Nhãn cố định, tương phản thanh trạng thái, nút có tên và hỗ trợ chữ lớn.

## 7. Testing
- [x] Node, lint, typecheck, verify và export Android.
- [x] Kiểm tra trên APK đã cập nhật. Ghi riêng các ca chưa thử trên máy thật.

## 8. Status
`REVIEW`

## 9. Completion Report
- **Implementation** · Tách Quanh đây, Hộp thư và Hộ chiếu thành tab dùng lại URL cũ. Trang chủ ưu tiên lần gửi của tài khoản hiện hành, sau đó đến một hộp đã tới giờ trên trang đầu vừa tải thành công. Làm rõ nơi đến sau khi nhận mã và điều kiện mở trên từng hộp.
- **Files changed** · Các màn Expo, thành phần hiển thị, quy tắc nháp, nhãn trạng thái, bộ thử Node, Maestro, ADB và tài liệu thuộc mục 4.
- **Technical decisions** · Nút tạo luôn mở một lần soạn riêng. Nháp cũ và hộp đáp lại giữ lựa chọn. Nháp mới phải chọn trước khi tiếp tục. Hiện lỗi ghi lên thiết bị, giữ nội dung trong bộ nhớ để lưu lại, không tiến bước khi chưa lưu.
- **Verification & Tests** · `node --test scripts/*.test.mjs` đạt 123/123. `verify.ps1 -Export` đạt 8/8 với Go trong Docker, gồm lint, TypeScript, kiểm thử tranh chấp và export Android. Expo export iOS đạt.
- **APK tại `6bbb8fa`** · EAS local `review-lab` x86_64, nâng cấp trực tiếp trên GeoQA50 Android 9. Đã thử tài khoản trống, đổi phạm vi ở bước xem lại, quay lui, khôi phục nháp, tạm dừng khi API ngừng hoạt động, khởi động lại và gửi lại đúng một hộp. Luồng Maestro, ADB và API đạt 16/16 sau khi sửa bước tìm tên tài khoản ở trang có giữ vị trí cuộn. Thử chữ 140% ở Trang chủ và bước chọn đối tượng. Từ chối và cấp lại quyền vị trí 7/7, geofence dùng bộ thu GPS hỗ trợ 8/8. [Kết quả và giới hạn](../../../PROJECT_STATUS.md).
- **Not yet verified** · Thiết bị thật, iPhone, TalkBack, VoiceOver, cảm biến và trải nghiệm của người mới.
- **Compatibility impact** · Không thay đổi API, cơ sở dữ liệu, dữ liệu nháp hay cấu hình phát hành. Giữ đường dẫn. Cần cập nhật bản ứng dụng để nhận UX mới.
- **Next dependent tasks** · Thử với người dùng và kiểm tra trên thiết bị thật theo [bản khảo sát](../../UX_AUDIT_61.md).
- **Reviewer feedback** · Sau đánh giá sơ bộ, đã bổ sung tải lại hồ sơ tại Quanh đây và chặn phát bản ghi muộn khi rời bước soạn, kèm kiểm thử hồi quy. Sau review `6bbb8fa` bổ sung dừng cả bản ghi đang phát khi một màn khác che trình soạn. Kiểm tra ở mức thành phần cho cả lúc mất tiêu điểm và lúc quay lại. Xem nhận xét review và mã SHA-256 của bản cài mới trên PR.
