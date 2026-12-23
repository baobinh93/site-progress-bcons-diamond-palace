-- Cho phép Admin và Nhân viên cập nhật thông tin Pin.
-- UI chỉ cung cấp chức năng sửa tên; mã Pin vẫn được giữ nguyên.
drop policy if exists "staff update pins" on public.pins;
create policy "staff update pins" on public.pins
for update to authenticated
using (public.current_app_role() in ('admin', 'employee'))
with check (public.current_app_role() in ('admin', 'employee'));
