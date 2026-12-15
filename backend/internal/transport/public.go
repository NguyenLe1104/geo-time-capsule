package transport

import (
	_ "embed"
	"html/template"
	"io"
	"net/http"
	"net/mail"
	"net/url"
)

//go:embed delete-account.js
var deletionScript string

func handleDeletionScript(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	_, _ = io.WriteString(w, deletionScript)
}

var page = template.Must(template.New("page").Parse(`<!doctype html>
<html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{.Title}} · Geo Time Capsule</title>
<style>body{max-width:42rem;margin:auto;padding:1.5rem;font:1.1rem/1.6 system-ui;color:#15373a}a{color:#00665c;overflow-wrap:anywhere}nav{display:flex;flex-wrap:wrap;gap:1rem}h1{line-height:1.2}</style>
<header>Geo Time Capsule</header><main><h1>{{.Title}}</h1>
{{if eq .Path "/privacy"}}
<p>Keycloak lưu tên đăng nhập, email và thông tin xác thực để quản lý tài khoản. Máy chủ lưu người gửi, người nhận, điểm hẹn, thời gian, tin nhắn, tệp, lần mở, báo cáo và danh sách chặn để cung cấp dịch vụ và xử lý lạm dụng.</p>
<p>Ứng dụng dùng vị trí để tìm và mở hộp hoặc xác nhận đã ghé. Khi bạn bật nhắc gần hộp, điện thoại dùng vị trí nền để phát hiện vùng đã chọn. Bạn có thể tắt quyền trong cài đặt Android. Khi bật thông báo đẩy, mã thiết bị và thông tin định tuyến thông báo được xử lý qua Expo và dịch vụ thông báo của thiết bị.</p>
<p>Người ở gần có thể tìm hộp công khai. Hộp riêng chỉ hiện với người nhận. Máy chủ kiểm tra điều kiện trước khi cấp nội dung và liên kết tệp ngắn hạn. Người vận hành xem mã báo cáo, mã hộp, thời điểm và loại vi phạm. Ứng dụng có thể gửi tín hiệu lỗi hiển thị khi bạn đã đăng nhập.</p>
<p>Dữ liệu chính được giữ đến khi bạn yêu cầu xóa. Bản nháp cục bộ nằm trên thiết bị. Hãy xem phạm vi xóa bên dưới. Không đưa dữ liệu nhạy cảm vào bản thử nghiệm.</p>
{{else if eq .Path "/delete-account"}}
<p>Trong Hồ sơ, chọn Xóa tài khoản và xác nhận. Thao tác không thể hoàn tác. Nếu đã gỡ ứng dụng, bạn có thể gửi yêu cầu từ địa chỉ email đã xác minh qua liên kết bên dưới. Bộ phận hỗ trợ sẽ xác minh chủ tài khoản trước khi thực hiện.</p>
<p>Tài khoản sẽ mất quyền truy cập. Hộp đã tạo, hộp riêng gửi đến, tệp liên quan, cuộc hẹn chung, lời nhắn, lịch sử, thiết bị nhận thông báo, báo cáo và chặn của bạn sẽ bị xóa. Người còn lại cũng mất quyền xem các hộp và cuộc hẹn đó.</p>
{{if .Issuer}}<p id="status" role="status">Bạn cũng có thể đăng nhập để xóa tài khoản ngay tại đây.</p>
<form id="deletion" data-issuer="{{.Issuer}}">
<button type="button" id="sign-in">Đăng nhập để yêu cầu xóa</button>
<div id="confirmation" hidden><p><label><input type="checkbox" id="confirm"> Tôi đã đọc phạm vi xóa và hiểu rằng thao tác này không thể hoàn tác.</label></p>
<button type="submit" id="delete" disabled>Xóa vĩnh viễn tài khoản đã chọn</button></div>
</form><script defer src="/delete-account.js"></script>{{end}}
<p>Việc dọn tệp và xóa danh tính Keycloak diễn ra sau khi tiếp nhận. Một dấu băm được giữ để ngăn phiên cũ tạo lại tài khoản. Bản sao lưu hết hạn theo chu kỳ vận hành. Ảnh đã xuất, bản sao trên máy khác và nội dung người khác đã chia sẻ không thể thu hồi từ xa.</p>
{{else}}
<p>Quên mật khẩu? Chọn khôi phục ở trang đăng nhập, kiểm tra thư và mở liên kết trên cùng trình duyệt. Nếu chưa thấy hộp, kiểm tra tài khoản và nhập mã mời lại.</p>
<p>Để báo cáo hộp hoặc chặn người gửi, mở chi tiết hộp. Khi cần hỗ trợ, chỉ cung cấp phiên bản ứng dụng, loại máy và mô tả lỗi. Không gửi mật khẩu, mã mời, liên kết đăng nhập, ảnh riêng hay tọa độ.</p>
{{end}}
{{if .Email}}<p><a href="mailto:{{.Email}}?subject={{.Title}}">{{.Title}} · {{.Email}}</a></p>{{else}}<p>Kênh email đang chờ cấu hình. Bạn có thể yêu cầu xóa từ Hồ sơ trong app.</p>{{end}}
</main><nav><a href="/privacy">Quyền riêng tư</a><a href="/support">Hỗ trợ</a><a href="/delete-account">Yêu cầu xóa</a></nav></html>`))

func (a API) publicPage(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	policy := "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
	var issuer string
	if r.URL.Path == "/delete-account" && a.WebIssuer != "" {
		u, err := url.Parse(a.WebIssuer)
		if err == nil && u.Host != "" && (u.Scheme == "https" || u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1")) && u.User == nil && u.RawQuery == "" && u.Fragment == "" {
			issuer = u.String()
			policy += "; script-src 'self'; connect-src 'self' " + u.Scheme + "://" + u.Host
		}
	}
	w.Header().Set("Content-Security-Policy", policy)
	w.Header().Set("Referrer-Policy", "no-referrer")
	title := map[string]string{"/privacy": "Quyền riêng tư", "/support": "Hỗ trợ", "/delete-account": "Yêu cầu xóa tài khoản"}[r.URL.Path]
	var email string
	if addr, err := mail.ParseAddress(a.SupportEmail); err == nil && addr.Address == a.SupportEmail {
		email = addr.Address
	}
	_ = page.Execute(w, struct{ Path, Title, Email, Issuer string }{r.URL.Path, title, email, issuer})
}
