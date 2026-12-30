create or replace function public.approve_purchase_requisition(
  p_id uuid, p_approve boolean, p_reason text default null
)
returns public.purchase_requisitions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v public.purchase_requisitions%rowtype;
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then raise exception 'Not authorised'; end if;
  select * into v from public.purchase_requisitions where id = p_id for update;
  if not found or v.status not in ('pending','draft') then raise exception 'Only draft or pending requisitions can be decided'; end if;
  if v.requested_by = auth.uid() and p_approve then raise exception 'Self-approval is not permitted'; end if;
  update public.purchase_requisitions
  set status = case when p_approve then 'approved' else 'rejected' end,
      approved_by = case when p_approve then auth.uid() else null end,
      approved_at = case when p_approve then now() else null end,
      rejection_reason = case when p_approve then null else nullif(trim(p_reason),'') end,
      updated_at = now()
  where id = p_id returning * into v;
  return v;
end;
$$;
revoke execute on function public.approve_purchase_requisition(uuid,boolean,text) from public, anon;
grant execute on function public.approve_purchase_requisition(uuid,boolean,text) to authenticated;