-- Dedicated customer profile storage for the public website.
-- Authentication remains managed by Supabase Auth; this table is not ERP auth.

create table if not exists public.website_customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  whatsapp_number text,
  address text,
  county text,
  avatar_url text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.website_customer_profiles
  add column if not exists email text,
  add column if not exists notes text;

alter table public.website_customer_profiles enable row level security;

revoke all on table public.website_customer_profiles from public, anon;
grant select, insert, update on table public.website_customer_profiles to authenticated;

drop policy if exists "Website customers can view own profile" on public.website_customer_profiles;
create policy "Website customers can view own profile"
  on public.website_customer_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Website customers can create own profile" on public.website_customer_profiles;
create policy "Website customers can create own profile"
  on public.website_customer_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Website customers can update own profile" on public.website_customer_profiles;
create policy "Website customers can update own profile"
  on public.website_customer_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.create_website_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.website_customer_profiles (
    user_id, full_name, phone, whatsapp_number, address, county, avatar_url, email
  )
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', '')),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'whatsapp_number', ''), nullif(new.raw_user_meta_data ->> 'phone', '')),
    coalesce(nullif(new.raw_user_meta_data ->> 'address', ''), nullif(new.raw_user_meta_data ->> 'location', '')),
    nullif(new.raw_user_meta_data ->> 'county', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'avatar_url', ''), nullif(new.raw_user_meta_data ->> 'picture', '')),
    new.email
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.create_website_customer_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_website_customer_profile on auth.users;
create trigger on_auth_user_created_website_customer_profile
  after insert on auth.users
  for each row execute function public.create_website_customer_profile();

create or replace function public.set_website_customer_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_website_customer_profile_updated_at() from public, anon, authenticated;

drop trigger if exists set_website_customer_profiles_updated_at on public.website_customer_profiles;
create trigger set_website_customer_profiles_updated_at
  before update on public.website_customer_profiles
  for each row execute function public.set_website_customer_profile_updated_at();

-- Backfill website profiles for Auth users who existed before this migration.
insert into public.website_customer_profiles (
  user_id, full_name, phone, whatsapp_number, address, county, avatar_url, email
)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', '')),
  nullif(u.raw_user_meta_data ->> 'phone', ''),
  coalesce(nullif(u.raw_user_meta_data ->> 'whatsapp_number', ''), nullif(u.raw_user_meta_data ->> 'phone', '')),
  coalesce(nullif(u.raw_user_meta_data ->> 'address', ''), nullif(u.raw_user_meta_data ->> 'location', '')),
  nullif(u.raw_user_meta_data ->> 'county', ''),
  coalesce(nullif(u.raw_user_meta_data ->> 'avatar_url', ''), nullif(u.raw_user_meta_data ->> 'picture', '')),
  u.email
from auth.users u
on conflict (user_id) do nothing;
