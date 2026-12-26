# Geo-fenced Time Capsule — bàn giao để làm tiếp

## Buổi 65–69 · Nghiệm thu trước beta

Ngày 26/12/2026, tiếp tục từ 7906328. [Bảng task](docs/management/TASK_BOARD.md) đã đối chiếu PR #4–16. Kiểm tra lại trong worktree riêng, không đưa thay đổi expo-mcp cục bộ vào bản thử. Node đạt 147/147, verify với Go Docker, smoke và export Android đạt 9/9, xuất iOS thành công. Hai lượt Khám phá 120 giây không có lỗi. GeoQA50 tự phục hồi khi API bị dừng giữa POST publish, chỉ ghi một hộp và một sự kiện. Đã sửa lỗi kỹ thuật khi không mở được trình chọn ảnh và hai thao tác trong kịch bản Android.

Checklist 65–69 đạt 19/27. GeoQA50 đạt 16/16 bước trên bản 25/12. Bản 26/12 cài đè giữ lời mời, kiểm tra lại thông báo camera và đạt 7/7 bước quyền GPS. Lỗi ảnh có thể che lỗi mic trong màn sửa nháp. Tiếp tục theo [bằng chứng và điều kiện buổi 70–75](docs/QA_65_69.md). Đã thử khôi phục, quay lui và kiểm tra luật cảnh báo ở lab. HTTPS preview trả 404 và EAS production chưa có biến URL. Cần thiết bị thật, cấu hình dịch vụ và bản ứng viên trước khi mở beta ngoài lab.

Ngày 25/12/2026, tiếp tục từ fcd93c2. Đã xử lý trường hợp treo khi kiểm tra biên nhận xóa tài khoản và lỗi kỹ thuật khi máy không thể bắt đầu ghi âm. Node đạt 145/145, verify với smoke và export đạt 9/9, export iOS thành công. Hai tài khoản mới đã hoàn tất hai đường vào app trên GeoQA50. Xem [đợt kiểm tra bổ sung](docs/QA_65_69.md) và các ô còn mở trong kế hoạch.

[TASK-020](docs/management/tasks/TASK-020.md) · [Kết quả và ca còn chờ](docs/QA_65_69.md) · [Checklist](PROJECT_PLAN.md)

Đã kiểm tra luồng tạo hộp, hướng dẫn tài khoản mới, tải tới 100 máy khách, mất phản hồi khi chôn, cách ly phiên và xóa dữ liệu mẫu. Không dùng kết quả máy ảo thay cho nghiệm thu máy thật. Tiếp tục từ các ô còn trống và các ca thiết bị trong báo cáo.

Buổi 64 đã cấu hình thử Google cục bộ ngoài repo và đi tới màn Google. Chưa xác nhận đăng nhập Google trọn luồng. Kiểm tra lại môi trường trước khi dùng, không mặc định tunnel còn chạy. Brevo tạm hoãn do chưa nhận mã xác minh. Dùng Mailpit cho lab, không cần chờ SMTP thật để bắt đầu 65–69. iOS export chưa thay thế nghiệm thu trên iPhone.

## Buổi 63 · Tài khoản trên iOS và Android

[TASK-019](docs/management/tasks/TASK-019.md) · [Hướng dẫn cấu hình và dùng thử](docs/AUTHENTICATION.md)

- Ứng dụng mở đúng màn Keycloak tiếng Việt từ Đăng nhập, Tạo tài khoản và Quên mật khẩu. Lời mời được giữ qua xác thực, chỉ nhận khi người dùng bấm nút. Màn hướng dẫn cho Hộp đến rỗng lưu lựa chọn theo tài khoản trên thiết bị.
- `verify.ps1 -Smoke -Export` qua 9 bước, Node qua 138 bài và Expo export iOS thành công. Chrome và Mailpit qua đăng ký, xác minh, đăng nhập bằng tên và email, đổi mật khẩu, từ chối mật khẩu cũ, kiểm tra đúng ID và luồng xóa tài khoản thử.
- APK lab x86_64 vòng 1 trên GeoQA50, Android 9, SHA-256 `68bd63904db248b02c34865d69fba4809e5c79bad10e19ab34e5e46991c72ed5`. Đã thử mở và hủy đăng ký, khôi phục mật khẩu, đăng nhập qua Chrome, nhận lời mời sau khi khởi động lạnh, bỏ qua hướng dẫn và khởi động lại. `node scripts/android-e2e.mjs --permissions` qua 7 bước gồm đăng nhập và đăng xuất Bob. Khi đọc form Chrome, một lần tự động hóa không tìm thấy ô đang hiển thị. Chạy lại với biểu mẫu mới thành công.
- Vòng 2 bổ sung cập nhật lời mời khi màn chào đang mở và đóng phiên trình duyệt sau khi hủy xác thực. Đã kiểm tra đăng xuất có xác nhận và trả về đúng URI ứng dụng bằng Chrome và Keycloak.
- APK vòng 2, SHA-256 `10b1f509d78d79510056e61d809f3286dc27d83793bc7f7cd80b7b5efb9c5d1d`. Đã đăng ký từ APK, xác nhận email trên Chrome máy tính, đăng nhập bằng email, đổi mật khẩu qua thư và kiểm tra cùng ID. Mở link khi app đang chạy đã đổi màn chào ngay, sau đăng nhập mã đúng và chưa tự nhận. Đóng mở lại và đăng xuất thành công.
- Trường hợp đặc biệt khi tự động mở URL xác minh ngay trong tab đăng ký rồi bỏ dở có thể giữ trạng thái xác thực cũ dù đã yêu cầu đăng xuất trình duyệt. Khi tái hiện lần đầu đã dọn riêng cookie AUTH_SESSION_ID của realm lab trên máy ảo. Đã thử hoàn tất đăng nhập của tài khoản vừa xác minh, đăng xuất trong Hồ sơ rồi đăng nhập tài khoản khác. Vòng 3 bổ sung hướng dẫn, dịch bước xác nhận trên thiết bị thứ hai, cho phép thử lại nếu đóng trình duyệt khi đăng xuất. Xem hướng dẫn trước khi đổi tài khoản.
- Realm Keycloak thử tách biệt đã chuyển đúng đến Google và đúng callback với ID giả, dừng trước khi đi ra ngoài. Cần kiểm tra tài khoản Google thật, bộ kết nối Apple, email ngoài lab, HTTPS, iOS native và máy Android thật trước phát hành. Beta vẫn chỉ dành cho người được mời.

## Buổi 62 · Giao diện Bến

[TASK-018](docs/management/tasks/TASK-018.md) · [Kiểm thử Android](docs/ANDROID_E2E.md)

