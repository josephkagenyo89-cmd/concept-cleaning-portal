-- Procurement & Supply Chain: requisitions, RFQs, supplier offers and budgets.
create table if not exists public.purchase_requisitions (
 id uuid primary key default gen_random_uuid(),
 requisition_number text not null unique default ('PR-'||to_char(current_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
 requested_by uuid references auth.users(id) on delete set null,
 department text,
 required_by date,
 purpose text not null,
 notes text,
 status text not null default 'pending' check(status in ('draft','pending','approved','rejected','converted','cancelled')),
 approved_by uuid references auth.users(id) on delete set null,
 approved_at timestamptz,
 rejection_reason text,
 converted_lpo_id uuid references public.lpos(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.purchase_requisition_lines (
 id uuid primary key default gen_random_uuid(),
 requisition_id uuid not null references public.purchase_requisitions(id) on delete restrict,
 description text not null,
 quantity numeric(14,3) not null check(quantity>0),
 unit text not null default 'piece',
 estimated_unit_cost numeric(14,2) not null default 0 check(estimated_unit_cost>=0),
 notes text
);
create table if not exists public.procurement_rfqs (
 id uuid primary key default gen_random_uuid(),
 rfq_number text not null unique default ('RFQ-'||to_char(current_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
 requisition_id uuid references public.purchase_requisitions(id) on delete set null,
 title text not null,
 description text,
 issue_date date not null default current_date,
 closing_date date,
 status text not null default 'draft' check(status in ('draft','open','closed','awarded','cancelled')),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create table if not exists public.procurement_supplier_quotes (
 id uuid primary key default gen_random_uuid(),
 rfq_id uuid not null references public.procurement_rfqs(id) on delete restrict,
 supplier_id uuid not null references public.suppliers(id) on delete restrict,
 quote_reference text,
 quoted_at date not null default current_date,
 valid_until date,
 delivery_days integer check(delivery_days is null or delivery_days>=0),
 payment_terms text,
 notes text,
 total_amount numeric(14,2) not null default 0 check(total_amount>=0),
 status text not null default 'received' check(status in ('received','shortlisted','selected','rejected','expired')),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(rfq_id,supplier_id,quote_reference)
);
create table if not exists public.procurement_supplier_quote_lines (
 id uuid primary key default gen_random_uuid(),
 supplier_quote_id uuid not null references public.procurement_supplier_quotes(id) on delete restrict,
 description text not null,
 quantity numeric(14,3) not null check(quantity>0),
 unit text not null default 'piece',
 unit_price numeric(14,2) not null check(unit_price>=0),
 line_total numeric(14,2) generated always as (quantity*unit_price) stored
);
create table if not exists public.procurement_budgets (
 id uuid primary key default gen_random_uuid(),
 budget_name text not null,
 department text,
 period_start date not null,
 period_end date not null,
 budget_amount numeric(14,2) not null check(budget_amount>=0),
 status text not null default 'active' check(status in ('draft','active','closed')),
 notes text,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 check(period_end>=period_start)
);
create index if not exists purchase_requisitions_status_idx on public.purchase_requisitions(status,created_at desc);
create index if not exists procurement_rfqs_status_idx on public.procurement_rfqs(status,created_at desc);
create index if not exists procurement_supplier_quotes_rfq_idx on public.procurement_supplier_quotes(rfq_id);
create index if not exists procurement_budgets_period_idx on public.procurement_budgets(period_start,period_end);

do $$ declare t text; begin
 foreach t in array array['purchase_requisitions','purchase_requisition_lines','procurement_rfqs','procurement_supplier_quotes','procurement_supplier_quote_lines','procurement_budgets'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists %I on public.%I',t||'_admin_all',t);
  execute format('create policy %I on public.%I for all to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()))',t||'_admin_all',t);
 end loop;
end $$;
grant select,insert,update,delete on public.purchase_requisitions,public.purchase_requisition_lines,public.procurement_rfqs,public.procurement_supplier_quotes,public.procurement_supplier_quote_lines,public.procurement_budgets to authenticated;

create or replace function public.approve_purchase_requisition(p_id uuid,p_approve boolean,p_reason text default null)
returns public.purchase_requisitions language plpgsql security definer set search_path=public as $$
declare v public.purchase_requisitions%rowtype;
begin
 if not public.is_admin_or_super(auth.uid()) then raise exception 'Not authorised'; end if;
 select * into v from public.purchase_requisitions where id=p_id for update;
 if not found or v.status not in ('pending','draft') then raise exception 'Only draft or pending requisitions can be decided'; end if;
 if v.requested_by=auth.uid() and not public.is_admin_or_super(auth.uid()) then raise exception 'Self-approval is not permitted'; end if;
 update public.purchase_requisitions set status=case when p_approve then 'approved' else 'rejected' end,
 approved_by=case when p_approve then auth.uid() else null end,
 approved_at=case when p_approve then now() else null end,
 rejection_reason=case when p_approve then null else nullif(trim(p_reason),'') end,
 updated_at=now()
 where id=p_id returning * into v;
 return v;
end; $$;
revoke all on function public.approve_purchase_requisition(uuid,boolean,text) from public;
grant execute on function public.approve_purchase_requisition(uuid,boolean,text) to authenticated;
