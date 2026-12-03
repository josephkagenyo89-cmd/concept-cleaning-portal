-- Allow authenticated customers to submit service requests while staff verification is pending.
-- Such requests are owned by the auth user but intentionally have no client_id until manual approval.
create or replace function public.submit_website_service_request_with_owner(p_payload jsonb,p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $function$
declare
  v_result jsonb;
  v_request_id uuid;
  v_client_id uuid;
  v_existing_user_id uuid;
  v_existing_client_id uuid;
  v_is_duplicate boolean;
  v_customer_type text:=coalesce(p_payload->>'customer_type','guest');
begin
  if v_customer_type='registered' then
    if p_user_id is null then
      raise exception 'Sign in is required to submit a registered-customer request.' using errcode='42501';
    end if;
    select c.id into v_client_id from public.clients c where c.user_id=p_user_id order by c.created_at desc limit 1;
    -- A null client_id is valid until staff approves an account-link request.
  elsif v_customer_type='guest' then
    if p_user_id is not null then
      raise exception 'Guest requests cannot be assigned a registered customer identity.' using errcode='42501';
    end if;
  else
    raise exception 'Invalid customer type.';
  end if;

  v_result:=public.submit_website_service_request(p_payload);
  v_request_id:=nullif(v_result->>'request_id','')::uuid;
  v_is_duplicate:=coalesce((v_result->>'duplicate')::boolean,false);
  if v_request_id is null then raise exception 'The service request could not be identified.'; end if;

  select r.user_id,r.client_id into v_existing_user_id,v_existing_client_id
  from public.website_service_requests r where r.id=v_request_id for update;
  if not found then raise exception 'The submitted service request could not be found.'; end if;

  if v_is_duplicate then
    if v_existing_user_id is distinct from p_user_id or v_existing_client_id is distinct from v_client_id then
      raise exception 'This submission token is already associated with a different request owner.' using errcode='42501';
    end if;
  elsif v_existing_user_id is not null or v_existing_client_id is not null then
    raise exception 'A new request unexpectedly already has an owner.' using errcode='42501';
  end if;

  if p_user_id is not null and not v_is_duplicate then
    update public.website_service_requests
    set user_id=p_user_id,client_id=v_client_id,updated_at=now()
    where id=v_request_id and user_id is null and client_id is null;
  end if;
  return v_result;
end;
$function$;

-- Once the CRM identity is verified, attach any pending portal requests to that client.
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
  select * into v_request from public.customer_account_link_requests
  where id=p_request_id and status='pending' for update;
  if not found then raise exception 'This account-link request is no longer pending'; end if;
  select * into v_client from public.clients where id=p_client_id and user_id is null for update;
  if not found then raise exception 'The selected CRM client is unavailable or already linked'; end if;
  if exists(select 1 from public.clients where user_id=v_request.user_id) then
    raise exception 'This customer login is already linked to a CRM client';
  end if;

  update public.clients set user_id=v_request.user_id,updated_at=now()
  where id=v_client.id and user_id is null;
  if not found then raise exception 'The CRM client was linked by another administrator'; end if;

  update public.website_service_requests
  set client_id=v_client.id,updated_at=now()
  where user_id=v_request.user_id and client_id is null;

  update public.customer_account_link_requests
  set client_id=v_client.id,status='approved',reviewed_by=auth.uid(),
      reviewed_at=now(),review_notes='Identity manually verified by staff',updated_at=now()
  where id=v_request.id and status='pending';
  if not found then raise exception 'The request was reviewed by another administrator'; end if;
end;
$$;
