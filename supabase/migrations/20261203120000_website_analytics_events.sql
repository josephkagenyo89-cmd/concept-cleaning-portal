-- Privacy-conscious first-party website analytics.
-- Only records page views after a visitor explicitly accepts optional analytics.
-- No IP addresses, names, email addresses, or full referrer URLs are collected.
create table if not exists public.website_analytics_events (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  user_id uuid references auth.users(id) on delete set null,
  page_path text not null check (char_length(page_path) <= 500),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 255),
  device_type text not null default 'unknown'
    check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  source text check (source is null or char_length(source) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists website_analytics_events_created_at_idx
  on public.website_analytics_events (created_at desc);
create index if not exists website_analytics_events_visitor_created_idx
  on public.website_analytics_events (visitor_id, created_at desc);
create index if not exists website_analytics_events_user_created_idx
  on public.website_analytics_events (user_id, created_at desc)
  where user_id is not null;

alter table public.website_analytics_events enable row level security;

drop policy if exists "Visitors can record consented page views" on public.website_analytics_events;
create policy "Visitors can record consented page views"
  on public.website_analytics_events
  for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "Admins can read website analytics" on public.website_analytics_events;
create policy "Admins can read website analytics"
  on public.website_analytics_events
  for select
  to authenticated
  using (public.is_admin());

grant insert on public.website_analytics_events to anon, authenticated;
grant select on public.website_analytics_events to authenticated;

comment on table public.website_analytics_events is
  'Consent-based first-party page-view analytics. Signed-in account IDs are stored only after consent; IP addresses, names and email addresses are not stored in the event table.';