- **Thiết kế** · Dùng màu xanh biển #1067AD trên nút chính, tab đang chọn và liên kết. Manrope được đóng gói trong ứng dụng. Trang chủ ưu tiên lần gửi dở, kỷ niệm đã mở và các hộp chờ. Hộp thư, Quanh đây, Hộ chiếu, bốn bước tạo hộp và màn đọc dùng dữ liệu hiện có.
- **Giới hạn dữ liệu** · Hộ chiếu chỉ tìm trong các trang đã tải, dùng tranh theo ngày mở để tránh tải nội dung của từng hộp. Trang chủ chỉ xin nội dung của một kỷ niệm đã mở khi màn hình được xem. Khi thiếu cấu hình Maps, Quanh đây chỉ vẽ sơ đồ các ghim được phép hiện.
- **Kiểm tra** · Node 129/129, `verify.ps1 -Export` 8/8 gồm lint, TypeScript và xuất Android, xuất riêng iOS và smoke lab đạt. Xem thử sáu màn ở 360 × 700 bằng dữ liệu mẫu ngoài ứng dụng. Cần thử tiếp trên Android thật và iPhone, gồm chữ lớn, TalkBack hoặc VoiceOver, GPS, camera, micro, phát audio và bản đồ nền.
- **Bản cài đầu trước khi chỉnh tranh và nhãn đọc màn hình** · EAS local `review-lab`, chỉ x86_64. Đối chiếu cả 114 tệp nguồn trong `src`, cấu hình và tài nguyên. Cài đè GeoQA50 trên Android 9, 720 × 1280, 320 dpi. SHA-256 của APK trên máy ảo khớp tệp build `5d706fdd15674755a1bb83d0ed1d68bd76215797fa655c0c2f5b36992dc04281`.
- **Đăng nhập và vị trí** · Lượt đầu dừng ở bước kết nối máy chủ đăng nhập sau khi khởi động lại Docker. Nút Kết nối lại khôi phục đăng nhập. Chạy lại `--permissions` đạt 7/7 (`a68dfd33`), gồm từ chối vị trí, sang Hộp thư, cấp lại quyền và đăng xuất.
- **Hộp thư nhiều trang** · Maestro khôi phục phiên, chôn riêng tư, tạo và giải mã QR. Ở lab cũ, Bob có 242 hộp xếp theo giờ mở, hộp thử đứng thứ 239. Bộ thử dừng sau 80 lượt cuộn (`4374621e`). Đã tìm đúng hộp bằng chức năng Tìm và lọc hộp đến trên APK. Dùng lab riêng cho lượt chạy xuyên suốt để tránh phụ thuộc số hộp cũ. Xem [PR #13](https://github.com/NguyenLe1104/geo-time-capsule/pull/13) để đối chiếu kết quả cuối và các ca mô phỏng.
- **Luồng chính** · Trên lab riêng, lần đầu (`97ee6cdb`) Maestro chạm mép hàng Hành trình sát nút tạo hộp. Đã sửa kịch bản để cuộn rõ hàng rồi mới bấm. Chạy lại `node scripts/android-e2e.mjs` đạt 16/16 (`5b444f99`) với khôi phục phiên, bốn bước tạo hộp, QR, nhận lời mời đã chôn hoặc chờ xác nhận, đổi tài khoản, thử ngoài và trong vùng, đọc lại từ Hộ chiếu, hộp nhóm và chuỗi điểm. Mã QR được đọc từ ảnh chụp máy ảo.
- **Geofence** · Sau khi quay lại, dòng khoảng cách có thể nằm dưới màn hình (`33273a75`). Kịch bản cuộn đến dòng này trước khi kiểm tra khoảng cách lớn hơn 1 km. Chạy lại `--geofence --sample-gps` đạt 8/8 (`ee635566`), một lần khôi phục, không hiện lại hộp thoại xin quyền và thêm đúng một thông báo khi vào vùng ở nền. Ứng dụng hỗ trợ ở tiền cảnh nhận 11 mẫu GPS. Chưa kết luận về khả năng tự đánh thức trên máy thật.
- **Đối chiếu giao diện** · Đã thử chuyển lưới và danh sách, tìm kiếm rỗng, thẻ Cặp đôi, Hồ sơ và Bản nháp. Ảnh chụp Android cho thấy hình nền ngày bị hụt ở hai cạnh. Đã chuyển khoảng đệm sang phần chữ, ngăn tải ảnh cũ khi Hộ chiếu còn đang cập nhật và đưa tên hộp vào nhãn nút dành cho trình đọc màn hình. Kết quả kiểm tra bản cài sau các chỉnh sửa này được ghi ở [PR #13](https://github.com/NguyenLe1104/geo-time-capsule/pull/13).
- **Tương thích** · Cài bản mới để thấy biểu tượng Bến và màn khởi động. Giữ nguyên tên ứng dụng trên hệ điều hành, đường dẫn liên kết, API và dữ liệu cũ.

## Buổi 61.1 · Sửa UX trên ứng dụng · 20/12/2026

[TASK-017](docs/management/tasks/TASK-017.md) · [Đối chiếu bảy phát hiện](docs/UX_AUDIT_61.md) · [Kịch bản kiểm tra lại](docs/ANDROID_E2E.md)

- **Đã đổi trên Expo** · Bốn tab và nút tạo ở giữa. Tạo hộp qua bốn bước, bắt buộc chọn đối tượng, có xác nhận công khai. Lời mời chờ và hộp đã chôn có đích đến riêng. Thẻ hộp ghi rõ hành động theo trạng thái. Trang chủ đưa lần gửi trên máy lên trước. Phân biệt danh sách trống, lỗi và đã đọc. Nhãn nhập liệu luôn hiện, biểu tượng hệ thống tối trên nền sáng.
- **Mã và bản cài** · Node 123/123, `verify.ps1 -Export` 8/8 qua Go trong Docker, xuất iOS đạt. Các kết quả APK bên dưới thuộc lần chạy `6bbb8fa` với EAS local `review-lab` x86_64, toàn bộ 110 tệp nguồn khớp bản kiểm tra. Cài đè bằng ADB trên GeoQA50, Android 9, 720 × 1280, 320 dpi. Cùng chứng thư ký với APK buổi 60. SHA-256 `a71dcea26021757a0669470b8914b89195d4fd5d673301ff4522abd7848bff9a`. Dùng lab riêng với ba tài khoản.
- **Tạo hộp và lỗi mạng** · Với Charlie, màn Hộp thư trống ưu tiên nhập mã. Thông báo trống chỉ hiện một trạng thái. Đã thử mẫu Sinh nhật, đổi từ công khai sang chỉ mình tôi tại bước xem lại, kiểm tra lại nội dung, quay lui từng bước và mở lại nháp. Tạo lượt khác phải chọn lại người nhận. Kiểm tra trang chủ và bước đầu ở cỡ chữ 140%. Ngắt chuyển tiếp ADB chưa đủ để cô lập mạng. Đã dừng riêng API lab trong lần thử tiếp theo, tạm dừng gửi, bật lại API và đóng hẳn app. Sau khi mở app, tiếp tục đúng lần gửi từ trang chủ. Số hộp có tiêu đề thử trong API tăng từ 0 lên 1.
- **Vị trí** · `--permissions` đạt 7/7. Bob từ chối quyền vẫn vào được Hộp thư, quay lại Quanh đây và cấp lại quyền. `--geofence --sample-gps` đạt 8/8. Khi trở lại app có một lượt tiếp tục và không bật lại màn cấp quyền. Thử vào vùng khi app ở nền bằng bộ thu GPS hỗ trợ, có một thông báo mới. Báo cáo cục bộ `168e91a3` và `1372b406` trong `.artifacts/android-e2e/`.
- **Từ người gửi tới người nhận** · Lượt đầu hết thời gian chờ vì tên tài khoản nằm ngoài vùng hiển thị sau khi quay về từ màn QR. Đã cho kịch bản cuộn lên đầu khi cần. Chạy lại `node scripts/android-e2e.mjs` đạt 16/16 (`4ff75053`). Maestro khôi phục phiên và chôn hộp riêng, tạo QR. ADB nhận mã đã chôn và mã chờ xác nhận, kiểm tra vị trí ngoài và trong vùng, Hộ chiếu, hộp nhóm, chuỗi điểm và đổi tài khoản. API xác nhận phân quyền và trạng thái. Mã QR được giải bằng phần mềm trên ảnh màn hình.
- **Sau review** · Thêm kiểm thử và cho dừng nghe thử khi màn soạn bị che, kể cả lúc đang phát. Khi quay về, người dùng tự chọn nghe lại. Kết quả kiểm tra bản cài tiếp theo ghi tại [PR #12](https://github.com/NguyenLe1104/geo-time-capsule/pull/12).
- **Giới hạn** · APK này chỉ dùng lab với địa chỉ localhost qua ADB. Còn kiểm tra điện thoại Android và iPhone thật, TalkBack, VoiceOver, quyền nền trên bản Android mới, media và GPS thực địa, người dùng thử. Chưa phát hành production.

## Buổi 61 · 20/12/2026

[Đánh giá UX](docs/UX_AUDIT_61.md) · [Bản mẫu HTML cục bộ](docs/ux-61.html) · [TASK-016](docs/management/tasks/TASK-016.md)

- Đã đối chiếu 21 màn hình, cổng đăng nhập và đường chuyển hướng với nguồn tại `bd95f50`. Mở 13 màn hoặc trạng thái trên GeoQA50 bằng tài khoản tạm. Cần 2 lần vuốt đến tìm gần và 3 lần đến xem lại trong bài đo cố định. Đã đăng xuất và dọn tài khoản.
- Playwright trên Chrome qua 4 tình huống ở 320 × 568, 360 × 640, 390 × 844 và 1320 × 875. Kiểm tra thêm chiều ngang khi tăng cỡ chữ gốc lên 150% trên luồng mở và tạo đáp lại ở 320 px. Không có yêu cầu mạng từ mẫu. `verify.ps1` đạt 7/7 bằng Go trong Docker sau khi Go cục bộ thiếu CGO cho bài race.
- Chưa đổi ứng dụng. Tiếp theo thử tên mục, lựa chọn quyền riêng tư và cách quay lại lần gửi bị gián đoạn với người dùng. Chưa có kết quả TalkBack, VoiceOver hoặc thử thực địa.

## Buổi 60 · 18/12/2026

Đối chiếu báo cáo cục bộ tại `.artifacts/android-e2e/qa60-bd95f50/REPORT.md` trên máy thử. Đã cập nhật và kiểm tra Docker lab, build cục bộ và cài APK `review-lab` x86_64 từ `bd95f50`. Đạt 31/31 bước chuẩn và 27/27 bước bổ sung trên LDPlayer kết hợp API. Số bước gồm chuẩn bị và đăng xuất. Chưa xác nhận trên máy thật, mạng ngoài LAN hay production.

## Buổi 52–59 · 17/12/2026

[Hướng dẫn sử dụng và kiểm thử](docs/COMMUNITY.md) · [Hợp đồng](docs/management/tasks/TASK-012.md) · [Màn hình](docs/management/tasks/TASK-013.md) · [Hàng đợi](docs/management/tasks/TASK-014.md) · [Xóa danh tính](docs/management/tasks/TASK-015.md).

- Đã thử trên stack Docker riêng `geo-load51`. Chạy lại migration hai lần trên 100 hộp đã có, sau đó hai lần trên 134 hộp. Sau review vòng đầu, chạy lại migration mới hai lần trên 229 hộp và một lượt chặn cũ. Giữ đủ dữ liệu, bỏ chặn được bằng mã riêng. Stack lab chính và beta giữ bản đang chạy.
- `verify.ps1 -Smoke -Export` đạt 9/9, gồm Go, TypeScript, lint, smoke và export Android. `node --test scripts/*.test.mjs` đạt 111/111. Expo export iOS thành công.
- Smoke từng tìm thấy hai người nhận QR qua tìm kiếm Hộp đã gửi của chủ địa điểm. Đã sửa truy vấn, vô hiệu hóa phản hồi trên hộp QR địa điểm và thêm ca hồi quy. Thử riêng 27 hộp trùng giờ trả 25 + 2 ở cả hai thư mục và thông báo. Đã kiểm tra kết bạn hai chiều đồng thời và quyền đọc phản hồi của người cùng mở hộp công khai.
- Đã tái hiện và sửa hai cách lộ người gửi khi hộp chưa mở. Hộp đến ẩn cả tên và kết quả lọc theo tên. Chặn từ hộp radar chưa mở trả mã lượt chặn riêng, không trả danh tính. Chạy lại với 10 tài khoản nhận hộp cùng tiêu đề và giờ mở, 30 yêu cầu đánh dấu đọc và 100 lượt truy vấn sau giờ mở đều đúng hộp và trạng thái của từng tài khoản.
- Thử riêng client TypeScript với Keycloak, Go và MinIO thật trong lab. Sau gián đoạn trước khi chôn và mất phản hồi sau khi chôn, chỉ có một lượt tải ảnh thành công và một sự kiện chôn. Dữ liệu ảnh, bộ nhớ và vòng đời điện thoại được mô phỏng.
- `node scripts/release-lab.mjs` qua với ba tài khoản thử, kiểm duyệt, xóa tài khoản và hai phiên bản tệp. Thử riêng worker trên hai yêu cầu xóa, mỗi đợt một hàng. Số chờ giảm từ 2 xuống 1 rồi 0. Cả hai ID trả 404 trong Keycloak, DB đã xóa subject và giữ biên nhận.
- 18/12/2026 · Kiểm thử khởi động với bộ nhớ truy vấn trống. Yêu cầu `/me` treo chuyển sang lỗi sau 30 giây, thử lại được và token cũ về muộn không phát yêu cầu. Tìm tài khoản quản trị phân biệt chuỗi rỗng hợp lệ với thiếu tên hoặc null.
- **Chờ nghiệm thu** trên APK và iPhone, gồm tải tệp khi đổi mạng, đóng hẳn app, đổi tài khoản, lưu trữ đầy, GPS, thông báo hệ điều hành và thao tác trên màn hình. Chưa triển khai HTTPS, cấp quyền dịch vụ xóa danh tính hay phát hành bản cài. Thứ tự cập nhật là migration, API và worker, sau đó ứng dụng mới.

## Buổi 51 · 17/12/2026

[Chạy lại lab](docs/LOAD_TEST.md) · [TASK-011](docs/management/tasks/TASK-011.md). Docker Desktop, 12 vCPU và 9,7 GiB RAM dùng chung với hai stack đang chạy. Node 24 đo qua loopback. Dữ liệu thử và tài khoản Keycloak riêng trong `geo-load51`. Không gửi push ra ngoài.

### Khám phá với 100 hộp seed

| Điều kiện | Số yêu cầu | p95 trước sửa | p95 bản cuối |
|---|---:|---:|---:|
| Redis GEO hoạt động, 20 tài khoản | 400 | 48 ms | 75 ms |
| Redis nhận kết nối nhưng treo, 5 tài khoản | 5 | 5.009 ms | 227 ms |
| Cổng Redis từ chối kết nối, 20 tài khoản | 3 × 400 trên bản cuối | 216 và 304 ms sau khi chỉ bật deadline | 129, 76 và 103 ms |

Cả 1.605 yêu cầu trên bản cuối đều đúng. SHA-256 của 40 thẻ giống nhau trong cả ba điều kiện. Mốc của dự án là p95 dưới 300 ms với 20 tài khoản và 100 hộp seed. API nay áp dụng thời hạn 200 ms của truy vấn GEO cho cả đọc/ghi socket, chỉ kết nối một lần và không thử lại lệnh trước khi chuyển sang PostGIS. Worker và Redis jobs giữ nguyên cấu hình kết nối.

### Chôn, nhận, mở và xem lại

Các cột thời gian là p95 theo mili giây của lượt cuối. Đăng nhập PKCE theo nhóm 5 trước khi đo. Mỗi mức chạy một đợt với số tài khoản riêng ghi ở cột đầu. Độ trễ Hộ chiếu gồm đọc lại kết quả và thăm dò mỗi 500 ms.

| Tài khoản | Yêu cầu | Tạo nháp | Chôn | Hộp đến | Khám phá | Mở | Đọc | Hộ chiếu hiển thị |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 60 | 59 | 32 | 17 | 44 | 54 | 15 | 546 |
| 20 | 260 | 232 | 170 | 120 | 153 | 177 | 76 | 1.225 |
| 50 | 644 | 209 | 147 | 198 | 196 | 162 | 56 | 1.349 |
| 100 | 1.526 | 468 | 566 | 255 | 407 | 344 | 208 | 3.476 |

- 2.490 yêu cầu, 0 lỗi ngoài dự kiến. Đúng 403 trước khi mở, 404 cho người ngoài, radar không lộ tâm. Gửi lại và mở lại không nhân bản. Đối soát PostgreSQL cho 175 hộp có 175 lượt mở và 175 mục Hộ chiếu đúng tài khoản, 525/525 sự kiện đã chuyển, 0 deadlock. Sau đợt đo, outbox trống và độ trễ Kafka báo 0 ở cả 12 cặp nhóm/partition.
- Trước sửa, worker nghỉ 1 giây sau mỗi 50 sự kiện dù còn hàng chờ. Với 100 tài khoản, p95 Hộ chiếu là 5.285 ms. Sau sửa, các lần đo lần lượt là 2.144, 1.662 và 3.476 ms. Worker tiếp tục khi còn việc, nghỉ khi rỗng hoặc lỗi và kiểm tra hủy trước mỗi sự kiện. Vẫn giữ một giao dịch và thời hạn riêng cho từng lần chuyển.
- Kết quả dao động theo tải máy. Ở 100 tài khoản, chôn và Khám phá vẫn có lúc vượt 400 ms. Chưa xác định sức chịu tải kéo dài, giới hạn đăng nhập đồng thời, tải media lớn hay độ trễ mạng di động. Cần đo lại trên hạ tầng dự kiến và nghiệm thu thiết bị trước phát hành. [Cấu hình production](docs/RELEASE_RUNBOOK.md#production).

## Buổi 50 · 17/12/2026

Máy ảo LDPlayer 9 riêng GeoQA50, Android 9, 720 × 1280. Maestro 2.14.0, Java 21, ADB, Keycloak và Docker Compose từ cùng nguồn backend. Lab chạy song song với stack cũ qua ADB reverse và cổng chuyển tiếp riêng, không dùng máy chủ beta. Xem [kịch bản và cách chạy lại](docs/ANDROID_E2E.md).

### Tái hiện

[APK gốc d1864b9](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/8fcc51e0-a5ea-419d-84c6-256b35f81447) có SHA-256 `e493a7268066f5e9691ebe81ae42e9247fe3f974586356b3e188dcd96b067995`.

- Lượt `9ff59dfe` qua 16/16 bước trong 298 giây. Lượt `aff221a0` qua 7/7 bước từ chối và cấp lại quyền vị trí trên hộp thoại Android.
- Lượt `7d6e6f32` lỗi khi bật báo gần hộp, tải một ghim ngoài vùng, về màn hình chính Android rồi mở lại app. Trong 10 giây có 24 lượt khôi phục màn hình app và 23 lượt rời màn hình quyền. App nhận sự kiện trở lại rồi lại gọi API xin quyền.
- Bản sửa chỉ đọc quyền khi tự cập nhật, không mở cài đặt, bỏ qua sự kiện trùng trong khi lấy GPS và kết quả về trễ sau khi rời màn hình. Lỗi đăng ký vùng được giữ độc lập với lỗi đọc GPS. Kiểm thử hồi quy đã bắt được trường hợp một lần đọc GPS thành công làm mất cảnh báo đăng ký thất bại.

### Kiểm tra lại

[APK review-lab 026a07b](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/ceb20fb3-2f0c-48e5-a75d-1c1e5309622a) có SHA-256 `a2bcf9081769385d88941a37fdac93acd1e4a165e09e328132070932e02745d0`. Bộ thử đối chiếu trực tiếp với tệp `base.apk` đã cài.

- Lượt `8853d84b` chỉ có một lần khôi phục app và không có lần rời màn hình cấp quyền trong 10 giây. Khoảng cách hiển thị tăng từ khoảng 665 m lên hơn 1 km sau khi mô phỏng di chuyển khi app ở nền.
- Cũng trong lượt này, đồng hồ GPS của Android dừng cập nhật khi LDPlayer chỉ còn launcher ở phía trước. Sau 30 lượt đưa vị trí vào vùng, không có thông báo mới trong thời gian chờ. Khi mở lại app, khoảng cách còn 2 m và kênh `nearby-capsules` có thông báo. Ca tự nhận thông báo trong nền khi không có nguồn GPS khác vẫn mở.
- Hai lần đối chứng `05ca28f3` và `5d4cdf37` dùng [bộ đếm GPS](docs/ANDROID_E2E.md#đối-chứng-khi-ldplayer-ngừng-phát-mẫu-gps) làm ứng dụng ở phía trước. Android ghi nhận thêm đúng một thông báo trên kênh `nearby-capsules` khi Geo vẫn ở nền mỗi lượt. Lượt sau dùng lệnh `--geofence --sample-gps` trong repo.
- Lượt `7edad0a4` qua 7/7 bước. Bob từ chối quyền vị trí trên hộp thoại Android, thấy hướng dẫn, bấm thử lại, cấp quyền và tải được danh sách gần đây.

- Lượt `28df5e80` qua 16/16 bước trong 353 giây. Hai tệp JUnit Maestro đều báo 0 lỗi. Alice đăng nhập, mở lại app, chôn hộp riêng và tạo QR. Bob đăng nhập sau khi Alice đăng xuất, tìm hộp ở trang hai, nhận mã giải từ QR và nhận một lời mời riêng khác. Alice xác nhận lời mời qua API. Bob bị chặn ngoài vùng, mở được khi ở gần, đọc lại từ Hộ chiếu, mở hộp nhóm và hai chặng tuần tự trên APK. API xác nhận cô lập dữ liệu với Charlie và hoàn tất chuỗi ba điểm.
- Các báo cáo JSON nằm tại `.artifacts/android-e2e/<mã lượt>/report.json` trên máy chạy. Ảnh và chẩn đoán chi tiết chỉ lưu cục bộ.

### Giới hạn

GPS giả lập và thông báo trên máy ảo chưa xác nhận độ chính xác ngoài trời, giao thông báo khi khóa màn hình, tiết kiệm pin hoặc quyền nền Android đời mới. QR được đọc từ pixel và nhập mã, chưa thử camera quét trực tiếp. Smoke media dùng tệp mẫu. Còn thiếu kiểm tra camera, micro, thư viện, lỗi lưu trữ trên máy thật, tải đồng thời nhiều người dùng và iPhone.

## Buổi 46–49 · 16/12/2026

PR #6 đã xử lý 6/8 vấn đề của [buổi 46](docs/BUG_BACKLOG.md). [TASK-009](docs/management/tasks/TASK-009.md) xử lý hai mục còn lại và bổ sung nghiệm thu phiên cùng worker.

| Kiểm tra | Bằng chứng trong lab riêng |
| --- | --- |
| Phiên đăng nhập | Test module từng khôi phục tài khoản A sau khi cả xóa lẫn ghi đè SecureStore thất bại. Sau sửa, khởi động lại không gọi refresh của A, biên nhận cũ không được nhận là của phiên hiện tại. Đăng nhập B rồi khởi động lại chỉ khôi phục B. |
| Dọn nháp | MinIO có nhiều phiên bản ảnh. Bỏ hai lần, kiểm tra hạn 24 giờ, đẩy riêng hạn của dữ liệu mẫu tới quá khứ, kiểm tra PostgreSQL, lời mời và tệp biến mất. Tái tạo bị từ chối. Tải trễ bằng vé cũ rồi đẩy mốc quét lần hai, xác nhận hết tệp. Không dọn nháp cùng ID của chủ khác. Giữ khóa một hộp và một lời mời của hộp khác như khi xóa tài khoản. Worker bỏ qua cả hai và tiếp tục xử lý dấu bỏ khác, sau đó dọn khi nhả khóa. |
| Phục hồi | Dừng worker qua giờ mở, mở bằng PostGIS, khởi động lại và kiểm tra Hộ chiếu cùng ba loại sự kiện. Tắt Redis GEO rồi tìm bằng PostGIS. Tắt Kafka rồi xác nhận outbox gửi lại. Gửi hai sự kiện cùng khóa vào Kafka với ID thứ nhất không tồn tại. Đối chiếu khóa của hai sự kiện để lấy phân vùng và offset. Xác nhận nhóm capsule-timer đã commit qua offset thứ hai trên đúng phân vùng và chỉ ID thứ hai có lịch Asynq. |
| Phân trang | Bốn danh sách giữ thứ tự khi 100 và 10.000 mục có cùng thời gian và có bản ghi mới ở trước trang đã đọc. Smoke kiểm tra quyền, con trỏ sai danh sách, giới hạn và mảng cũ. App hiển thị 25 mục mỗi trang, chuyển qua lại, thử lại và cập nhật từ đầu. |

### Số đo một người dùng trong lab

Mỗi ô p95 tính bằng mili giây từ 20 lần tải liên tiếp, gồm đọc và phân tích JSON qua relay trên máy. Cột bộ nhớ đo chênh lệch heap Node khi đọc JSON một lần, chỉ mang tính tham khảo. Hộp đến có thêm 3 mục của smoke. Các cột so sánh API trả toàn bộ với trang đầu 25 mục trên cùng bản backend.

| Danh sách | p95 với 100 mục | p95 với 10.000 mục | Byte với 10.000 mục | Heap Node tăng thêm, byte |
| --- | ---: | ---: | ---: | ---: |
| Hộp đến | 14,2 → 7,1 | 324,5 → 6,8 | 1.560.456 → 4.019 | 2.284.840 → 6.056 |
| Đã gửi | 8,2 → 13,1 | 183,5 → 8,2 | 2.300.002 → 5.867 | 2.802.288 → 7.448 |
| Lời mời | 57,6 → 9,9 | 455,0 → 10,0 | 2.720.002 → 6.927 | 3.364.424 → 8.864 |
| Hành trình | 27,6 → 46,6 | 193,4 → 8,6 | 2.070.002 → 5.298 | 2.701.328 → 7.056 |

Ở 100 mục, p95 Đã gửi và Hành trình tăng trong lần đo này. Ở 10.000 mục, tất cả trang đầu dưới 7 KB. Chưa đo tải đồng thời, trang sâu, bộ nhớ APK hay mạng di động.

### Chạy lại trên Compose biệt lập

Chỉ dùng lab có tài khoản mẫu, chưa có dữ liệu thật. Cấu hình project Compose, API và issuer trỏ cùng lab. Các lệnh dưới đây có tạo dữ liệu, thay đổi hạn dọn của nháp mẫu và dừng từng dịch vụ để kiểm tra phục hồi.

```powershell
node --test scripts/*.test.mjs
powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke -Export
node scripts/discard-lab.mjs
node scripts/pagination-load.mjs --isolated-lab --check
node --expose-gc scripts/pagination-load.mjs --isolated-lab
node scripts/recovery.mjs
```

Windows thiếu cgo và Docker CLI có thể đợi sau khi container đã hoàn tất. Lượt này chạy lệnh Go và lint bằng docker exec trong hai container cùng image, mount và cache của verify. Relay loopback trỏ tới lab riêng. Migration đã chạy lại trên cơ sở dữ liệu có sẵn. Android mới chỉ xuất bundle. Cần máy thật để xác nhận lỗi lưu trữ, GPS, geofence, tải media và thao tác trên APK mới.

## Sổ hành trình · 15/12/2026

Nhánh `feat/memory-trails` kế thừa `feat/public-release-prep` tại `ef78010`. [Hướng dẫn nghiệm thu và phiếu thử ngoài quán](docs/MEMORY_TRAILS.md).

| Phạm vi | Bằng chứng |
| --- | --- |
| Backend và mobile | Build lại API và worker, chạy migration hai lần trên DB có dữ liệu. `verify.ps1 -Smoke -Export` đạt 9/9 sau khi sửa hai phép so sánh lỗi Go. `node --test scripts/*.test.mjs` đạt 46/46 sau review. Xuất bundle iOS thành công. js-yaml đọc được 44 đường dẫn OpenAPI. |
| Hộp nhóm và chuỗi | Bob và Charlie nhận bản riêng, không xem được của nhau. Tự gửi hai điểm, hai sự kiện xuất bản. Chuỗi ba điểm chỉ xuất hiện từng chặng sau khi mở đúng vị trí. 5 lần mở đồng thời mỗi chặng trả cùng thời điểm. |
| QR trong lab | Smoke đo 2 nhận, 1 tìm, 1 hoàn tất. Phép thử khác tạo mã từ APK rồi giải mã QR trực tiếp từ ảnh màn hình trong bộ nhớ. Charlie nhận qua API, radar thành công, mở sớm bị từ chối, đến giờ mở được. Màn người tạo hiện 1/1/1 và xác nhận thu hồi. Hai phép thử dùng hai mã riêng. |
| Quyền và dữ liệu | `node scripts/journey-lab.mjs` kiểm tra xung đột mã, hết hạn, thu hồi, hai yêu cầu tranh chỗ thứ 50, chặn, gỡ tất cả bản sao sau báo cáo, xóa tài khoản tạm và cả hai ghi âm trong MinIO. Cả hai bên chỉ nhận URL có hạn 60 giây sau khi đủ hai lượt ghé. Ghi đè bằng vé cũ không thay bản đã niêm phong. |
| Phục hồi | `node scripts/restore-lab.mjs --offline-lab` khớp dữ liệu và tổng số hàng của 12 bảng ứng dụng, 4 bảng Keycloak. Bản phục hồi MinIO khớp hash mọi tệp, có 55 tệp metadata. Khởi động lại và smoke đạt. |
| [APK review-lab](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/00502ba3-977b-4482-b173-49d898b045b7) | Cài đè qua ADB trên LDPlayer Android 9. Đăng nhập, tạo QR, cập nhật và thu hồi. Mở Hộ chiếu cặp đôi, bấm phát hai âm M4A tổng hợp qua API, cả hai nút chuyển sang Tạm dừng. Hẹn lại từ cặp đôi và hộp nhóm đều điền đúng tên. Bật/tắt nhắc, kiểm tra Android không còn lịch của app sau đăng xuất. SHA-256 `F7C9C06984293887C39170DBDBFA6E0611776A9D5F829936501BDBABC566EFFA`. |
| [iOS Simulator](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/e97182b7-b382-4100-a54e-15edcbde65ad) | Đã tải gói .app, kiểm tra tệp thực thi, main.jsbundle và các khóa quyền camera, mic, vị trí, thư viện ảnh, URL callback trong Info.plist. SHA-256 gói nén `57FDFC889A6743421C4CAD4CE6136514DEC43C2317CCA26BEF7B0839B6E72423`. |

**Sau review [PR #5](https://github.com/NguyenLe1104/geo-time-capsule/pull/5)** — Worker khóa cuộc hẹn rồi kiểm tra lại số lượt ghé ở câu lệnh kế tiếp. Ca hết hạn đồng thời trong lab đã xóa audio của cuộc hẹn một lượt ghé và giữ được cả hai tệp của cặp đã mở. Bổ sung thử lại khi hủy lịch nhắc gặp lỗi hệ điều hành, giữ nút thu hồi mã đủ 50 người. Đã chạy lại verify 9/9, 46 test Node, journey-lab và export iOS. Bản build sau sửa có trên EAS cho [Android](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/733bf46e-1f07-4d0a-883d-354c0c4fa54d) và [iOS Simulator](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/b9d88209-fcda-4ced-9343-275d034f21d5). Các dòng SHA-256 trong bảng trên thuộc hai bản đã thử trước review.

`npm audit` báo 7 cảnh báo mức vừa trong cây phụ thuộc Expo và SVG. Các phương án tự động đề nghị hạ phiên bản Expo hoặc thư viện đồ họa nên chưa áp dụng. Kiểm tra lại trước khi phát hành.

**Chờ xác nhận** — iPhone thật và Simulator trên Mac, GPS hai máy, mic và camera thật, thông báo đến hạn trên thiết bị, thử với người dùng ngoài quán. Bản lab dùng localhost. Chưa phát hành lên store. EAS lưu ý cần khai báo mã hóa trong App Store Connect trước khi phân phối iOS.

## Mốc 15/12/2026 · Buổi 36–45

- `verify.ps1 -Smoke -Export` qua 9/9 sau khi sửa 3 chú thích Go. Qua 34 kiểm thử Node gồm mobile, Android vitals mô phỏng và xác minh thao tác admin Keycloak. OpenAPI đọc được bằng js-yaml.
- Chrome trên máy phát triển và Mailpit đã thử đăng ký, xác minh, đặt lại mật khẩu, từ chối mật khẩu cũ và giữ nguyên ID ứng dụng sau PKCE. Kiểm tra thành công trang web xóa bằng PKCE, nút xác nhận, giả lập mất phản hồi sau 202 rồi tải lại trang.
- `node scripts/release-lab.mjs` qua nhiều lần. Lần cuối đối chiếu và xóa ba danh tính thử bằng công cụ vận hành. Ảnh MinIO có hai phiên bản đã biến mất, link đã ký và token cũ không dùng được. Báo cáo chỉ lộ bốn trường cho operator. Đã thử 404 cho người ngoài, xử lý trùng, quyết định mâu thuẫn, chặn trước khi chôn và 20 mã được cấp trong 26 yêu cầu.
- Khôi phục lab vào DB tạm khớp nội dung 7 bảng ứng dụng và 4 bảng Keycloak. MinIO khớp SHA-256 từng tệp, 40 tệp metadata lần đầu và 43 lần diễn tập lại sau migration receipt. Canary riêng đổi image 8720c1bc9137 → 3e0e4a90b9e1 → 8720c1bc9137 → 3e0e4a90b9e1, mỗi lần đều qua readyz. Chạy lại smoke sau khi các dịch vụ khởi động thành công. Không chuyển traffic thật về bản cũ.
- Promtool kiểm tra cấu hình và 5 luật. Prometheus báo `CapsuleMobileRenderError` ở trạng thái firing khi gửi tín hiệu giả lập. Compose production render với biến giả và từ chối thiếu khóa. Chưa triển khai production.
- APK lab 96307a69 trên LDPlayer PHB110, Android 9 API 28, bản 1.0.0 (1). Cỡ chữ 150% đọc được trang đăng nhập, link mời trước đăng nhập trở lại đúng màn nhận. Đã nhận mã, vào Hộp đến, mở chi tiết và gửi báo cáo. LDPlayer không cài TalkBack. Máy ảo Android 9 không cho nghiệm thu hộp thoại quyền vị trí nền riêng trên các phiên bản mới.
- Cỡ chữ 200% trên cùng máy hiển thị đủ hai nút xác nhận và hủy xóa. Sau khi thu hồi quyền định vị qua ADB, có một lần Android dừng ở splash, ActivityManager không có tiến trình app. Khởi động lại LDPlayer khôi phục phiên và giao diện. Hộp thoại quyền vị trí xuất hiện, máy báo chưa lấy được GPS, quyền fine/coarse cuối cùng đều đang bật. Đã khôi phục cỡ chữ mặc định. Còn cần thử lại trên máy thật.
- Người vận hành nhận đúng báo cáo từ APK, gỡ hộp và kiểm tra API mở trả 404. Người gửi xác nhận hộp từ lời mời đã nhận, app hiển thị duy nhất hộp đúng. APK b6f9cf96 đã thử chặn người gửi, kiểm tra Hộp đến rỗng và lưu bản nháp trên một tài khoản dùng một lần. Hàng đợi dọn media của các ca thử trước đã về 0 sau lần quét thứ hai.
- APK cuối [fe66aae5](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/fe66aae5-c8b8-4b6d-b383-54dea1b6c105), SHA-256 `76F61531DC2CC0203B89B9EFE46FB827E4DD2BFB7FBB52742107D7085B04D4DA`, cài đè thành công trên LDPlayer PHB110, Android 9, version 1.0.0 (1). Giữ đúng phiên và bản nháp sau cập nhật. Trên tài khoản tạm, proxy loopback chặn POST đầu tiên và lần tra cứu liền sau, trả 503. Khi có kết nối lại, app báo chưa xác nhận, không tự gửi lại, bản nháp còn nguyên. Sau xác nhận lần hai, proxy thay phản hồi 202 bằng 503. App tra cứu receipt, báo đã tiếp nhận và trở về đăng nhập. Kiểm tra DB không còn user hay hộp liên quan, công cụ vận hành xác nhận xóa Keycloak. Đã khôi phục ADB reverse về cổng lab. Trên máy này chưa kiểm chứng trực tiếp việc xóa vật lý từng tệp nháp trong bộ nhớ riêng của Android.
- [Hướng dẫn vận hành](docs/RELEASE_RUNBOOK.md) · [APK, tài khoản và checklist phát hành](docs/STORE_REVIEW.md). Chưa có kết quả người dùng thật để chốt UI.

Cập nhật ngày **14/12/2026**. Tuần 6–7 đã có **Hẹn mở ở hai nơi**. Lab và beta HTTPS đã qua smoke test từ lời mời đến khi cả hai đọc được lời nhắn. Push Android còn cần cấu hình Firebase. Nghiệm thu ngoài thực địa, qua hai mạng và với người dùng thật vẫn đang chờ thiết bị và người thử.

[PROJECT_PLAN.md](PROJECT_PLAN.md) lưu mục tiêu, kiến trúc, lộ trình đầy đủ và câu nhắc để bắt đầu phiên AI mới trên máy khác.

## Tiến độ theo kế hoạch

| Mốc | Trạng thái | Bằng chứng |
|---|---|---|
| Tuần 1–3 · Nền tảng, xác thực, khóa kép | Đã triển khai và kiểm thử backend | Compose chạy với Keycloak và PostGIS. Smoke test xác nhận đăng nhập PKCE, quyền người nhận, vị trí, giờ máy chủ và các yêu cầu mở đồng thời. |
| Tuần 4–6 · Media, discovery, lịch và Hộ chiếu | Đã triển khai và kiểm thử tích hợp | MinIO trả đúng phiên bản media và từ chối URL đã hết hạn. Worker, Kafka và Redis GEO phục hồi sau khi dừng. Hộ chiếu cập nhật từ sự kiện mở hộp. |
| Tuần 7 · Chạy nền và quan sát | Đã có mã và xác nhận dashboard | Prometheus thu metric của API và worker. Geofencing đã có trong app, chờ thử thực địa với màn hình tắt. |
| Tuần 8 · Nghiệm thu | Đã cài APK trên LDPlayer, chờ Android thật | Go race test, lint, typecheck và Expo export đã qua. APK `preview-lan` đã chạy và qua ca đăng nhập, khôi phục phiên, đăng xuất và đổi tài khoản. |

Lần đo discovery trên máy lab dùng 100 hộp seed và 20 client đồng thời. Mỗi lượt có 400 yêu cầu và 0 lỗi. p95 đạt **53 ms** qua Redis GEO và **243 ms** qua PostGIS dự phòng. Các bước tái hiện ở [README](README.md). Hợp đồng REST ở [OpenAPI](backend/openapi.yaml).

## Kiểm tra lại lab và phiên đăng nhập

Ngày **11/12/2026**, thử trên nhánh `feature/inbox-v1` với backend được dựng từ code trong workspace.

- **Lab đạt** · `docker compose build api`, `docker compose up -d --wait --wait-timeout 120 api worker` và `node scripts/smoke.mjs` đều qua. Alice chôn hộp, Bob mở đúng giờ và vị trí, Charlie chỉ thấy hộp gửi cho Charlie. Smoke cũng kiểm tra media, mở đồng thời và Hộ chiếu. Expo lint và typecheck đều qua.
- **Luồng tài khoản** · [AuthGate](src/presentation/auth.tsx) mở Keycloak qua trình duyệt và đổi mã PKCE lấy token. [Module phiên](src/data/session.ts) giữ access token trong bộ nhớ, lưu refresh token vào SecureStore và dùng refresh token khi mở lại app. [API client](src/data/api.ts) gửi token tới `/me`. [HTTP auth](backend/internal/transport/auth.go) xác minh token và ánh xạ `(issuer, subject)` sang tài khoản ứng dụng.
- **Kết quả phiên** · Trên Keycloak thật, Bob đăng nhập và làm mới phiên với cùng ID. Sau đăng xuất, refresh token của phiên bị từ chối bằng `invalid_grant`. Đăng nhập Charlie trong cùng phiên trình duyệt trả tài khoản Charlie. Access token của Bob hết hạn tự nhiên sau khoảng 5 phút và `/v1/me` trả `401`. Chạy mã phiên với SecureStore giả lập xác nhận khôi phục phiên, làm mới access token, dọn refresh token khi gặp `invalid_grant` và đổi tài khoản.
- **APK** · Đã liên kết `@nguyenle114s-team/geo-timecapsule`, bổ sung `expo-asset` cho `expo-audio` và đồng bộ dependency trong SDK 58. Expo Doctor đạt 20/20. Lint, typecheck và Android export đều qua. [Build EAS `preview-lan`](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efbdfc91-3e39-4a90-a85f-c80c1c596ce8) đã ký và hoàn tất. File trên máy là `.expo/preview-lan.apk`, phiên bản `1.0.0` (`versionCode 1`), SHA-256 `51525b6751c24471687b5fdc1ed0d448e02eb2b9d2580e2f807ff1f406d0fe16`.
- **Phiên trên APK** · Cài APK thành công trên LDPlayer Android 9 và nối API, Keycloak, MinIO bằng `adb reverse`. Đăng nhập Alice qua Keycloak, force-stop rồi mở lại vẫn hiện `@alice`. Đăng xuất rồi force-stop và mở lại về màn đăng nhập. Đăng nhập tiếp Bob và Charlie trên cùng bản cài đặt, `/v1/me` hiện đúng tài khoản ở mỗi lượt.
- **Tính năng trên APK** · Bob thấy hộp riêng trong Hộp đến, đọc lại lời nhắn của hộp đã mở và thấy các mục tương ứng trong Hộ chiếu. Sau khi đổi sang Charlie, Hộp đến hiển thị danh sách riêng của Charlie. Đã thử cấp quyền mic, ghi và dừng một đoạn trên máy ảo. Đã bật được báo hộp gần đây và tùy chọn trở về tắt sau khi đăng xuất.
- **Giới hạn thử trên LDPlayer** · Sau khi cấp quyền vị trí, Android trả `Location request failed due to unsatisfied device settings`. Trình xử lý chụp ảnh của hệ thống cũng vắng mặt. Hai việc này chặn thử chôn hộp, mở bằng GPS, chụp ảnh và nhận thông báo khi đi vào vùng trên máy ảo. Cần Android thật để nghiệm thu đầy đủ các luồng đó và kiểm tra chất lượng ghi, tải lên, phát lại audio.

## Nghiệm thu màn Hộp đến

Ngày **12/12/2026**, thử bản APK `preview-lan` 1.0.0 (`versionCode 1`) trên LDPlayer Android 9 với backend Docker Compose. Dùng hai tài khoản lab và tạo độ trễ cùng phản hồi `503` qua một proxy localhost chỉ nối với máy ảo.

| Ca kiểm tra | Kết quả trên APK |
|---|---|
| Đang tải | Trì hoãn phản hồi thật của `GET /v1/inbox`. Màn hình hiện vòng tải và tạm khóa nút cập nhật. Khi phản hồi tới, danh sách Bob hiện tiêu đề, giờ mở và trạng thái. |
| Danh sách rỗng | Đăng nhập Alice sau Bob. API trả `200` với `[]`. Màn hình hiện “Bạn chưa nhận được hộp nào.” |
| HTTP `503` | Lần tải đầu và lần tự thử lại đều nhận `503`. App hiện thông báo máy chủ gặp lỗi và nút “Thử lại”. |
| Thử lại | Bấm “Thử lại” sau khi proxy chuyển về API thật. App tải được danh sách Bob và ẩn thông báo lỗi. |
| Mất kết nối | Ngắt đường ADB tới API. App hiện thông báo kết nối gốc của Android và nút “Thử lại”. Nối lại cổng `18080`, bấm nút và app trở về danh sách rỗng của Alice. |
| Mở đúng hộp | Bob bấm “Xem hộp”, vào màn “Mở hộp” và đọc lại lời nhắn của hộp đã mở. Yêu cầu nội dung trả `200` với đúng `capsule_id` đã chọn trong danh sách. |

Typecheck, Expo lint và smoke test Compose đều qua. Sau thử nghiệm đã khôi phục đường ADB trực tiếp tới lab.

## Tuần 2 · Tài khoản beta và lời mời

~~~mermaid
stateDiagram-v2
    state "Chờ nhận" as ChoNhan
    state "Đã nhận" as DaNhan
    state "Hết hạn" as HetHan
    state "Thu hồi" as ThuHoi
    state "Đã chôn" as DaChon
    [*] --> ChoNhan: Lưu bản nháp và tạo mã
    ChoNhan --> DaNhan: Đúng tài khoản nhận mã
    ChoNhan --> HetHan: Hết hạn nhận
    ChoNhan --> ThuHoi: Chủ hộp thu hồi
    DaNhan --> ThuHoi: Chủ hộp từ chối tài khoản đã nhận
    ThuHoi --> ChoNhan: Tạo mã mới
    HetHan --> ChoNhan: Tạo mã mới
    DaNhan --> DaChon: Chủ hộp xác nhận và chôn
    DaChon --> [*]: Người nhận thấy hộp trong Hộp đến
~~~

Tạo lời mời và lưu bản nháp trong cùng transaction. PostgreSQL giữ SHA-256 của mã, kiểm tra người nhận và hạn dùng. Khóa hàng hộp dùng chung cho các thao tác nhận, thu hồi, đổi mã và chôn. Publish chỉ thành công khi người gửi xác nhận đúng tài khoản đã nhận. Gán người nhận, niêm phong hộp và ghi sự kiện publish diễn ra trong cùng transaction.

- **Tài khoản beta** · Đã cấp hai tài khoản mới trong realm Keycloak của lab và kiểm tra cả hai qua Authorization Code + PKCE và `/v1/me`. Đã tạo bản nháp trước khi tài khoản nhận tồn tại, cấp tài khoản nhận, nhận mã, xác nhận người nhận và kiểm tra đúng hộp xuất hiện trong Hộp đến.
- **API và dữ liệu** · Đã dựng lại Compose, chạy migration hai lần trên volume hiện tại và chạy lại seed. Smoke test thử nhận lại, sai tài khoản, yêu cầu đồng thời, thu hồi, đổi mã, hết hạn và chặn chôn khi chưa xác nhận.
- **Link** · Đã kiểm tra nhận dạng mã dán tay, scheme của app, link HTTPS mang fragment và tài nguyên trang đích. Cấu hình và cách cấp tài khoản nhóm thử ở [README](README.md#tài-khoản-beta-và-lời-mời).

### Nghiệm thu APK tuần 2

Ngày **12/12/2026**, cài thành công APK `preview-lan` 1.0.0 (`versionCode 1`) trên LDPlayer Android 9 bằng `adb install -r`. APK nối Compose qua `adb reverse`. SHA-256 là `811ce676218fad4d597cf4450bcb5f01dcc468ca598578d292fdd41615dea84a`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efd997de-4c92-48a1-b5d0-62c62b1a16a9)

| Ca kiểm tra | Kết quả |
|---|---|
| Đăng nhập lần đầu | Tài khoản beta mới dùng mật khẩu tạm, đổi mật khẩu theo yêu cầu Keycloak, vào trang chính và thấy đúng tên trong Hồ sơ và cài đặt. |
| Mở link khi chưa đăng nhập | Mở link từ Android, force-stop rồi khởi động lại app từ launcher. Sau khi đăng nhập, app đưa về đúng lời mời và nhận được hộp đang chờ xác nhận. |
| Xác nhận trong app | Hộp đến của người nhận ban đầu rỗng. Alice thấy đúng tên người nhận trong “Lời mời của tôi”, bấm xác nhận chôn và API trả đúng hộp cho người nhận. |
| Nhập lại mã | Đăng nhập lại với tài khoản nhận và nhập mã trong màn Nhận lời mời. App nhận diện lời mời đã dùng và hiện đúng hộp trong Hộp đến. |
| Đổi mã và chia sẻ | Alice đổi mã, app mở bảng chia sẻ Android, rồi người gửi thu hồi và thấy trạng thái “Đã thu hồi”. |
| Mất kết nối | Tạm ngắt cổng API khỏi máy ảo, khởi động lại app và thấy thông báo tiếng Việt hướng dẫn kiểm tra mạng. Đã khôi phục kết nối ADB. |

Bản nháp dùng để thử trên APK được tạo qua API trong lab. Cần điện thoại để thử thao tác tạo mới bằng GPS thật. Buổi 10 chờ hai điện thoại và môi trường beta HTTPS để thử mở link từ Zalo hoặc Messenger tới Hộp đến. Migration thêm bảng và chỉ mục, API cũ tiếp tục phục vụ APK trước đó. Triển khai migration cùng bản API mới và cập nhật APK để có màn lời mời.

## Tuần 3 · Hộp đã gửi, bản nháp và gửi lại

Triển khai ngày **12/12/2026** trên `feature/inbox-v1`. **Hộp đã gửi** có phần hộp đã chôn và phần quản lý lời mời. Chủ hộp có thể bỏ bản nháp hoặc thu hồi lời mời khi hộp còn chưa chôn. Bản nháp tự lưu văn bản và tệp trong vùng dữ liệu riêng của app, theo tài khoản trên thiết bị. Màn xem lại hiển thị giờ mở, điểm chôn, bán kính, ghim hoặc radar, quyền riêng tư và người nhận.

App lưu ID hộp và dữ liệu đã xác nhận trước khi bắt đầu gửi. Nếu phản hồi bị mất, app dùng `GET /v1/capsules/{id}/send-state` để kiểm tra ID đó. Trên PostgreSQL, thao tác bỏ bản nháp khóa cùng hàng với thao tác chôn. Dấu bỏ nháp chặn yêu cầu đến muộn kể cả khi hàng hộp chưa được tạo. Sự kiện chôn được ghi một lần cùng transaction.

| Kiểm tra | Kết quả |
|---|---|
| Build, khởi động Compose và migration | API và worker báo healthy. Migration áp dụng hai lần trên volume hiện có; seed chạy lại thành công. |
| `verify.ps1 -Smoke` | Gofmt, kiểm tra phụ thuộc, Go vet, golangci-lint, Go race tests, TypeScript, Expo lint và Compose smoke đều qua. Go chạy trong Docker. |
| Smoke bổ sung cho tuần 3 | Kiểm tra Hộp đã gửi theo chủ hộp, chặn đọc trạng thái hộp của người khác, bỏ nháp và dùng lại ID đã bỏ, bỏ nháp cạnh tranh với tạo hoặc chôn, mời và thu hồi. Relay ngắt kết nối sau khi API trả publish `200`. Gửi lại giữ nguyên `sealed_at` và chỉ có một hộp trong Hộp đã gửi và Hộp đến. |
| Logic bản nháp mobile | Kiểm tra độc lập bằng dữ liệu mô phỏng cho xác thực form, đọc lại nháp sau khi khởi tạo lại module, cô lập theo tài khoản, giữ đúng ảnh và audio đã thay, và dò trạng thái bằng cùng ID sau mất phản hồi. |
| Expo export Android | Tạo bundle Android thành công. |

### Nghiệm thu APK tuần 3

Đã cài đè APK `preview-lan` 1.0.0 (`versionCode 1`) lên APK tuần 2 trên LDPlayer Android 9. Phiên Alice được khôi phục sau khi cập nhật. APK dùng Compose qua `adb reverse`. SHA-256 là `a3550c897cdc9862614b4abacd54e1f8a57a6846ae985ea36fc2aab3397aa909`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/db6c48f1-fd19-468d-9af5-e9b8ede9ecbd)

| Buổi | Kết quả trên APK |
|---|---|
| 11 · Hộp đã gửi | Đã thấy @bob, giờ mở và trạng thái lời mời. Tạo lời mời từ app, kiểm tra Hộp đến chưa có hộp trước xác nhận. Thử chôn sau khi người nhận đã nhận lời mời, thu hồi lời mời đang chờ, bỏ bản nháp đã lên server và bỏ nháp trên máy rồi mở lại app. Đối chiếu Hộp đã gửi, danh sách lời mời và Hộp đến qua API. |
| 12 · Xem lại trước khi chôn | Đổi ngày và giờ bằng bộ chọn Android, nhập tọa độ thử, đặt bán kính 135 m, chọn riêng tư cho @bob và kiểm tra chế độ radar. Đã thấy chế độ ghim ở bản xem lại lời mời. |
| 13 · Lưu nháp chữ | Alice tạo bản nháp, force-stop APK, mở lại và thấy đúng bản nháp. Bob đăng nhập cùng máy và thấy danh sách trống. Đăng nhập lại Alice lấy được cả tiêu đề, lời nhắn và thiết lập đã lưu. |
| 14 · Lưu nháp media | Chọn hai ảnh mẫu khác nhau từ thư viện Android và kiểm tra ảnh thay thế. Ghi âm, bấm nghe thử và thấy điều khiển chuyển sang tạm dừng. Ghi lại, xóa ảnh và audio, gắn lại rồi force-stop. App mở được ảnh và audio đã lưu. PostgreSQL ghi nhận cả hai loại media sau khi gửi. Còn nghiệm thu chất lượng mic, camera và phát media trên điện thoại thật. |
| 15 · Gửi lại cùng ID | ADB định tuyến cổng API của APK qua relay lab. Relay đợi API trả publish `200` rồi ngắt phản hồi. APK hiện lỗi mạng và giữ lần gửi. Force-stop, mở **Bản nháp → Xem lần gửi → Kiểm tra và gửi lại**. Relay ghi nhận `GET send-state` cho cùng ID. Alice và Bob đều thấy hộp trong danh sách tương ứng trên APK. API xác nhận mỗi bên có đúng một mục, Charlie không thấy hộp, còn `sealed_at` giữ nguyên. PostgreSQL có một sự kiện publish và hai loại media. |

Máy lab hiện kết nối LDPlayer. GPS thực địa và chất lượng thu, phát media còn chờ điện thoại Android. Ca buổi 10 còn chờ hai máy và môi trường beta HTTPS.

Migration và hợp đồng API được bổ sung để hỗ trợ APK tuần 3. API tuần 1–2 vẫn hoạt động với schema mới. Bỏ nháp chặn truy cập dữ liệu đã gửi trên server và dọn tệp trên máy. Các blob media đã tải lên server còn cần chính sách dọn theo thời hạn lưu trữ.

## Tuần 4 · Đưa beta tới tay người dùng

Ngày **13/12/2026**, thêm màn mở hộp đọc trạng thái từ PostgreSQL, cập nhật Hộp đến và tải lại tệp đã mở bằng link ký mới. Màn Hồ sơ và cài đặt có tùy chọn riêng cho hộp mới và đến giờ. Worker lấy sự kiện từ Kafka, lưu việc gửi và biên nhận, thử lại khi gateway lỗi, và dọn token khi nhà cung cấp báo thiết bị đã hủy đăng ký.

| Ca kiểm tra | Kết quả hiện có |
|---|---|
| Trạng thái mở và quyền | Compose và beta HTTPS qua kiểm tra trước giờ, ngoài vùng, sai số GPS vượt bán kính, mở đồng thời, Hộp đến chuyển trạng thái, đồng bộ Hộ chiếu và chặn tài khoản khác. Các mẫu GPS của smoke test là dữ liệu kiểm thử. |
| Cấp lại link media | Smoke qua HTTPS đăng nhập bằng Keycloak PKCE, upload và đọc ảnh đã ký. Với JPEG và M4A tạo từ APK, cả hai link cũ trả `403` sau 60 giây. Đăng nhập lại, API cấp link mới trả đúng từng byte của tệp đã gửi. |
| Worker thông báo | Gateway giả lập xác nhận tách hai tùy chọn, chỉ gửi cho đúng người nhận, thử lại sau HTTP `503`, không gửi hộp công khai và đổi liên kết tài khoản trên cùng thiết bị. Unit test kiểm tra kênh, biên nhận và token bị hủy đăng ký. |
| Môi trường beta | Compose project `geo-time-capsule-beta` dùng PostgreSQL, Keycloak và MinIO riêng. HTTPS qua tunnel ngrok tới gateway nội bộ. Trang quản trị, realm quản trị, metrics và cổng quản lý storage không có route công khai. Đã sửa gateway giữ đường dẫn và query ký khi upload, đồng thời phân giải lại API sau khi container được tạo lại. |
| Kiểm tra mã và khôi phục | `verify.ps1 -Smoke -Export` qua toàn bộ kiểm tra Go, TypeScript, lint, Expo Android export và Compose smoke. `node scripts/recovery.mjs` qua ca khởi động lại worker, Kafka và dùng PostGIS khi Redis GEO dừng. |

### Nghiệm thu APK tuần 4

APK `beta-https` 1.0.0 (`versionCode 1`) cài đè thành công lên LDPlayer Android 9 bằng `adb install --no-streaming -r`. APK đăng nhập qua origin HTTPS công khai và không cần `adb reverse`. SHA-256 là `837e16003b13150e3f88bd32662f1eca80c1d943780c98f23a4c55aaea40e210`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/aafb7517-8715-4efd-a4ad-dd93fb575881)

| Buổi | Kết quả trên APK |
|---|---|
| 16 · Mở và xem lại | Mở link tới đúng hộp trước giờ. Sau giờ, từ chối quyền vị trí thì app hiện hướng dẫn và nút cài đặt. Dùng vị trí mô phỏng ở ngoài bán kính thì bị chặn. Đưa vị trí mô phỏng vào vùng thì Bob mở được. Hộp đến chuyển sang “Đã mở”, Hộ chiếu có đúng hộp. Đăng xuất và đăng nhập lại Bob, mở từ Hộ chiếu, bấm tải lại tệp, xem ảnh và phát audio. |
| 17 · Quyền thông báo | Tắt hiển thị thông báo của app trong Android Settings và thử bật báo hộp mới. App hướng dẫn cấp lại quyền và hiện nút cài đặt. Đã thấy hai kênh riêng trong Android. Ca nhận push thật và bấm thông báo vào hộp còn chờ Firebase/FCM V1. |
| 18–19 · HTTPS và mất mạng | Alice đăng nhập, chọn JPEG mẫu và ghi M4A trong APK. Tắt Wi-Fi và dữ liệu di động trong lần gửi. PostgreSQL có một nháp chưa chôn và chưa có media. LDPlayer cần khởi động lại để khôi phục ADB. App mở lại với bản nháp đang gửi, thử lại cùng ID qua HTTPS thành công. PostgreSQL có đúng một hộp, hai loại media và một sự kiện chôn. Đã đổi sang Bob trên APK và thấy đúng hộp. API từ chối Charlie. |
| 20 · Hai người tự thử | Có phiếu nghiệm thu theo thiết bị và mạng. Buổi thử với người dùng thật chờ hai người và thiết bị. |

Backend beta chạy trên máy phát triển. APK dùng hostname của tunnel đang chạy. Các ca còn chờ thiết bị gồm GPS ngoài thực địa, hai điện thoại qua hai mạng và thử nghiệm với một cặp người dùng. Để nhận push Android cần cấu hình Firebase cho APK và FCM V1 cho Expo. [Cấu hình và phiếu nghiệm thu beta](README.md#beta-https)

Migration chỉ bổ sung bảng hàng đợi thông báo và thiết bị. API cũ của APK tuần 1–3 vẫn dùng được ở lab. APK beta dùng issuer và dữ liệu riêng, nên tài khoản lab cần tài khoản tương ứng trong realm beta.

## Tuần 5 · Tạo lý do để quay lại và rủ bạn bè

| Ca kiểm tra ngày 14/12/2026 | Kết quả |
|---|---|
| Hồi quy upload qua HTTPS | Smoke từ chối chuyển hướng trong yêu cầu POST đã ký. Lưu đúng nội dung, đọc đúng phiên bản đã chôn, URL hết hạn trả `403`, URL mới tải được sau đăng nhập lại. Chờ người dùng thật thử lại ca họ gặp trong beta. |
| Mẫu hộp | `node --test scripts/draft-templates.test.mjs` qua ba ca, gồm giờ địa phương, thứ Bảy tuần sau và ngày 29/02. Mẫu gửi mình dùng tài khoản đang đăng nhập. |
| Quyền và gửi đáp lại | Compose và HTTPS smoke xác nhận chỉ nhận tên người gửi và ngày mở từ nội dung đã mở. Hộp đáp lại đi tới Hộp đến của người gửi, tài khoản thứ ba bị từ chối. |
| Nhóm thử mô phỏng | Hai tài khoản QA mới, một người nhận. 1 mở lời mời, 1 nhận đúng hộp, 1 mở với mẫu GPS hợp lệ qua API, 1 gửi hộp đáp lại. Buổi quan sát nhóm người dùng mới đang chờ lịch. |
| Kiểm tra mã | `verify.ps1 -Smoke -Export` qua Go, TypeScript, Expo lint, Android export và Compose smoke. |

`GET /v1/capsules/{id}/content` bổ sung hai trường tùy chọn `sender_username` và `unlocked_at`. APK cũ vẫn dùng được API và tính năng hiện có. Ba tính năng tuần 5 cần APK mới. Thẻ chỉ đưa tên địa điểm vào ảnh khi người dùng nhập và bật hiển thị. [Cách dùng](README.md#mẫu-hộp-gửi-đáp-lại-và-thẻ-polaroid) · [Phiếu ghi kết quả nhóm thử mới](README.md#phiếu-ghi-kết-quả-nhóm-thử-mới)

### Nghiệm thu APK tuần 5

APK `beta-https` 1.0.0 (`versionCode 1`) cài đè thành công bằng `adb install --no-streaming -r` trên LDPlayer Android 9. SHA-256 là `6f9094cce77321bd0361199b5f0d697da7aa9f9925dab665a92c619fb49928d7`. [Tải APK từ EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/aab1e32b-cc1f-458d-bd06-f6a6b497f3c4)

- **Mẫu hộp.** Áp dụng cả ba mẫu, thử giữ nội dung trong hộp thoại xác nhận, chỉnh tiêu đề, lời nhắn, ngày và giờ. Màn xem lại hiện đúng tiêu đề và giờ mở đã chỉnh. Mẫu gửi mình điền đúng tài khoản đang đăng nhập.
- **Gửi đáp lại.** Từ hộp đã mở, app điền sẵn tài khoản người gửi. Chôn qua APK, kiểm tra Hộp đã gửi và API Hộp đến của người gửi ban đầu. Tài khoản thứ ba nhận `404`.
- **Polaroid.** Ảnh hộp và ngày mở hiện trên bản xem trước. Đổi sang ảnh thư viện, ẩn ảnh, ẩn ngày và thêm tên địa điểm. Thử từ chối rồi cấp quyền thư viện. Tệp lấy từ MediaStore là JPEG 840 × 955, có ảnh và tên địa điểm đã chọn. Bấm chia sẻ mở bảng chọn Android.
- **Lời mời và GPS.** Tài khoản QA nhận lời mời bằng link vào app và thấy đúng hộp. Lượt mở trên LDPlayer bị từ chối khi đồng hồ máy ảo nhanh hơn server khoảng 7 giây. Dùng mẫu GPS mô phỏng có thời gian hợp lệ qua API để mở hộp thử trước khi nghiệm thu gửi đáp lại và Polaroid trên APK.

Các ca còn chờ gồm GPS và media trên Android thật, thử iOS, người dùng beta thử lại lỗi gặp trong buổi thử và quan sát một nhóm mới tự sử dụng app.

### Tệp thay đổi trong tuần 5

- **Tạo hộp và đáp lại.** `src/app/create.tsx`, `src/domain/draft-templates.ts`, `src/domain/local-draft.ts`, `src/data/drafts.ts`, `src/presentation/draft-editor.tsx`, `src/presentation/capsule-detail.tsx`.
- **Polaroid.** `src/app/_layout.tsx`, `src/app/polaroid/[id].tsx`, `src/presentation/polaroid.tsx`, `src/data/polaroid.native.ts`, `src/data/polaroid.ts`, `app.config.ts`, `package.json`, `package-lock.json`.
- **Hợp đồng nội dung đã mở.** `backend/internal/capsule/entity.go`, `backend/internal/store/postgres.go`, `backend/openapi.yaml`, `src/domain/capsule.ts`.
- **Kiểm thử và theo dõi.** `scripts/draft-templates.test.mjs`, `scripts/smoke.mjs`, `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md`, `README.md`.

## Tuần 6–7 · Hẹn mở ở hai nơi

Ngày 14/12/2026. [Sơ đồ trạng thái](PROJECT_PLAN.md#hẹn-mở-ở-hai-nơi) · [Cách dùng](README.md#hẹn-mở-ở-hai-nơi) · [Phiếu thực địa](README.md#thử-cuộc-hẹn-ở-hai-địa-điểm)

Mỗi người niêm phong một lần gồm một điểm, bán kính và lời nhắn chữ. Khoảng cách giữa hai tâm phải lớn hơn tổng hai bán kính. Chỉ người được mời chấp nhận được. Chi tiết trả điểm của chính mình. Danh sách bỏ qua cả tọa độ lẫn lời nhắn. Người kia chỉ thấy tiến độ niêm phong và ghé, không thấy điểm và giờ ghé cụ thể. Lượt ghé hợp lệ thứ hai cho mỗi bên đọc lời nhắn của đối phương.

Thao tác chấp nhận, niêm phong và xác nhận ghé khóa cùng hàng cuộc hẹn. PostgreSQL đọc giờ sau khi lấy khóa. Không có tác vụ nền để mở hẹn. Hai bản ghi đã ghé là điều kiện đọc trực tiếp. Khóa chính `(meetup_id, user_id)` giới hạn mỗi người một lời nhắn và một mốc ghé.

### Kiểm thử máy chủ và app

| Phạm vi | Kết quả |
|---|---|
| `docker compose build api`, migration, `up --no-build -d --wait` | Lab và beta HTTPS chạy trên volume cũ. Chạy lại migration thành công. Thêm bảng `meetups` và `meetup_notes` cùng hai chỉ mục. API mới bổ sung 6 thao tác trên 5 đường dẫn. Cài APK mới để thấy màn hẹn. APK cũ dùng các API hộp hiện có như trước. |
| `verify.ps1 -Smoke -Export` | 9/9 bước qua với Go 1.26 trong Docker. Gồm gofmt, kiểm tra phụ thuộc, vet, golangci-lint, Go race, TypeScript, Expo lint, export Android và smoke Compose. Đã đọc lại OpenAPI bằng js-yaml và kiểm tra tham chiếu. |
| `TestMeetupState`, `TestMeetupVisitWindow`, `TestSealMeetupValidation`, `TestCreateMeetup` | Đủ bảy trạng thái, sát biên thời gian và bán kính, mẫu GPS cũ, nhanh hoặc sai số lớn, lời nhắn trống và quá dài. Hai ca hồi quy về UUID sai biến thể và năm vượt giới hạn khi đổi sang UTC đã thất bại trước sửa và qua sau sửa. |
| `node scripts/smoke.mjs` trên lab và beta HTTPS | Alice, Bob và Charlie đăng nhập Keycloak. Kiểm tra 401/404, tự mời, chỉ người nhận chấp nhận, nhận lại, gửi trùng ID, hai nội dung cùng tranh một lượt niêm phong, trùng điểm, sai người, sai vị trí, sai giờ, hết hạn khi chưa nhận hoặc chưa niêm phong. |
| Quyền đọc và thử lại | Kiểm tra đúng tập trường JSON trên danh sách và chi tiết cho từng người. Bốn lần cùng người ghé vẫn chờ người còn lại. Sau khi mở, gửi lại kể cả sau hạn vẫn được đúng ID và đọc lại đúng lời nhắn. Hẹn chỉ có một lượt ghé hết hạn vẫn kín. |
| Đồng thời | Smoke chạy 12 yêu cầu đồng thời cho một hẹn. Kiểm tra bổ sung trong lab bằng Node và psql chạy 20 hẹn × 12 yêu cầu. Cơ sở dữ liệu có đúng 40 lời nhắn và 40 lượt ghé. Zod đọc được danh sách, chi tiết của cả hai và từ chối dữ liệu có lời nhắn trước lúc mở hoặc thiếu lời nhắn khi đã mở. |
| Chờ khóa qua hạn | Giữ khóa hàng bằng `FOR UPDATE` trong 6 giây trên hẹn thử. Gửi lượt thứ hai trước hạn hơn 4 giây. Khi lấy được khóa, API trả `410`, hẹn hết hạn và chưa ghi lượt thứ hai. |

### Nghiệm thu APK tuần 6–7

[APK beta HTTPS đã kiểm tra trên LDPlayer Android 9](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/6b02779f-2a0f-4eea-8659-d74259281bbe). Build `beta-https` trên EAS. SHA-256 `2e52185b8ca1a6535f66799d44cd58d2c63a271badffc3a74d509f7f4a82f28b`. Cài đè bằng `adb install --no-streaming -r` thành công và giữ được phiên. Các bản beta đều hiện 1.0.0 (versionCode 1), dùng mã build hoặc SHA-256 để nhận biết bản này.

- **Hai tài khoản trên một LDPlayer**. Kiểm tra danh sách trống, từ chối tự mời, chọn giờ, gửi, đăng xuất, đăng nhập bằng tài khoản kia, nhận và chấp nhận hẹn. Thử lời nhắn rỗng, chọn điểm bằng GPS mô phỏng và nhập tay. Sai điểm bị từ chối. Đã gửi cả hai lượt ghé từ APK bằng cách lần lượt đổi tài khoản và đổi vị trí. Kiểm tra mỗi tài khoản đọc được đúng nội dung sau lượt thứ hai, kể cả sau khi đăng nhập lại.
- **Lỗi hai điểm cùng chỗ**. Hai lần lấy vị trí cùng nơi lệch khoảng 5 cm khiến phép kiểm tra trùng tâm bỏ sót. Tái hiện trên lab với smoke test trả `200` thay vì `409`. Sau sửa, PostGIS kiểm tra tổng hai bán kính. Các ca lệch vài cm, ngay trong và ngay ngoài ranh giới đã qua. Đã dọn đúng hai hẹn QA lỗi chưa ghi lượt ghé. Trên APK mới, chọn hai vùng chồng nhau hiện hướng dẫn đổi điểm hoặc giảm bán kính và giữ lại lời nhắn để sửa.
- **Lỗi danh sách cũ**. Trên bản đầu, chi tiết đã hết hẹn nhưng khi quay lại, danh sách vẫn báo đến lượt ghé. Bản mới chỉ truy vấn danh sách khi màn hình có tiêu điểm, lấy lại ngay khi quay về và mỗi 15 giây. Thử lại trên APK mới với một hẹn thiếu lượt thứ hai đến hết giờ. Chi tiết và danh sách đều tự hiển thị hết hạn, không lộ lời nhắn.
- **Kiểm tra lại trên bản cuối**. Để danh sách tự nhận hẹn mới từ tài khoản QA qua HTTPS. Nhận và niêm phong trên APK, sửa điểm trùng, xác nhận lượt thứ nhất từ APK. Khi tài khoản kia xác nhận qua API, danh sách tự đổi sang **Đã mở**. Đọc đúng lời nhắn của người kia, đối chiếu API cả hai bên và mở lại sau khi đóng hẳn app. [Ba ca kiểm thử hồi quy](README.md#kiểm-thử-hồi-quy-màn-hẹn).
- **Giới hạn máy ảo**. Giờ tự động LDPlayer nhanh hơn máy chủ khoảng 7 giây, vượt ngưỡng GPS 5 giây. Khi thử ghé đã tạm đồng bộ giờ máy ảo và bật thêm nguồn vị trí mạng, giữ nguyên quy tắc máy chủ. Đã trả cài đặt về giờ tự động và GPS như cũ. Một lần lệnh khởi động ADB hết thời gian chờ khi vừa đổi lại đồng hồ. Thử đóng và mở lại sau đó thành công. Nếu GPS báo lỗi khi thử lại trên LDPlayer, kiểm tra chênh lệch đồng hồ trước.

**Buổi 34–35 còn mở.** Chờ hai thiết bị thật ở hai nơi, GPS ngoài trời và một cặp người dùng mới. Các tài khoản thử và mẫu GPS giả lập chỉ dùng cho kiểm thử kỹ thuật. Chưa thử iOS. APK beta phụ thuộc tunnel HTTPS đang chạy.

### Tệp thay đổi trong tuần 6–7

- **Nghiệp vụ và dữ liệu** gồm `backend/internal/capsule/{meetup.go,meetup_test.go,errors.go,ports.go}` và `backend/internal/store/{meetups.go,schema.sql}`.
- **API và kiểm thử** gồm `backend/internal/transport/{http.go,dto.go,meetups.go}`, `backend/openapi.yaml`, `scripts/smoke.mjs`, `src/domain/{local-draft.ts,meetup.ts}` và `src/data/api.ts`.
- **Màn hình** gồm `src/app/{index.tsx,_layout.tsx}`, `src/app/meetups/{index.tsx,new.tsx,[id].tsx}` và `src/presentation/{meetup.tsx,new-meetup.tsx}`.
- **Tài liệu** gồm `PROJECT_PLAN.md`, `IMPLEMENTATION_PLAN.md`, `PROJECT_STATUS.md` và `README.md`.

## Lưu vào Git trước khi đổi máy

Tại thời điểm bàn giao, mã MVP đang nằm trong cây làm việc của nhánh `master` và repository chưa có remote. Trong diff, `app.json` bị xóa vì cấu hình đã chuyển sang `app.config.ts`. Kiểm tra danh sách file trước khi stage. `.env`, `.env.local` và bundle trong `.expo` thuộc máy phát triển và đã được Git bỏ qua.

```powershell
git status --short
git add -A
git diff --cached --check
git diff --cached --stat
git commit -m "Implement Geo Time Capsule MVP and document Android acceptance"
```

Để clone ở nhà, tạo repository Git trống rồi thay giá trị mẫu bằng URL thật.

```powershell
git remote add origin 'URL_REPOSITORY'
git push -u origin HEAD
```

Nếu chuyển máy bằng file, sau khi commit chạy `git bundle create ../geo-time-capsule.bundle --all`. Chép file bundle sang máy ở nhà rồi chạy `git clone .\geo-time-capsule.bundle geo-time-capsule` từ thư mục chứa file.

## Khởi động lại ở nhà

1. Mở repo với Docker Compose, Node.js 24 và Go 1.26 nếu muốn chạy Go tests ngoài container. Tạo `.env` từ `.env.example`. Chọn **IP LAN của máy chạy Docker trước khi seed hoặc đăng nhập**. Điện thoại và máy tính dùng cùng Wi-Fi riêng.
2. Đặt `CAPSULE_HOST` bằng IP LAN, `CAPSULE_BIND=0.0.0.0` và thay `localhost` bằng IP đó trong `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_OIDC_ISSUER`. Đặt `DEMO_LAT` và `DEMO_LNG` gần nơi thử trước khi seed. Điện thoại cần truy cập cổng 18080, 18081 và 19000.
3. Dựng backend, seed và chạy smoke. Đoạn lệnh dưới đây dùng IP mẫu. Thay bằng cùng IP đã điền trong `.env`.

```powershell
npm.cmd ci
docker compose up -d --build --wait --wait-timeout 240
docker compose run --rm seed

$capsuleLanHost = '192.168.1.42'
$env:CAPSULE_SMOKE_API = "http://${capsuleLanHost}:18080"
$env:CAPSULE_SMOKE_ISSUER = "http://${capsuleLanHost}:18081/realms/capsules"
node scripts/smoke.mjs
```

**Nếu máy ở nhà đã có volume từng chạy với `localhost` hoặc IP khác**, ưu tiên dùng một Compose project riêng cho lab Android. Đổi host làm đổi OIDC issuer. Tài khoản cũ vẫn gắn với issuer trước đó và tên người dùng duy nhất có thể dẫn tới lỗi `409`. Dừng project cũ bằng `docker compose down` để giải phóng cổng và giữ volume, sau đó đặt `$env:COMPOSE_PROJECT_NAME = 'geo-time-capsule-home'` trước khi dựng lại stack lab. Khi IP thay đổi, cập nhật đồng thời cấu hình Compose, EAS và APK preview.

## Việc kế tiếp trên Android thật

1. Dùng `.expo/preview-lan.apk` trên máy hoặc tải từ [bản build EAS](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efbdfc91-3e39-4a90-a85f-c80c1c596ce8). APK này dùng backend `localhost` và cần [nối cổng qua ADB](README.md#thử-apk-qua-adb-với-backend-localhost). Để thử qua Wi-Fi, cấu hình địa chỉ LAN trong môi trường `preview` rồi build theo mục **Chạy trên Android** trong [README](README.md#chạy-trên-android).
2. Cài APK lên điện thoại. Google Maps cần key gắn với package `com.geotimecapsule.app` và SHA-1 của khóa ký APK. Có thể thử danh sách, radar và khóa kép trước khi có key.
3. Thực hiện checklist dưới đây. Ghi model máy, phiên bản Android, bản APK, kết quả và lỗi tái hiện được. Ưu tiên sửa lỗi tái hiện trên máy thật rồi chạy lại smoke và các kiểm tra liên quan.

- [ ] Đăng nhập Alice, Bob và Charlie, rồi thử đăng xuất và đổi tài khoản.
- [ ] Alice chôn một hộp công khai có ghim và một hộp radar riêng cho Bob. Kiểm tra chụp ảnh, ghi âm, upload và bản đồ.
- [ ] Bob thấy hộp riêng và dò được hướng. Charlie không thấy hộp riêng trong discovery.
- [ ] Mở trước giờ bị từ chối. Sau giờ hẹn, mở ngoài vùng bị từ chối. Đứng đủ gần với GPS chính xác thì mở thành công.
- [ ] Sau khi mở, xem ảnh, phát audio và kiểm tra hộp xuất hiện trong Hộ chiếu.
- [ ] Bật báo hộp gần đây khi đứng ngoài vùng thông báo và trong phạm vi discovery. Khóa màn hình rồi đi vào vùng đã đăng ký. Thử thêm trường hợp từ chối quyền nền và mở lại app sau khi bị force-stop.
- [ ] Quay video demo khoảng 5 phút sau khi các ca trên đạt.

Nếu app đăng nhập được nhưng upload lỗi, kiểm tra cổng `19000` và host trong URL MinIO đã ký. Nếu app không kết nối được ngay từ đầu, thử mở `http://<IP-LAN>:18080/readyz` và trang discovery OIDC của Keycloak từ trình duyệt điện thoại để kiểm tra kết nối LAN.

## Sau nghiệm thu

Chốt kết quả Android và dùng buổi demo để luyện phỏng vấn. Trình bày vì sao PostgreSQL giữ quyền mở và giờ hẹn, Redis GEO giúp discovery, rồi giải thích cách outbox và khóa duy nhất xử lý việc phát lại sự kiện. Các mốc sản phẩm sau đó gồm thử hẹn ở hai điểm thật với một cặp mới và thử iOS thật. Khi chuẩn bị staging, ưu tiên HTTPS, S3 được bảo trì, khôi phục backup và luồng quản lý nội dung.
