create table if not exists public.accounting_reconciliation_items (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('income','expense','invoice','payroll')),
  source_id uuid not null,
  status text not null default 'not_reviewed' check (status in ('not_reviewed','in_review','verified','disputed','correction_required')),
  reconciliation_note text,
  external_reference text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_type, source_id)
);

create index if not exists accounting_reconciliation_status_idx
  on public.accounting_reconciliation_items (status, source_type);
create index if not exists accounting_reconciliation_source_idx
  on public.accounting_reconciliation_items (source_type, source_id);

create table if not exists public.accounting_reconciliation_audit (
  id uuid primary key default gen_random_uuid(),
  reconciliation_item_id uuid not null references public.accounting_reconciliation_items(id) on delete cascade,
  action text not null check (action in ('created','updated')),
  old_values jsonb,
  new_values jsonb not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists accounting_reconciliation_audit_item_idx
  on public.accounting_reconciliation_audit (reconciliation_item_id, changed_at desc);

alter table public.accounting_reconciliation_items enable row level security;
alter table public.accounting_reconciliation_audit enable row level security;

drop policy if exists "Accounting admins manage reconciliation items" on public.accounting_reconciliation_items;
create policy "Accounting admins manage reconciliation items"
on public.accounting_reconciliation_items
for all to authenticated
using (public.is_admin_or_super(auth.uid()))
with check (public.is_admin_or_super(auth.uid()));

drop policy if exists "Accounting admins read reconciliation audit" on public.accounting_reconciliation_audit;
create policy "Accounting admins read reconciliation audit"
on public.accounting_reconciliation_audit
for select to authenticated
using (public.is_admin_or_super(auth.uid()));

drop policy if exists "Accounting admins create reconciliation audit" on public.accounting_reconciliation_audit;
create policy "Accounting admins create reconciliation audit"
on public.accounting_reconciliation_audit
for insert to authenticated
with check (public.is_admin_or_super(auth.uid()));

create or replace function public.accounting_log_reconciliation_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  insert into public.accounting_reconciliation_audit
    (reconciliation_item_id, action, old_values, new_values, changed_by)
  values (
    new.id,
    case when tg_op = 'INSERT' then 'created' else 'updated' end,
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new),
    auth.uid()
  );
  return new;
end;
$$;

drop trigger if exists accounting_reconciliation_audit_trigger on public.accounting_reconciliation_items;
create trigger accounting_reconciliation_audit_trigger
after insert or update on public.accounting_reconciliation_items
for each row execute function public.accounting_log_reconciliation_change();

create or replace function public.accounting_submit_financial_return(p_return_id uuid)
returns public.accounting_financial_returns
language plpgsql
security definer
set search_path = public
as $function$
declare
  r public.accounting_financial_returns%rowtype;
  v_snapshot jsonb;
  v_unreconciled integer := 0;
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then
    raise exception 'Only authorised accounting administrators may submit returns';
  end if;

  select * into r
  from public.accounting_financial_returns
  where id = p_return_id and status in ('draft','rejected')
  for update;

  if not found then
    raise exception 'Only draft or rejected returns can be submitted';
  end if;

  select
    (select count(*) from public.income_records i
      where i.date between r.period_start and r.period_end and i.status='approved'
      and not exists (select 1 from public.accounting_reconciliation_items x
        where x.source_type='income' and x.source_id=i.id and x.status='verified'))
    +
    (select count(*) from public.expenses e
      where e.date between r.period_start and r.period_end and e.approval_status='approved'
      and not exists (select 1 from public.accounting_reconciliation_items x
        where x.source_type='expense' and x.source_id=e.id and x.status='verified'))
    +
    (select count(*) from public.invoices i
      where i.date between r.period_start and r.period_end and i.payment_status in ('approved','partial','paid')
      and not exists (select 1 from public.accounting_reconciliation_items x
        where x.source_type='invoice' and x.source_id=i.id and x.status='verified'))
    +
    (select count(*) from public.payroll_runs p
      where coalesce(p.pay_date,p.end_date) between r.period_start and r.period_end and p.status='approved'
      and not exists (select 1 from public.accounting_reconciliation_items x
        where x.source_type='payroll' and x.source_id=p.id and x.status='verified'))
  into v_unreconciled;

  if v_unreconciled > 0 then
    raise exception 'Return cannot be submitted: % approved financial source record(s) still require manual reconciliation in Accounting & Finance > Financial Reconciliation', v_unreconciled;
  end if;

  v_snapshot := public.accounting_build_return_snapshot(r.period_start,r.period_end,r.financial_year_id);
  if coalesce((v_snapshot->>'return_ready')::boolean,false)=false then
    raise exception 'Return is not ready: approved transactions must be posted, pending approvals and draft journals cleared, and all monthly returns approved before annual submission';
  end if;

  update public.accounting_financial_returns
  set snapshot=v_snapshot,status='submitted',submitted_by=auth.uid(),submitted_at=now(),updated_at=now()
  where id=p_return_id
  returning * into r;

  return r;
end;
$function$;

revoke all on public.accounting_reconciliation_items from anon;
revoke all on public.accounting_reconciliation_audit from anon;
grant select, insert, update on public.accounting_reconciliation_items to authenticated;
grant select, insert on public.accounting_reconciliation_audit to authenticated;
