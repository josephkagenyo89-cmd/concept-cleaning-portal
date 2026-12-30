-- Complete Inventory & Stores: controlled issues, returns, adjustments and stocktakes.
alter table public.inventory_movements drop constraint if exists inventory_movements_movement_type_check;
alter table public.inventory_movements add constraint inventory_movements_movement_type_check
  check (movement_type in ('receipt','issue','return','adjustment_in','adjustment_out'));

create or replace view public.inventory_stock_balances
with (security_invoker = true) as
select i.id as item_id, i.sku, i.name, i.category, i.unit, i.reorder_level,
       l.id as location_id, l.name as location_name,
       coalesce(sum(case
         when m.movement_type in ('receipt','return','adjustment_in') then m.quantity
         when m.movement_type in ('issue','adjustment_out') then -m.quantity
         else 0 end), 0)::numeric(14,3) as quantity_on_hand
from public.inventory_items i
cross join public.inventory_locations l
left join public.inventory_movements m on m.item_id=i.id and m.location_id=l.id
where i.is_active and l.is_active
group by i.id,i.sku,i.name,i.category,i.unit,i.reorder_level,l.id,l.name;

create table if not exists public.inventory_stocktakes (
 id uuid primary key default gen_random_uuid(),
 stocktake_number text not null unique default ('STK-'||to_char(current_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
 location_id uuid not null references public.inventory_locations(id) on delete restrict,
 status text not null default 'draft' check(status in ('draft','posted','cancelled')),
 notes text,
 created_by uuid references auth.users(id) on delete set null,
 posted_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 posted_at timestamptz
);
create table if not exists public.inventory_stocktake_lines (
 id uuid primary key default gen_random_uuid(),
 stocktake_id uuid not null references public.inventory_stocktakes(id) on delete restrict,
 item_id uuid not null references public.inventory_items(id) on delete restrict,
 expected_quantity numeric(14,3) not null,
 counted_quantity numeric(14,3) not null check(counted_quantity >= 0),
 unique(stocktake_id,item_id)
);
alter table public.inventory_stocktakes enable row level security;
alter table public.inventory_stocktake_lines enable row level security;
drop policy if exists "ERP admins read stocktakes" on public.inventory_stocktakes;
create policy "ERP admins read stocktakes" on public.inventory_stocktakes for select to authenticated using(public.is_admin_or_super(auth.uid()));
drop policy if exists "ERP admins create stocktakes" on public.inventory_stocktakes;
create policy "ERP admins create stocktakes" on public.inventory_stocktakes for insert to authenticated with check(public.is_admin_or_super(auth.uid()) and status='draft');
drop policy if exists "ERP admins update draft stocktakes" on public.inventory_stocktakes;
create policy "ERP admins update draft stocktakes" on public.inventory_stocktakes for update to authenticated using(public.is_admin_or_super(auth.uid()) and status='draft') with check(public.is_admin_or_super(auth.uid()) and status='draft');
drop policy if exists "ERP admins manage draft stocktake lines" on public.inventory_stocktake_lines;
create policy "ERP admins manage draft stocktake lines" on public.inventory_stocktake_lines for all to authenticated
using(public.is_admin_or_super(auth.uid()) and exists(select 1 from public.inventory_stocktakes s where s.id=stocktake_id and s.status='draft'))
with check(public.is_admin_or_super(auth.uid()) and exists(select 1 from public.inventory_stocktakes s where s.id=stocktake_id and s.status='draft'));

drop policy if exists "ERP admins record inventory movements" on public.inventory_movements;
create policy "ERP admins record inventory movements" on public.inventory_movements for insert to authenticated
with check(public.is_admin_or_super(auth.uid()) and movement_type not in ('receipt','issue','return','adjustment_in','adjustment_out'));

create or replace function public.record_inventory_movement(
 p_item_id uuid,p_location_id uuid,p_movement_type text,p_quantity numeric,
 p_employee_id uuid default null,p_booking_id uuid default null,
 p_reference text default null,p_notes text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_on_hand numeric;
begin
 if not public.is_admin_or_super(auth.uid()) then raise exception 'Not authorised'; end if;
 if p_movement_type not in ('issue','return','adjustment_in','adjustment_out') then raise exception 'Invalid stock movement type'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero'; end if;
 if p_movement_type='issue' and p_employee_id is null and p_booking_id is null then raise exception 'An issue must be assigned to a staff member or booking/job'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_item_id::text||':'||p_location_id::text,0));
 select quantity_on_hand into v_on_hand from public.inventory_stock_balances where item_id=p_item_id and location_id=p_location_id;
 if v_on_hand is null then raise exception 'Item or store is unavailable'; end if;
 if p_movement_type in ('issue','adjustment_out') and p_quantity>v_on_hand then raise exception 'Insufficient stock. Available: %',v_on_hand; end if;
 insert into public.inventory_movements(item_id,location_id,movement_type,quantity,employee_id,booking_id,reference,notes,created_by)
 values(p_item_id,p_location_id,p_movement_type,p_quantity,p_employee_id,p_booking_id,nullif(trim(p_reference),''),nullif(trim(p_notes),''),auth.uid())
 returning id into v_id;
 return v_id;
end; $$;

create or replace function public.post_inventory_stocktake(p_stocktake_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_st public.inventory_stocktakes%rowtype; v_line public.inventory_stocktake_lines%rowtype; v_current numeric; v_diff numeric; v_n integer:=0;
begin
 if not public.is_admin_or_super(auth.uid()) then raise exception 'Not authorised'; end if;
 select * into v_st from public.inventory_stocktakes where id=p_stocktake_id for update;
 if not found or v_st.status<>'draft' then raise exception 'Only draft stocktakes can be posted'; end if;
 for v_line in select * from public.inventory_stocktake_lines where stocktake_id=p_stocktake_id for update loop
  perform pg_advisory_xact_lock(hashtextextended(v_line.item_id::text||':'||v_st.location_id::text,0));
  select quantity_on_hand into v_current from public.inventory_stock_balances where item_id=v_line.item_id and location_id=v_st.location_id;
  v_diff:=v_line.counted_quantity-coalesce(v_current,0);
  if v_diff>0 then
   insert into public.inventory_movements(item_id,location_id,movement_type,quantity,reference,notes,created_by)
   values(v_line.item_id,v_st.location_id,'adjustment_in',v_diff,v_st.stocktake_number,'Stocktake variance: '||coalesce(v_st.notes,''),auth.uid());
  elsif v_diff<0 then
   insert into public.inventory_movements(item_id,location_id,movement_type,quantity,reference,notes,created_by)
   values(v_line.item_id,v_st.location_id,'adjustment_out',abs(v_diff),v_st.stocktake_number,'Stocktake variance: '||coalesce(v_st.notes,''),auth.uid());
  end if;
  v_n:=v_n+1;
 end loop;
 if v_n=0 then raise exception 'Add at least one stocktake line'; end if;
 update public.inventory_stocktakes set status='posted',posted_by=auth.uid(),posted_at=now() where id=p_stocktake_id;
 return jsonb_build_object('status','posted','items_counted',v_n);
end; $$;

revoke all on function public.record_inventory_movement(uuid,uuid,text,numeric,uuid,uuid,text,text) from public;
revoke all on function public.post_inventory_stocktake(uuid) from public;
grant execute on function public.record_inventory_movement(uuid,uuid,text,numeric,uuid,uuid,text,text) to authenticated;
grant execute on function public.post_inventory_stocktake(uuid) to authenticated;
grant select,insert,update,delete on public.inventory_stocktakes,public.inventory_stocktake_lines to authenticated;
