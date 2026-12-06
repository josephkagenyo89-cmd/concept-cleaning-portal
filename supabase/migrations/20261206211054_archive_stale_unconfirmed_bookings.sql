create extension if not exists pg_cron with schema pg_catalog;

alter table public.bookings
  add column if not exists archived_at timestamptz,
  add column if not exists archive_reason text;

create index if not exists bookings_active_created_at_idx
  on public.bookings (created_at desc)
  where archived_at is null;

create or replace function public.archive_stale_unconfirmed_bookings()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived integer;
begin
  update public.bookings b
  set archived_at = now(),
      archive_reason = 'Automatically archived: unconfirmed for more than 7 days'
  where b.archived_at is null
    and b.status = 'pending'
    and b.created_at < now() - interval '7 days'
    and not exists (select 1 from public.invoices i where i.booking_id = b.id)
    and not exists (
      select 1 from public.invoice_payments ip
      join public.invoices i on i.id = ip.invoice_id
      where i.booking_id = b.id
    );
  get diagnostics v_archived = row_count;
  return v_archived;
end;
$$;

revoke all on function public.archive_stale_unconfirmed_bookings() from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'archive-stale-unconfirmed-bookings'
  limit 1;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'archive-stale-unconfirmed-bookings',
    '0 2 * * *',
    'select public.archive_stale_unconfirmed_bookings();'
  );
end;
$$;
