# Buổi 46 · Theo dõi tám vấn đề

**Cập nhật buổi 49** · PR #6 đã sửa A46-01, 02, 03, 04, 06 và 08. [TASK-009](management/tasks/TASK-009.md) bổ sung chặn khôi phục khi SecureStore lỗi kép, xác nhận offset Kafka, dọn nội dung nháp A46-05 và phân trang A46-07. [Kết quả lab và ca còn chờ Android](../PROJECT_STATUS.md#buổi-4649--16122026).

## Bằng chứng gốc trước khi sửa

Mốc 160097f. Đường dẫn tính từ gốc repo. P0 là sự cố nghiêm trọng đang diễn ra, P1 cần ưu tiên trước phát hành, P2 cần xử lý theo mức ảnh hưởng, P3 là cải tiến nhỏ. Mức ưu tiên phản ánh tác động tiềm tàng. Các bước dưới đây chỉ dùng tài khoản, tệp và dịch vụ giả trong lab. Tám mô tả dưới đây ghi nhận trạng thái ban đầu.

## A46-01 · P1 · Tái hiện ở module · Đăng xuất có thể giữ phiên cũ

- Bằng chứng ở src/data/session.ts:14–21,40–45,74–85 và src/presentation/auth.tsx:92–100. Probe Node trả `clear rejected` rồi `restart restored true`.
- Cách thử. Nạp session.ts với SecureStore dùng Map, nhận phiên A có refresh token. Chỉ cho thao tác xóa khóa biên nhận ném lỗi. Gọi clearSession, tạo lại module cùng Map rồi gọi accessToken với máy chủ giả chấp nhận refresh còn hạn.
- Mong đợi vẫn thử xóa refresh và không tự trở lại A. Thực tế thao tác xóa refresh bị bỏ qua và module mới khôi phục phiên. Chưa thử với Keycloak đã thu hồi token hoặc lỗi lưu trữ thật.
- Nguyên nhân là hai thao tác xóa nối tiếp trong cùng hàm. Khi đổi tài khoản cũng cần tránh gắn nhầm biên nhận.
- Sửa bằng cách luôn thử xóa refresh token cục bộ độc lập với xóa biên nhận khi thoát (thu hồi tại IdP là bước riêng), báo rõ nếu thất bại và chặn khôi phục phiên chưa dọn xong. Hồi quy bằng cách gây lỗi lần lượt từng khóa, khởi động lại và đổi A sang B, kiểm tra cả quan hệ giữa phiên và biên nhận.

## A46-02 · P1 · Tĩnh · Vị trí còn lại khi đổi người dùng

- Bằng chứng ở src/presentation/discovery-state.ts:4–6, src/app/index.tsx:16–32,40–44, src/app/profile.tsx:17–18 và src/presentation/auth.tsx:85–102.
- Cách thử. A chọn vị trí, giả lập trình duyệt đăng xuất ném lỗi rồi đăng nhập B cùng tiến trình. Lặp lại với kết quả GPS của A trả về sau khi thoát.
- Mong đợi B phải chọn vị trí trước khi tìm. Theo mã, AuthGate hạ trạng thái đăng nhập trong finally nhưng ngoại lệ bỏ qua setPoint(null) ở màn gọi. Callback GPS trễ cũng có thể ghi lại điểm. Home có thể gửi điểm A với phiên B khi hồ sơ B sẵn sàng. Chưa quan sát trên máy.
- Nguyên nhân là store dùng chung và callback thiếu kiểm tra phiên. Xóa tập trung khi thoát và bỏ kết quả GPS của phiên cũ. Hồi quy cả hai nút đăng xuất, lỗi browser và GPS trễ, đếm yêu cầu nearby trước khi B chọn điểm.

## A46-03 · P1 · Tĩnh · Sự kiện đã xóa có thể chặn consumer hẹn giờ

- Bằng chứng ở backend/internal/store/safety.go:151–156, backend/internal/store/events.go:42–52, backend/internal/store/postgres.go:48–51, backend/internal/worker/worker.go:152–155,232–240 và backend/internal/worker/consumer.go:30–59.
- Cách thử. Dùng bộ thử chặn riêng handler timer vì các consumer chung tiến trình (backend/internal/worker/worker.go:178–185). Để relay chuyển sự kiện xuất bản A vào Kafka. Xóa tài khoản sở hữu A, chờ hàng capsule A bị xóa khỏi DB, gửi B cùng partition rồi thả handler.
- Mong đợi bỏ qua A đã mất và lên lịch B. Theo mã, Timetable trả ErrMissing, handler chuyển lỗi cho vòng lặp thử lại trước khi commit. B có thể phải chờ tác vụ quét mỗi 30 giây, tối đa 100 dòng mỗi lượt. Quyền mở vẫn do DB quyết định.
- Nguyên nhân là không phân biệt bản ghi đã mất với lỗi tạm thời. Xử lý riêng ErrMissing cho sự kiện này, giữ retry lỗi DB. Hồi quy bằng chuỗi A mất, B hợp lệ, lỗi DB thoáng qua và kiểm tra offset cùng lịch B.

