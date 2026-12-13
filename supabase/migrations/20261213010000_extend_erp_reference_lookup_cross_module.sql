-- Extend central reference lookup to documents, invoices, HR, accounting, certificates and service catalogue.
alter table public.erp_record_references drop constraint if exists erp_record_references_reference_number_key;
alter table public.erp_record_references drop constraint if exists erp_record_references_module_reference_key;

create or replace function public.lookup_erp_record_by_reference(_reference_number text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
  v_ref text := upper(btrim(coalesce(_reference_number,'')));
  v_count integer;
begin
  if v_user is null or not public.is_admin_or_super(v_user) then
    raise exception 'Only admins and super admins may query ERP reference numbers' using errcode='42501';
  end if;
  if length(v_ref) < 3 or length(v_ref) > 80 then raise exception 'Enter a valid reference number'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'reference_number',r.reference_number,'module_key',r.module_key,
    'module_label',case r.module_key
      when 'booking' then 'Bookings' when 'client' then 'Clients' when 'lead' then 'Leads'
      when 'quotation' then 'Quotations' when 'lpo' then 'Procurement / LPO'
      when 'order' then 'Shop Orders' when 'shop_order' then 'Shop Orders'
      when 'pest_job' then 'Pest Control Jobs' when 'contract' then 'Commercial Contracts'
      when 'fixed_asset' then 'Fixed Assets' when 'payroll' then 'Payroll'
      when 'booking_request' then 'Booking Requests' when 'document' then 'Documents'
      when 'invoice' then 'Invoices' when 'employee' then 'Employees'
      when 'journal_entry' then 'Journal Entries' when 'service_certificate' then 'Service Certificates'
      when 'pest_certificate' then 'Pest Control Certificates' when 'service' then 'Services'
      when 'account' then 'Chart of Accounts' when 'department' then 'HR Departments'
      when 'position' then 'HR Positions'
      else initcap(replace(r.module_key,'_',' ')) end,
    'record_id',r.record_id,'record_title',r.record_title,'status',r.record_status,
    'route_path',r.route_path,'created_at',r.created_at,'updated_at',r.updated_at
  ) order by r.module_key,r.record_title), '[]'::jsonb)
  into v_result from public.erp_record_references r where upper(r.reference_number)=v_ref;
  v_count := jsonb_array_length(v_result);
  insert into public.erp_reference_lookup_audit(actor_user_id,reference_number,module_key,record_id,outcome)
  values(v_user,v_ref,case when v_count=1 then v_result->0->>'module_key' when v_count>1 then 'multiple' else null end,
    case when v_count=1 then (v_result->0->>'record_id')::uuid else null end,
    case when v_count=0 then 'not_found' when v_count=1 then 'found' else 'ambiguous' end);
  return v_result;
end;
$$;
revoke all on function public.lookup_erp_record_by_reference(text) from public, anon;
grant execute on function public.lookup_erp_record_by_reference(text) to authenticated;

create trigger erp_reference_sync before insert or update on public.documents
for each row execute function public.sync_erp_record_reference('document','document_number','client_name','status','/admin/documents','DOC');
update public.documents set document_number=document_number;
create trigger erp_reference_sync before insert or update on public.invoices
for each row execute function public.sync_erp_record_reference('invoice','invoice_number','client_name','payment_status','/admin/erp/invoices','INV');
update public.invoices set invoice_number=invoice_number;
create trigger erp_reference_sync before insert or update on public.employees
for each row execute function public.sync_erp_record_reference('employee','employee_code','full_name','employment_status','/admin/hr/employees/{id}','EMP');
update public.employees set employee_code=employee_code;
create trigger erp_reference_sync before insert or update on public.journal_entries
for each row execute function public.sync_erp_record_reference('journal_entry','entry_number','description','status','/admin/accounting/general-ledger','JRN');
update public.journal_entries set entry_number=entry_number;
create trigger erp_reference_sync before insert or update on public.service_certificates
for each row execute function public.sync_erp_record_reference('service_certificate','certificate_number','client_name','client_signed_at','/admin/certificates','SVC');
update public.service_certificates set certificate_number=certificate_number;
create trigger erp_reference_sync before insert or update on public.pest_certificates
for each row execute function public.sync_erp_record_reference('pest_certificate','certificate_number','client_name','client_signed_at','/admin/certificates','PCT');
update public.pest_certificates set certificate_number=certificate_number;
create trigger erp_reference_sync before insert or update on public.services
for each row execute function public.sync_erp_record_reference('service','service_code','name','is_active','/admin/services','SRV');
update public.services set service_code=service_code;
create trigger erp_reference_sync before insert or update on public.accounting_accounts
for each row execute function public.sync_erp_record_reference('account','code','name','is_active','/admin/accounting/general-ledger','ACC');
update public.accounting_accounts set code=code;
create trigger erp_reference_sync before insert or update on public.hr_departments
for each row execute function public.sync_erp_record_reference('department','code','name','is_active','/admin/hr/departments','DEP');
update public.hr_departments set code=code;
create trigger erp_reference_sync before insert or update on public.hr_positions
for each row execute function public.sync_erp_record_reference('position','code','title','is_active','/admin/hr/positions','POS');
update public.hr_positions set code=code;
insert into public.erp_reference_counters(module_key,last_value)
select module_key,coalesce(max(substring(reference_number from '([0-9]{6})$')::bigint),0)
from public.erp_record_references group by module_key
on conflict(module_key) do update set last_value=greatest(public.erp_reference_counters.last_value,excluded.last_value);
