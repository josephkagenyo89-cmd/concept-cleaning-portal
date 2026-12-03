-- Public website and shop support. Reuses ERP clients, leads and services.
create sequence if not exists public.shop_order_number_seq;

create table if not exists public.portfolio_posts (
 id uuid primary key default gen_random_uuid(), title text not null, slug text not null unique,
 summary text, content text, category text, location_label text, cover_image_url text,
 before_image_url text, after_image_url text, gallery_image_urls text[] not null default '{}',
 is_published boolean not null default false, published_at timestamptz,
 sort_order integer not null default 0, created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shop_products (
 id uuid primary key default gen_random_uuid(), sku text unique, name text not null, slug text not null unique,
 description text, category text, image_url text, image_urls text[] not null default '{}',
 price numeric(12,2) not null check(price>=0), compare_at_price numeric(12,2) check(compare_at_price is null or compare_at_price>=0),
 stock_quantity integer not null default 0 check(stock_quantity>=0), track_inventory boolean not null default false,
 is_active boolean not null default true, sort_order integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.delivery_zones (
 id uuid primary key default gen_random_uuid(), zone_name text not null, county text,
 locations text[] not null default '{}', delivery_fee numeric(12,2) not null default 0 check(delivery_fee>=0),
 minimum_order_amount numeric(12,2) not null default 0 check(minimum_order_amount>=0),
 estimated_delivery_days integer not null default 1 check(estimated_delivery_days>=0),
 is_active boolean not null default true, sort_order integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(zone_name,county)
);
create table if not exists public.shop_orders (
 id uuid primary key default gen_random_uuid(),
 order_number text not null unique default ('CCS-SHOP-'||to_char(now(),'YYYYMMDD')||'-'||lpad(nextval('public.shop_order_number_seq')::text,6,'0')),
 user_id uuid references auth.users(id) on delete set null,
 client_id uuid references public.clients(id) on delete set null,
 delivery_zone_id uuid references public.delivery_zones(id) on delete set null,
 customer_name text not null, customer_email text, customer_phone text not null,
 delivery_address text not null, delivery_instructions text,
 subtotal numeric(12,2) not null check(subtotal>=0), delivery_fee numeric(12,2) not null default 0 check(delivery_fee>=0),
 discount_amount numeric(12,2) not null default 0 check(discount_amount>=0),
 total_amount numeric(12,2) not null check(total_amount>=0),
 order_status text not null default 'pending' check(order_status in ('pending','confirmed','processing','ready_for_delivery','out_for_delivery','completed','cancelled')),
 payment_method text, payment_status text not null default 'pending' check(payment_status in ('pending','initiated','paid','failed','refunded','partially_refunded')),
 payment_reference text, guest_access_token_hash text, customer_notes text, staff_notes text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shop_order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.shop_orders(id) on delete cascade,
 product_id uuid references public.shop_products(id) on delete set null, product_name text not null, product_sku text,
 unit_price numeric(12,2) not null check(unit_price>=0), quantity integer not null check(quantity>0),
 line_total numeric(12,2) not null check(line_total>=0), created_at timestamptz not null default now()
);
create table if not exists public.commercial_enquiries (
 id uuid primary key default gen_random_uuid(), lead_id uuid references public.leads(id) on delete set null,
 full_name text not null, company_name text, email text, phone text not null, location text,
 service_interest text, service_id uuid references public.services(id) on delete set null,
 property_size text, frequency text, contract_preference text not null default 'not_sure'
 check(contract_preference in ('one_time','contract','not_sure')), message text,
 status text not null default 'new' check(status in ('new','contacted','qualified','proposal','negotiation','won','lost')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.customer_account_link_requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null, phone text not null, email text, client_id uuid references public.clients(id) on delete set null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 reviewed_by uuid references auth.users(id) on delete set null, reviewed_at timestamptz, review_notes text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create index if not exists idx_portfolio_posts_public on public.portfolio_posts(is_published,sort_order,published_at desc);
create index if not exists idx_shop_products_active on public.shop_products(is_active,sort_order,category);
create index if not exists idx_delivery_zones_active on public.delivery_zones(is_active,sort_order);
create index if not exists idx_shop_orders_user_created on public.shop_orders(user_id,created_at desc);
create index if not exists idx_shop_orders_client_created on public.shop_orders(client_id,created_at desc);
create index if not exists idx_shop_order_items_order on public.shop_order_items(order_id);
create index if not exists idx_commercial_enquiries_status on public.commercial_enquiries(status,created_at desc);
create index if not exists idx_customer_link_requests_user on public.customer_account_link_requests(user_id,created_at desc);
create unique index if not exists idx_customer_link_requests_one_pending_per_user on public.customer_account_link_requests(user_id) where status='pending';

alter table public.portfolio_posts enable row level security;
alter table public.shop_products enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_order_items enable row level security;
alter table public.commercial_enquiries enable row level security;
alter table public.customer_account_link_requests enable row level security;

drop policy if exists "Public can view published portfolio posts" on public.portfolio_posts;
create policy "Public can view published portfolio posts" on public.portfolio_posts for select to anon,authenticated using(is_published);
drop policy if exists "Admins manage portfolio posts" on public.portfolio_posts;
create policy "Admins manage portfolio posts" on public.portfolio_posts for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Public can view active shop products" on public.shop_products;
create policy "Public can view active shop products" on public.shop_products for select to anon,authenticated using(is_active);
drop policy if exists "Admins manage shop products" on public.shop_products;
create policy "Admins manage shop products" on public.shop_products for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Public can view active delivery zones" on public.delivery_zones;
create policy "Public can view active delivery zones" on public.delivery_zones for select to anon,authenticated using(is_active);
drop policy if exists "Admins manage delivery zones" on public.delivery_zones;
create policy "Admins manage delivery zones" on public.delivery_zones for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Customers view their own shop orders" on public.shop_orders;
create policy "Customers view their own shop orders" on public.shop_orders for select to authenticated using(user_id=auth.uid());
drop policy if exists "Admins manage shop orders" on public.shop_orders;
create policy "Admins manage shop orders" on public.shop_orders for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Customers view their own shop order items" on public.shop_order_items;
create policy "Customers view their own shop order items" on public.shop_order_items for select to authenticated using(exists(select 1 from public.shop_orders o where o.id=shop_order_items.order_id and o.user_id=auth.uid()));
drop policy if exists "Admins manage shop order items" on public.shop_order_items;
create policy "Admins manage shop order items" on public.shop_order_items for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Admins view commercial enquiries" on public.commercial_enquiries;
create policy "Admins view commercial enquiries" on public.commercial_enquiries for select to authenticated using(public.is_admin_or_super(auth.uid()));
drop policy if exists "Admins manage commercial enquiries" on public.commercial_enquiries;
create policy "Admins manage commercial enquiries" on public.commercial_enquiries for update to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

drop policy if exists "Customers submit own account link requests" on public.customer_account_link_requests;
create policy "Customers submit own account link requests" on public.customer_account_link_requests for insert to authenticated with check(user_id=auth.uid() and client_id is null and status='pending' and reviewed_by is null and reviewed_at is null);
drop policy if exists "Customers view own account link requests" on public.customer_account_link_requests;
create policy "Customers view own account link requests" on public.customer_account_link_requests for select to authenticated using(user_id=auth.uid());
drop policy if exists "Admins manage account link requests" on public.customer_account_link_requests;
create policy "Admins manage account link requests" on public.customer_account_link_requests for all to authenticated using(public.is_admin_or_super(auth.uid())) with check(public.is_admin_or_super(auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('portfolio-images','portfolio-images',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']),
('shop-product-images','shop-product-images',true,10485760,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Public can view portfolio and shop images" on storage.objects;
create policy "Public can view portfolio and shop images" on storage.objects for select to anon,authenticated using(bucket_id in ('portfolio-images','shop-product-images'));
drop policy if exists "Admins upload portfolio and shop images" on storage.objects;
create policy "Admins upload portfolio and shop images" on storage.objects for insert to authenticated with check(bucket_id in ('portfolio-images','shop-product-images') and public.is_admin_or_super(auth.uid()));
drop policy if exists "Admins update portfolio and shop images" on storage.objects;
create policy "Admins update portfolio and shop images" on storage.objects for update to authenticated using(bucket_id in ('portfolio-images','shop-product-images') and public.is_admin_or_super(auth.uid())) with check(bucket_id in ('portfolio-images','shop-product-images') and public.is_admin_or_super(auth.uid()));
drop policy if exists "Admins delete portfolio and shop images" on storage.objects;
create policy "Admins delete portfolio and shop images" on storage.objects for delete to authenticated using(bucket_id in ('portfolio-images','shop-product-images') and public.is_admin_or_super(auth.uid()));
