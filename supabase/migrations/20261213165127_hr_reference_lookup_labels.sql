-- Add explicit module labels for HR contract and leave references.
create or replace function public.lookup_erp_record_by_reference(_reference_number text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
      when 'hr_employee_contract' then 'HR Employment Contracts'
      when 'hr_leave_request' then 'HR Leave Requests'
      else initcap(replace(r.module_key,'_',' ')) end,
    'record_id',r.record_id,'record_title',r.record_title,'status',r.record_status,
    'route_path',r.route_path,'created_at',r.created_at,'updated_at',r.updated_at
  ) order by r.module_key,r.record_title), '[]'::jsonb)
  into v_result
  from public.erp_record_references r where upper(r.reference_number)=v_ref;
  v_count := jsonb_array_length(v_result);
  insert into public.erp_reference_lookup_audit(actor_user_id,reference_number,module_key,record_id,outcome)
  values(v_user,v_ref,
    case when v_count=1 then v_result->0->>'module_key' when v_count>1 then 'multiple' else null end,
    case when v_count=1 then (v_result->0->>'record_id')::uuid else null end,
    case when v_count=0 then 'not_found' when v_count=1 then 'found' else 'ambiguous' end);
  return v_result;
end;
$function$;
