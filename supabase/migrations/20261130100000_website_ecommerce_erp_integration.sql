-- Shared website and e-commerce administration for the ERP database.
-- Existing ERP clients, bookings, invoices, services and accounting remain canonical.

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS price_type text NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS price_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_max numeric,
  ADD COLUMN IF NOT EXISTS meta_title text,
  ADD COLUMN IF NOT EXISTS meta_description text,
  ADD COLUMN IF NOT EXISTS keywords text,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

UPDATE public.services
SET price_value = base_price,
    price_type = CASE WHEN pricing_model = 'fixed' THEN 'fixed'
      WHEN pricing_model = 'per_unit' THEN 'per_sqm'
      WHEN pricing_model = 'variation' THEN 'range' ELSE 'custom' END
WHERE price_value = 0;

CREATE OR REPLACE FUNCTION public.sync_website_service_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.price_value := COALESCE(NEW.base_price, 0);
    NEW.price_type := CASE NEW.pricing_model WHEN 'fixed' THEN 'fixed' WHEN 'per_unit' THEN 'per_sqm' WHEN 'variation' THEN 'range' ELSE 'custom' END;
    RETURN NEW;
  END IF;
  IF NEW.price_value IS DISTINCT FROM OLD.price_value THEN NEW.base_price := NEW.price_value;
  ELSIF NEW.base_price IS DISTINCT FROM OLD.base_price THEN NEW.price_value := NEW.base_price; END IF;
  IF NEW.price_type IS DISTINCT FROM OLD.price_type THEN
    NEW.pricing_model := CASE NEW.price_type WHEN 'fixed' THEN 'fixed' WHEN 'per_sqm' THEN 'per_unit' WHEN 'range' THEN 'variation' ELSE 'custom' END;
  ELSIF NEW.pricing_model IS DISTINCT FROM OLD.pricing_model THEN
    NEW.price_type := CASE NEW.pricing_model WHEN 'fixed' THEN 'fixed' WHEN 'per_unit' THEN 'per_sqm' WHEN 'variation' THEN 'range' ELSE 'custom' END;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sync_website_service_fields ON public.services;
CREATE TRIGGER trg_sync_website_service_fields BEFORE INSERT OR UPDATE ON public.services
FOR EACH ROW EXECUTE FUNCTION public.sync_website_service_fields();

ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS featured_image_url text,
  ADD COLUMN IF NOT EXISTS publish_date date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS keywords text,
  ADD COLUMN IF NOT EXISTS share_disabled boolean NOT NULL DEFAULT false;
UPDATE public.blog_posts
SET featured_image_url = COALESCE(featured_image_url, cover_image),
    publish_date = COALESCE(published_at::date, publish_date);

CREATE OR REPLACE FUNCTION public.sync_website_blog_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.featured_image_url IS DISTINCT FROM OLD.featured_image_url THEN NEW.cover_image := NEW.featured_image_url;
  ELSIF NEW.cover_image IS DISTINCT FROM OLD.cover_image THEN NEW.featured_image_url := NEW.cover_image; END IF;
  IF NEW.publish_date IS DISTINCT FROM OLD.publish_date THEN
    NEW.published_at := CASE WHEN NEW.is_published THEN NEW.publish_date::timestamptz ELSE NULL END;
  ELSIF NEW.published_at IS DISTINCT FROM OLD.published_at AND NEW.published_at IS NOT NULL THEN
    NEW.publish_date := NEW.published_at::date;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sync_website_blog_fields ON public.blog_posts;
CREATE TRIGGER trg_sync_website_blog_fields BEFORE INSERT OR UPDATE ON public.blog_posts
FOR EACH ROW EXECUTE FUNCTION public.sync_website_blog_fields();

CREATE TABLE IF NOT EXISTS public.portfolio_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, description text,
  category text NOT NULL, location text, before_image_url text, after_image_url text,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  featured boolean NOT NULL DEFAULT false, is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.portfolio_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view published portfolio" ON public.portfolio_posts;
CREATE POLICY "Public can view published portfolio" ON public.portfolio_posts
FOR SELECT TO anon, authenticated USING (is_published = true);
DROP POLICY IF EXISTS "Staff can manage portfolio" ON public.portfolio_posts;
CREATE POLICY "Staff can manage portfolio" ON public.portfolio_posts
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
CREATE INDEX IF NOT EXISTS portfolio_posts_public_idx ON public.portfolio_posts (is_published, featured DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text,
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0), image_url text,
  additional_images text[] NOT NULL DEFAULT '{}', category text NOT NULL DEFAULT 'Cleaning',
  is_active boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view active products" ON public.products;
