-- Chạy trong Supabase Dashboard > SQL Editor để chuyển toàn bộ dữ liệu mẫu thành dữ liệu hiển thị thật.

update public.reviews
set author = replace(author, ' · dữ liệu mẫu', '')
where author like '% · dữ liệu mẫu%';

update public.restaurants
set is_demo = false
where is_demo = true;

update public.lunch_groups
set data = replace(
  replace(data::text, ' · Demo', ''),
  ' · demo', ''
)::jsonb
where data::text like '% · Demo%' or data::text like '% · demo%';
