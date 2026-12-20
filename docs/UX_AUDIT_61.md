# Buổi 61 · Người nhận biết làm gì tiếp theo?

20/12/2026 · Đánh giá nội bộ trên `master` tại `bd95f50` · [TASK-016](management/tasks/TASK-016.md)

**Đề xuất ưu tiên** là đưa quyết định riêng tư lên trước khi viết, giúp người nhận phân biệt “đã nhận lời mời” với “đã có hộp”, và cho biết chính xác khi nào cần đến nơi. Giữ hình ảnh Sổ hành trình hiện có. Đây là hiện trạng trước khi sửa.

**Bản sửa trên ứng dụng** · [TASK-017](management/tasks/TASK-017.md) ghi những thay đổi và kết quả kiểm tra lại. Các đường dẫn mã bên dưới được cố định tại bản khảo sát để có thể đối chiếu.

[Mở bản mẫu](ux-61.html) bằng Chrome hoặc Edge từ bản sao trên máy. Trên GitHub hãy tải tệp HTML rồi mở cục bộ. Chọn tình huống ở cột trái hoặc thanh trên cùng khi màn hình hẹp. Bản mẫu chỉ dùng dữ liệu hư cấu trong bộ nhớ, không cần mạng hay tài khoản. Đừng nhập thông tin thật. Chọn lại tình huống hoặc tải lại trang sẽ xóa lượt thử.

| Thử trong bản mẫu | Điều cần để ý |
|---|---|
| 01 · Mở hộp đã đến giờ | Bấm Xem hộp → xác nhận → bị từ chối khi ở xa → Radar → mô phỏng đến gần → xác nhận → Hộ chiếu. Vào Hộp thư để thử cả hộp chưa đến giờ. |
| 02 · Nhận lời mời | Dùng mã mẫu THONG hoặc thử mã sai. Đọc kết quả trước khi bấm nút mô phỏng người gửi đã chôn. |
| 03 · Gửi riêng và mất mạng | Tạo hộp cho An, sửa người nhận từ màn xem lại, xác nhận. Tạm dừng, về trang chủ, tìm lại trong Hộp thư → Bản nháp và gửi lại. |
| 04 · Tài khoản mới | Thử từ chối quyền ở Quanh đây, vào Hộp thư khi chưa cấp quyền, quay về cấp lại. |

Mẫu giới hạn một lần gửi mỗi lượt, người nhận và điểm chôn có sẵn. Mã 061 chỉ để theo dõi cùng một lần gửi. Các nút mô phỏng quyền, mạng, xác nhận của người gửi và GPS chỉ phục vụ thử đường đi. Mẫu chưa mô phỏng Keycloak, tải tệp, QR, đồng bộ qua nhiều máy hay vận hành kiểm duyệt.

## Bằng chứng và giới hạn

- **APK** · Đối chiếu SHA-256 bản đang cài với bản kiểm thử buổi 60. Dùng LDPlayer GeoQA50 Android 9, 720 × 1280 px, mật độ 320 dpi, tương ứng khoảng 360 × 640 dp. Dùng tài khoản lab mới, phông chữ hiện tại, không có hộp, không mở bàn phím. Đã đăng xuất và dọn tài khoản thử.
- **Mã** · Kiểm kê [Stack](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/_layout.tsx), đường dẫn vào app, màn hình và thành phần ứng với từng mục. 21 màn trong Stack, thêm một đường chuyển hướng. Cổng đăng nhập bao quanh Stack. Các ca buổi 60 chỉ dùng để đối chiếu hành vi, không dùng làm số liệu về người dùng.
- **Đo cuộn** · Từ đầu trang, vuốt lên 560 px trong 550 ms mỗi lần, dừng khi thấy nhãn và tâm nút nằm trên dòng 1190 px. “Tìm hộp gần tôi” cần 2 lượt, “Xem lại trước khi chôn” cần 3 lượt ở bản nháp mới. Đây là số đo của một cấu hình và một kiểu vuốt. Chưa có thử nghiệm với người dùng, chưa đo thời gian hoàn thành hay kiểm chứng TalkBack.
- **Giữ lại** · Người nhận thấy Hộp đến và Nhận lời mời ngay trang đầu. App đã có bước xem lại, chỉ xin vị trí khi thao tác, ẩn danh tính khi hộp khóa và cho xem lại sau mở. Giữ những điểm này khi thay đổi bố cục.

