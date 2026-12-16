-- Run this in Supabase Dashboard > SQL Editor to upgrade users for Production Auth v3.

alter table public.users
  add column if not exists email text,
  add column if not exists email_verified boolean not null default true,
  add column if not exists is_active boolean not null default true;

create unique index if not exists users_username_lower_idx
  on public.users (lower(username));

create unique index if not exists users_email_lower_idx
  on public.users (lower(email))
  where email is not null;

create table if not exists public.password_reset_tokens (
  token text primary key,
  user_id text not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_user_idx
  on public.password_reset_tokens (user_id);

alter table public.password_reset_tokens enable row level security;
