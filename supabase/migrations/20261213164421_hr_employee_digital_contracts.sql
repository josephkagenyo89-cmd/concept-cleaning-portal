-- HR digital employment contracts
create table if not exists public.hr_employee_contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text not null unique,
  employee_id uuid not null references public.employees(id) on delete restrict,
  contract_title text not null,
  contract_type text not null default 'employment' check (contract_type in ('employment','fixed_term','casual','internship','probation','consultancy')),
  status text not null default 'draft' check (status in ('draft','sent','employee_signed','executed','voided')),
  employment_type text, job_title text, department_name text, work_location text,
  start_date date not null, end_date date,
  salary_amount numeric(14,2) check (salary_amount is null or salary_amount >= 0),
  salary_frequency text check (salary_frequency is null or salary_frequency in ('monthly','weekly','daily','hourly','annual','one_off')),
  working_hours text, probation_period text,
  annual_leave_days numeric(6,2) check (annual_leave_days is null or annual_leave_days >= 0),
  notice_period text, responsibilities text not null default '', terms_and_conditions text not null default '', notes text,
  sent_at timestamptz, employee_signed_name text, employee_signature_data text, employee_signed_at timestamptz,
  employee_signing_method text not null default 'in_person' check (employee_signing_method in ('in_person','linked_account')),
  management_signed_name text, management_signature_data text,
  management_signed_by uuid references auth.users(id) on delete set null, management_signed_at timestamptz,
  executed_file_path text, executed_at timestamptz, void_reason text, voided_at timestamptz,
  created_by uuid references auth.users(id) on delete set null, updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint hr_employee_contracts_dates_check check (end_date is null or end_date >= start_date),
  constraint hr_employee_contracts_employee_signature_check check (
    status not in ('employee_signed','executed') or
    (employee_signed_name is not null and employee_signature_data is not null and employee_signed_at is not null)
  ),
  constraint hr_employee_contracts_management_signature_check check (
    status <> 'executed' or
    (management_signed_name is not null and management_signature_data is not null and management_signed_at is not null and executed_file_path is not null)
  )
);
create index if not exists idx_hr_employee_contracts_employee on public.hr_employee_contracts(employee_id, created_at desc);
create index if not exists idx_hr_employee_contracts_status on public.hr_employee_contracts(status);
alter table public.hr_employee_contracts enable row level security;
grant select, insert, update on public.hr_employee_contracts to authenticated;
grant all on public.hr_employee_contracts to service_role;
create policy "HR admins read employee contracts" on public.hr_employee_contracts for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "HR admins create employee contracts" on public.hr_employee_contracts for insert to authenticated with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins update employee contracts" on public.hr_employee_contracts for update to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));

create or replace function public.hr_employee_contracts_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_next bigint;
begin
  if tg_op = 'INSERT' and nullif(btrim(new.contract_number), '') is null then
    insert into public.erp_reference_counters(module_key, last_value) values ('hr_employee_contract', 1)
    on conflict (module_key) do update set last_value = public.erp_reference_counters.last_value + 1
    returning last_value into v_next;
    new.contract_number := 'CCS-HR-CON-' || to_char(now(), 'YYYY') || '-' || lpad(v_next::text, 6, '0');
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.sync_hr_employee_contract_reference()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.erp_record_references(reference_number, module_key, record_id, record_title, record_status, route_path)
  values (new.contract_number, 'hr_employee_contract', new.id, new.contract_title || ' · ' || new.contract_number,
    new.status, '/admin/hr/employees/' || new.employee_id::text)
  on conflict (module_key, record_id) do update set reference_number = excluded.reference_number,
    record_title = excluded.record_title, record_status = excluded.record_status, route_path = excluded.route_path, updated_at = now();
  return new;
end;
$$;
drop trigger if exists trg_hr_employee_contracts_before_write on public.hr_employee_contracts;
create trigger trg_hr_employee_contracts_before_write before insert or update on public.hr_employee_contracts
for each row execute function public.hr_employee_contracts_before_write();
drop trigger if exists trg_hr_employee_contracts_reference on public.hr_employee_contracts;
create trigger trg_hr_employee_contracts_reference after insert or update on public.hr_employee_contracts
for each row execute function public.sync_hr_employee_contract_reference();

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('hr-employee-contracts', 'hr-employee-contracts', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];
create policy "HR admins read executed employee contracts" on storage.objects for select to authenticated
using (bucket_id = 'hr-employee-contracts' and public.is_admin_or_super(auth.uid()));
create policy "HR admins upload executed employee contracts" on storage.objects for insert to authenticated
with check (bucket_id = 'hr-employee-contracts' and public.is_admin_or_super(auth.uid()));
create policy "HR admins update executed employee contracts" on storage.objects for update to authenticated
using (bucket_id = 'hr-employee-contracts' and public.is_admin_or_super(auth.uid()))
with check (bucket_id = 'hr-employee-contracts' and public.is_admin_or_super(auth.uid()));
comment on table public.hr_employee_contracts is
  'Employment contracts managed through HR Employee 360, including employee and management signatures and private executed PDF storage.';
