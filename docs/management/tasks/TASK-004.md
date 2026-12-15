# TASK-004 · Mở rộng hộp và Hẹn mở ở hai nơi
## 1. Overview
Backlog sau buổi 45 theo yêu cầu chủ dự án ngày 15/12/2026.

## 2. Owner
- Primary Owner — Codex
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Ghi âm tùy chọn cho lời nhắn, cấp cả hai lời nhắn và audio sau hai lượt ghé. Hộ chiếu cặp đôi. Hộp nhóm 2–12 người, lộ trình riêng 2–3 chặng, mã QR cho quán tối đa 50 người và 7 ngày. Không phát hành hoặc liên hệ bên ngoài.

## 4. Files / Modules
`backend/`, `src/data/api.ts`, `src/domain/{meetup,journey}.ts`, `scripts/smoke*.mjs`, `scripts/journey*.mjs`. Điều phối viên cập nhật tài liệu.

## 5. Dependencies
Nhánh cơ sở ef78010.

## 6. Acceptance Criteria
Ngoài cuộc 404, âm thanh chỉ sau khi mở và dọn đúng phiên bản khi xóa. Báo cáo, chặn, hạn mức, outbox và idempotency áp dụng cho hộp mới. Mỗi chặng chỉ xuất hiện sau lần mở trước. Thống kê QR duy nhất theo tài khoản cho người tạo. Giữ kiến trúc, quyền riêng tư, tương thích app cũ.

## 7. Testing
Kiểm tra ca thành công, biên, lỗi và retry. Chạy verify.ps1 -Smoke -Export. Ghi rõ các ca thiết bị thực còn thiếu.

## 8. Status
`REVIEW`

## 9. Completion Report
Schema và API bổ sung, kiểm tra quyền, mã, cấp bản riêng, mở chặng, outbox, phiên bản media và Hộ chiếu. Migration hai lần, smoke, journey-lab, go test -race và verify 9/9 đều qua. Sau review đã khóa cuộc hẹn và kiểm tra lại lượt ghé trước khi dọn tệp. Lab xác nhận giữ hai tệp của cặp hoàn thành và xóa tệp của cặp hết hạn một lượt ghé. Giữ API cũ. Triển khai backend mới trước mobile.

[Kết quả và lệnh đã chạy](../../../PROJECT_STATUS.md) · [Checklist nghiệm thu](../../MEMORY_TRAILS.md)
