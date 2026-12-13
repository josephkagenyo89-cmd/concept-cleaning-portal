-- HR attendance, leave requests, annual leave balances and approvals.
create table if not exists public.hr_attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  work_date date not null,
  attendance_status text not null default 'present'
    check (attendance_status in ('present','late','half_day','absent','remote','excused')),
  clock_in time, clock_out time,
  source text not null default 'manual' check (source in ('manual','imported','biometric')),
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_attendance_clock_order check (clock_in is null or clock_out is null or clock_out >= clock_in),
  unique(employee_id, work_date)
);

create table if not exists public.hr_leave_balances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  leave_year integer not null check (leave_year between 2000 and 2100),
  annual_entitlement_days numeric(7,2) not null default 0 check (annual_entitlement_days >= 0),
  carry_forward_days numeric(7,2) not null default 0 check (carry_forward_days >= 0),
  adjustment_days numeric(7,2) not null default 0,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(employee_id, leave_year)
);

create table if not exists public.hr_leave_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique,
  employee_id uuid not null references public.employees(id) on delete restrict,
  leave_year integer not null,
  leave_type text not null check (leave_type in ('annual','sick','compassionate','maternity','paternity','unpaid','study','other')),
  start_date date not null, end_date date not null,
  days_requested numeric(7,2) not null check (days_requested > 0),
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  approval_note text, rejection_reason text,
  decided_by uuid references auth.users(id) on delete set null, decided_at timestamptz,
  created_by uuid references auth.users(id) on delete set null, updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint hr_leave_dates_check check (end_date >= start_date),
  constraint hr_leave_single_year_check check (extract(year from start_date)::integer = extract(year from end_date)::integer)
);

create index if not exists idx_hr_attendance_employee_date on public.hr_attendance_records(employee_id, work_date desc);
create index if not exists idx_hr_leave_requests_employee on public.hr_leave_requests(employee_id, start_date desc);
create index if not exists idx_hr_leave_requests_status on public.hr_leave_requests(status, created_at desc);
create index if not exists idx_hr_leave_balances_employee_year on public.hr_leave_balances(employee_id, leave_year);

alter table public.hr_attendance_records enable row level security;
alter table public.hr_leave_balances enable row level security;
alter table public.hr_leave_requests enable row level security;
grant select, insert, update on public.hr_attendance_records, public.hr_leave_balances, public.hr_leave_requests to authenticated;
grant all on public.hr_attendance_records, public.hr_leave_balances, public.hr_leave_requests to service_role;

create policy "HR admins read attendance records" on public.hr_attendance_records for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "HR admins create attendance records" on public.hr_attendance_records for insert to authenticated with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins update attendance records" on public.hr_attendance_records for update to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins read leave balances" on public.hr_leave_balances for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "HR admins create leave balances" on public.hr_leave_balances for insert to authenticated with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins update leave balances" on public.hr_leave_balances for update to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins read leave requests" on public.hr_leave_requests for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "HR admins create leave requests" on public.hr_leave_requests for insert to authenticated with check (public.is_admin_or_super(auth.uid()));
create policy "HR admins update leave requests" on public.hr_leave_requests for update to authenticated using (public.is_admin_or_super(auth.uid())) with check (public.is_admin_or_super(auth.uid()));

create or replace function public.hr_attendance_records_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.recorded_by := coalesce(new.recorded_by, auth.uid());
  else new.recorded_by := old.recorded_by; new.employee_id := old.employee_id; new.work_date := old.work_date;
  end if;
  new.updated_by := auth.uid(); new.updated_at := now(); return new;
end;
$$;

create or replace function public.hr_leave_balances_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, auth.uid());
  else new.employee_id := old.employee_id; new.leave_year := old.leave_year; new.created_by := old.created_by;
  end if;
  new.updated_by := auth.uid(); new.updated_at := now(); return new;
end;
$$;

