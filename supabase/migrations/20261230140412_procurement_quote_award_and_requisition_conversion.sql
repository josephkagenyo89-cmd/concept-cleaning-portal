create or replace function public.award_procurement_supplier_quote(p_quote_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_quote public.procurement_supplier_quotes%rowtype;
  v_rfq public.procurement_rfqs%rowtype;
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then
    raise exception 'Not authorised to award supplier quotations';
  end if;
  select * into v_quote from public.procurement_supplier_quotes where id = p_quote_id for update;
  if not found then raise exception 'Supplier quotation not found'; end if;
  select * into v_rfq from public.procurement_rfqs where id = v_quote.rfq_id for update;
  if v_rfq.status not in ('open','closed') then raise exception 'Only open or closed RFQs can be awarded'; end if;
  if v_quote.valid_until is not null and v_quote.valid_until < current_date then raise exception 'This supplier quotation has expired'; end if;
  if v_rfq.requisition_id is not null and not exists (
    select 1 from public.purchase_requisitions r where r.id = v_rfq.requisition_id and r.status = 'approved'
  ) then raise exception 'The linked purchase requisition must be approved before award'; end if;
  update public.procurement_supplier_quotes
  set status = case when id = p_quote_id then 'selected' else 'rejected' end
  where rfq_id = v_quote.rfq_id and status in ('received','shortlisted','selected');
  update public.procurement_rfqs set status = 'awarded' where id = v_rfq.id;
end;
$$;

create or replace function public.convert_purchase_requisition_to_lpo(
  p_requisition_id uuid, p_supplier_id uuid, p_quote_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_req public.purchase_requisitions%rowtype;
  v_quote public.procurement_supplier_quotes%rowtype;
  v_lpo_id uuid;
  v_lpo_number text;
  v_items jsonb;
  v_total numeric(14,2);
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then raise exception 'Not authorised to convert purchase requisitions'; end if;
  select * into v_req from public.purchase_requisitions where id = p_requisition_id for update;
  if not found then raise exception 'Purchase requisition not found'; end if;
  if v_req.status <> 'approved' then raise exception 'Only approved requisitions can be converted to an LPO'; end if;
  if not exists (select 1 from public.suppliers s where s.id = p_supplier_id and s.is_active = true) then raise exception 'Select an active supplier'; end if;

  if p_quote_id is not null then
    select * into v_quote from public.procurement_supplier_quotes where id = p_quote_id for update;
    if not found then raise exception 'Supplier quotation not found'; end if;
    if v_quote.supplier_id <> p_supplier_id then raise exception 'The selected quotation does not belong to this supplier'; end if;
    if v_quote.status <> 'selected' then raise exception 'Only the awarded supplier quotation can be converted'; end if;
    if not exists (select 1 from public.procurement_rfqs f where f.id = v_quote.rfq_id and f.requisition_id = p_requisition_id and f.status = 'awarded') then
      raise exception 'The awarded quotation must belong to an RFQ linked to this requisition';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('description',l.description,'qty',l.quantity,'unit',l.unit,'unit_price',l.unit_price) order by l.id),'[]'::jsonb),
      coalesce(sum(l.line_total),0)
    into v_items,v_total from public.procurement_supplier_quote_lines l where l.supplier_quote_id = p_quote_id;
    if jsonb_array_length(v_items) = 0 then
      v_items := jsonb_build_array(jsonb_build_object('description','As per supplier quotation ' || coalesce(v_quote.quote_reference,''),'qty',1,'unit','lot','unit_price',v_quote.total_amount));
      v_total := v_quote.total_amount;
    elsif abs(v_total - v_quote.total_amount) > 0.01 then
      raise exception 'Supplier quote line total does not match the quotation header total';
    end if;
  else
    select jsonb_agg(jsonb_build_object('description',l.description,'qty',l.quantity,'unit',l.unit,'unit_price',l.estimated_unit_cost) order by l.id),
      coalesce(sum(l.quantity*l.estimated_unit_cost),0)
    into v_items,v_total from public.purchase_requisition_lines l where l.requisition_id = p_requisition_id;
    if coalesce(jsonb_array_length(v_items),0) = 0 then raise exception 'This requisition has no item lines'; end if;
  end if;

  v_lpo_number := 'LPO-' || to_char(current_date,'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  insert into public.lpos(lpo_number,supplier_id,items,total_amount,notes,approval_status,created_by)
  values(v_lpo_number,p_supplier_id,v_items,v_total,'Created from approved requisition ' || v_req.requisition_number,'pending',auth.uid())
  returning id into v_lpo_id;
  update public.purchase_requisitions set status='converted',converted_lpo_id=v_lpo_id,updated_at=now() where id=p_requisition_id;
  return v_lpo_id;
end;
$$;
revoke execute on function public.award_procurement_supplier_quote(uuid) from public, anon;
revoke execute on function public.convert_purchase_requisition_to_lpo(uuid,uuid,uuid) from public, anon;
grant execute on function public.award_procurement_supplier_quote(uuid) to authenticated;
grant execute on function public.convert_purchase_requisition_to_lpo(uuid,uuid,uuid) to authenticated;