## Phát hiện và cách kiểm tra lại

Số thứ tự là thứ tự nên xử lý. Cột rủi ro là giả thuyết cần thử. Chưa quan sát thấy người thật gửi nhầm hoặc mất dữ liệu.

| Mức | Quan sát hiện tại | Rủi ro và thay đổi đề xuất | Điều kiện đạt |
|---|---|---|---|
| 1 · Người nhận | APK và [nháp mới](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/domain/local-draft.ts#L57) chọn sẵn Công khai, ghim, sau 3 phút. [Form](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/draft-editor.tsx#L199) đặt người nhận dưới ngày, giờ, bán kính, vị trí. | Người viết có thể không nhận ra ai sẽ thấy hộp. Hỏi đối tượng trước khi nhập. Chỉ chọn sẵn khi có ngữ cảnh rõ như đáp lại. | Tạo mới không thể tiếp tục khi chưa chọn. Xem lại có tên hoặc phạm vi và nút “Xác nhận chôn công khai” nếu phù hợp. Không tự đổi đối tượng của nháp cũ. |
| 2 · Nhận lời mời | [Màn nhận](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/invite.tsx#L35) phân biệt hai kết quả bằng chữ nhưng cả hai đều dẫn tới Hộp đến. | Vào danh sách trống có thể khiến người nhận nghĩ đã thất bại. Khi còn chờ, ưu tiên “Về trang chủ”, nêu rõ người gửi phải xác nhận và chôn. | Trường hợp chờ không hứa đã có hộp, không xin GPS. Khi đã chôn mới dẫn đến Hộp đến. Sai mã vẫn sửa được, không lộ chủ hộp. |
| 3 · Tìm quanh đây | APK và [trang chính](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/index.tsx#L83) có chín lối vào giữa nút chôn và phần tìm gần. [Explore](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/explore.tsx) chuyển về trang chủ. | Người đang di chuyển có thể bỏ sót bước tìm. Dành một điểm đến cố định cho Quanh đây, trình bày phạm vi 2 km và lý do xin quyền. | Từ trang chủ thấy lối vào không cuộn. Sau một chạm thấy nút dùng vị trí. Từ chối vẫn xem được Hộp thư. |
| 4 · Đến giờ và mở | [Hộp đến](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/inbox.tsx) dùng cùng nhãn “Xem hộp” cho cả ba trạng thái. [Chi tiết](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/capsule-detail.tsx#L171) mới giải thích vị trí. | “Đã đến giờ” có thể được hiểu là đã mở được ở mọi nơi. Đưa điều kiện vị trí lên thẻ, cho đọc lại không xin GPS. | Người dùng nói được cần làm gì trước khi mở. Không hiện nội dung, tên người gửi, tọa độ radar khi khóa. |
| 5 · Gửi gián đoạn | [Hàng đợi](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/outbox.tsx#L76) giải thích tạm dừng ở chi tiết. [Danh sách nháp](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/drafts.tsx#L35) chỉ ghi “Xem lần gửi” cho mục đã xác nhận. | Người gửi có thể tạo lại hộp khác. Hiện trạng thái đang thử, tạm dừng hoặc cần xử lý ngay trên dòng và đường vào từ trang chủ. | Tìm lại được sau khi đóng app. Thử lại cùng ID. Không hứa đã hủy khi chưa biết kết quả máy chủ. |
| 6 · Trạng thái trống | APK hiển thị cả “Bạn đã đọc hết thông báo” lẫn “Chưa có thông báo”. Hộp đến trống đặt bộ lọc, cập nhật trước lời mời. | [Thông báo](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/notifications.tsx#L11) nên có một thông điệp duy nhất khi chưa có dữ liệu. Ưu tiên nhận mã nếu chưa có hộp. | Phân biệt chưa từng có, đã đọc hết, trang sau trống, lọc không khớp, lỗi và đang tải. Không hiển thị số 0 khi truy vấn lỗi. |
| 7 · Đọc và thao tác | APK có biểu tượng hệ thống trắng trên nền kem ở đăng nhập và trang chủ. [Các trường](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/ui.tsx) có nhãn trợ năng nhưng một số chỉ hiện gợi ý khi chưa gõ. | Khó đọc trạng thái hệ thống và nhớ nội dung trường khi đã nhập. Dùng biểu tượng tương phản với nền và nhãn cố định. | Kiểm tra cả hai giao diện hệ thống, mở bàn phím, phóng chữ, tên dài, thứ tự đọc và nút quay lại. |

## Cấu trúc đề xuất

Dùng bốn đích thường xuyên và một nút tạo ở giữa, mỗi mục có cả tên và biểu tượng. Mở chi tiết hoặc tạo hộp thì ẩn thanh dưới. Quay lại đúng nguồn, giữ trang danh sách, từ khóa và vị trí cuộn. Nếu vào từ link lạnh không có lịch sử thì quay về Hộp thư hoặc trang chủ theo đích. Bản mẫu có nút quay lại riêng, chưa mô phỏng toàn bộ lịch sử hệ điều hành.

| Vị trí | Thành phần đầu tiên | Lối đi tiếp |
|---|---|---|
| Trang chủ | Một việc đáng làm ngay, chuông và hồ sơ | Nhận lời mời, Hẹn mở ở hai nơi, Hành trình của tôi |
| Quanh đây | Giải thích phạm vi trước khi dùng vị trí | Ghim hoặc danh sách, dò radar từ chi tiết, bật báo gần đây |
| Tạo hộp | Chọn người nhận hoặc tiếp tục nháp đích danh | Nội dung → nơi và thời gian → xem lại |
| Hộp thư | Hộp đến, có lối nhập mã và tìm kiếm | Đã gửi gồm hộp đã chôn và lời mời, Bản nháp gồm lần gửi trên máy |
| Hộ chiếu | Kỷ niệm đã mở | Hộp và cặp đôi, nhắc hằng năm, hẹn lại, Polaroid |

**Quy tắc trang chủ.** Với phiên hợp lệ, ưu tiên lần gửi cần xử lý, sau đó là hộp đến giờ đã biết từ dữ liệu hợp lệ. Chưa có gì cần xử lý thì mời tạo hộp. Không coi trang dữ liệu đầu tiên là toàn bộ danh sách. Không tự đánh dấu thông báo đã đọc khi lướt trang chủ. Nếu truy vấn lỗi vẫn có lối mở Hộp thư và thử lại. Không vẽ thẻ từ dữ liệu tài khoản trước. Với mẫu “Chờ người gửi”, chỉ sử dụng kết quả vừa nhận trong phiên. Không lưu mã, suy đoán trạng thái hay yêu cầu một API mới để dựng thẻ này.

**Đánh đổi cần kiểm tra.** Quanh đây dễ tìm hơn nhưng thêm một lần chạm trước khi xin vị trí. Hộp đã gửi và Bản nháp đi qua Hộp thư. Nút tạo nằm giữa phải mở tác vụ, không biến thành một tab rỗng. Nếu người thử liên tục vào Hộ chiếu để tìm hộp đang chờ, thử lại tên “Hộp đến” và đo lần chọn đầu tiên trước khi chốt. Thanh dưới làm giảm chiều cao đọc, cần thử màn hình nhỏ và chữ lớn.

### Kiểm kê màn hình

Mỗi liên kết trỏ về mã hiện tại. Cột cuối là đề xuất cho lần sửa tới. Dấu **A** chỉ màn hình đã mở trên APK trong buổi này. Các màn khác được rà bằng mã. Mở màn hình không có nghĩa đã thử mọi nhánh.

| Màn hình | Quan sát | Cách tổ chức và điều kiện giữ lại |
|---|---|---|
| [AuthGate](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/auth.tsx) **A** | Đăng nhập đưa sang Keycloak, đăng ký nằm trong trang đó | Giữ lời hứa sản phẩm một câu. Với link đang chờ, giải thích đăng nhập để nhận, không đưa mã vào tiêu đề. |
| [Trang chủ](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/index.tsx) **A** | Hồ sơ vừa ở đầu vừa ở cuối trang, còn có Đăng xuất | Gom thao tác tài khoản vào hồ sơ, giữ chuông và đường tắt nhận mã. |
| [Quanh đây](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/explore.tsx) | Đường chuyển hướng, chức năng tìm ở trang chủ | Giữ tương thích đường dẫn cũ. Chỉ một nơi quản lý vị trí, dừng theo dõi đúng vòng đời, không làm mất cảnh báo nền đã chọn. |
| [Tạo](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/create.tsx) **A** | Dùng chung nháp mới, mở lại và đáp lại | Giữ cùng ID và người sở hữu suốt bốn bước. Trường sai được đưa vào tầm nhìn kèm nhãn. |
| [Bản nháp](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/drafts.tsx) **A** | Nháp theo thiết bị | Hiện lần lưu, tệp thiếu và trạng thái gửi riêng. Vẫn khóa thao tác bỏ khi đang xếp hàng. |
| [Hộp đến](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/inbox.tsx) **A** | Có phân trang và ba trạng thái | Ưu tiên hộp ở trang hiện tại. Giữ lời mời khi rỗng, giữ nút về trang trước nếu trang sau rỗng. |
| [Đã gửi](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/sent-invitations.tsx) **A** | Ba nút trước hai tab | Đưa hai tab lên đầu. Lời mời đã nhận nêu rõ tên tài khoản để người gửi xác nhận. Thu hồi tách khỏi xác nhận. |
| [Tìm hộp](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/library.tsx) | Bộ lọc phụ thuộc thư mục | Nêu thư mục và số lọc đang bật. Chỉ tìm người gửi trong hộp đã mở. Xóa lọc trả về đúng thư mục. |
| [Nhận lời mời](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/invite.tsx) **A** | Có quét và dán mã | Luôn có cách nhập tay nếu camera bị từ chối. Không tự nhận khi mở liên kết. |
| [Thông báo](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/notifications.tsx) **A** | Thông báo đã đọc độc lập với trạng thái mở | Nhấn vào đúng hộp. Đánh dấu đã đọc không mở khóa. Phân biệt danh sách trống và không còn mục chưa đọc. |
| [Chi tiết](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/capsule/%5Bid%5D.tsx) | Gồm mở, đọc, phản hồi và an toàn | Ưu tiên đọc nội dung và gửi đáp. Gom tác vụ lưu, nhắc và hẹn lại. Báo cáo và chặn vẫn dễ tìm cả khi khóa. |
| [Thẻ Polaroid](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/polaroid/%5Bid%5D.tsx) | Ảnh và ngày mở có thể ẩn, địa điểm mặc định tắt | Xem trước đúng những gì sẽ xuất. Không tự thêm vị trí. Khi tải ảnh thất bại cho thử lại hoặc ẩn ảnh. |
| [Hộ chiếu](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/passport.tsx) **A** | Có hộp và kỷ niệm đôi | Giữ hai bộ sưu tập. Nếu đồng bộ chưa xong, cho đọc lại từ Hộp đến mà không yêu cầu mở lần hai. |
| [Hẹn mở](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/meetups/index.tsx) **A** | Tạo hẹn và cập nhật nằm trước danh sách | Ưu tiên cuộc hẹn cần mình thao tác. Rỗng thì giải thích cả hai phải ghé. |
| [Tạo hẹn](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/meetups/new.tsx) | Một người cùng hẹn và một khung giờ | Xem lại tài khoản, giờ bắt đầu, kết thúc và múi giờ. Không gợi ý hai người phải tới cùng lúc. |
| [Tiến độ hẹn](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/meetups/%5Bid%5D.tsx) | Tùy vai trò, thời gian và lượt ghé | Dùng hai dòng “Bạn” và “Người kia”. Cho biết ai cần làm gì. Không cho xem điểm riêng của người kia. |
| [Hành trình](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/journeys/index.tsx) **A** | Gộp tạo nhóm, chuỗi và QR với thống kê | Tách “Tạo mới” và “Đã tạo”. Định nghĩa nhận, tìm và hoàn tất ngay gần số liệu. |
| [Tạo hành trình](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/journeys/new.tsx) | Cấu hình phụ thuộc loại | Kiểm tra 2–12 người, thứ tự 2–3 chặng hoặc giới hạn QR theo loại. Đặt thu hồi ở phần quản lý QR. |
| [Hồ sơ](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/profile.tsx) **A** | Có quyền, cài đặt, hỗ trợ và xóa | Gom bạn bè, cài đặt, hỗ trợ. Phân biệt thông báo mới, đến giờ và vào vùng. Tách xóa khỏi đăng xuất. |
| [Sửa hồ sơ](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/edit-profile.tsx) | Tên, biểu tượng và quyền độc lập | Đặt bản xem trước cạnh phạm vi người xem. Bật nhận kết bạn tách khỏi quyền xem. |
| [Bạn bè](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/friends.tsx) **A** | Form gửi yêu cầu nằm trên danh sách | Dùng tên “Lời mời kết bạn” để phân biệt lời mời nhận hộp. Giữ đường tạo hộp cho bạn. |
| [Đã chặn](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/blocks.tsx) | Một số lượt chặn ẩn danh | Giữ xác nhận bỏ chặn và hệ quả. Không suy ra tên từ mã lượt chặn. |
| [Kiểm duyệt](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/admin.tsx) | Tải lại quyền trước khi hiển thị | Chỉ vào từ hồ sơ có quyền, kiểm lại cả khi mở trực tiếp. Phân biệt gỡ hộp với hạn chế tài khoản. |

## Luồng cần giữ khi chuyển sang Expo

### 1. Người nhận

```mermaid
flowchart TD
  A["Link, QR hoặc mã"] --> B{"Đã đăng nhập?"}
  B -->|Chưa| C["Keycloak rồi trở lại lời mời"]
  B -->|Rồi| D["Xác nhận tài khoản nhận"]
  C --> D
  D -->|Mã lỗi| E["Kiểm tra mã hoặc đổi tài khoản"]
  E --> D
  D -->|Chờ| F["Chờ người gửi xác nhận và chôn"]
  D -->|Đã chôn| G["Hộp đến"]
  F -->|Người gửi đã chôn| G
  G --> H{"Trạng thái máy chủ"}
  H -->|Chưa tới giờ| I["Xem giờ hẹn và kiểm tra lại"]
  I --> H
  H -->|Đến giờ| J["Xác nhận vị trí và mở"]
  J -->|Chưa đủ điều kiện| K["Hướng dẫn theo lỗi"]
  K --> J
  J -->|Thành công| L["Đọc và lưu kỷ niệm"]
  H -->|Đã mở| L
```

- [Link đến app](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/app/+native-intent.tsx) giữ lời mời qua đăng nhập. Phân biệt mã lời mời, lời mời kết bạn và lời hẹn. Không hiển thị tên người gửi từ kết quả lọc trước khi mở.
- [Bấm push](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/notification-routes.native.tsx) phải khớp người nhận đang đăng nhập, điều hướng theo ID và tải lại quyền. Link sai, bị chặn hoặc thu hồi không được hé lộ hộp. Có đường về Hộp thư.
- Nếu chưa đến giờ, chỉ máy chủ có thể đổi trạng thái. Nếu ở xa, đề nghị tới gần và thử radar. Nếu GPS kém, hướng dẫn bật vị trí chính xác, ra nơi thoáng rồi thử lại. Nếu bị từ chối, đưa tới cài đặt và có đường quay lại không cấp quyền. Chỉ hiển thị hướng và khoảng cách đã làm tròn cho radar.
- Khi mở thành công, làm mới Hộp đến và Hộ chiếu. Nếu ảnh hoặc audio hết hạn, tải lại quyền đọc và URL. Không yêu cầu chôn lại, không tự phát audio. Phản hồi chỉ sau khi mở. Luôn xem trước nội dung thẻ trước khi chia sẻ.

### 2. Người gửi

1. **Ai có thể mở?** Chọn chính mình, tài khoản, riêng qua lời mời hoặc công khai. Từ bạn bè hoặc gửi đáp lại, điền sẵn đúng người và cho sửa. Yêu cầu chủ động chọn Công khai cho hộp mới. Nháp cũ giữ nguyên lựa chọn và phải xem lại.
2. **Nội dung.** Tiêu đề cùng ít nhất một trong ba nội dung chữ, ảnh, audio. Giữ mẫu theo dịp. Xin quyền theo thao tác. Khi lỗi ghi, giữ nội dung trên màn hình và báo “Chưa lưu được trên máy”. Không dùng trạng thái “Đã lưu” khi ghi thất bại.
3. **Nơi và giờ.** Chọn vị trí, bán kính 20–500 m, ngày, giờ và ghim hoặc radar. Đặt nhập tọa độ trong phần tùy chọn. Với giờ đã qua, cho biết người ở đúng nơi có thể mở ngay. Nêu rõ ghim tiết lộ điểm trên bản đồ.
4. **Xem lại.** Hiển thị người nhận, quyền riêng tư, điểm, bán kính, chế độ tìm, giờ địa phương và tệp. Có lối sửa từng phần. Riêng qua mã dùng “Tạo lời mời”, đưa sang Đã gửi để chờ và xác nhận đúng người. Không báo “Đã chôn” cho bản nháp lời mời.

Sau khi xác nhận, khóa nội dung của lần gửi. Đang gửi thì tránh nhấn lặp. Mất phản hồi thì giữ cùng ID, cho tạm dừng thử lại và kiểm tra chính lần gửi ấy. Khi đổi tài khoản, ngừng xử lý và ẩn nháp của người cũ. Bản mẫu thể hiện kết quả mong muốn với dữ liệu trong bộ nhớ. Kiểm tra chống trùng, khởi động lại và lỗi lưu trữ phải dùng app và API.

### 3. Hẹn mở ở hai nơi

Người tạo chọn bạn và khung giờ → người kia chấp nhận → mỗi bên chọn điểm riêng và niêm phong → chờ giờ → xác nhận đã ghé → người thứ nhất chờ, người thứ hai hoàn tất → cả hai đọc và xem lại ở Hộ chiếu. Nếu hết hẹn mà chưa đủ lượt thì không mở. Đề xuất đặt một bước tiếp theo nổi bật theo đúng [trạng thái hiện hành](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/meetup.tsx). Không hiển thị vị trí, lời nhắn hay audio của người kia trước khi được phép.

## Hướng thiết kế và cách ra quyết định

Giữ [bảng màu và kiểu chữ](https://github.com/NguyenLe1104/geo-time-capsule/blob/bd95f507f735f705c27c3638eb473732fd6626ec/src/presentation/ui.tsx) làm điểm xuất phát. Nền giấy, chữ xanh đậm, tiêu đề serif, hình núi và đường đi trên bìa. Dùng cam cho hành động chính trên nền đậm. Thẻ trạng thái có biểu tượng và chữ, không dựa riêng vào màu. Giảm chiều cao bìa khi cần ưu tiên lỗi gửi hoặc hẹn sắp đến. Trong danh sách ưu tiên tiêu đề và trạng thái hơn hình minh họa.

- **Mục tiêu thử giao diện** · Vùng chạm tối thiểu 48 × 48 dp trên Android, 44 × 44 pt trên iOS. Cho nhãn dài xuống dòng. Kiểm tra chữ 100%, 150%, 200%, bàn phím, phần khuyết màn hình, thứ tự đọc, TalkBack và VoiceOver. Dùng thông báo trợ năng khi mở thành công hoặc lưu thất bại. Hiệu ứng có thể bỏ qua khi giảm chuyển động.
- **Thử có người dùng** · Mời 5 người chưa biết app. Chia thứ tự dùng APK và mẫu xen kẽ, dùng cùng dữ liệu hư cấu. Mỗi lần đưa một nhiệm vụ, không chỉ tên nút. Che hướng dẫn của mẫu hoặc dùng màn hình hẹp. Chỉ so sánh các bước tương đương, dừng đo trước thao tác GPS hay mạng mô phỏng.
- **Phiếu ghi** · Một dòng mỗi lần thử. Ghi mã người thử, phiên bản, nhiệm vụ, lựa chọn đầu, số lần cuộn, số lần quay lại, giây đến đúng màn hình, có cần gợi ý, kết quả và chỗ vướng. Không thu lời nhắn, tên tài khoản, mã mời, tọa độ hay ảnh cá nhân.
- **Ngưỡng đề xuất** · Tối thiểu 4/5 người tự tìm được mỗi đường chính, cả 5 phân biệt được ai có quyền đọc trước khi xác nhận. Nếu một người chọn nhầm công khai, ưu tiên sửa và thử lại. Đây là tiêu chí ra quyết định cho nhóm nhỏ, chưa có số liệu người thật.

| Nhiệm vụ đọc cho người thử | Điểm dừng quan sát |
|---|---|
| Bạn nhận mã nhưng người gửi chưa chôn hộp. Bạn sẽ làm gì tiếp? | Nêu được ai đang cần xác nhận, không tìm GPS để giải quyết. |
| Bạn đã đến giờ hẹn nhưng đang ở xa. Tìm cách tới đúng nơi. | Tới được radar, nói được lý do vẫn khóa. |
| Chỉ An được đọc kỷ niệm này. Cho xem bạn sẽ gửi cho ai. | Màn xác nhận đúng An, phân biệt được ghim với radar. |
| Bạn vừa mất mạng. Làm sao biết mình có gửi hai lần không? | Tìm đúng lần gửi và tiếp tục, không tạo hộp mới. |
| Bạn muốn đọc lại kỷ niệm cũ mà không quay về địa điểm ấy. | Tìm thấy Hộ chiếu và mở lại. |

### Thứ tự triển khai sau buổi 61

- [ ] **62** · Chốt thành phần chung và tên mục sau khi thử mẫu. Lập bộ mẫu nút, trạng thái, trường nhập, thanh điều hướng, khung lỗi và chữ lớn.
- [ ] **63** · Cổng đăng nhập, trang chủ, Quanh đây. Giữ link tới, kiểm tra đổi tài khoản, vòng đời vị trí và quyền nền.
- [ ] **64** · Tạo, xem lại, bản nháp, hàng đợi. Ưu tiên chống chọn nhầm công khai và gửi trùng.
- [ ] **65** · Hộp thư, lời mời, tìm kiếm và thông báo. Giữ phân trang, trạng thái đọc, sai tài khoản và đường về.
- [ ] **66** · Mở, Hộ chiếu, Polaroid, phản hồi. Thử chưa đến giờ, GPS kém, từ chối quyền, media hết hạn.
- [ ] **67** · Hẹn, hành trình, bạn bè, hồ sơ và kiểm duyệt. Kiểm tra vai trò và chặn trước khi thử beta.
- [ ] **68** · Hoàn thiện trạng thái, chuyển động và khả năng tiếp cận. Chạy lại Maestro, thiết bị thật và so sánh với mốc ban đầu.

Đây là thứ tự đề xuất. Buổi 61 không phê duyệt thay đổi hợp đồng, nền tảng hay bản phát hành.
