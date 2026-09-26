-- NQDieu: Vercel + Supabase
-- Chạy toàn bộ file này trong Supabase SQL Editor.
-- Service-role key chỉ được dùng ở server/Vercel.

create table if not exists public.app_records (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create index if not exists app_records_collection_idx
  on public.app_records (collection);

create index if not exists app_records_updated_at_idx
  on public.app_records (updated_at desc);

alter table public.app_records enable row level security;

-- Không tạo policy public. Frontend KHÔNG truy cập bảng trực tiếp.
-- Vercel server dùng SUPABASE_SERVICE_ROLE_KEY để truy cập.

create or replace function public.touch_app_record()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_touch_app_record on public.app_records;
create trigger trg_touch_app_record
before update on public.app_records
for each row execute function public.touch_app_record();

comment on table public.app_records is
'NQDieu application records. Data is JSONB, one row per business record; access is server-side only.';

-- Sau khi chạy SQL:
-- 1) Vào Project Settings > API lấy Project URL và service_role key.
-- 2) Đặt SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AUTH_SECRET trên Vercel.
-- 3) Đặt ADMIN_USERNAME và ADMIN_PASSWORD cho tài khoản quản trị ban đầu.
-- 4) Deploy lại Vercel.
