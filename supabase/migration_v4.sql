-- Apply after migration_v3.sql. JSON menu entries may include prepMinutes and prepSource.
alter table public.reviews add column if not exists photo text;
alter table public.restaurants add column if not exists crowd_updated_at timestamptz;
alter table public.restaurants add column if not exists crowd_profile jsonb not null default '[]'::jsonb;
