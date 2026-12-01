-- Business hub support: suppliers, LPO procurement and customer reward fulfilment.
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  address text,
  kra_pin text,
  contact_person text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lpos (
  id uuid primary key default gen_random_uuid(),
  lpo_number text not null unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  notes text,
  approval_status text not null default 'pending' check (approval_status in ('draft','pending','approved','rejected','received','cancelled')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  expected_delivery_date date,
  received_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lpos_supplier_id_idx on public.lpos(supplier_id);
create index if not exists lpos_status_idx on public.lpos(approval_status);
alter table public.expenses add column if not exists supplier_id uuid references public.suppliers(id) on delete set null;
alter table public.expenses add column if not exists lpo_id uuid references public.lpos(id) on delete set null;
create index if not exists expenses_lpo_id_idx on public.expenses(lpo_id);
create table if not exists public.customer_reward_catalog (
  id uuid primary key default gen_random_uuid(),
  reward_name text not null,
  description text,
  minimum_spend numeric(14,2) not null default 0 check (minimum_spend >= 0),
  reward_details jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.customer_reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid references public.customer_reward_catalog(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  reward_name text not null,
  reward_details jsonb not null default '{}'::jsonb,
  qualifying_spend numeric(14,2) not null default 0 check (qualifying_spend >= 0),
  status text not null default 'pending' check (status in ('pending','approved','issued','cancelled','rejected')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reward_redemptions_client_idx on public.customer_reward_redemptions(client_id);
create index if not exists reward_redemptions_status_idx on public.customer_reward_redemptions(status);
insert into public.customer_reward_catalog (reward_name, description, minimum_spend, reward_details, sort_order)
select v.reward_name, v.description, v.minimum_spend, v.reward_details::jsonb, v.sort_order
from (values
 ('Home Care Gift','Free 5L multipurpose cleaner on qualifying spend',7000,'{"items":[{"name":"Multipurpose cleaner","quantity":"5L"}]}',1),
 ('Enhanced Home Care Gift','Free 5L multipurpose cleaner plus 2L toilet cleaner on qualifying spend',10000,'{"items":[{"name":"Multipurpose cleaner","quantity":"5L"},{"name":"Toilet cleaner","quantity":"2L"}]}',2),
 ('Premium Home Care Gift','Free 5L multipurpose cleaner plus 2L toilet cleaner and 5L stain remover on qualifying spend',15000,'{"items":[{"name":"Multipurpose cleaner","quantity":"5L"},{"name":"Toilet cleaner","quantity":"2L"},{"name":"Stain remover","quantity":"5L"}]}',3)
) as v(reward_name,description,minimum_spend,reward_details,sort_order)
where not exists (select 1 from public.customer_reward_catalog c where c.minimum_spend=v.minimum_spend);
alter table public.suppliers enable row level security;
alter table public.lpos enable row level security;
alter table public.customer_reward_catalog enable row level security;
alter table public.customer_reward_redemptions enable row level security;
drop policy if exists "Admins manage suppliers" on public.suppliers;
create policy "Admins manage suppliers" on public.suppliers for all to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
drop policy if exists "Admins manage LPOs" on public.lpos;
create policy "Admins manage LPOs" on public.lpos for all to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
drop policy if exists "Admins manage reward catalog" on public.customer_reward_catalog;
create policy "Admins manage reward catalog" on public.customer_reward_catalog for all to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
drop policy if exists "Customers view own reward redemptions" on public.customer_reward_redemptions;
create policy "Customers view own reward redemptions" on public.customer_reward_redemptions for select to authenticated using (user_id = auth.uid() or exists (select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()));
drop policy if exists "Admins manage reward redemptions" on public.customer_reward_redemptions;
create policy "Admins manage reward redemptions" on public.customer_reward_redemptions for all to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
drop policy if exists "Customers view active reward catalog" on public.customer_reward_catalog;
create policy "Customers view active reward catalog" on public.customer_reward_catalog for select to anon, authenticated using (is_active = true);
drop policy if exists "Customers request own reward redemption" on public.customer_reward_redemptions;
create policy "Customers request own reward redemption" on public.customer_reward_redemptions for insert to authenticated with check (
  user_id = auth.uid() and status = 'pending' and approved_by is null and approved_at is null and issued_by is null and issued_at is null
  and (client_id is null or exists (select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()))
);
