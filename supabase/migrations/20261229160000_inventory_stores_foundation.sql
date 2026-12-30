-- Inventory & Stores foundation. Additive only: existing procurement, bookings,
-- employees and accounting records remain the source of truth for their domains.
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text unique,
  name text not null,
  category text not null default 'Cleaning supplies',
  unit text not null default 'piece',
  reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0),
  is_active boolean not null default true,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  location_type text not null default 'store',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.inventory_locations(name, location_type)
values ('Main Store', 'store')
on conflict (name) do nothing;

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id) on delete restrict,
  location_id uuid not null references public.inventory_locations(id) on delete restrict,
  movement_type text not null check (movement_type in ('receipt','issue','adjustment')),
  quantity numeric(14,3) not null check (quantity > 0),
  unit_cost numeric(14,2) check (unit_cost is null or unit_cost >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null,
  lpo_id uuid references public.lpos(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  employee_id uuid references public.employees(id) on delete set null,
  reference text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_issue_requires_employee_or_job
    check (movement_type <> 'issue' or employee_id is not null or booking_id is not null)
);

create index if not exists inventory_movements_item_date_idx
  on public.inventory_movements(item_id, created_at desc);
create index if not exists inventory_movements_booking_idx
  on public.inventory_movements(booking_id) where booking_id is not null;
create index if not exists inventory_movements_lpo_idx
  on public.inventory_movements(lpo_id) where lpo_id is not null;

create or replace view public.inventory_stock_balances
with (security_invoker = true) as
select i.id as item_id, i.sku, i.name, i.category, i.unit, i.reorder_level,
       l.id as location_id, l.name as location_name,
       coalesce(sum(case
         when m.movement_type = 'receipt' then m.quantity
         when m.movement_type = 'issue' then -m.quantity
         when m.movement_type = 'adjustment' then m.quantity
         else 0 end), 0)::numeric(14,3) as quantity_on_hand
from public.inventory_items i
cross join public.inventory_locations l
left join public.inventory_movements m
  on m.item_id = i.id and m.location_id = l.id
where i.is_active and l.is_active
group by i.id, i.sku, i.name, i.category, i.unit, i.reorder_level, l.id, l.name;

alter table public.inventory_items enable row level security;
alter table public.inventory_locations enable row level security;
alter table public.inventory_movements enable row level security;

drop policy if exists "ERP admins manage inventory items" on public.inventory_items;
create policy "ERP admins manage inventory items" on public.inventory_items
for all to authenticated using (public.is_admin_or_super(auth.uid()))
with check (public.is_admin_or_super(auth.uid()));

drop policy if exists "ERP admins manage inventory locations" on public.inventory_locations;
create policy "ERP admins manage inventory locations" on public.inventory_locations
for all to authenticated using (public.is_admin_or_super(auth.uid()))
with check (public.is_admin_or_super(auth.uid()));

drop policy if exists "ERP admins manage inventory movements" on public.inventory_movements;
drop policy if exists "ERP admins read inventory movements" on public.inventory_movements;
drop policy if exists "ERP admins record inventory movements" on public.inventory_movements;
create policy "ERP admins read inventory movements" on public.inventory_movements
for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "ERP admins record inventory movements" on public.inventory_movements
for insert to authenticated with check (public.is_admin_or_super(auth.uid()));

create or replace function public.inventory_link_receipt_to_lpo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.movement_type = 'receipt' and new.lpo_id is not null then
    select supplier_id into new.supplier_id
    from public.lpos
    where id = new.lpo_id and approval_status = 'approved';
    if not found then
      raise exception 'Stock receipts must reference an approved purchase order';
    end if;
    update public.lpos set received_at = coalesce(received_at, now()) where id = new.lpo_id;
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_receipt_lpo_link on public.inventory_movements;
create trigger inventory_receipt_lpo_link
before insert on public.inventory_movements
for each row execute function public.inventory_link_receipt_to_lpo();

grant select on public.inventory_stock_balances to authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert, update, delete on public.inventory_locations to authenticated;
grant select, insert on public.inventory_movements to authenticated;
