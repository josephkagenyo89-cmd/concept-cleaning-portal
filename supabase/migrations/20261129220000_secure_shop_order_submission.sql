-- Secure, idempotent shop order submission using ERP shop tables.
alter table public.shop_orders add column if not exists submission_key_hash text;
create unique index if not exists idx_shop_orders_submission_key on public.shop_orders(submission_key_hash) where submission_key_hash is not null;

create or replace function public.submit_shop_order(p_payload jsonb,p_user_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_key text:=p_payload->>'idempotency_key'; v_hash text; v_existing public.shop_orders%rowtype; v_order public.shop_orders%rowtype;
  v_product public.shop_products%rowtype; v_zone public.delivery_zones%rowtype; v_item jsonb; v_product_id uuid; v_qty integer;
  v_subtotal numeric(12,2):=0; v_fee numeric(12,2):=0; v_zone_id uuid; v_name text:=trim(coalesce(p_payload->>'customer_name',''));
  v_phone text:=trim(coalesce(p_payload->>'customer_phone','')); v_address text:=trim(coalesce(p_payload->>'delivery_address',''));
  v_email text:=nullif(trim(coalesce(p_payload->>'customer_email','')),''); v_notes text:=nullif(trim(coalesce(p_payload->>'delivery_instructions','')),''); v_client uuid;
begin
  if v_key is null or v_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'Invalid order submission key'; end if;
  if length(v_name) not between 2 and 160 or length(v_phone) not between 7 and 40 or length(v_address) not between 2 and 500 then raise exception 'Customer name, phone and delivery address are required'; end if;
  if jsonb_typeof(p_payload->'items')<>'array' or jsonb_array_length(p_payload->'items') not between 1 and 40 then raise exception 'Select between 1 and 40 products'; end if;
  v_hash:=md5(v_key);
  select * into v_existing from public.shop_orders where submission_key_hash=v_hash;
  if found then return jsonb_build_object('order_number',v_existing.order_number,'product_total',v_existing.subtotal,'delivery_fee',v_existing.delivery_fee,'grand_total',v_existing.total_amount,'duplicate',true); end if;

  for v_item in select value from jsonb_array_elements(p_payload->'items') loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then raise exception 'Invalid product or quantity'; end if;
    v_product_id:=(v_item->>'product_id')::uuid; v_qty:=(v_item->>'quantity')::integer;
    select * into v_product from public.shop_products where id=v_product_id and is_active for update;
    if not found then raise exception 'A selected product is unavailable'; end if;
    if v_product.track_inventory and v_product.stock_quantity<v_qty then raise exception 'Insufficient stock for %',v_product.name; end if;
    v_subtotal:=v_subtotal+(v_product.price*v_qty);
  end loop;

  select z.* into v_zone from public.delivery_zones z where z.is_active and exists(
    select 1 from unnest(z.locations) area where length(trim(area))>0 and position(lower(trim(area)) in lower(v_address))>0
  ) order by (select max(length(trim(area))) from unnest(z.locations) area where length(trim(area))>0 and position(lower(trim(area)) in lower(v_address))>0) desc nulls last,z.sort_order limit 1;
  if not found then raise exception 'Delivery is not yet configured for this area. Please contact our team to confirm delivery.'; end if;
  v_zone_id:=v_zone.id;
  if v_subtotal<v_zone.minimum_order_amount then
    raise exception 'The minimum order for this delivery area is KES %',v_zone.minimum_order_amount;
  end if;
  v_fee:=v_zone.delivery_fee;

  if p_user_id is not null then select id into v_client from public.clients where user_id=p_user_id limit 1; end if;
  insert into public.shop_orders(submission_key_hash,user_id,client_id,delivery_zone_id,customer_name,customer_email,customer_phone,delivery_address,delivery_instructions,subtotal,delivery_fee,total_amount,order_status,payment_status)
  values(v_hash,p_user_id,v_client,v_zone_id,v_name,v_email,v_phone,v_address,v_notes,v_subtotal,v_fee,v_subtotal+v_fee,'pending','pending')
  on conflict (submission_key_hash) where submission_key_hash is not null do nothing
  returning * into v_order;
  if not found then
    select * into v_existing from public.shop_orders where submission_key_hash=v_hash;
    return jsonb_build_object('order_number',v_existing.order_number,'product_total',v_existing.subtotal,
      'delivery_fee',v_existing.delivery_fee,'grand_total',v_existing.total_amount,'duplicate',true);
  end if;

  for v_item in select value from jsonb_array_elements(p_payload->'items') loop
    v_product_id:=(v_item->>'product_id')::uuid; v_qty:=(v_item->>'quantity')::integer;
    select * into v_product from public.shop_products where id=v_product_id and is_active for update;
    if v_product.track_inventory then update public.shop_products set stock_quantity=stock_quantity-v_qty,updated_at=now() where id=v_product_id and stock_quantity>=v_qty; if not found then raise exception 'Stock changed while submitting order'; end if; end if;
    insert into public.shop_order_items(order_id,product_id,product_name,product_sku,unit_price,quantity,line_total) values(v_order.id,v_product.id,v_product.name,v_product.sku,v_product.price,v_qty,v_product.price*v_qty);
  end loop;
  return jsonb_build_object('order_number',v_order.order_number,'product_total',v_order.subtotal,'delivery_fee',v_order.delivery_fee,'grand_total',v_order.total_amount,'duplicate',false);
end; $$;
revoke all on function public.submit_shop_order(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.submit_shop_order(jsonb,uuid) to service_role;
