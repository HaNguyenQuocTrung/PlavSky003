# PlavSky

PlavSky là ứng dụng học tập trên web, xây dựng bằng React và Vite. Dự án có chế độ demo chạy cục bộ và phần backend AWS SAM dùng Cognito, API Gateway, Lambda và DynamoDB.

## Yêu cầu

- Node.js 22 trở lên và npm.
- Để chạy frontend demo: không cần tài khoản AWS.
- Để build hoặc deploy backend AWS: cài AWS SAM CLI và cấu hình AWS credentials cho đúng tài khoản, region `ap-southeast-2`.

## Chạy ứng dụng local

Từ thư mục gốc dự án:

```powershell
npm install
npm run dev
```

Vite sẽ in địa chỉ local trong terminal (thường là `http://localhost:5173`). Mặc định ứng dụng chạy demo mode; dữ liệu demo không đại diện cho dữ liệu đã triển khai trên AWS.

## Lệnh thường dùng

| Lệnh | Tác dụng |
| --- | --- |
| `npm run dev` | Chạy frontend Vite |
| `npm run build` | Build frontend mặc định (demo mode) |
| `npm run build:aws` | Build frontend dành cho AWS vào `dist-aws/` |
| `npm run preview` | Xem thử bản build Vite |
| `npm test` | Chạy unit tests và kiểm tra AWS bundle |
| `npm run test:e2e` | Chạy Playwright end-to-end tests |
| `npm run api` | Chạy API local tại cấu hình trong `.env` |

## Cấu hình môi trường

Tạo `.env` từ `.env.example` nếu cần cấu hình API local hoặc tích hợp dịch vụ. Không commit `.env`, OAuth client secret, API key hay AWS credentials. Các biến `VITE_*` được đưa vào bundle trình duyệt; chỉ đặt giá trị công khai ở đó. Secret phía server không được đặt với tiền tố `VITE_`.

Frontend mặc định dùng `VITE_APP_DATA_MODE=demo`. Chỉ chuyển sang `aws` khi API và Cognito đã được triển khai, đồng thời điền API URL, region, User Pool ID, App Client ID và Cognito domain phù hợp.

## Cấu trúc chính

```text
src/          Frontend React, trang, context và dịch vụ
backend/      AWS SAM template và mã Lambda/API
server/       API local và các tiện ích server
tests/        Unit và integration tests
docs/         Tài liệu thiết kế và xác thực
scripts/      Build và kiểm tra bundle
```

Backend chi tiết, các bước SAM, staging và checklist triển khai nằm trong [backend/README.md](backend/README.md). Tài liệu bật Google Login qua Cognito User Pool nằm trong [backend/GOOGLE_OAUTH_SETUP.md](backend/GOOGLE_OAUTH_SETUP.md). Thiết kế dữ liệu và xác thực xem tại [docs/DATA_ARCHITECTURE.md](docs/DATA_ARCHITECTURE.md) và [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md).

## Google Login và Cognito

Google Login cần Google Identity Provider được cấu hình trong Cognito User Pool và được bật trên App Client mà frontend sử dụng. Google redirect URI có dạng `https://<COGNITO_DOMAIN>/oauth2/idpresponse`; callback website hiện tại là `https://dt5w35swpw2xg.cloudfront.net/login`. Đây là hai URL riêng biệt. Không cần Cognito Identity Pool cho luồng đăng nhập này.

Không đưa Google Client Secret vào Git hoặc lệnh shell có thể lưu lịch sử. Dùng cơ chế lưu secret được bảo vệ khi cập nhật stack.

## AWS SAM

Template nằm tại `backend/template.yaml`. Từ thư mục gốc dự án, có thể kiểm tra và build như sau:

```powershell
sam validate --lint --template-file backend/template.yaml
sam build --template-file backend/template.yaml
```

Deploy sẽ tạo hoặc cập nhật tài nguyên AWS và có thể phát sinh chi phí. Trước khi deploy, xác nhận AWS account/profile và xem change set theo hướng dẫn trong [backend/README.md](backend/README.md). Chạy deploy từ thư mục `backend` thì dùng template `template.yaml` khi validate; sau build, artifact template là `.aws-sam\build\template.yaml`. Nếu SAM báo thiếu bucket artifact, thêm `--resolve-s3` vào lệnh deploy.

## Trạng thái và giới hạn

Build local không triển khai tài nguyên AWS. Chế độ demo và dữ liệu local không chứng minh rằng backend hoặc dịch vụ bên ngoài đã được triển khai. Cần kiểm tra stack outputs và chạy smoke tests riêng sau khi deploy staging..