create or replace function public.hr_leave_requests_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_next bigint; v_total numeric(9,2); v_used numeric(9,2);
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then raise exception 'New leave requests must begin in pending status'; end if;
    insert into public.erp_reference_counters(module_key, last_value) values ('hr_leave_request', 1)
    on conflict (module_key) do update set last_value = public.erp_reference_counters.last_value + 1
    returning last_value into v_next;
    new.request_number := 'CCS-HR-LVE-' || to_char(now(), 'YYYY') || '-' || lpad(v_next::text, 6, '0');
    new.leave_year := extract(year from new.start_date)::integer;
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    if old.status <> 'pending' then raise exception 'A decided leave request cannot be edited'; end if;
    new.request_number := old.request_number; new.employee_id := old.employee_id;
    new.leave_year := old.leave_year; new.created_by := old.created_by;
    if row(new.leave_type, new.start_date, new.end_date, new.days_requested, new.reason)
       is distinct from row(old.leave_type, old.start_date, old.end_date, old.days_requested, old.reason)
       and new.status <> 'pending' then
      raise exception 'Leave details cannot be changed while deciding the request';
    end if;
    if new.status not in ('pending','approved','rejected','cancelled') then raise exception 'Invalid leave request status'; end if;
    if new.status = 'approved' then
      new.decided_by := auth.uid(); new.decided_at := now(); new.rejection_reason := null;
      if new.leave_type = 'annual' then
        select annual_entitlement_days + carry_forward_days + adjustment_days into v_total
        from public.hr_leave_balances where employee_id = new.employee_id and leave_year = new.leave_year for update;
        if not found then raise exception 'Set the annual leave entitlement for this employee and year before approving annual leave'; end if;
        select coalesce(sum(days_requested), 0) into v_used from public.hr_leave_requests
        where employee_id = new.employee_id and leave_year = new.leave_year
          and leave_type = 'annual' and status = 'approved' and id <> new.id;
        if v_total - v_used < new.days_requested then
          raise exception 'Insufficient annual leave balance. Available: % days', greatest(v_total - v_used, 0);
        end if;
      end if;
    elsif new.status = 'rejected' then
      if nullif(btrim(new.rejection_reason), '') is null then raise exception 'A reason is required when rejecting a leave request'; end if;
      new.decided_by := auth.uid(); new.decided_at := now();
    elsif new.status = 'cancelled' then
      new.decided_by := auth.uid(); new.decided_at := now();
    end if;
  end if;
  if new.end_date < new.start_date then raise exception 'Leave end date cannot be before start date'; end if;
  if extract(year from new.start_date)::integer <> extract(year from new.end_date)::integer then
    raise exception 'Split leave that crosses calendar years into separate requests';
  end if;
  new.updated_by := auth.uid(); new.updated_at := now(); return new;
end;
$$;

create or replace function public.sync_hr_leave_request_reference()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.erp_record_references(reference_number, module_key, record_id, record_title, record_status, route_path)
  values (new.request_number, 'hr_leave_request', new.id, 'Leave request · ' || new.request_number, new.status,
    '/admin/hr/employees/' || new.employee_id::text)
  on conflict (module_key, record_id) do update set reference_number = excluded.reference_number,
    record_title = excluded.record_title, record_status = excluded.record_status, route_path = excluded.route_path, updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_hr_attendance_records_before_write on public.hr_attendance_records;
create trigger trg_hr_attendance_records_before_write before insert or update on public.hr_attendance_records
for each row execute function public.hr_attendance_records_before_write();
drop trigger if exists trg_hr_leave_balances_before_write on public.hr_leave_balances;
create trigger trg_hr_leave_balances_before_write before insert or update on public.hr_leave_balances
for each row execute function public.hr_leave_balances_before_write();
drop trigger if exists trg_hr_leave_requests_before_write on public.hr_leave_requests;
create trigger trg_hr_leave_requests_before_write before insert or update on public.hr_leave_requests
for each row execute function public.hr_leave_requests_before_write();
drop trigger if exists trg_hr_leave_requests_reference on public.hr_leave_requests;
create trigger trg_hr_leave_requests_reference after insert or update on public.hr_leave_requests
for each row execute function public.sync_hr_leave_request_reference();

revoke all on function public.hr_attendance_records_before_write() from public, anon, authenticated;
revoke all on function public.hr_leave_balances_before_write() from public, anon, authenticated;
revoke all on function public.hr_leave_requests_before_write() from public, anon, authenticated;
revoke all on function public.sync_hr_leave_request_reference() from public, anon, authenticated;

comment on table public.hr_attendance_records is 'Daily attendance register for employees.';
comment on table public.hr_leave_requests is 'Employee leave requests with admin approval and annual leave balance validation.';
comment on table public.hr_leave_balances is 'Annual leave entitlement, carry-forward and adjustments by employee and leave year.';
