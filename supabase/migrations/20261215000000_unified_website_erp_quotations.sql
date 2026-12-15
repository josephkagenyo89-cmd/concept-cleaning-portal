-- Central website + ERP quotation creation.
-- Website guests are represented as Website quotations, with nullable auth attribution.
alter table public.quotations alter column created_by drop not null;
alter table public.quotations add column if not exists client_location text;
alter table public.documents alter column created_by drop not null;

create table if not exists public.website_quotation_rate_limits (
  phone_key text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);
alter table public.website_quotation_rate_limits enable row level security;
revoke all on public.website_quotation_rate_limits from anon, authenticated;

create or replace function public.create_website_quotation(
  p_client_name text,
  p_client_phone text,
  p_client_location text,
  p_service_name text,
  p_price numeric,
  p_subtotal numeric,
  p_discount_amount numeric,
  p_line_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_number text;
  v_id uuid;
  v_created_at timestamptz;
  v_uid uuid := auth.uid();
  v_count integer;
  v_started timestamptz;
  v_service text;
begin
  if length(trim(coalesce(p_client_name,''))) < 2 or length(trim(p_client_name)) > 120 then
    raise exception 'Please provide a valid customer name.';
  end if;
  v_phone := regexp_replace(coalesce(p_client_phone,''), '[^0-9+]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 16 then
    raise exception 'Please provide a valid phone number.';
  end if;
  if length(trim(coalesce(p_client_location,''))) < 2 or length(trim(p_client_location)) > 180 then
    raise exception 'Please provide a valid service location.';
  end if;
  if length(trim(coalesce(p_service_name,''))) < 2 or length(trim(p_service_name)) > 180 then
    raise exception 'The selected service or package is invalid.';
  end if;
  if p_price is null or p_price < 0 or p_price > 5000000
     or p_subtotal is null or p_subtotal < 0 or p_subtotal > 5000000
     or p_discount_amount is null or p_discount_amount < 0 or p_discount_amount > 5000000 then
    raise exception 'The quotation amount is invalid.';
  end if;
  if jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) < 1 or jsonb_array_length(p_line_items) > 60 then
    raise exception 'The quotation must contain between 1 and 60 line items.';
  end if;
  if octet_length(p_line_items::text) > 30000 then
    raise exception 'The quotation details are too large.';
  end if;

  perform pg_advisory_xact_lock(hashtext('website-quotation:' || v_phone));
  select request_count, window_started_at into v_count, v_started
  from public.website_quotation_rate_limits where phone_key = v_phone for update;

  if not found then
    insert into public.website_quotation_rate_limits(phone_key, window_started_at, request_count)
    values (v_phone, now(), 1);
  elsif v_started < now() - interval '1 hour' then
    update public.website_quotation_rate_limits
      set window_started_at = now(), request_count = 1 where phone_key = v_phone;
  elsif v_count >= 8 then
    raise exception 'Too many quotation requests for this phone number. Please try again later.';
  else
    update public.website_quotation_rate_limits
      set request_count = request_count + 1 where phone_key = v_phone;
  end if;

  v_number := public.next_quotation_number();
  v_service := trim(p_service_name);

  insert into public.quotations (
    quotation_number, client_name, client_phone, client_location, service_name,
    price, subtotal, discount_amount, created_by, created_by_name, created_by_role,
    salesperson_id, salesperson_name, salesperson_role, line_items, customer_response_status
  ) values (
    v_number, trim(p_client_name), v_phone, trim(p_client_location), v_service,
    p_price, p_subtotal, p_discount_amount, v_uid, 'Website quotation', 'website',
    null, null, null, p_line_items, 'draft'
  ) returning id, created_at into v_id, v_created_at;

  insert into public.documents (
    document_type, document_number, client_name, client_phone, client_location,
    service_name, amount, subtotal, discount_amount, line_items, created_by,
    created_by_name, created_by_role, quotation_id, status
  ) values (
    'quotation', v_number, trim(p_client_name), v_phone, trim(p_client_location),
    v_service, p_price, p_subtotal, p_discount_amount, p_line_items, v_uid,
    'Website quotation', 'website', v_id, 'issued'
  );

  return jsonb_build_object(
    'id', v_id,
    'quotation_number', v_number,
    'created_at', v_created_at,
    'client_name', trim(p_client_name),
    'client_phone', v_phone,
    'client_location', trim(p_client_location),
    'service_name', v_service,
    'price', p_price,
    'subtotal', p_subtotal,
    'discount_amount', p_discount_amount,
    'line_items', p_line_items
  );
end;
$$;

revoke all on function public.create_website_quotation(text,text,text,text,numeric,numeric,numeric,jsonb) from public;
grant execute on function public.create_website_quotation(text,text,text,text,numeric,numeric,numeric,jsonb) to anon, authenticated;
