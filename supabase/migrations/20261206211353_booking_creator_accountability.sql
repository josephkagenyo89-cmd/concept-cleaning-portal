alter table public.bookings
  add column if not exists created_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists assigned_to_user_id uuid references auth.users(id) on delete set null,
  add column if not exists assigned_to_name text,
  add column if not exists assigned_at timestamptz,
  add column if not exists assigned_by_user_id uuid references auth.users(id) on delete set null;

create index if not exists bookings_assigned_to_user_id_idx
  on public.bookings (assigned_to_user_id)
  where assigned_to_user_id is not null;

create or replace function public.set_booking_creator_owner()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.created_by_user_id is null then
    new.created_by_user_id := auth.uid();
  end if;
  if new.assigned_to_user_id is null then
    new.assigned_to_user_id := coalesce(new.created_by_user_id, auth.uid());
    if new.assigned_to_user_id is not null then
      new.assigned_at := coalesce(new.assigned_at, now());
      new.assigned_by_user_id := coalesce(new.assigned_by_user_id, auth.uid());
      new.assigned_to_name := coalesce(new.assigned_to_name, new.created_by_name);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_booking_creator_owner on public.bookings;
create trigger trg_set_booking_creator_owner
before insert on public.bookings
for each row execute function public.set_booking_creator_owner();

create or replace function public.audit_booking_owner_reassignment()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if old.assigned_to_user_id is distinct from new.assigned_to_user_id
     and auth.uid() is not null then
    insert into public.audit_logs(admin_id, action, target_type, target_id, details)
    values (
      auth.uid(),
      'booking.owner_reassigned',
      'booking',
      new.id,
      jsonb_build_object(
        'from_user_id', old.assigned_to_user_id,
        'to_user_id', new.assigned_to_user_id,
        'from_name', old.assigned_to_name,
        'to_name', new.assigned_to_name
      )
    );
    new.assigned_at := now();
    new.assigned_by_user_id := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_booking_owner_reassignment on public.bookings;
create trigger trg_audit_booking_owner_reassignment
before update of assigned_to_user_id on public.bookings
for each row execute function public.audit_booking_owner_reassignment();
