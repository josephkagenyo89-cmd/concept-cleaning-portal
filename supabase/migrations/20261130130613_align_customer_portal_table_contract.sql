-- Normalize customer portal tables to the shared ERP contract.
alter table public.customer_properties
  add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.customer_property_assets
  add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.customer_booking_drafts
  add column if not exists client_id uuid references public.clients(id) on delete set null,
  add column if not exists draft_payload jsonb not null default '{}'::jsonb;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'customer_booking_drafts' and column_name = 'payload'
  ) then
    execute $q$
      update public.customer_booking_drafts
      set draft_payload = jsonb_build_object(
        'step', coalesce((to_jsonb(customer_booking_drafts)->>'step')::integer, 1),
        'payload', coalesce(to_jsonb(customer_booking_drafts)->'payload', '{}'::jsonb)
      )
      where draft_payload = '{}'::jsonb
    $q$;
  end if;
end;
$$;

alter table public.customer_properties enable row level security;
alter table public.customer_property_assets enable row level security;
alter table public.customer_booking_drafts enable row level security;

drop policy if exists customer_properties_owner_all on public.customer_properties;
drop policy if exists customer_property_assets_owner_all on public.customer_property_assets;
drop policy if exists customer_booking_drafts_owner_all on public.customer_booking_drafts;

drop policy if exists "Customers manage their own properties" on public.customer_properties;
create policy "Customers manage their own properties"
on public.customer_properties
for all to authenticated
using (
  user_id = (select auth.uid())
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_properties.client_id
        and c.user_id = (select auth.uid())
    )
  )
)
with check (
  user_id = (select auth.uid())
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_properties.client_id
        and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists "Customers manage their own property assets" on public.customer_property_assets;
create policy "Customers manage their own property assets"
on public.customer_property_assets
for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.customer_properties p
    where p.id = customer_property_assets.property_id
      and p.user_id = (select auth.uid())
  )
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_property_assets.client_id
        and c.user_id = (select auth.uid())
    )
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.customer_properties p
    where p.id = customer_property_assets.property_id
      and p.user_id = (select auth.uid())
  )
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_property_assets.client_id
        and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists "Customers manage their own booking drafts" on public.customer_booking_drafts;
create policy "Customers manage their own booking drafts"
on public.customer_booking_drafts
for all to authenticated
using (
  user_id = (select auth.uid())
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_booking_drafts.client_id
        and c.user_id = (select auth.uid())
    )
  )
)
with check (
  user_id = (select auth.uid())
  and (
    client_id is null
    or exists (
      select 1 from public.clients c
      where c.id = customer_booking_drafts.client_id
        and c.user_id = (select auth.uid())
    )
  )
);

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

    if request_row.user_id is null or exists (
      select 1 from public.clients c
      where c.id = new.converted_client_id
        and c.user_id = request_row.user_id
    ) then
      update public.website_service_requests
      set client_id = new.converted_client_id,
          updated_at = now()
      where id = request_row.id;

      if request_row.user_id is not null then
        update public.customer_properties
        set client_id = new.converted_client_id,
            updated_at = now()
        where user_id = request_row.user_id and client_id is null;

        update public.customer_property_assets
        set client_id = new.converted_client_id,
            updated_at = now()
        where user_id = request_row.user_id and client_id is null;

        update public.customer_booking_drafts
        set client_id = new.converted_client_id,
            updated_at = now()
        where user_id = request_row.user_id and client_id is null;
      end if;
    end if;
  end loop;

  return new;
end;
$$;
