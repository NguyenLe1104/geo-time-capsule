# Buổi 46 · Audit Geo Time Capsule

Ngày 16/12/2026. Sau `git fetch origin master`, HEAD và origin/master cùng là `160097fe099ac0014331a36a30c0295903f5705e`. Cây làm việc sạch lúc bắt đầu. Chỉ tạo tài liệu và cập nhật quản lý [TASK-007](management/tasks/TASK-007.md).

**Khuyến nghị hoãn phát hành công khai.** Cần xác nhận độ an toàn khi đổi tài khoản và khả năng tiến tiếp của consumer sau xóa dữ liệu. Chưa nghiệm thu thiết bị hoặc tải production. Smoke API thành công trên lab riêng qua relay. Lệnh verify tổng vẫn đỏ do cgo trên Windows, dù race test trong container đã thoát 0.

## Kết quả và quyết định

[Backlog chi tiết](BUG_BACKLOG.md) có 8 mục. Hai hành vi tái hiện ở module với adapter giả, sáu rủi ro từ mã. Không xác nhận P0. Không dùng các lần chạy trước làm kết quả buổi này.

| Mức | ID | Tác động và mức kiểm chứng |
|---|---|---|
| P1 | A46-01 | Tái hiện khôi phục phiên cũ khi lỗi xóa biên nhận và refresh còn hiệu lực |
| P1 | A46-02 | Tĩnh, vị trí cũ có thể đi theo tài khoản mới |
| P1 | A46-03 | Tĩnh, sự kiện thiếu capsule có thể chặn consumer timer |
| P2 | A46-04 | Tái hiện client trả phản hồi muộn sau logout, chưa chứng minh lộ dữ liệu trên UI |
| P2 | A46-05, A46-06 | Tĩnh, vòng đời nội dung nháp trên máy chủ và nhánh bỏ nháp thiếu chủ trên máy |
| P2 | A46-07 | Tĩnh, chi phí đọc danh sách tăng theo lịch sử |
| P3 | A46-08 | Tĩnh, polling khi Home bị che |

## Phạm vi đánh giá

- Backend Engineer đọc service, quyền truy cập, PostGIS, giao dịch, outbox, worker và S3. Kiểm tra import của lõi Go qua. Luồng mở đồng thời đã chạy qua HTTP. Outbox bảo đảm ghi sự kiện cùng thay đổi trong các luồng đã xem, nhưng một sự kiện đã sang Kafka có thể tồn tại lâu hơn dữ liệu gốc. Cần test DB và redelivery trực tiếp.
- Mobile Engineer rà màn hình, điều hướng, Zustand, TanStack Query và adapter thiết bị. QueryClient được tạo trong Routes (src/app/_layout.tsx:46–49), trong khi điểm khám phá dùng store riêng. Vì vậy việc hủy cây giao diện chưa đủ để kết luận đã dọn vị trí.
- Điều phối viên kiểm tra phiên, client, Zod, route và chạy V1–V6. Client có kiểm tra phiên trước gửi và thử refresh một lần sau 401. Ca thành công trả chậm vượt qua kiểm tra ban đầu. Thử đối chứng vẫn tái hiện ngay cả khi logout thành công.
- QA Engineer chạy V7–V8. Lab dùng dữ liệu giả và volume mới. Không thao tác tài khoản thật. [Ma trận](TEST_MATRIX.md) ghi rõ lớp đã chạy, ca UX chưa thử và giới hạn môi trường. Không có phép đo tải, pin hoặc tỷ lệ crash thực tế.

## Phản biện độc lập

Reviewer độc lập đối chiếu 8/8 mục với mã tại 160097f, không phát hiện điểm chặn duyệt báo cáo. Đã bổ sung cách cô lập timer, phân biệt xóa token cục bộ với thu hồi tại IdP và dẫn chứng nút bỏ nháp. Reviewer không chạy lại lab hoặc probe. Việc duyệt tài liệu không xác nhận các rủi ro tĩnh đã xảy ra.

Đã loại giả thuyết chỉ cần Expo phản hồi sau 8 giây là mất backoff. HTTP client đặt timeout 5 giây ở backend/cmd/capsule/main.go:138–141, trước deadline worker 7 giây ở backend/internal/worker/worker.go:191–201. Chưa thử khi DB cũng chậm.

## Đề xuất buổi 47

1. Viết test lỗi SecureStore, đổi phiên lúc GPS và HTTP còn chạy. Ưu tiên A46-01, A46-02 và xử lý A46-04 trong cùng lượt kiểm tra phiên. Điều kiện đóng gồm không khôi phục nhầm A, không gửi điểm A dưới phiên B, không áp dụng kết quả cũ.
2. Dựng chuỗi sự kiện A bị xóa rồi B hợp lệ cho A46-03. Xác nhận offset tiến, B được lên lịch và lỗi DB thật vẫn thử lại. Nếu thiếu thời gian, giữ mục này ở ưu tiên trước phát hành.
3. Tiếp theo xác nhận chính sách lưu nháp với PO, kiểm A46-05/06, đo trước khi tối ưu A46-07/08. Nghiệm thu Android và iOS, hai máy hai mạng, push, QR, xóa dữ liệu và kiểm tra vận hành trước khi quyết định phát hành.

Buổi 46 chỉ đánh giá hệ thống. Xem các bản sửa sau thời điểm đánh giá tại [TASK-008](management/tasks/TASK-008.md) và [TASK-009](management/tasks/TASK-009.md).
