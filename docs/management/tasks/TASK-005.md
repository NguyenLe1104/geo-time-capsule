# TASK-005 · Mobile và giao diện sổ hành trình
## 1. Overview
Backlog sau buổi 45 theo yêu cầu chủ dự án ngày 15/12/2026.

## 2. Owner
- Primary Owner — Codex (tiếp nhận sau bàn giao giao diện từ Mobile)
- Reviewer — Fresh session
- Approver — Product Owner

## 3. Scope
Chọn và triển khai template giao diện nhất quán, làm lại các màn ổn định, ghi âm, Hộ chiếu cặp đôi, hẹn lại, nhắc kỷ niệm, tạo nhóm, chuỗi, QR, xem thống kê, thu hồi QR. Không phát hành hoặc liên hệ bên ngoài.

## 4. Files / Modules
`src/app/`, `src/presentation/`, `src/data/` trừ `api.ts`, `src/domain/anniversary.ts`, `scripts/mobile*.mjs`, `scripts/anniversary*.mjs`, `src/global.css`, `src/core/`. Điều phối viên cập nhật tài liệu.

## 5. Dependencies
Hợp đồng đã chốt TASK-004. Xem bên dưới.

## 6. Acceptance Criteria
Giữ auth, an toàn và thao tác cũ. Thiết kế dễ đọc, rõ trạng thái, không lộ tọa độ hoặc audio. Cho phép tắt nhắc, xử lý quyền và phiên. Có đường vào từ màn chính. Giữ kiến trúc, quyền riêng tư, tương thích app cũ.

Hợp đồng mobile • API qua useCapsuleSession().api

- `uploadMeetupAudio(id,uri)` trả Promise<void>, dùng trước `sealMeetup(id, {...note, audio:true})`. Lời chữ vẫn bắt buộc, audio bổ sung. MeetupDetail có thêm `my_message?, audio_url?, my_audio_url?, opened_at?` sau khi mở. `meetupMemories()` trả mảng `{meetup_id,partner_username,opened_at}`. Hộ chiếu hiển thị cả tab cặp đôi. Tạo cuộc hẹn mới từ hộp đã mở dùng sender_username, hoặc hẹn lại từ meetup dùng partner_username. Nhắc theo năm là local opt-in cho từng hộp/memory, tắt khi logout, chỉ hiện thông báo chung, tránh rò dữ liệu.
- `createJourney(input: JourneyRequest)` trả {id}. Kiểu trong `@/domain/journey` có id UUID v4 do app tạo, kind 'group' | 'trail' | 'venue', title 1–80, unlock_at ISO, recipient_ids: string[] (group 2–12 khác nhau, trail 1 kể cả chính mình, venue []), stops: JourneyStop[] có {center:Point,radius_m:20..500,message:string 1..1500}. Mỗi chặng ghim, trail có 2–3 điểm không chồng vùng, group/venue 1. Venue gửi thêm code UUID v4, tối đa 50 người, hết hạn sau 7 ngày. Giữ ID và mã qua retry. Dùng api.recipient(username) và api.me() trước khi gửi. Trang tạo cần vị trí GPS hoặc nhập, giờ chỉnh được, xem lại trước gửi.
- `journeys()` trả JourneySummary[] gồm {id,kind,title,unlock_at,steps:number,claimed:number,found:number,opened:number,expires_at?:string,revoked:boolean}, chỉ chủ tạo. `revokeJourney(id)` trả {id} chỉ venue. QR mã hóa invitationLink(code,...) cục bộ qua react-native-qrcode-svg, không dùng dịch vụ ngoài, lưu code theo owner và id trong SecureStore, chia sẻ mã, hỗ trợ quét QR trong app bằng expo-camera hoặc nhập mã. Người nhận qua route /invite và claimInvitation(code) cũ, trả published:true. Khi tìm trong vòng 2 km qua nearby hoặc radar tính là đã tìm, khi mở chặng cuối tính hoàn tất. Hộp mới vào Inbox, Sent, Passport như cũ. Khi unlock nhớ refresh Inbox cho chặng tiếp.

## 7. Testing
Kiểm tra ca thành công, biên, lỗi và retry. Chạy verify.ps1 -Smoke -Export. Ghi rõ các ca thiết bị thực còn thiếu.

## 8. Status
`REVIEW`

## 9. Completion Report
Đã áp dụng Sổ hành trình, màn nhóm, chuỗi, QR, ghi âm, nhắc hằng năm và hẹn lại. Qua 43/43 test Node toàn dự án, lint, typecheck, export hai nền tảng và các ca trên LDPlayer. Cần cài bản native mới để hiện QR. Nghiệm thu thực địa theo TASK-006.

[Kết quả và lệnh đã chạy](../../../PROJECT_STATUS.md) · [Checklist nghiệm thu](../../MEMORY_TRAILS.md)
