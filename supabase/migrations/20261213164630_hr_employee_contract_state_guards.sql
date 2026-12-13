-- Enforce immutable contract terms and one-way signing workflow.
create or replace function public.hr_employee_contracts_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  if tg_op = 'INSERT' then
    if nullif(btrim(new.contract_number), '') is null then
      insert into public.erp_reference_counters(module_key, last_value)
      values ('hr_employee_contract', 1)
      on conflict (module_key) do update
        set last_value = public.erp_reference_counters.last_value + 1
      returning last_value into v_next;
      new.contract_number := 'CCS-HR-CON-' || to_char(now(), 'YYYY') || '-' || lpad(v_next::text, 6, '0');
    end if;
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_by := auth.uid();
  else
    if old.status in ('executed', 'voided') then
      raise exception 'Executed or voided contracts cannot be changed';
    end if;
    new.contract_number := old.contract_number;
    new.employee_id := old.employee_id;
    new.created_by := old.created_by;

    if old.status <> 'draft' and row(
      new.contract_title, new.contract_type, new.employment_type, new.job_title, new.department_name,
      new.work_location, new.start_date, new.end_date, new.salary_amount, new.salary_frequency,
      new.working_hours, new.probation_period, new.annual_leave_days, new.notice_period,
      new.responsibilities, new.terms_and_conditions, new.notes
    ) is distinct from row(
      old.contract_title, old.contract_type, old.employment_type, old.job_title, old.department_name,
      old.work_location, old.start_date, old.end_date, old.salary_amount, old.salary_frequency,
      old.working_hours, old.probation_period, old.annual_leave_days, old.notice_period,
      old.responsibilities, old.terms_and_conditions, old.notes
    ) then
      raise exception 'Contract terms are locked after the contract is sent to the employee';
    end if;

    if old.status = 'sent' and new.status not in ('sent', 'employee_signed', 'voided') then
      raise exception 'Invalid contract status transition';
    elsif old.status = 'employee_signed' and new.status not in ('employee_signed', 'executed', 'voided') then
      raise exception 'Invalid contract status transition';
    elsif old.status = 'draft' and new.status not in ('draft', 'sent', 'voided') then
      raise exception 'Invalid contract status transition';
    end if;

    if old.status = 'employee_signed' and row(
      new.employee_signed_name, new.employee_signature_data, new.employee_signed_at, new.employee_signing_method
    ) is distinct from row(
      old.employee_signed_name, old.employee_signature_data, old.employee_signed_at, old.employee_signing_method
    ) then
      raise exception 'Employee signature is locked after it has been recorded';
    end if;

    if new.status = 'sent' and new.sent_at is null then new.sent_at := now(); end if;
    if new.status = 'employee_signed' and new.employee_signed_at is null then new.employee_signed_at := now(); end if;
    if new.status = 'executed' then
      new.management_signed_by := auth.uid();
      if new.management_signed_at is null then new.management_signed_at := now(); end if;
      if new.executed_at is null then new.executed_at := now(); end if;
    end if;
    new.updated_by := auth.uid();
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.hr_employee_contracts_before_write() from public, anon, authenticated;
revoke all on function public.sync_hr_employee_contract_reference() from public, anon, authenticated;
