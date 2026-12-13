-- Central admin-only ERP reference lookup and numbering for core ERP records.
create table if not exists public.erp_reference_counters (
  module_key text primary key, last_value bigint not null default 0
);
create table if not exists public.erp_record_references (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique,
  module_key text not null,
  record_id uuid not null,
  record_title text not null default '',
  record_status text,
  route_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(module_key, record_id)
);
create index if not exists erp_record_references_module_idx on public.erp_record_references(module_key);
alter table public.erp_record_references enable row level security;
alter table public.erp_reference_counters enable row level security;
revoke all on public.erp_record_references from anon, authenticated;
revoke all on public.erp_reference_counters from anon, authenticated;

create table if not exists public.erp_reference_lookup_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  reference_number text not null,
  module_key text,
  record_id uuid,
  outcome text not null,
  created_at timestamptz not null default now()
);
alter table public.erp_reference_lookup_audit enable row level security;
revoke all on public.erp_reference_lookup_audit from anon, authenticated;

create or replace function public.sync_erp_record_reference()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := to_jsonb(new);
  v_id uuid := (v_data->>'id')::uuid;
  v_module text := tg_argv[0];
  v_ref_column text := tg_argv[1];
  v_title_column text := tg_argv[2];
  v_status_column text := tg_argv[3];
  v_route text := tg_argv[4];
  v_prefix text := tg_argv[5];
  v_ref text;
  v_title text;
  v_status text;
  v_next bigint;
begin
  if v_id is null then return new; end if;
  v_ref := nullif(btrim(v_data->>v_ref_column), '');
  if v_ref is null then
    insert into public.erp_reference_counters(module_key,last_value) values(v_module,1)
    on conflict(module_key) do update set last_value = public.erp_reference_counters.last_value + 1
    returning last_value into v_next;
    v_ref := v_prefix || '-' || to_char(now(),'YYYY') || '-' || lpad(v_next::text,6,'0');
    new := jsonb_populate_record(new, jsonb_build_object(v_ref_column,v_ref));
  end if;
  v_data := to_jsonb(new);
  v_title := coalesce(nullif(v_data->>v_title_column,''),v_ref);
  v_status := nullif(v_data->>v_status_column,'');
  insert into public.erp_record_references(reference_number,module_key,record_id,record_title,record_status,route_path)
  values(v_ref,v_module,v_id,v_title,v_status,replace(v_route,'{id}',v_id::text))
  on conflict(module_key,record_id) do update
    set reference_number=excluded.reference_number, record_title=excluded.record_title,
        record_status=excluded.record_status, route_path=excluded.route_path, updated_at=now();
  return new;
end;
$$;

revoke all on function public.sync_erp_record_reference() from public, anon, authenticated;

create or replace function public.lookup_erp_record_by_reference(_reference_number text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
  v_ref text := upper(btrim(coalesce(_reference_number,'')));
begin
  if v_user is null or not public.is_admin_or_super(v_user) then
    raise exception 'Only admins and super admins may query ERP reference numbers' using errcode='42501';
  end if;
  if length(v_ref) < 3 or length(v_ref) > 80 then raise exception 'Enter a valid reference number'; end if;
  select jsonb_build_object(
    'reference_number',r.reference_number,'module_key',r.module_key,
    'module_label',case r.module_key
      when 'booking' then 'Bookings' when 'client' then 'Clients' when 'lead' then 'Leads'
      when 'quotation' then 'Quotations' when 'lpo' then 'Procurement / LPO'
      when 'order' then 'Shop Orders' when 'shop_order' then 'Shop Orders'
      when 'pest_job' then 'Pest Control Jobs' when 'contract' then 'Commercial Contracts'
      when 'fixed_asset' then 'Fixed Assets' when 'payroll' then 'Payroll'
      when 'booking_request' then 'Booking Requests' else initcap(replace(r.module_key,'_',' ')) end,
    'record_id',r.record_id,'record_title',r.record_title,'status',r.record_status,
    'route_path',r.route_path,'created_at',r.created_at,'updated_at',r.updated_at
  ) into v_result
  from public.erp_record_references r where upper(r.reference_number)=v_ref limit 1;
  insert into public.erp_reference_lookup_audit(actor_user_id,reference_number,module_key,record_id,outcome)
  values(v_user,v_ref,v_result->>'module_key',(v_result->>'record_id')::uuid,case when v_result is null then 'not_found' else 'found' end);
  return v_result;
end;
$$;
revoke all on function public.lookup_erp_record_by_reference(text) from public, anon;
grant execute on function public.lookup_erp_record_by_reference(text) to authenticated;

create or replace function public.install_erp_reference_trigger(
  _table text,_module text,_ref_column text,_title_column text,_status_column text,_route text,_prefix text
) returns void language plpgsql security definer set search_path='' as $$
begin
  execute format('drop trigger if exists erp_reference_sync on public.%I',_table);
  execute format('create trigger erp_reference_sync before insert or update on public.%I for each row execute function public.sync_erp_record_reference(%L,%L,%L,%L,%L,%L)',
    _table,_module,_ref_column,_title_column,_status_column,_route,_prefix);
  execute format('insert into public.erp_record_references(reference_number,module_key,record_id,record_title,record_status,route_path)
    select %I,%L,id,coalesce(nullif(%I::text,''''),%I::text),%I::text,replace(%L,''{id}'',id::text)
    from public.%I where nullif(btrim(%I::text),'''') is not null
    on conflict(module_key,record_id) do update set reference_number=excluded.reference_number,
    record_title=excluded.record_title,record_status=excluded.record_status,route_path=excluded.route_path,updated_at=now()',
    _ref_column,_module,_title_column,_ref_column,_status_column,_route,_table,_ref_column);
end $$;

select public.install_erp_reference_trigger('bookings','booking','booking_code','client_name','status','/admin/bookings/{id}','BKG');
select public.install_erp_reference_trigger('clients','client','client_code','full_name','status','/admin/clients/{id}','CLI');
select public.install_erp_reference_trigger('leads','lead','lead_code','full_name','status','/admin/leads/{id}','LED');
select public.install_erp_reference_trigger('quotations','quotation','quotation_number','client_name','customer_response_status','/admin/quotations','QUO');
select public.install_erp_reference_trigger('lpos','lpo','lpo_number','lpo_number','approval_status','/admin/procurement','LPO');
select public.install_erp_reference_trigger('orders','order','order_number','customer_name','status','/admin/website/shop-orders','ORD');
select public.install_erp_reference_trigger('shop_orders','shop_order','order_number','customer_name','order_status','/admin/website/shop-orders','SHP');
select public.install_erp_reference_trigger('pest_jobs','pest_job','job_number','client_name','status','/admin/pest/{id}','PST');
select public.install_erp_reference_trigger('service_contracts','contract','contract_number','company_legal_name','approval_status','/admin/contracts','CON');
select public.install_erp_reference_trigger('accounting_fixed_assets','fixed_asset','asset_code','name','status','/admin/accounting/assets-depreciation','AST');
select public.install_erp_reference_trigger('payroll_runs','payroll','payroll_code','payroll_code','status','/admin/hr/payroll/{id}','PAY');
select public.install_erp_reference_trigger('booking_engine_requests','booking_request','request_number','request_number','status','/admin/bookings','REQ');
drop function if exists public.install_erp_reference_trigger(text,text,text,text,text,text,text);
