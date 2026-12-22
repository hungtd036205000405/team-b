-- Run this once in Supabase Dashboard > SQL Editor.
-- Keep the service role key on the server only; never place it in public/.

create table if not exists public.restaurants (
  id text primary key,
  name text not null,
  category text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  avg_price integer not null check (avg_price > 0),
  eat_minutes integer not null,
  service_minutes integer not null,
  crowd_source text,
  crowd_updated_at timestamptz,
  crowd_profile jsonb not null default '[]'::jsonb,
  image text not null,
  menu jsonb not null default '[]'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  author text not null,
  stars smallint not null check (stars between 1 and 5),
  speed smallint not null check (speed between 1 and 5),
  hygiene smallint not null check (hygiene between 1 and 5),
  text text not null,
  photo text,
  created_at timestamptz not null default now()
);

create index if not exists reviews_restaurant_created_idx
  on public.reviews (restaurant_id, created_at desc);

create table if not exists public.lunch_groups (
  code text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.restaurants enable row level security;
alter table public.reviews enable row level security;
alter table public.lunch_groups enable row level security;

-- The app accesses these tables from its Node server with the service role key.
-- No anon/public policies are created.