CREATE POLICY "Public can view active products" ON public.products
FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS "Staff can manage products" ON public.products;
CREATE POLICY "Staff can manage products" ON public.products
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
CREATE INDEX IF NOT EXISTS products_public_sort_idx ON public.products (is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_number text NOT NULL UNIQUE,
  customer_name text NOT NULL, customer_phone text NOT NULL, customer_location text NOT NULL,
  delivery_zone text, items jsonb NOT NULL DEFAULT '[]'::jsonb,
  product_total numeric NOT NULL DEFAULT 0 CHECK (product_total >= 0),
  delivery_fee numeric NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  grand_total numeric NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Confirmed','Out for Delivery','Delivered','Cancelled')),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can submit shop orders" ON public.orders;
CREATE POLICY "Public can submit shop orders" ON public.orders
FOR INSERT TO anon, authenticated WITH CHECK (
  length(trim(customer_name)) > 0 AND length(trim(customer_phone)) > 0 AND length(trim(customer_location)) > 0
);
DROP POLICY IF EXISTS "Staff can manage shop orders" ON public.orders;
CREATE POLICY "Staff can manage shop orders" ON public.orders
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
CREATE INDEX IF NOT EXISTS orders_created_idx ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_client_idx ON public.orders (client_id);

CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), zone_name text NOT NULL,
  areas text[] NOT NULL DEFAULT '{}', fee numeric NOT NULL DEFAULT 0 CHECK (fee >= 0),
  is_active boolean NOT NULL DEFAULT true
);
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view active delivery zones" ON public.delivery_zones;
CREATE POLICY "Public can view active delivery zones" ON public.delivery_zones
FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS "Staff can manage delivery zones" ON public.delivery_zones;
CREATE POLICY "Staff can manage delivery zones" ON public.delivery_zones
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
INSERT INTO public.delivery_zones (zone_name, areas, fee)
SELECT v.zone_name, v.areas, v.fee FROM (VALUES
 ('Zone 1', ARRAY['Nairobi CBD','Westlands','Kilimani']::text[], 200::numeric),
 ('Zone 2', ARRAY['Ruaka','Kileleshwa','Lavington']::text[], 300::numeric),
 ('Zone 3', ARRAY['Ruiru','Kitengela','Syokimau','Athi River']::text[], 450::numeric)
) AS v(zone_name, areas, fee)
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_zones z WHERE z.zone_name = v.zone_name);

CREATE TABLE IF NOT EXISTS public.admin_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text NOT NULL UNIQUE,
  value text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read approved website settings" ON public.admin_settings;
CREATE POLICY "Public can read approved website settings" ON public.admin_settings
FOR SELECT TO anon, authenticated USING (key IN ('discount_percentage','business_name','phone','currency','date_format','logo_url','website_url'));
DROP POLICY IF EXISTS "Staff can manage website settings" ON public.admin_settings;
CREATE POLICY "Staff can manage website settings" ON public.admin_settings
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
INSERT INTO public.admin_settings (key,value) VALUES
('discount_percentage','0'),('business_name','Concept Cleaning Services'),('phone','+254796563741'),
('currency','KES'),('date_format','DD/MM/YYYY'),('logo_url',''),
('website_url','https://www.conceptcleaningservices.co.ke')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount >= 7000),
  tier text NOT NULL CHECK (tier IN ('Bronze','Silver','Gold')),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Issued')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Staff can manage customer rewards" ON public.rewards;
CREATE POLICY "Staff can manage customer rewards" ON public.rewards
FOR ALL TO authenticated USING (public.is_admin_or_super(auth.uid()))
WITH CHECK (public.is_admin_or_super(auth.uid()));
DROP POLICY IF EXISTS "Customers can view own rewards" ON public.rewards;
CREATE POLICY "Customers can view own rewards" ON public.rewards
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.clients c WHERE c.id = rewards.client_id AND c.user_id = auth.uid())
);
CREATE INDEX IF NOT EXISTS rewards_client_created_idx ON public.rewards (client_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_booking_customer_reward()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE reward_tier text; reward_items jsonb; paid numeric;
BEGIN
  paid := COALESCE(NEW.amount_paid, 0);
  IF NEW.client_id IS NULL OR paid < 7000 THEN RETURN NEW; END IF;
  IF paid >= 15000 THEN
    reward_tier := 'Gold'; reward_items := '["5L Multi-purpose detergent","2L Toilet cleaner","5L Stain remover"]'::jsonb;
  ELSIF paid >= 10000 THEN
    reward_tier := 'Silver'; reward_items := '["5L Multi-purpose detergent","2L Toilet cleaner"]'::jsonb;
  ELSE
    reward_tier := 'Bronze'; reward_items := '["5L Multi-purpose detergent"]'::jsonb;
  END IF;
  INSERT INTO public.rewards AS existing_reward (booking_id,client_id,amount,tier,items)
  VALUES (NEW.id,NEW.client_id,paid,reward_tier,reward_items)
  ON CONFLICT (booking_id) DO UPDATE
  SET amount=EXCLUDED.amount,tier=EXCLUDED.tier,items=EXCLUDED.items,updated_at=now()
  WHERE existing_reward.status='Pending';
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sync_booking_customer_reward ON public.bookings;
CREATE TRIGGER trg_sync_booking_customer_reward
AFTER INSERT OR UPDATE OF amount_paid, client_id ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.sync_booking_customer_reward();

INSERT INTO storage.buckets (id,name,public)
VALUES ('blog','blog',true),('portfolio','portfolio',true),('products','products',true)
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "Public can read website content images" ON storage.objects;
CREATE POLICY "Public can read website content images" ON storage.objects
FOR SELECT TO anon, authenticated USING (bucket_id IN ('blog','portfolio','products'));
DROP POLICY IF EXISTS "ERP admins upload website content images" ON storage.objects;
CREATE POLICY "ERP admins upload website content images" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (bucket_id IN ('blog','portfolio','products') AND public.is_admin_or_super(auth.uid()));
DROP POLICY IF EXISTS "ERP admins update website content images" ON storage.objects;
CREATE POLICY "ERP admins update website content images" ON storage.objects
FOR UPDATE TO authenticated USING (bucket_id IN ('blog','portfolio','products') AND public.is_admin_or_super(auth.uid()))
WITH CHECK (bucket_id IN ('blog','portfolio','products') AND public.is_admin_or_super(auth.uid()));
DROP POLICY IF EXISTS "ERP admins delete website content images" ON storage.objects;
CREATE POLICY "ERP admins delete website content images" ON storage.objects
FOR DELETE TO authenticated USING (bucket_id IN ('blog','portfolio','products'));
