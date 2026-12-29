# Cấu hình Google Login với Amazon Cognito

Tài liệu này hướng dẫn bật Google federation trực tiếp trên Cognito User Pool hiện có. Không cần tạo Cognito Identity Pool. Cấu hình SAM trong `template.yaml` đã hỗ trợ tạo Google Identity Provider và app client riêng khi có đủ `GoogleClientId` và `GoogleClientSecret`.

## Thông tin cần có

- Google OAuth 2.0 Client ID loại **Web application**.
- Google OAuth Client Secret tương ứng. Giữ bí mật này trong AWS Systems Manager Parameter Store (kiểu `SecureString`) hoặc Secrets Manager; không commit vào Git và không ghi trực tiếp vào lệnh lưu trong lịch sử shell.
- Cognito User Pool ID, AWS Region và Cognito domain đang dùng.
- Callback URL của website. Với website hiện tại: `https://dt5w35swpw2xg.cloudfront.net/login`.

## 1. Cấu hình OAuth client trong Google Cloud

Trong Google Cloud Console, mở **APIs & Services → Credentials**, tạo hoặc chọn OAuth 2.0 Client ID loại Web application.

Ở **Authorized JavaScript origins**, thêm:

```text
https://dt5w35swpw2xg.cloudfront.net
```

Ở **Authorized redirect URIs**, thêm endpoint Cognito, không phải callback của website:

```text
https://<COGNITO_DOMAIN>/oauth2/idpresponse
```

Thay `<COGNITO_DOMAIN>` bằng domain Cognito thực tế, ví dụ `ten-domain.auth.ap-southeast-2.amazoncognito.com`. Lưu cấu hình, sau đó lấy Client ID và Client Secret.

## 2. Tạo Google Identity Provider trên User Pool

Trong AWS Console, mở **Amazon Cognito → User pools → User Pool hiện tại → Sign-in experience → Federated identity provider sign-in**. Chọn **Add identity provider → Google**, điền Client ID và Client Secret, rồi lưu.

Thiết lập scope:

```text
openid email profile
```

Nếu triển khai bằng template SAM của repo, provider được tạo tự động khi cả hai tham số `GoogleClientId` và `GoogleClientSecret` đều không rỗng. Nên cập nhật stack bằng SAM để cấu hình trong AWS khớp với mã nguồn; nhập secret qua cơ chế tham số bảo mật của môi trường triển khai.

## 3. Bật Google trên App Client

Trong **App integration → App clients and analytics**, chọn app client dùng cho website và kiểm tra:

- **Identity providers** gồm `COGNITO` và `Google`.
- OAuth flow là **Authorization code grant**.
- Scopes gồm `openid`, `email`, `profile`.
- Callback URL chính xác là `https://dt5w35swpw2xg.cloudfront.net/login`.
- Sign-out URL chính xác là `https://dt5w35swpw2xg.cloudfront.net/login`.

Template trong repo tạo app client `PlavSkyWebWithGoogle` riêng, đặt `SupportedIdentityProviders` thành `[COGNITO, Google]` và bật authorization code flow. Khi Google được cấu hình, output `UserPoolClientId` sẽ trỏ tới client này. Đảm bảo frontend dùng đúng User Pool ID, client ID mới và Region từ stack outputs.

## 4. Cập nhật và kiểm tra

Sau khi cập nhật stack, kiểm tra trong Cognito:

1. Google xuất hiện trong **Identity providers** của User Pool.
2. App client đang dùng có cả `COGNITO` và `Google` trong danh sách provider.
3. Callback/logout URL và authorization code grant vẫn đúng.
4. Frontend được cấu hình với client ID của app client có Google.

Mở trang đăng nhập và chọn Google. Xác nhận trình duyệt chuyển qua Cognito Hosted UI, tới Google, rồi quay lại `https://dt5w35swpw2xg.cloudfront.net/login`. Nếu xuất hiện `redirect_uri_mismatch`, so sánh chính xác URI `/oauth2/idpresponse` trong Google Cloud với Cognito domain. Nếu Google không hiện trong Hosted UI, kiểm tra lại Supported identity providers của đúng app client mà frontend đang sử dụng.

## Lưu ý bảo mật

- Không đưa Client Secret vào `.env.example`, Git, ảnh chụp/log hoặc lệnh PowerShell có thể được lưu trong command history.
- Không tạo Identity Pool cho luồng đăng nhập này; User Pool federation đủ để xác thực người dùng trên website.
- Giữ nguyên callback của website và redirect URI của Google như hai URL khác nhau: Google trả về Cognito, Cognito trả về website.
