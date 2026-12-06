alter table public.bookings
  add column if not exists archived_by_user_id uuid references auth.users(id) on delete set null;
