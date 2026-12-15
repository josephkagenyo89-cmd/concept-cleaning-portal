-- One quotation creation engine for website, agent and ERP workflows.
create or replace function public.create_central_quotation(
  p_client_name text,
  p_client_phone text,
  p_service_name text,
  p_price numeric,
  p_line_items jsonb,
  p_client_location text default null,
  p_service_date date default null,
  p_subtotal numeric default null,
  p_discount_amount numeric default 0,
  p_discount_reason text default null,
  p_discount_type text default null,
  p_discount_value numeric default null,
  p_client_id uuid default null,
  p_lead_id uuid default null,
  p_local_id text default null,
  p_booking_id uuid default null,
  p_created_by_name text default null,
  p_created_by_role text default null,
  p_salesperson_id uuid default null,
  p_salesperson_name text default null,
  p_salesperson_role text default null,
  p_customer_response_status text default 'draft',
  p_customer_sent_at timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_number text;
  v_id uuid;
  v_created_at timestamptz;
  v_uid uuid := auth.uid();
  v_role text := 'website';
  v_creator_name text := 'Website quotation';
  v_salesperson_id uuid;
  v_salesperson_name text;
  v_salesperson_role text;
  v_count integer;
  v_started timestamptz;
  v_service text;
begin
  if length(trim(coalesce(p_client_name,''))) < 2 or length(trim(p_client_name)) > 120 then raise exception 'Please provide a valid customer name.'; end if;
  v_phone := regexp_replace(coalesce(p_client_phone,''), '[^0-9+]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 16 then raise exception 'Please provide a valid phone number.'; end if;
  if length(trim(coalesce(p_service_name,''))) < 2 or length(trim(p_service_name)) > 180 then raise exception 'The selected service or package is invalid.'; end if;
  if p_price is null or p_price < 0 or p_price > 5000000 or coalesce(p_subtotal,p_price) < 0 or coalesce(p_subtotal,p_price) > 5000000 or coalesce(p_discount_amount,0) < 0 or coalesce(p_discount_amount,0) > 5000000 then raise exception 'The quotation amount is invalid.'; end if;
  if jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) < 1 or jsonb_array_length(p_line_items) > 60 or octet_length(p_line_items::text) > 30000 then raise exception 'The quotation line items are invalid or too large.'; end if;
  if p_customer_response_status not in ('draft','awaiting_response','accepted','declined') then raise exception 'Invalid customer response status.'; end if;

  if v_uid is null then
    if p_client_id is not null or p_lead_id is not null or p_local_id is not null or p_booking_id is not null or p_salesperson_id is not null then raise exception 'Guest quotations cannot be linked to internal records.'; end if;
    if length(trim(coalesce(p_client_location,''))) < 2 or length(trim(p_client_location)) > 180 then raise exception 'Please provide a valid service location.'; end if;
    perform pg_advisory_xact_lock(hashtext('website-quotation:' || v_phone));
    select request_count, window_started_at into v_count, v_started from public.website_quotation_rate_limits where phone_key = v_phone for update;
    if not found then
      insert into public.website_quotation_rate_limits(phone_key, window_started_at, request_count) values (v_phone, now(), 1);
    elsif v_started < now() - interval '1 hour' then
      update public.website_quotation_rate_limits set window_started_at = now(), request_count = 1 where phone_key = v_phone;
    elsif v_count >= 8 then
      raise exception 'Too many quotation requests for this phone number. Please try again later.';
    else
      update public.website_quotation_rate_limits set request_count = request_count + 1 where phone_key = v_phone;
    end if;
  else
    select role::text into v_role from public.user_roles where user_id = v_uid limit 1;
    v_role := coalesce(v_role, 'customer');
    if v_role = 'customer' then
      if p_salesperson_id is not null or p_lead_id is not null or p_local_id is not null or p_booking_id is not null then raise exception 'Customer accounts cannot create staff quotations.'; end if;
      if p_client_id is not null and not public.owns_client(p_client_id, v_uid) then raise exception 'You can only quote your own client profile.'; end if;
      v_creator_name := 'Website customer';
    else
      v_creator_name := coalesce(nullif(trim(p_created_by_name),''), 'ERP staff');
      if p_salesperson_id is not null and p_salesperson_id <> v_uid and not public.is_admin_or_super(v_uid) then raise exception 'Only administrators can assign another salesperson.'; end if;
    end if;
    if v_role not in ('agent','admin','super_admin','customer') then raise exception 'Your account is not permitted to create quotations.'; end if;
  end if;

  if v_uid is not null and v_role <> 'customer' then
    v_salesperson_id := coalesce(p_salesperson_id, v_uid);
    v_salesperson_name := coalesce(nullif(trim(p_salesperson_name),''), v_creator_name);
    v_salesperson_role := coalesce(p_salesperson_role, v_role);
  else
    v_salesperson_id := null;
    v_salesperson_name := null;
    v_salesperson_role := null;
  end if;

  v_number := public.next_quotation_number();
  v_service := trim(p_service_name);
  insert into public.quotations (
    quotation_number, client_id, lead_id, local_id, client_name, client_phone, client_location,
    service_name, service_date, price, subtotal, discount_amount, discount_reason, discount_type,
    discount_value, created_by, created_by_name, created_by_role, salesperson_id, salesperson_name,
    salesperson_role, line_items, customer_response_status, customer_sent_at
  ) values (
    v_number, p_client_id, p_lead_id, p_local_id, trim(p_client_name), v_phone, p_client_location,
    v_service, p_service_date, p_price, coalesce(p_subtotal,p_price), coalesce(p_discount_amount,0),
    p_discount_reason, p_discount_type, p_discount_value, v_uid, v_creator_name, v_role,
    v_salesperson_id, v_salesperson_name, v_salesperson_role, p_line_items,
    p_customer_response_status, p_customer_sent_at
  ) returning id, created_at into v_id, v_created_at;

  insert into public.documents (
    document_type, document_number, client_name, client_phone, client_location, service_name,
    amount, line_items, created_by, created_by_name, created_by_role, booking_id,
    quotation_id, client_id, status
  ) values (
    'quotation', v_number, trim(p_client_name), v_phone, p_client_location, v_service,
    p_price, p_line_items, v_uid, v_creator_name, v_role, p_booking_id,
    v_id, p_client_id, case when v_uid is null then 'issued' else 'draft' end
  );

  return jsonb_build_object('id',v_id,'quotation_number',v_number,'created_at',v_created_at,
    'client_name',trim(p_client_name),'client_phone',v_phone,'client_location',p_client_location,
    'service_name',v_service,'price',p_price,'subtotal',coalesce(p_subtotal,p_price),
    'discount_amount',coalesce(p_discount_amount,0),'line_items',p_line_items);
end;
$$;

revoke all on function public.create_central_quotation(text,text,text,numeric,jsonb,text,date,numeric,numeric,text,text,numeric,uuid,uuid,text,uuid,text,text,uuid,text,text,text,timestamptz) from public;
grant execute on function public.create_central_quotation(text,text,text,numeric,jsonb,text,date,numeric,numeric,text,text,numeric,uuid,uuid,text,uuid,text,text,uuid,text,text,text,timestamptz) to anon, authenticated;

create or replace function public.create_website_quotation(
  p_client_name text, p_client_phone text, p_client_location text, p_service_name text,
  p_price numeric, p_subtotal numeric, p_discount_amount numeric, p_line_items jsonb
) returns jsonb language sql security definer set search_path = public, pg_temp
as $$
  select public.create_central_quotation(
    p_client_name, p_client_phone, p_service_name, p_price, p_line_items,
    p_client_location, null, p_subtotal, p_discount_amount
  );
$$;
revoke all on function public.create_website_quotation(text,text,text,text,numeric,numeric,numeric,jsonb) from public;
grant execute on function public.create_website_quotation(text,text,text,text,numeric,numeric,numeric,jsonb) to anon, authenticated;
