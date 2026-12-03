-- Customer portal support on the shared ERP database.
-- Keep customer-owned data isolated with RLS; do not relax existing ERP policies.

alter table public.profiles
  add column if not exists email text,
  add column if not exists address text,
  add column if not exists county text,
  add column if not exists avatar_url text,
  add column if not exists membership_tier text not null default 'Silver',
  add column if not exists loyalty_points integer not null default 0,
  add column if not exists lifetime_spend numeric(12,2) not null default 0,
  add column if not exists total_bookings integer not null default 0,
  add column if not exists notes text;

insert into public.profiles (user_id, full_name, phone, town_estate, mpesa_number, email)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Customer'
  ),
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'phone'), ''), ''),
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'town_estate'), ''), ''),
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'mpesa_number'), ''), ''),
  u.email
from auth.users u
on conflict (user_id) do update
set
  email = coalesce(public.profiles.email, excluded.email),
  full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
  phone = case when public.profiles.phone = '' then excluded.phone else public.profiles.phone end;

create or replace function public.create_customer_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (user_id, full_name, phone, town_estate, mpesa_number, email)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Customer'
    ),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''), ''),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'town_estate'), ''), ''),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'mpesa_number'), ''), ''),
    new.email
  )
  on conflict (user_id) do update
  set email = coalesce(public.profiles.email, excluded.email);
  return new;
end;
$$;

revoke all on function public.create_customer_profile_for_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_customer_profile on auth.users;
create trigger on_auth_user_created_customer_profile
after insert on auth.users
for each row execute function public.create_customer_profile_for_auth_user();

create table if not exists public.customer_properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  type text not null default 'Home',
  county text,
  estate text,
  address text,
  maps_url text,
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  floors integer check (floors is null or floors >= 0),
  parking_notes text,
  gate_notes text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_properties_user_created_idx
  on public.customer_properties (user_id, created_at desc);

create table if not exists public.customer_property_assets (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.customer_properties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  room text not null default 'Other',
  category text not null default 'Other',
  name text not null check (length(btrim(name)) between 1 and 160),
  size text,
  material text,
  last_cleaned_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_property_assets_user_created_idx
  on public.customer_property_assets (user_id, created_at desc);
create index if not exists customer_property_assets_property_idx
  on public.customer_property_assets (property_id);

create table if not exists public.customer_booking_drafts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  step integer not null default 1 check (step between 1 and 7),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.customer_properties enable row level security;
alter table public.customer_property_assets enable row level security;
alter table public.customer_booking_drafts enable row level security;

drop policy if exists customer_properties_owner_all on public.customer_properties;
create policy customer_properties_owner_all
on public.customer_properties
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists customer_property_assets_owner_all on public.customer_property_assets;
create policy customer_property_assets_owner_all
on public.customer_property_assets
for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.customer_properties p
    where p.id = customer_property_assets.property_id
      and p.user_id = (select auth.uid())
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.customer_properties p
    where p.id = customer_property_assets.property_id
      and p.user_id = (select auth.uid())
  )
);

drop policy if exists customer_booking_drafts_owner_all on public.customer_booking_drafts;
create policy customer_booking_drafts_owner_all
on public.customer_booking_drafts
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.customer_properties to authenticated;
grant select, insert, update, delete on public.customer_property_assets to authenticated;
grant select, insert, update, delete on public.customer_booking_drafts to authenticated;

create or replace function public.link_website_service_request_client()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row record;
begin
  if new.converted_client_id is null
     or new.converted_client_id is not distinct from old.converted_client_id then
    return new;
  end if;

  for request_row in
    select id, user_id, customer_email
    from public.website_service_requests
    where lead_id = new.id and client_id is null
  loop
    if request_row.user_id is not null then
      update public.clients
      set user_id = request_row.user_id,
          email = coalesce(email, request_row.customer_email),
          updated_at = now()
      where id = new.converted_client_id
        and user_id is null;
    end if;

    update public.website_service_requests
    set client_id = new.converted_client_id,
        updated_at = now()
    where id = request_row.id
      and (
        request_row.user_id is null
        or exists (
          select 1 from public.clients c
          where c.id = new.converted_client_id
            and c.user_id = request_row.user_id
        )
      );
  end loop;

  return new;
end;
$$;

revoke all on function public.link_website_service_request_client() from public, anon, authenticated;
drop trigger if exists link_website_service_request_client_after_conversion on public.leads;
create trigger link_website_service_request_client_after_conversion
after update of converted_client_id on public.leads
for each row
when (new.converted_client_id is not null and new.converted_client_id is distinct from old.converted_client_id)
execute function public.link_website_service_request_client();
