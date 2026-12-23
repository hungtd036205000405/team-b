-- Apply after migration_v4.sql. Ảnh thực đơn do sinh viên tải lên.
create table if not exists public.menu_photos (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  photo text not null,
  author text not null,
  created_at timestamptz not null default now()
);
create index if not exists menu_photos_restaurant_created_idx
  on public.menu_photos (restaurant_id, created_at desc);
alter table public.menu_photos enable row level security;
