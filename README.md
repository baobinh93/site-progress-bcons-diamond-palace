# Site Progress – Supabase roles MVP

Ứng dụng React + Vite + React Konva để xem mặt bằng, đặt Pin và xem timeline ảnh. Đã bổ sung Supabase Auth, RLS và quản lý tài khoản Admin qua Edge Function.

## Quyền tài khoản

- **Admin:** xem mọi thứ; tạo Pin; thêm ảnh (sau khi nối Cloudinary); xóa ảnh; tạo và xóa tài khoản; xóa Pin.
- **Nhân viên:** xem mặt bằng; tạo Pin; thêm ảnh (sau khi nối Cloudinary). Không xóa ảnh/tài khoản/Pin.
- **Người xem:** xem mặt bằng, Pin và ảnh; không cần đăng nhập khi dự án được đặt public.

## Chạy local

```bash
cp .env.example .env.local
npm install
npm run dev
```

Điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` vào `.env.local`.

## Thiết lập Supabase lần đầu

1. Tạo project Supabase.
2. Mở **SQL Editor**, chạy toàn bộ file `supabase/migrations/202612230001_site_progress_roles.sql`.
3. Trong Supabase **Authentication > Users**, tạo tài khoản đầu tiên cho chính bạn (email/password).
4. Lấy email vừa tạo, chạy SQL sau trong SQL Editor để nâng tài khoản đầu tiên thành Admin:

```sql
update public.profiles
set role = 'admin', full_name = 'Tên Admin'
where id = (select id from auth.users where email = 'email-cua-ban@example.com');
```

5. URL và Publishable Key đã được điền sẵn trong `.env.local` cho project bạn cung cấp, khởi động lại Vite.
6. Đăng nhập bằng tài khoản Admin. Chọn **Quản lý tài khoản** để tạo tài khoản Nhân viên, Người xem hoặc Admin khác.
7. Deploy Edge Function quản lý tài khoản:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy admin-users
```

Supabase Edge Function sử dụng các biến môi trường mặc định `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Không đưa service-role key vào frontend hoặc file `.env` có tiền tố `VITE_`.

## Cloudinary chưa kết nối

Đúng theo yêu cầu, Cloudinary được để lại cho giai đoạn sau. Hiện tại chọn ảnh trong khi đăng nhập chỉ tạo bản xem thử trên trình duyệt, chưa lưu ảnh lên cloud và chưa chia sẻ ảnh đó cho thiết bị/khách khác. Khi cấu hình Cloudinary, upload sẽ trả URL ảnh rồi lưu metadata vào bảng `photos`.

## Dữ liệu

Migration tạo sẵn một dự án và hai slot mặt bằng mẫu. Ảnh nền mặc định là `public/floorplan-demo.png`. Thay ảnh hoặc cập nhật `floorplans.image_url` khi đưa bản vẽ chính thức lên Cloudinary.

## Lưu ý bảo mật

- Quyền đọc công khai chỉ áp dụng cho dự án `is_public = true`.
- RLS giới hạn tạo Pin/ảnh cho Admin và Nhân viên; chỉ Admin xóa ảnh, xóa Pin.
- Tạo/xóa tài khoản chạy qua Edge Function, xác minh Admin ở server và dùng service-role key chỉ trong môi trường Edge Function.
- Không thể xóa chính tài khoản đang đăng nhập hoặc Admin cuối cùng.
- Ảnh bản vẽ dựng lại chỉ phục vụ định vị tiến độ, không dùng đo đạc/thi công.
