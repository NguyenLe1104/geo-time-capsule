# Đăng nhập trên Android và iOS

**Thử trên máy hiện tại trước.** Đăng ký, xác minh email, đăng nhập và đặt lại mật khẩu dùng được với Docker và Mailpit. Bạn có thể thử ngay cả khi chưa mua tên miền hoặc đăng ký Apple Developer.

## 1. Dùng ngay trên LDPlayer

Mở PowerShell tại thư mục dự án. Bật Docker và máy ảo GeoQA50. Nếu đã cài bản buổi 63 thì chỉ cần kiểm tra dịch vụ và kết nối.

```powershell
docker compose up -d --wait
node scripts/lab-access.mjs
adb devices
adb -s emulator-5556 reverse tcp:18080 tcp:18080
adb -s emulator-5556 reverse tcp:18081 tcp:18081
adb -s emulator-5556 reverse tcp:19000 tcp:19000
```

Thay mã máy ảo theo kết quả `adb devices`. Bản `review-lab` dùng `localhost` qua ADB. Cổng 18080 là API, 18081 là Keycloak và 19000 là media.

1. Chọn **Tạo tài khoản**. Dùng tên mới, mật khẩu riêng cho lab và địa chỉ như `ban01@example.test`.
2. Mở [hộp thư Mailpit trên máy tính](http://127.0.0.1:18025), chọn thư vừa gửi đúng địa chỉ rồi bấm **Xác minh email**. Thư lab chỉ đến Mailpit. Nếu xác minh ở trình duyệt khác, kiểm tra địa chỉ trên trang **Xác nhận địa chỉ email**, bấm **Tiếp tục** rồi quay lại app và đăng nhập.
3. Thử cả tên tài khoản và email. Đăng xuất rồi thử **Quên mật khẩu?**. Liên kết đổi mật khẩu cũng ở Mailpit. Kiểm tra mật khẩu cũ bị từ chối.
4. Mở một lời mời khi đã đăng xuất. Hủy đăng nhập một lần rồi vào lại. Sau khi xác thực, kiểm tra mã đúng trước khi bấm **Nhận lời mời**. Người gửi vẫn phải xác nhận và chôn nếu đây là lời mời cho bản nháp.
5. Với tài khoản có Hộp đến rỗng, bỏ qua hướng dẫn hoặc vào sửa hồ sơ. Đóng hẳn và mở lại để kiểm tra đúng phiên. Đổi tài khoản để kiểm tra dữ liệu tách biệt.

**Nếu trình duyệt giữ phiên khác** sau khi bạn đóng bước xác minh hoặc đổi mật khẩu, đóng trang bằng nút X. Trên màn chào, chọn **Đăng xuất khỏi trình duyệt** rồi xác nhận **Đăng xuất** nếu được hỏi. Mở lại Đăng nhập với tài khoản mong muốn. Thao tác này giữ nguyên lời mời và có thể kết thúc phiên Keycloak dùng chung với các trang khác trong cùng realm.

Một lần xác minh bị ngắt giữa chừng có thể giữ trạng thái đăng ký dù trình duyệt không còn phiên đăng nhập đầy đủ. Nếu vẫn báo khác tài khoản, hãy hoàn tất đăng nhập tài khoản vừa xác minh, vào **Hồ sơ và cài đặt → Đăng xuất** rồi mới đổi tài khoản. Kiểm tra đúng tên tài khoản trước khi nhận lời mời. Nếu không truy cập được tài khoản đó, dùng cửa sổ trình duyệt sạch hoặc đợi phiên xác thực hết hạn.

Nếu vẫn thấy giao diện mặc định, kiểm tra mount `infra/keycloak/geo` và `assets/fonts` của container. Compose chỉ nhập JSON khi realm chưa tồn tại. Lệnh `node scripts/lab-access.mjs` cập nhật realm lab hiện có, giữ người dùng và chỉ cho quản trị viên xem hoặc sửa tên, họ trong Keycloak. Tên hiển thị của ứng dụng do hồ sơ trong app quản lý. Không chạy script lab trên máy chủ thật.

## 2. Lấy HTTPS ở đâu

Muốn thử bên ngoài LAN với ít chi phí, tạo tài khoản [ngrok](https://dashboard.ngrok.com/signup), vào **Domains** để xem tên miền thử nghiệm được cấp. [Gói miễn phí](https://ngrok.com/docs/pricing-limits/free-plan-limits/) có một tên miền phát triển, TLS và giới hạn lưu lượng. Cài agent và lưu authtoken trên máy theo [hướng dẫn ngrok](https://ngrok.com/docs/getting-started/). Giữ token riêng.

- Làm theo [hướng dẫn beta trong README](../README.md) để tạo `.env.beta.local` và chạy gateway riêng tại `127.0.0.1:18480`. Đặt `BETA_ORIGIN` và `GEO_BETA_ORIGIN` cùng một origin HTTPS. Chỉ chuyển tiếp cổng gateway với kiểm tra lưu lượng đã tắt. Giữ kín các cổng lab, Mailpit, quản trị và database.
- Beta hiện chỉ cấp tài khoản được mời. Không bật nhà cung cấp cho phép tự tạo tài khoản tại realm này. Địa chỉ ngrok dùng để thử kết nối. Khi phát hành, dùng hostname ổn định bạn có quyền quản lý DNS và xác minh với nhà cung cấp. Có thể mua tên miền qua [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) rồi tạo bản ghi DNS trỏ tới dịch vụ HTTPS của bạn. Tên miền chỉ là địa chỉ, vẫn cần máy chủ chạy ứng dụng.
- Ví dụ bên dưới dùng `https://geo.example.com` làm origin và `https://geo.example.com/auth/realms/capsules` làm issuer. Thay bằng địa chỉ thật. Kiểm tra trường `issuer` tại `<issuer>/.well-known/openid-configuration` khớp tuyệt đối với cấu hình của API và app. Nếu đặt Keycloak ở hostname riêng, dùng đúng đường dẫn issuer do Keycloak công bố.

Ứng dụng dùng phiên xác thực của trình duyệt hệ thống và [Authorization Code với PKCE](https://docs.expo.dev/versions/v58.0.0/sdk/auth-session/). Trình duyệt hiển thị địa chỉ máy chủ để bạn kiểm tra. Khi dùng HTTPS, địa chỉ này sẽ là tên miền của bạn. Mật khẩu chỉ nhập trên trang xác thực. Keycloak trả về ứng dụng qua `com.geotimecapsule.app://oauthredirect`. Giữ client `capsule-mobile` công khai, PKCE S256 bắt buộc, tắt Direct Access Grants và giới hạn chính xác URI chuyển hướng.

## 3. Bật email thật trên máy chủ riêng

Trong [Keycloak](https://www.keycloak.org/docs/latest/server_admin/) phiên bản của dự án, dùng realm riêng cho thử nghiệm phát hành và production, không dùng tài khoản hoặc khóa lab.

1. Cài theme `geo` kèm thư mục font như Compose. Trong **Realm settings → Themes**, chọn `geo` cho Login và Email, bật tiếng Việt với mã `vi`. Với realm đang chạy, thay đổi trên máy chủ và kiểm tra lại sau khi cập nhật cache.
2. Trong **Realm settings → Email**, nhập SMTP có TLS, người gửi đã xác minh và thông tin đăng nhập do dịch vụ email cung cấp. Có thể bắt đầu với [hướng dẫn SMTP của Brevo](https://developers.brevo.com/docs/smtp-integration). Thử gửi tới hộp thư kiểm soát được. Chỉ lưu thông tin xác thực phía máy chủ.
3. Bật đăng nhập bằng email, tắt email trùng, giữ tên tài khoản riêng để tìm người nhận. Kiểm tra dữ liệu trùng trên realm cũ trước. Trong **User profile**, đặt tên tài khoản theo mẫu `^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,63}$`, giới hạn sửa tên sau tạo tài khoản. Có thể để tên và họ chỉ dành cho quản trị viên như cấu hình lab.
4. Bật xác minh email, giới hạn thử mật khẩu và chính sách mật khẩu thích hợp. Thử tạo tài khoản, gửi lại thư, hết hạn liên kết, đổi mật khẩu và đăng nhập lại trước khi công khai. Chỉ bật **User registration** và **Forgot password** trên realm cho phép các chức năng này.

## 4. Google qua Keycloak

1. Dùng Gmail cá nhân vào [Google Cloud](https://console.cloud.google.com/), tạo dự án riêng. Trong **Google Auth Platform**, cấu hình Branding, Audience và email hỗ trợ. Khi thử, chọn External, để Testing và thêm email người thử. Chỉ dùng phạm vi cần thiết cho danh tính.
2. Mở [Clients](https://console.cloud.google.com/auth/clients), chọn **Create client → Web application** vì nơi nhận callback là máy chủ Keycloak. Trong realm, mở **Identity providers → Google**, đặt alias `google`. Sao chép chính xác Redirect URI hiển thị sang Authorized redirect URIs của [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server). Ví dụ `https://geo.example.com/auth/realms/capsules/broker/google/endpoint`.
3. Lưu Client ID và Client secret trong cấu hình nhà cung cấp trên Keycloak. Chọn **Hide on login page** để chỉ hiển thị nút qua app khi đủ điều kiện. Đặt yêu cầu kiểm tra hồ sơ ở lần đăng nhập đầu, xác nhận tên tài khoản hợp lệ. Giữ bước chứng minh sở hữu tài khoản hiện tại khi trùng email. Không tự liên kết chỉ vì trùng địa chỉ.
4. Thử bằng tài khoản mới, tài khoản cũ trùng email và thao tác hủy. Kiểm tra đúng hồ sơ, Hộp đến, đăng xuất và chuyển tài khoản. Đây là cấu hình riêng với Google Maps và Firebase.

## 5. Apple và iPhone

Phần giao diện và đăng nhập email dùng chung cho cả hai nền tảng. Có thể thử trên Simulator khi có macOS và Xcode với profile `review-ios-simulator` và lab trên cùng máy. Kiểm tra thiết bị thật bằng bản ký phù hợp và HTTPS. Xuất bundle iOS trên Windows chỉ xác nhận bước đóng gói JavaScript và tài nguyên.

1. Khi cần phát hành hoặc bật đăng nhập Apple, đăng ký [Apple Developer Program](https://developer.apple.com/programs/). Mức phí tiêu chuẩn 99 USD mỗi năm, tùy khu vực. Kiểm tra trước khi thanh toán.
2. Trong **Certificates, Identifiers & Profiles**, tạo hoặc chọn App ID `com.geotimecapsule.app` và bật Sign in with Apple. Làm theo [cấu hình web của Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/) để liên kết Services ID với App ID chính. Đăng ký domain và Return URL HTTPS của broker.
3. Keycloak 26.6.1 của lab chưa cài bộ kết nối Apple. Chọn và thẩm định [Apple Identity Provider](https://www.keycloak.org/extensions.html) tương thích trước khi cài vào image máy chủ hoặc dùng dịch vụ OIDC trung gian hỗ trợ Apple. Alias tại Keycloak phải là `apple`. Với kết nối trực tiếp, ví dụ Return URL là `https://geo.example.com/auth/realms/capsules/broker/apple/endpoint`. Nếu dùng trung gian, đăng ký URL do bên đó cấp cho Apple.
4. Tạo [khóa Sign in with Apple](https://developer.apple.com/help/account/configure-app-capabilities/create-a-sign-in-with-apple-private-key/). Giữ tệp .p8, Team ID, Key ID và Services ID trong cấu hình máy chủ theo bộ kết nối. Lập lịch xoay khóa và làm mới client secret. Kiểm tra nhận callback POST, ẩn địa chỉ email, gửi thư qua Apple Private Relay, liên kết tài khoản cũ, hủy và đăng nhập lại. Kiểm tra bộ nhận diện nút theo quy định nhà cung cấp trước phát hành.

## 6. Bật đúng chức năng khi build

Đặt các biến trong môi trường build tương ứng rồi build lại. Dùng `APP_VARIANT=production` với ba URL HTTPS trong `.env.example` cho bản phát hành. Mỗi cờ dưới đây chỉ nhận giá trị `true` khi dịch vụ đã sẵn sàng.

| Cờ công khai | Chức năng |
| --- | --- |
| `AUTH_REGISTRATION` | Tạo tài khoản trực tiếp |
| `AUTH_RECOVERY` | Quên mật khẩu |
| `AUTH_GOOGLE` | Google với alias `google` |
| `AUTH_APPLE` | Apple với alias `apple` |

Cờ chỉ thay đổi giao diện. Quyền thực tế do Keycloak quyết định. Bản local bật hai nút email, beta tắt cả bốn, production mặc định tắt cả bốn. Trên iOS, app chỉ hiện Google khi đã bật Apple. Khi thu hồi một phương thức, tắt ở phía máy chủ và phát hành lại cấu hình. Không đặt bất kỳ mật khẩu, mã bí mật OAuth hoặc tệp khóa nào vào `EXPO_PUBLIC_*`, `extra`, Git hoặc tin nhắn.

Kiểm tra trước phát hành bằng cả hai nền tảng. Thử nhận lời mời lúc chưa đăng nhập, hủy giữa chừng, mở email trên máy khác, khởi động lại, đăng xuất và chuyển người dùng. Đối chiếu tài khoản và trạng thái lời mời phía máy chủ. Không lưu token, mã lời mời, nội dung thư hay thông tin riêng của người dùng vào báo cáo.
