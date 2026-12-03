-- Capture commercial enquiries in both the dedicated pipeline table and existing CRM.
create or replace function public.submit_commercial_enquiry(p_payload jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_engagement text; v_name text; v_company text; v_phone text; v_email text; v_location text;
  v_services text[]; v_service_interest text; v_notes text; v_lead_id uuid; v_enquiry_id uuid;
  v_contract text; v_frequency text;
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid enquiry payload'; end if;
  if nullif(btrim(coalesce(p_payload->>'company_website','')),'') is not null then return gen_random_uuid(); end if;
  v_engagement:=p_payload->>'engagement_type';
  if v_engagement not in ('one_time','recurring_contract','concierge_management') then raise exception 'Select a valid commercial engagement option'; end if;
  v_name:=nullif(btrim(coalesce(p_payload->>'contact_name','')),'');
  v_company:=nullif(btrim(coalesce(p_payload->>'company_name','')),'');
  v_phone:=nullif(btrim(coalesce(p_payload->>'phone','')),'');
  v_email:=nullif(btrim(coalesce(p_payload->>'email','')),'');
  v_location:=nullif(btrim(coalesce(p_payload->>'location','')),'');
  if v_name is null or v_company is null or v_phone is null or v_location is null then raise exception 'Name, business, phone and location are required'; end if;
  if length(v_name)>120 or length(v_company)>160 or length(v_phone)>40 or length(coalesce(v_email,''))>254 or length(v_location)>500 then raise exception 'One or more enquiry fields are too long'; end if;
  if v_email is not null and v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Enter a valid email address'; end if;
  if jsonb_typeof(p_payload->'services')<>'array' then raise exception 'Select at least one service requirement'; end if;
  select array_agg(service_name) into v_services from (
    select distinct btrim(value) service_name from jsonb_array_elements_text(p_payload->'services') item(value)
    where btrim(value)<>'' and length(value)<=120 limit 12
  ) selected;
  if coalesce(array_length(v_services,1),0)=0 then raise exception 'Select at least one service requirement'; end if;
  v_service_interest:='Commercial - '||case v_engagement when 'one_time' then 'One-Time Cleaning' when 'recurring_contract' then 'Recurring Cleaning Contract' else 'Commercial Concierge Management' end;
  v_contract:=case v_engagement when 'one_time' then 'one_time' when 'recurring_contract' then 'contract' else 'contract' end;
  v_frequency:=nullif(p_payload->>'frequency','');
  v_notes:=concat_ws(E'\n','Business: '||v_company,'Engagement: '||v_engagement,
    'Property type: '||coalesce(nullif(p_payload->>'property_type',''),'Not specified'),
    'Approximate size: '||coalesce(nullif(p_payload->>'building_size',''),'Not specified'),
    'Floors: '||coalesce(nullif(p_payload->>'floors',''),'Not specified'),
    'Services: '||array_to_string(v_services,', '),
    'Preferred date: '||coalesce(nullif(p_payload->>'preferred_date',''),'Not specified'),
    'Schedule: '||coalesce(nullif(p_payload->>'schedule',''),'Not specified'),
    'Frequency: '||coalesce(v_frequency,'Not specified'),
    'Contract duration: '||coalesce(nullif(p_payload->>'contract_duration',''),'Not specified'),
    'Current team: '||coalesce(nullif(p_payload->>'current_team',''),'Not specified'),
    'Staff provision: '||coalesce(nullif(p_payload->>'staff_provision',''),'Not specified'),
    'Supervisor: '||coalesce(nullif(p_payload->>'supervisor',''),'Not specified'),
    'Locations count: '||coalesce(nullif(p_payload->>'locations_count',''),'1'),
    'Challenges: '||coalesce(nullif(p_payload->>'challenges',''),'Not specified'),
    'Additional notes: '||coalesce(nullif(p_payload->>'additional_notes',''),'None'));
  if length(v_notes)>8000 then raise exception 'Please shorten the additional details and try again'; end if;
  insert into public.leads(full_name,phone,whatsapp_number,email,location,service_interest,source,status,priority,estimated_value,notes)
  values(v_name,v_phone,v_phone,v_email,v_location,v_service_interest,'website','new','normal',0,v_notes) returning id into v_lead_id;
  insert into public.commercial_enquiries(lead_id,full_name,company_name,email,phone,location,service_interest,property_size,frequency,contract_preference,message)
  values(v_lead_id,v_name,v_company,v_email,v_phone,v_location,v_service_interest,
    nullif(concat_ws(' / ',nullif(p_payload->>'property_type',''),nullif(p_payload->>'building_size',''),nullif(p_payload->>'floors','')),''),
    v_frequency,v_contract,v_notes) returning id into v_enquiry_id;
  return v_enquiry_id;
end; $$;
revoke all on function public.submit_commercial_enquiry(jsonb) from public,anon,authenticated;
grant execute on function public.submit_commercial_enquiry(jsonb) to service_role;
