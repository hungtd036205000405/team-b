-- Run this in Supabase Dashboard > SQL Editor to upgrade your existing database for v2 (Auth + Realtime Status).

create table if not exists public.users (
  id text primary key,
  username text unique not null,
  display_name text not null,
  password_hash text not null,
  salt text not null,
  avatar_color text not null default '#0f766e',
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  token text primary key,
  user_id text not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_idx on public.sessions (user_id);

create table if not exists public.restaurant_status_updates (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  user_id text references public.users(id) on delete set null,
  user_name text not null,
  crowd_level text not null check (crowd_level in ('Vắng', 'Vừa', 'Đông', 'Hết bàn')),
  wait_minutes integer not null check (wait_minutes >= 0 and wait_minutes <= 120),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists status_updates_restaurant_created_idx
  on public.restaurant_status_updates (restaurant_id, created_at desc);

alter table public.reviews
  add column if not exists user_id text references public.users(id) on delete set null;

alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.restaurant_status_updates enable row level security;