## A46-04 · P2 · Tái hiện ở module · Phản hồi cũ vẫn được trả cho nơi gọi

- Bằng chứng ở src/data/api.ts:56–85,103 và src/domain/capsule.ts:6. Probe trả `old response accepted true`.
- Cách thử. Tạo client A, giữ Promise fetch của me(), gọi clearSession để đổi revision rồi trả phản hồi giả thành công với UUID và username hợp lệ. Thử cả khi đăng xuất thành công lẫn khi gặp lỗi lưu trữ như A46-01.
- Mong đợi từ chối kết quả không cùng phiên. Thực tế Promise trả profile A. Chưa chứng minh dữ liệu vào cache hoặc UI của B.
- Nguyên nhân là chỉ so revision trước khi gửi. Kiểm tra lại sau khi đọc body, trước khi trả dữ liệu và trước tác động phụ. Hồi quy bằng fetch và json trả chậm, đăng xuất thành công hoặc lỗi, đổi tài khoản và 401 trong lúc đổi phiên.

## A46-05 · P2 · Tĩnh · Bỏ nháp chưa có vòng đời dọn nội dung phía máy chủ

- Bằng chứng ở backend/internal/store/sent.go:25–53, backend/internal/store/schema.sql:42–47, backend/internal/store/safety.go:151–156 và backend/internal/store/s3.go:35–67.
- Cách thử. Tạo nháp có media, bỏ hai lần rồi đối chiếu hàng capsule, hàng đợi xóa và các phiên bản object trong lab.
- Kỳ vọng đề xuất là giữ dấu chặn tạo lại, dọn dữ liệu theo hạn được PO xác nhận. Theo mã, discard ghi dấu rồi commit, không xóa nội dung hoặc tạo việc dọn media ở bước này. Chưa xác định thời hạn lưu hay lifecycle bên ngoài.
- Tách dấu chặn khỏi dữ liệu cần xóa, ghi việc dọn cùng giao dịch khi đủ điều kiện. Hồi quy với publish đồng thời, tạo lại muộn, upload trễ và nhiều phiên bản object.

## A46-06 · P2 · Tĩnh · Bỏ nháp khi thiếu hồ sơ có thể sót tệp trên máy

- Bằng chứng ở src/app/sent-invitations.tsx:42–45,80–84,94–101,117 và src/data/drafts.ts:74–77,101–104,143–145.
- Cách thử. Làm mất phản hồi sau khi máy chủ tạo lời mời cho nháp có ảnh. Mở Hộp đã gửi khi cache hồ sơ trống, /me lỗi nhưng danh sách tải được. Chọn bỏ nháp.
- Mong đợi chờ xác nhận chủ hoặc dọn đúng cả hai nơi. Theo mã, owner trống dẫn đến gọi riêng discardDraft trên server, bỏ qua dọn tệp và dữ liệu local.
- Khóa thao tác khi chưa biết chủ, cho thử lại cả hồ sơ. Hồi quy với /me chậm, lỗi rồi hồi phục, xác nhận nháp A biến mất và tệp B còn nguyên.

## A46-07 · P2 · Tĩnh · Danh sách tăng theo toàn bộ lịch sử

- Bằng chứng ở backend/internal/store/postgres.go:385–410, backend/internal/store/sent.go:66–91, backend/internal/store/invitations.go:58–89 và backend/internal/store/journeys.go:150–169.
- Cách thử. Dùng dữ liệu tổng hợp tăng từ 100 lên 10.000 bản ghi mỗi chủ, đo số dòng, byte, RAM và p95 của hộp đến, đã gửi, lời mời và hành trình.
- Mong đợi chi phí mỗi trang có giới hạn. Các truy vấn gom danh sách không có LIMIT. Chưa đo độ trễ hoặc ghi nhận sự cố tải.
- Bổ sung phân trang bằng thời gian và ID, theo mẫu hộ chiếu ở backend/internal/store/postgres.go:425–435. Giữ hành vi client cũ khi chuyển phiên bản. Hồi quy với thời gian trùng, chèn giữa hai trang và tài khoản khác.

## A46-08 · P3 · Tĩnh · Home có thể tiếp tục gọi nearby khi bị che

- Bằng chứng ở src/app/index.tsx:19–23,39–49 và mẫu quản lý focus ở src/presentation/meetup.tsx:167–186.
- Cách thử. Tắt cảnh báo, tìm quanh đây, mở chi tiết cuộc hẹn và giữ ứng dụng foreground 60 giây, đếm request khi Home còn mount.
- Mong đợi dừng polling không cần thiết. Theo cấu hình, có hồ sơ và điểm là đủ để đặt chu kỳ 10 giây dù màn khác đang hiển thị. Chưa đo số request thực.
- Thêm điều kiện focus và trạng thái ứng dụng, tách nhu cầu geofence. Hồi quy với đồng hồ giả khi push, back, chạy nền và bật hoặc tắt cảnh báo.
