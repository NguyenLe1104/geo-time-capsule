# Lịch triển khai Geo Time Capsule

Mục tiêu đầu tiên là beta Android cho nhóm được mời. Hai người có thể tự gửi, nhận và mở hộp riêng trên hai mạng khác nhau. Sau beta, thử các tính năng thu hút người mới, triển khai **Hẹn mở ở hai nơi** và chuẩn bị phát hành công khai.

Dự kiến 5 buổi mỗi tuần, 90–120 phút mỗi buổi. Dùng màn hình, form và nút tối giản để kiểm tra nghiệp vụ. Chọn template UI sau khi các luồng chính chạy ổn và đã có phản hồi beta.

## Cách theo dõi

- Bắt đầu từ mục chưa tích đầu tiên. Hộp đến v1 là tính năng đầu tiên trên nhánh `feature/inbox-v1`.
- Sau mỗi buổi, ghi ngày, commit hoặc PR, ca đã thử và lỗi còn lại ngay dưới mục tương ứng. Tích checkbox khi đạt kết quả ghi trong mục. Nếu cần thêm thời gian, tiếp tục cùng mục ở buổi kế tiếp.
- Trước khi code, tự lần theo luồng từ thao tác trên app tới request, quyền và dữ liệu. Bạn viết phần chính. Agent chỉ đường trong repo, review diff, bổ sung ca kiểm thử đã thống nhất và tự chạy kiểm tra.
- Đọc [quy tắc repo](AGENTS.md), [kiến trúc và roadmap](PROJECT_PLAN.md), [trạng thái bàn giao](PROJECT_STATUS.md) và [lệnh chạy dự án](README.md) khi bắt đầu một phiên mới.

## Tuần 1 · Nắm MVP và làm Hộp đến

