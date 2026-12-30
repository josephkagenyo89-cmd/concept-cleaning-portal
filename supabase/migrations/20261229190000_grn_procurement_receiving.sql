-- GRN-based receiving: additive schema; does not alter historical stock or purchase records.
create sequence if not exists public.grn_number_seq;

alter table public.lpos
  add column if not exists receipt_status text not null default 'not_received'
  check (receipt_status in ('not_received','partially_received','fully_received'));

alter table public.inventory_movements
  add column if not exists grn_line_id uuid;

create table if not exists public.goods_received_notes (
  id uuid primary key default gen_random_uuid(),
  grn_number text not null unique default ('GRN-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(nextval('public.grn_number_seq')::text, 5, '0')),
  lpo_id uuid not null references public.lpos(id) on delete restrict,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  location_id uuid not null references public.inventory_locations(id) on delete restrict,
  delivery_note_number text,
  received_date date not null default current_date,
  notes text,
  status text not null default 'draft' check (status in ('draft','posted','reversed')),
  received_by uuid references auth.users(id) on delete set null,
  posted_by uuid references auth.users(id) on delete set null,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint grn_posted_audit check ((status <> 'posted') or (posted_at is not null))
);

create table if not exists public.goods_received_note_lines (
  id uuid primary key default gen_random_uuid(),
  grn_id uuid not null references public.goods_received_notes(id) on delete restrict,
  lpo_item_index integer not null check (lpo_item_index >= 0),
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  description text not null,
  unit text not null,
  ordered_quantity numeric(14,3) not null check (ordered_quantity > 0),
  delivered_quantity numeric(14,3) not null check (delivered_quantity >= 0),
  accepted_quantity numeric(14,3) not null check (accepted_quantity >= 0),
  rejected_quantity numeric(14,3) not null check (rejected_quantity >= 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  rejection_reason text,
  constraint grn_line_quantities_valid check (accepted_quantity + rejected_quantity <= delivered_quantity),
  constraint grn_line_unique_lpo_item unique (grn_id, lpo_item_index)
);

alter table public.inventory_movements
  drop constraint if exists inventory_movement_grn_line_fk;
alter table public.inventory_movements
  add constraint inventory_movement_grn_line_fk
  foreign key (grn_line_id) references public.goods_received_note_lines(id) on delete restrict;

create index if not exists grn_lpo_idx on public.goods_received_notes(lpo_id, created_at desc);
create index if not exists grn_lines_grn_idx on public.goods_received_note_lines(grn_id);
create index if not exists inventory_movements_grn_line_idx on public.inventory_movements(grn_line_id) where grn_line_id is not null;

alter table public.goods_received_notes enable row level security;
alter table public.goods_received_note_lines enable row level security;

drop policy if exists "ERP admins manage GRNs" on public.goods_received_notes;
drop policy if exists "ERP admins read GRNs" on public.goods_received_notes;
drop policy if exists "ERP admins create GRNs" on public.goods_received_notes;
drop policy if exists "ERP admins update draft GRNs" on public.goods_received_notes;
create policy "ERP admins read GRNs" on public.goods_received_notes
for select to authenticated using (public.is_admin_or_super(auth.uid()));
create policy "ERP admins create GRNs" on public.goods_received_notes
for insert to authenticated with check (public.is_admin_or_super(auth.uid()) and status = 'draft');
create policy "ERP admins update draft GRNs" on public.goods_received_notes
for update to authenticated using (public.is_admin_or_super(auth.uid()) and status = 'draft')
with check (public.is_admin_or_super(auth.uid()) and status = 'draft');

drop policy if exists "ERP admins manage GRN lines" on public.goods_received_note_lines;
create policy "ERP admins manage GRN lines" on public.goods_received_note_lines
for all to authenticated using (
  public.is_admin_or_super(auth.uid()) and exists (
    select 1 from public.goods_received_notes g where g.id = grn_id and g.status = 'draft'
  )
)
with check (
  public.is_admin_or_super(auth.uid()) and exists (
    select 1 from public.goods_received_notes g where g.id = grn_id and g.status = 'draft'
  )
);

-- A direct client-side receipt is forbidden. All receipts must be created by post_goods_received_note().
drop trigger if exists inventory_receipt_lpo_link on public.inventory_movements;
drop function if exists public.inventory_link_receipt_to_lpo();
drop policy if exists "ERP admins record inventory movements" on public.inventory_movements;
create policy "ERP admins record inventory movements" on public.inventory_movements
for insert to authenticated with check (
  public.is_admin_or_super(auth.uid()) and movement_type <> 'receipt'
);

create or replace function public.post_goods_received_note(p_grn_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grn public.goods_received_notes%rowtype;
  v_lpo public.lpos%rowtype;
  v_line public.goods_received_note_lines%rowtype;
  v_lpo_item jsonb;
  v_ordered numeric(14,3);
  v_received numeric(14,3);
  v_all_complete boolean := true;
  v_any_received boolean := false;
  v_line_count integer := 0;
  v_lpo_index bigint;
begin
  if not public.is_admin_or_super(auth.uid()) then
    raise exception 'Not authorised to post goods received notes';
  end if;

  select * into v_grn from public.goods_received_notes where id = p_grn_id for update;
  if not found then raise exception 'GRN not found'; end if;
  if v_grn.status <> 'draft' then raise exception 'Only draft GRNs can be posted'; end if;

  select * into v_lpo from public.lpos where id = v_grn.lpo_id for update;
  if not found or v_lpo.approval_status <> 'approved' then
    raise exception 'GRN must reference an approved LPO';
  end if;
  if v_lpo.supplier_id <> v_grn.supplier_id then
    raise exception 'GRN supplier does not match the LPO supplier';
  end if;

  for v_line in select * from public.goods_received_note_lines where grn_id = p_grn_id for update loop
    v_line_count := v_line_count + 1;
    v_lpo_item := v_lpo.items -> v_line.lpo_item_index;
    if v_lpo_item is null then raise exception 'GRN line does not match an item on the LPO'; end if;
    v_ordered := coalesce((v_lpo_item ->> 'qty')::numeric, 0);
    if v_ordered <= 0 then raise exception 'Invalid ordered quantity on LPO line'; end if;
    if abs(v_line.ordered_quantity - v_ordered) > 0.001 then
      raise exception 'Ordered quantity changed; refresh the GRN from the LPO';
    end if;
    select coalesce(sum(gl.accepted_quantity),0) into v_received
    from public.goods_received_note_lines gl
    join public.goods_received_notes gh on gh.id = gl.grn_id
    where gh.lpo_id = v_grn.lpo_id and gh.status = 'posted'
      and gl.lpo_item_index = v_line.lpo_item_index;
    if v_received + v_line.accepted_quantity > v_ordered + 0.001 then
      raise exception 'Accepted quantity exceeds the outstanding LPO quantity for %', v_line.description;
    end if;
    if v_line.delivered_quantity > 0 then v_any_received := true; end if;
    if v_received + v_line.accepted_quantity < v_ordered - 0.001 then v_all_complete := false; end if;
    if v_line.accepted_quantity > 0 then
      insert into public.inventory_movements(
        item_id, location_id, movement_type, quantity, unit_cost, supplier_id,
        lpo_id, grn_line_id, reference, notes, created_by
      ) values (
        v_line.inventory_item_id, v_grn.location_id, 'receipt', v_line.accepted_quantity,
        v_line.unit_cost, v_grn.supplier_id, v_grn.lpo_id, v_line.id,
        v_grn.grn_number, v_line.rejection_reason, auth.uid()
      );
    end if;
  end loop;

  if v_line_count = 0 then raise exception 'Add at least one GRN line before posting'; end if;
  update public.goods_received_notes
  set status = 'posted', posted_by = auth.uid(), posted_at = now()
  where id = p_grn_id;

  -- Recalculate completion across every LPO item, including lines not present on this GRN.
  v_all_complete := true;
  for v_lpo_item, v_lpo_index in
    select value, ordinality - 1 from jsonb_array_elements(v_lpo.items) with ordinality
  loop
    v_ordered := coalesce((v_lpo_item ->> 'qty')::numeric,0);
    select coalesce(sum(gl.accepted_quantity),0) into v_received
    from public.goods_received_note_lines gl
    join public.goods_received_notes gh on gh.id = gl.grn_id
    where gh.lpo_id = v_grn.lpo_id and gh.status = 'posted'
      and gl.lpo_item_index = v_lpo_index;
    if v_received < v_ordered - 0.001 then v_all_complete := false; end if;
  end loop;

  update public.lpos
  set receipt_status = case when v_all_complete then 'fully_received'
                            when exists (select 1 from public.goods_received_notes where lpo_id = v_grn.lpo_id and status = 'posted') then 'partially_received'
                            else 'not_received' end,
      received_at = case when v_all_complete then coalesce(received_at, now()) else null end
  where id = v_grn.lpo_id;

  return jsonb_build_object('grn_number', v_grn.grn_number, 'status', 'posted', 'receipt_status',
    case when v_all_complete then 'fully_received' else 'partially_received' end);
end;
$$;

grant select, insert, update, delete on public.goods_received_notes to authenticated;
grant select, insert, update, delete on public.goods_received_note_lines to authenticated;
grant execute on function public.post_goods_received_note(uuid) to authenticated;
