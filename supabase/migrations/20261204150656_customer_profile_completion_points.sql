-- Award the advertised 200-point profile-completion bonus exactly once.
create or replace function public.award_customer_profile_completion_bonus()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_transaction_id uuid;
begin
  if new.user_id is null
     or nullif(btrim(new.full_name), '') is null
     or nullif(btrim(new.phone), '') is null
     or nullif(btrim(new.address), '') is null
     or nullif(btrim(new.county), '') is null then
    return new;
  end if;

  insert into public.customer_loyalty_accounts(user_id)
  values (new.user_id)
  on conflict (user_id) do nothing;

  insert into public.customer_loyalty_transactions
    (user_id, points, transaction_type, reference_type, reference_id, event_key, description)
  values
    (new.user_id, 200, 'adjustment', 'profile', new.id,
     'profile-completion:' || new.user_id::text,
     'Profile completion bonus: all required customer profile details completed')
  on conflict (event_key) do nothing
  returning id into v_transaction_id;

  if v_transaction_id is not null then
    update public.customer_loyalty_accounts
       set points_balance = points_balance + 200
     where user_id = new.user_id;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_award_customer_profile_completion_bonus on public.profiles;
create trigger trg_award_customer_profile_completion_bonus
after insert or update of full_name, phone, address, county
on public.profiles
for each row
execute function public.award_customer_profile_completion_bonus();

-- Backfill customers whose profiles were already complete before this trigger existed.
insert into public.customer_loyalty_accounts(user_id)
select p.user_id
from public.profiles p
where nullif(btrim(p.full_name), '') is not null
  and nullif(btrim(p.phone), '') is not null
  and nullif(btrim(p.address), '') is not null
  and nullif(btrim(p.county), '') is not null
on conflict (user_id) do nothing;

with eligible as (
  select p.user_id, p.id as profile_id
  from public.profiles p
  where nullif(btrim(p.full_name), '') is not null
    and nullif(btrim(p.phone), '') is not null
    and nullif(btrim(p.address), '') is not null
    and nullif(btrim(p.county), '') is not null
), inserted as (
  insert into public.customer_loyalty_transactions
    (user_id, points, transaction_type, reference_type, reference_id, event_key, description)
  select e.user_id, 200, 'adjustment', 'profile', e.profile_id,
         'profile-completion:' || e.user_id::text,
         'Profile completion bonus: all required customer profile details completed'
  from eligible e
  on conflict (event_key) do nothing
  returning user_id, points
)
update public.customer_loyalty_accounts a
   set points_balance = a.points_balance + i.points
  from inserted i
 where a.user_id = i.user_id;
