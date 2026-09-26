# Quản lý Nề nếp — Vercel + Supabase

Phiên bản này đã loại bỏ Google Sheets và Google Apps Script khỏi đường lưu trữ chính.

## Kiến trúc

GitHub → Vercel → `/api/*` → Supabase PostgreSQL

Frontend không giữ database. `SUPABASE_SERVICE_ROLE_KEY` chỉ tồn tại trên server/Vercel.

## 1. Tạo database

Mở Supabase SQL Editor và chạy:

`supabase/schema.sql`

Mô hình dùng bảng `app_records` với mỗi bản ghi nghiệp vụ là một row JSONB. Điều này giúp giữ phần lớn model TypeScript/UI hiện tại nhưng không còn full-sync kiểu `clearContents() + setValues()`.

## 2. Cấu hình Vercel

Tạo các Environment Variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `AUTH_SECRET`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`

Tùy chọn:

- `GEMINI_API_KEY`
- `GEMINI_MODEL`

Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào `VITE_*`, frontend, GitHub hay source code.

## 3. Tài khoản admin

Lần đầu database chưa có dữ liệu, server sẽ seed dữ liệu mặc định của project. Nếu `ADMIN_PASSWORD` được cấu hình, server tạo tài khoản admin `ADMIN_USERNAME`.

Mật khẩu được lưu dưới dạng scrypt hash. Mật khẩu mới phải có ít nhất 6 ký tự.

## 4. Chuyển dữ liệu Google Sheets cũ

Trong phiên bản cũ, hãy xuất một file backup JSON từ chức năng backup/restore của ứng dụng.

Sau khi deploy bản Supabase:

1. Đăng nhập admin.
2. Mở Quản trị nâng cao.
3. Chọn khôi phục từ file backup JSON.
4. Kiểm tra lớp, tuần, vi phạm, SĐB, tự học, tài khoản.

Endpoint restore sẽ ghi dữ liệu theo từng collection.

Nếu bạn chỉ có Google Sheet mà không có JSON backup, nên xuất dữ liệu cũ trước khi ngắt Apps Script; source cũ có parser Google Sheets nhưng bản mới không còn gọi Google.

## 5. Build

```bash
npm install
npm run lint
npm run build
```

## 6. Lưu ý

- Vercel RAM không phải database.
- Supabase là source of truth.
- Các thao tác CRUD thường ngày ghi theo từng record.
- Các báo cáo được tính từ dữ liệu ứng dụng, không còn lưu các bảng báo cáo Google Sheets.
- Backup JSON vẫn được giữ trong giao diện để phục hồi dữ liệu.