- [x] **01 · Dựng lab.** Build stack từ code hiện tại và chạy smoke test. Dùng Alice, Bob và Charlie để lần theo một hộp từ lúc chôn tới lúc mở.
  - 11/12/2026 · Build lại API và worker. Smoke test qua luồng chôn, phân quyền, khóa giờ và GPS, media và Hộ chiếu. [Kết quả kiểm tra](PROJECT_STATUS.md#kiểm-tra-lại-lab-và-phiên-đăng-nhập).
- [ ] **02 · Thử APK hiện tại.** Cài `preview-lan` trên Android thật. Thử chôn, tìm, mở và xem lại hộp. Ghi kết quả camera, mic, GPS và thông báo gần hộp theo [checklist thiết bị](PROJECT_STATUS.md#việc-kế-tiếp-trên-android-thật).
  - 11/12/2026 · Đã build [APK `preview-lan`](https://expo.dev/accounts/nguyenle114s-team/projects/geo-timecapsule/builds/efbdfc91-3e39-4a90-a85f-c80c1c596ce8), tải về `.expo/preview-lan.apk` và cài trên LDPlayer Android 9. Đã xem lại lời nhắn và thử ghi âm trên máy ảo. GPS báo lỗi cài đặt thiết bị. Nghiệm thu đầy đủ còn chờ điện thoại Android thật.
- [x] **03 · Hiểu phiên đăng nhập.** Lần theo `AuthGate` → Keycloak → phiên → `/me`. Thử đóng app, hết phiên, đăng xuất và đổi tài khoản.
  - 11/12/2026 · API trả `401` khi access token hết hạn tự nhiên và Keycloak từ chối refresh token sau đăng xuất. Trên APK cài ở LDPlayer, force-stop rồi mở lại khôi phục Alice, đăng xuất rồi mở lại về màn đăng nhập, sau đó đổi sang Bob và Charlie thành công. [Kết quả kiểm tra](PROJECT_STATUS.md#kiểm-tra-lại-lab-và-phiên-đăng-nhập).
- [x] **04 · Backend Hộp đến v1.** Viết `GET /v1/inbox`, lấy người nhận từ phiên đăng nhập. Trả ID, tiêu đề, giờ mở và trạng thái do máy chủ xác định cho hộp riêng đã chôn. Kiểm tra Bob thấy hộp khi ở xa và Charlie chỉ thấy hộp gửi cho Charlie.
  - 11/12/2026 · Smoke test trên stack mới qua các ca phân quyền, hộp nháp và ba trạng thái. Go race test qua trong Docker.
- [x] **05 · Màn Hộp đến.** Nối OpenAPI, Zod và API client vào màn danh sách. Thử tải, danh sách rỗng, lỗi, thử lại và bấm vào màn mở hộp hiện có.
  - 12/12/2026 · `preview-lan` trên LDPlayer đã qua các ca đang tải, danh sách rỗng với Alice, lỗi HTTP và mất kết nối, thử lại với API thật, mở đúng hộp với Bob. Lint, typecheck và smoke test đều qua. [Kết quả nghiệm thu](PROJECT_STATUS.md#nghiệm-thu-màn-hộp-đến).

## Tuần 2 · Tài khoản beta và lời mời

- [x] **06 · Tài khoản beta.** Cấp tài khoản Keycloak cho nhóm thử. Thêm Hồ sơ/Cài đặt tối giản và kiểm tra tài khoản mới vào được trang chính.
  - 12/12/2026 · Đã cấp tài khoản thử trong Keycloak lab. Trên APK, tài khoản mới đổi mật khẩu tạm, vào trang chính và thấy đúng tên trong Hồ sơ và cài đặt.
- [x] **07 · Tạo lời mời.** Vẽ trạng thái tạo, đã nhận, hết hạn và bị thu hồi. Viết API tạo lời mời và kiểm tra quyền người gửi, hạn dùng và thu hồi.
  - 12/12/2026 · API tạo lời mời cùng bản nháp, liệt kê theo chủ hộp, thu hồi và đổi mã. Compose smoke và migration trên dữ liệu hiện có đã qua. [Luồng trạng thái](PROJECT_STATUS.md#tuần-2--tài-khoản-beta-và-lời-mời).
- [x] **08 · Nhận lời mời.** Viết API nhận bằng tài khoản đã đăng nhập. Thử nhận hợp lệ, nhận lại, sai tài khoản, hết hạn và bị thu hồi. Nếu người nhận chưa có tài khoản, giữ hộp ở bản nháp cho tới khi người gửi xác nhận tài khoản nhận để chôn.
  - 12/12/2026 · Đã qua các ca nhận, nhận lại, sai tài khoản, hết hạn, thu hồi và nhận đồng thời. Đã thử tạo lời mời trước khi người nhận được cấp tài khoản Keycloak. Chỉ sau khi người gửi xác nhận chôn, hộp mới hiện ở Hộp đến.
- [x] **09 · Màn nhận lời mời.** Nhận bằng link hoặc mã. Khôi phục đúng lời mời sau đăng nhập và cho nhập lại mã sau khi cài app.
  - 12/12/2026 · Trên APK, mở link khi chưa đăng nhập, force-stop và mở lại app rồi nhận đúng lời mời sau Keycloak. Nhập lại mã thủ công sau khi người gửi xác nhận và xem đúng hộp trong Hộp đến. [Kết quả trên APK](PROJECT_STATUS.md#nghiệm-thu-apk-tuần-2).
- [ ] **10 · Chia sẻ từ điện thoại.** Gửi lời mời qua Zalo hoặc Messenger. Dùng hai máy để thử từ lúc mở link đến lúc thấy đúng hộp trong Hộp đến.
  - 12/12/2026 · Đã thử đổi mã, mở bảng chia sẻ Android, thu hồi và kiểm tra trang đích nhận lời mời. Kịch bản Zalo/Messenger trên hai điện thoại với backend HTTPS còn chờ thiết bị và môi trường beta.

## Tuần 3 · Hộp đã gửi, bản nháp và gửi lại

- [x] **11 · Hộp đã gửi.** Hiển thị người nhận, giờ mở và trạng thái lời mời. Thêm thao tác bỏ bản nháp và thu hồi lời mời chưa nhận.
  - 12/12/2026 · APK đã qua tạo lời mời, xác nhận người nhận, thu hồi, bỏ bản nháp trên server và bỏ bản nháp trên máy. Smoke test kiểm tra quyền chủ hộp và ca bỏ nháp đồng thời với chôn.
- [x] **12 · Xem lại trước khi chôn.** Hoàn thiện chọn ngày giờ, vị trí, bán kính và ghim hoặc radar. Cho xem lại người nhận và quyền riêng tư trước khi chôn.
  - 12/12/2026 · Đã kiểm tra bộ chọn ngày giờ, tọa độ nhập tay, bán kính, ghim, radar và quyền riêng tư trên APK. Đo GPS ngoài thực địa nằm trong checklist Android thật.
- [x] **13 · Lưu nháp chữ.** Lưu theo tài khoản. Thử đóng app, mở lại và đổi tài khoản giữa chừng.
  - 12/12/2026 · Đã force-stop và khôi phục bản nháp Alice. Bob mở app trên cùng máy với danh sách trống. Đăng nhập lại Alice vẫn thấy nội dung và các thiết lập đã lưu.
- [ ] **14 · Lưu nháp media.** Thêm chọn ảnh từ thư viện, nghe thử audio, thay và xóa tệp. Thử đóng app rồi tiếp tục với đủ ảnh và audio.
  - 12/12/2026 · APK trên LDPlayer đã qua chọn ảnh, thay ảnh, thu và nghe thử audio, xóa tệp, force-stop, mở lại và gửi đủ ảnh lẫn audio. Còn nghiệm thu camera, mic và phát audio trên Android thật.
- [x] **15 · Gửi lại cùng ID.** Tái hiện ca server đã chôn hộp nhưng điện thoại mất phản hồi. Thử gửi lại và xác nhận chỉ có một hộp.
  - 12/12/2026 · Relay đã ngắt phản hồi publish sau khi server trả `200` cho APK. Force-stop, mở lại và gửi lại cùng ID. Compose xác nhận một hộp, giờ chôn giữ nguyên và một sự kiện publish. [Chi tiết kiểm thử tuần 3](PROJECT_STATUS.md#nghiệm-thu-apk-tuần-3).

## Tuần 4 · Đưa beta tới tay người dùng

- [x] **16 · Mở và xem lại hộp.** Hướng dẫn khi chưa đến giờ, ngoài vùng, GPS yếu hoặc thiếu quyền. Khi mở thành công, kiểm tra cập nhật Hộp đến và Hộ chiếu. Thử xem lại ảnh và audio sau đăng nhập lại và khi link media hết hạn.
  - 13/12/2026 · LDPlayer đã qua ca trước giờ, từ chối vị trí, ngoài vùng, mở bằng GPS mô phỏng và xem lại từ Hộ chiếu sau đăng nhập. Smoke kiểm tra GPS yếu. Hai link của ảnh và audio tải từ APK hết hạn, cấp lại đọc đúng tệp. GPS ngoài thực địa chờ Android thật.
- [ ] **17 · Thông báo hộp mới và đến giờ.** Bấm thông báo vào đúng hộp. Cho bật hoặc tắt từng loại và thử trường hợp từ chối quyền.
  - 13/12/2026 · Worker qua kiểm thử hai tùy chọn với gateway giả lập. APK hiện hướng dẫn khi bị tắt quyền trong Android Settings. Nhận và bấm push trên Android cần cấu hình Firebase/FCM V1.
- [ ] **18 · Môi trường thử nghiệm HTTPS.** Dựng API, Keycloak và media. Từ điện thoại ngoài LAN, xác nhận đăng nhập, tải lên và đọc media.
  - 13/12/2026 · Đã dựng stack beta riêng. APK trên LDPlayer đăng nhập, tải lên và đọc JPEG/M4A qua địa chỉ HTTPS công khai. Ca điện thoại ngoài LAN còn chờ thiết bị.
- [ ] **19 · APK beta.** Build và thử toàn bộ luồng trên hai máy, hai mạng khác nhau. Thử cả mất mạng giữa lúc gửi và đổi tài khoản.
  - 13/12/2026 · Đã ký và cài APK `beta-https`. LDPlayer qua gửi lại cùng ID sau mất mạng và đổi Alice sang Bob. Còn hai điện thoại và hai mạng. [Nghiệm thu APK tuần 4](PROJECT_STATUS.md#nghiệm-thu-apk-tuần-4).
- [ ] **20 · Beta với người dùng thật.** Đưa APK cho một cặp tự nhận và mở hộp. Ghi điểm cần trợ giúp và chọn một lỗi chặn có bước tái hiện.
  - 13/12/2026 · Đã thêm [phiếu nghiệm thu cho hai người](README.md#phiếu-nghiệm-thu-cho-hai-người). Buổi thử cần hai người dùng với thiết bị thật.

## Tuần 5 · Tạo lý do để quay lại và rủ bạn bè

- [ ] **21 · Sửa lỗi chặn từ beta.** Cho người đã gặp lỗi thử lại đúng ca đó.
  - 14/12/2026 · Kiểm tra lại lỗi upload JPEG qua HTTPS bằng smoke test từ chối mọi chuyển hướng. Máy chủ lưu và trả đúng dữ liệu. Chờ buổi thử với người dùng thật để ghi lỗi họ gặp và nghiệm thu lại.
- [x] **22 · Mẫu theo dịp.** Thêm Sinh nhật, Hẹn ở quán cũ và Gửi mình một năm sau vào form tạo hộp. Cho chỉnh nội dung và ngày giờ đã gợi ý.
  - 14/12/2026 · Thử cả ba mẫu trên APK LDPlayer. Đổi tiêu đề, lời nhắn, ngày và giờ mở, kiểm tra xác nhận thay nội dung và hộp riêng gửi cho chính mình.
- [x] **23 · Gửi hộp đáp lại.** Từ hộp đã mở, tạo hộp mới với người gửi ban đầu được điền sẵn làm người nhận.
  - 14/12/2026 · Gửi từ APK beta qua HTTPS. Người gửi ban đầu có đúng một hộp đáp lại trong Hộp đến. Tài khoản khác nhận `404`.
- [x] **24 · Thẻ Polaroid.** Xuất một ảnh sau khi mở hộp. Cho xem trước và chọn ảnh, ngày mở và thông tin địa điểm trước khi lưu hoặc chia sẻ.
  - 14/12/2026 · LDPlayer qua chọn ảnh khác, ẩn ảnh và ngày, nhập tên địa điểm, từ chối rồi cấp quyền lưu JPEG và mở bảng chia sẻ Android. Còn nghiệm thu media trên Android thật. [Kết quả APK](PROJECT_STATUS.md#nghiệm-thu-apk-tuần-5).
- [ ] **25 · Thử với nhóm mới.** Ghi số người mở lời mời, nhận đúng hộp, mở thành công và tự gửi một hộp tiếp theo.
  - 14/12/2026 · Một người nhận mô phỏng trên beta HTTPS qua đủ bốn bước. Chờ nhóm người dùng mới tự thao tác để điền [phiếu ghi kết quả](README.md#phiếu-ghi-kết-quả-nhóm-thử-mới).

## Tuần 6–7 · Hẹn mở ở hai nơi

- [x] **26 · Vẽ trạng thái cuộc hẹn.** Xác định các bước tạo, chấp nhận, niêm phong, đã ghé, đã mở và hết hẹn cho hai người, hai điểm và một khung thời gian.
  - 14/12/2026 · [Sơ đồ và điều kiện chuyển trạng thái](PROJECT_PLAN.md#hẹn-mở-ở-hai-nơi). Kiểm thử cả bảy trạng thái.
- [x] **27 · Tạo và chấp nhận hẹn.** Kiểm tra chỉ người tham gia được xử lý lời hẹn của mình.
  - 14/12/2026 · Chỉ người được mời chấp nhận được. Thử mời chính mình, gửi lại, thay người nhận, dùng tài khoản thứ ba và xử lý sau hạn.
- [x] **28 · Niêm phong lời nhắn.** Mỗi người lưu một lời nhắn. Nội dung được cấp sau khi cuộc hẹn đủ điều kiện mở.
  - 14/12/2026 · Hai nội dung khác nhau gửi đồng thời từ cùng một người chỉ ghi được một lần. Đổi điểm sau khi niêm phong và chọn trùng điểm đều bị từ chối.
- [x] **29 · Xác nhận đã ghé.** Máy chủ kiểm tra đúng người, đúng điểm và đúng thời gian. Người kia chỉ thấy trạng thái lượt ghé.
  - 14/12/2026 · PostGIS và giờ PostgreSQL kiểm tra vị trí, sai số và hai mốc thời gian. Thử sai điểm, mẫu cũ, đồng hồ nhanh, đến sớm và đến muộn. GPS ngoài thực địa theo dõi ở buổi 34.
- [x] **30 · Mở cho cả hai.** Lượt ghé hợp lệ thứ hai mở hai lời nhắn cho hai người tham gia. Thử gửi lại yêu cầu để kiểm tra kết quả nhất quán.
  - 14/12/2026 · Bốn yêu cầu từ cùng một người vẫn chỉ ghi một lượt. Sau lượt hợp lệ của người kia, mỗi bên đọc được đúng lời nhắn của đối phương kể cả sau hạn.
- [x] **31 · Kiểm thử thời gian và đồng thời.** Thử đến lệch giờ, hết hẹn và hai lượt xác nhận đến gần như đồng thời.
  - 14/12/2026 · Lab ghi đúng 40 lượt ghé trong 20 cuộc hẹn với 240 yêu cầu. Khi yêu cầu phải chờ khóa đến quá hạn, máy chủ trả `410`. [Báo cáo kiểm thử](PROJECT_STATUS.md#tuần-67--hẹn-mở-ở-hai-nơi).
- [x] **32 · Màn chấp nhận hẹn.** Nối luồng nhận hẹn, chọn điểm và niêm phong lời nhắn bằng UI tối giản.
  - 14/12/2026 · Đã thử tạo và nhận trên APK với hai tài khoản. GPS mô phỏng ở cùng một nơi lệch vài cm làm lộ lỗi trùng vùng. Đã sửa, thử lại, đổi điểm thủ công và niêm phong thành công.
- [x] **33 · Màn tiến độ và mở.** Hiển thị trạng thái lượt ghé và cho đọc lời nhắn sau khi máy chủ xác nhận mở.
  - 14/12/2026 · Hai tài khoản lần lượt xác nhận từ APK trên cùng LDPlayer. Đã kiểm tra chờ lượt thứ hai, mở, đăng nhập lại và đọc đúng lời nhắn. Sửa lỗi danh sách còn trạng thái cũ khi quay về sau hạn. [Kết quả Android](PROJECT_STATUS.md#nghiệm-thu-apk-tuần-67).
- [ ] **34 · Thử ở hai địa điểm thật.** Dùng hai thiết bị, ghi ca lỗi và chạy lại sau bản sửa.
  - 14/12/2026 · Chờ hai máy thật ở hai địa điểm. [Phiếu nghiệm thu 34A–34D](README.md#thử-cuộc-hẹn-ở-hai-địa-điểm).
- [ ] **35 · Thử với một cặp mới.** Quan sát họ tự nhận hẹn, ghé đúng điểm và mở hai lời nhắn. Ghi chỗ họ cần trợ giúp.
  - 14/12/2026 · Đã có [phiếu quan sát](README.md#thử-cuộc-hẹn-ở-hai-địa-điểm). Chưa có cặp người dùng mới tham gia.

## Buổi 36–45 · Chuẩn bị phát hành công khai

Ngày 15/12/2026 · [Bằng chứng kiểm thử lab](PROJECT_STATUS.md) · [Cách chạy lại](docs/RELEASE_RUNBOOK.md) · [Điều kiện phát hành còn mở](docs/STORE_REVIEW.md). Dấu tick thể hiện phạm vi đã nghiệm thu trong lab.

- [x] **36 · Tự đăng ký và khôi phục.** Thiết lập xác minh email và đặt lại mật khẩu qua Keycloak. Thử quay lại đúng lời mời sau xác thực.
- [x] **37 · Xóa tài khoản và dữ liệu.** Thử một yêu cầu xóa và kiểm chứng dữ liệu trong database lẫn tệp media liên quan.
- [x] **38 · Yêu cầu xóa và hỗ trợ.** Bổ sung điểm bắt đầu yêu cầu từ app và trang web. Hoàn thiện trang riêng tư và hỗ trợ.
- [x] **39 · Báo cáo hộp.** Ghi nhận báo cáo từ người dùng và quyền xem báo cáo của người vận hành.
- [x] **40 · Chặn và giới hạn lời mời.** Thử chặn người gửi và xử lý gửi lời mời hàng loạt.
- [x] **41 · Xử lý báo cáo.** Thử trọn luồng từ lúc người dùng báo cáo đến lúc người vận hành xử lý.
- [x] **42 · Production và backup.** Tách cấu hình, thông tin xác thực và storage. Thử khôi phục backup và kiểm tra dữ liệu sau khôi phục.
- [ ] **43 · Cảnh báo và phát hành.** Thiết lập cảnh báo lỗi và crash. Diễn tập cập nhật và quay về bản trước.
  - 15/12 · Đã thử Prometheus, tín hiệu lỗi render và rollback canary. Còn xác nhận cảnh báo Play thực và kênh trực.
- [ ] **44 · Kiểm thử Android mở rộng.** Thử trên nhiều máy với chữ phóng to, TalkBack và quyền vị trí nền. Ghi kết quả theo model, phiên bản Android và APK.
  - 15/12 · Có kết quả LDPlayer trong PROJECT_STATUS.md. Còn thiếu máy thật, TalkBack và quyền nền riêng.
- [ ] **45 · Chuẩn bị bản review.** Chuẩn bị bản build, thông tin store và tài khoản thử. Dùng kết quả beta để chốt phạm vi refactor UI.
  - 15/12 · Có [hồ sơ store](docs/STORE_REVIEW.md), tài khoản thử và APK lab. Còn chờ người dùng beta và bản cấu hình production.

## Buổi 46–51 · Kiểm tra trước phát hành

- [x] **46 · Đánh giá dự án.** Ghi [8 vấn đề](docs/BUG_BACKLOG.md) và [ma trận kiểm thử](docs/TEST_MATRIX.md).
- [x] **47 · Sửa lỗi ưu tiên.** Cô lập phiên, vị trí và phản hồi API, kiểm tra chủ bản nháp, dừng polling không cần thiết, xử lý sự kiện bị xóa. Kiểm tra thêm trường hợp SecureStore lỗi kép.
- [x] **48 · Kiểm thử tự động.** Chạy Node, smoke, dọn media, phân trang và phục hồi worker, Redis, Kafka trong Checks.
- [x] **49 · Dữ liệu và hiệu năng.** Dọn nội dung nháp đã bỏ, phân trang bốn danh sách, đo 100 và 10.000 bản ghi. Xem [bảng số đo](PROJECT_STATUS.md#buổi-4649--16122026).
- [x] **50 · Kiểm thử Android tự động.** Chạy [Maestro và ADB](docs/ANDROID_E2E.md) trên APK `026a07b`, sửa vòng lặp xin quyền. [16/16 bước chính, 7/7 bước quyền và kết quả geofence](PROJECT_STATUS.md#buổi-50--17122026).
- [x] **51 · Kiểm thử tải đồng thời.** Chạy [lab riêng](docs/LOAD_TEST.md) với 5–100 tài khoản, đo Khám phá khi Redis gặp sự cố, kiểm tra cấp quyền, mở lại và độ trễ Hộ chiếu. [Kết quả và giới hạn](PROJECT_STATUS.md#buổi-51--17122026).
- [ ] **Thông báo nền khi không có nguồn GPS khác.** Kiểm tra trên Android thật. LDPlayer ngừng cập nhật mẫu GPS khi chỉ còn launcher.
- [ ] **Nghiệm thu thiết bị.** Kiểm tra GPS, geofence, media, lỗi lưu trữ và đổi tài khoản trên APK thật. Việc xuất bundle chưa xác nhận các ca này.

## Buổi 52–59 · Tài khoản, gửi hộp và tương tác

Dấu hoàn thành ở phần này ghi nhận **phần phát triển và kiểm thử trong lab**. Xem [hướng dẫn thử từng luồng](docs/COMMUNITY.md) và [kết quả](PROJECT_STATUS.md#buổi-5259--17122026).

- [x] **52 · Tài khoản.** Xem danh sách đã chặn, bỏ chặn và tự động xử lý yêu cầu xóa danh tính Keycloak đã được ghi nhận.
- [x] **53 · Gửi khi mất mạng.** Lưu yêu cầu đã xác nhận theo tài khoản, tiếp tục từ tệp đã tải, tạm dừng và thử lại bằng cùng ID.
- [x] **54 · Trung tâm thông báo.** Xem hộp mới, hộp đến giờ, số chưa đọc và mở đúng hộp.
- [x] **55 · Tìm hộp.** Lọc Hộp đến và Hộp đã gửi theo tiêu đề, người liên quan, trạng thái và sắp theo giờ mở.
- [x] **56 · Bạn bè.** Gửi, nhận, hủy, từ chối lời kết bạn, xóa bạn, chặn và tạo hộp cho bạn.
- [x] **57 · Hồ sơ.** Đổi tên hiển thị, chọn biểu tượng đại diện, giới hạn người xem và tắt nhận yêu cầu kết bạn.
- [x] **58 · Phản hồi.** Cho người đã mở hộp gửi, sửa hoặc xóa cảm xúc và lời nhắn. Người gửi đọc ở Hộp đã gửi.
- [x] **59 · Kiểm duyệt.** Xử lý báo cáo, gỡ hộp, tra cứu và hạn chế hoặc khôi phục quyền gửi.

### Nghiệm thu sau tích hợp

- [ ] Thử bản cài mới trên Android và iPhone với hai tài khoản, gián đoạn ảnh và ghi âm, hết dung lượng, đóng hẳn app, đổi mạng và đổi tài khoản.
- [ ] Kiểm tra quyền trong môi trường HTTPS với tài khoản kiểm duyệt riêng. Cấu hình và theo dõi worker xóa danh tính trên realm thử nghiệm trước khi triển khai.

## Buổi 60–61 · Tích hợp và trải nghiệm

- [x] **60 · Tích hợp trong lab.** 18/12/2026 · `bd95f50` · Docker và APK trên LDPlayer. Qua 31 bước chuẩn và 27 bước bổ sung kết hợp API. Chưa nghiệm thu beta ngoài LAN hoặc điện thoại thật.
- [x] **61 · Đánh giá UX và thiết kế luồng.** 20/12/2026 · [TASK-016](docs/management/tasks/TASK-016.md) · [Kiểm kê màn hình và thứ tự đề xuất 62–68](docs/UX_AUDIT_61.md) cùng [bản mẫu bấm thử](docs/ux-61.html). Kết quả của buổi khảo sát được lưu để đối chiếu.
- [x] **61.1 · Sửa UX trong ứng dụng.** [TASK-017](docs/management/tasks/TASK-017.md) · Chọn người nhận trước, xác nhận riêng tư, điều hướng, trạng thái lời mời, hộp, lần gửi, thông báo và nhãn nhập liệu. Xem kết quả và giới hạn nghiệm thu tại [PROJECT_STATUS](PROJECT_STATUS.md).

## Backlog sau buổi 45

Đối chiếu [bằng chứng kiểm thử](PROJECT_STATUS.md) và [phiếu thực địa](docs/MEMORY_TRAILS.md). Dấu tích ở phần triển khai ghi nhận code và kiểm thử lab.

- [x] Ghi âm tùy chọn và lưu cặp kỷ niệm **Hẹn mở ở hai nơi** vào Hộ chiếu sau hai lượt ghé.
- [x] Nhắc hằng năm theo từng kỷ niệm và hẹn lại từ hộp đã mở hoặc cặp đôi.
- [x] Thử hộp nhóm 2–12 người, kiểm tra từng bản riêng và trường hợp gửi lại.
- [x] Thử chuỗi 2 và 3 điểm, gồm mở đồng thời và xác nhận mỗi chặng chỉ tạo một lần.
- [x] Tạo, quét, nhập và thu hồi QR. Hiển thị số tài khoản nhận, tìm thấy và hoàn tất.
- [x] Chọn mẫu Sổ hành trình và áp dụng cho màn đăng nhập, trang chính, danh sách, chi tiết và Hộ chiếu.
- [x] Xuất bundle iOS và build bản Simulator bằng EAS.

### Nghiệm thu thực địa còn mở

- [ ] Dùng mic, camera, GPS và lịch thông báo trên Android thật. Thử hai máy ở hai điểm.
- [ ] Thử QR tại quán hoặc CLB. Ghi riêng số người tự làm được và số người cần hỗ trợ.
- [ ] Chạy bản iOS trên Mac rồi kiểm chứng luồng cốt lõi với iPhone thật và beta HTTPS.

## Điều kiện nghiệm thu

- Bạn giải thích được app gửi gì, backend kiểm tra gì, dữ liệu thay đổi thế nào và người dùng thấy gì.
- Agent review diff, chạy [verify.ps1](.agents/skills/geo-capsule-engineering/scripts/verify.ps1) và ghi kết quả. Khi đổi luồng API, thêm `-Smoke` và dùng stack build từ code mới. Cập nhật OpenAPI và schema Zod cùng thay đổi hợp đồng.
- Với GPS, media và thông báo nền, xác nhận trên APK thật. Ghi ca thành công, ca lỗi và việc cần thử lại.
