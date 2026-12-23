-- Apply after migration_v5.sql. Chủ quán: chỉ tài khoản được gán quán mới cập nhật được tình hình quán đó.
-- Gán bằng: npm run set-owner -- <tên đăng nhập> <mã quán>
alter table public.users
  add column if not exists owned_restaurant_ids text[] not null default '{}';
