-- Staff-controlled customer identity linking. Never infer identity from phone matches.
create unique index if not exists idx_clients_one_user_per_client_account
  on public.clients(user_id) where user_id is not null;

create or replace function public.approve_customer_account_link(p_request_id uuid,p_client_id uuid)
returns void
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_request public.customer_account_link_requests%rowtype;
  v_client public.clients%rowtype;
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then
    raise exception 'Only an authorised administrator can approve account links';
  end if;

  select * into v_request
  from public.customer_account_link_requests
  where id=p_request_id and status='pending'
  for update;
  if not found then raise exception 'This account-link request is no longer pending'; end if;

  select * into v_client
  from public.clients
  where id=p_client_id and user_id is null
  for update;
  if not found then raise exception 'The selected CRM client is unavailable or already linked'; end if;

  if exists(select 1 from public.clients where user_id=v_request.user_id) then
    raise exception 'This customer login is already linked to a CRM client';
  end if;

  update public.clients set user_id=v_request.user_id, updated_at=now()
  where id=v_client.id and user_id is null;
  if not found then raise exception 'The CRM client was linked by another administrator'; end if;

  update public.customer_account_link_requests
  set client_id=v_client.id,status='approved',reviewed_by=auth.uid(),
      reviewed_at=now(),review_notes='Identity manually verified by staff',updated_at=now()
  where id=v_request.id and status='pending';
  if not found then raise exception 'The request was reviewed by another administrator'; end if;
end;
$$;

create or replace function public.reject_customer_account_link(p_request_id uuid,p_review_notes text default null)
returns void
language plpgsql
security definer
set search_path=public,pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin_or_super(auth.uid()) then
    raise exception 'Only an authorised administrator can reject account links';
  end if;
  update public.customer_account_link_requests
  set status='rejected',reviewed_by=auth.uid(),reviewed_at=now(),
      review_notes=left(coalesce(nullif(btrim(p_review_notes),''),'Rejected after staff review'),1000),
      updated_at=now()
  where id=p_request_id and status='pending';
  if not found then raise exception 'This account-link request is no longer pending'; end if;
end;
$$;

revoke all on function public.approve_customer_account_link(uuid,uuid) from public,anon;
revoke all on function public.reject_customer_account_link(uuid,text) from public,anon;
grant execute on function public.approve_customer_account_link(uuid,uuid) to authenticated;
grant execute on function public.reject_customer_account_link(uuid,text) to authenticated;
