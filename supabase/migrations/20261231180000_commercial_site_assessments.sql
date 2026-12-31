-- Commercial site assessments are independent sales records.
-- They do not create bookings, clients, or contracts automatically.
CREATE TABLE IF NOT EXISTS public.commercial_site_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_number text NOT NULL UNIQUE DEFAULT (
    'CCS-SA-' || to_char(current_date, 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  company_legal_name text NOT NULL,
  company_registration_number text,
  contact_person text,
  contact_email text,
  contact_phone text,
  industry text,
  site_address text NOT NULL,
  assessment_date date NOT NULL DEFAULT current_date,
  assessment_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'completed', 'archived')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commercial_site_assessments_status_date
  ON public.commercial_site_assessments(status, assessment_date DESC);
CREATE INDEX IF NOT EXISTS idx_commercial_site_assessments_company
  ON public.commercial_site_assessments(company_legal_name);

ALTER TABLE public.commercial_site_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commercial_site_assessments FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.commercial_site_assessments TO authenticated;

CREATE POLICY "Commercial site assessment admins read assessments"
  ON public.commercial_site_assessments FOR SELECT TO authenticated
  USING (public.is_admin_or_super(auth.uid()));

CREATE POLICY "Commercial site assessment admins create assessments"
  ON public.commercial_site_assessments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super(auth.uid()) AND created_by = auth.uid());

CREATE POLICY "Commercial site assessment admins update assessments"
  ON public.commercial_site_assessments FOR UPDATE TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));

CREATE OR REPLACE FUNCTION public.set_commercial_site_assessment_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_site_assessments_updated_at ON public.commercial_site_assessments;
CREATE TRIGGER trg_commercial_site_assessments_updated_at
  BEFORE UPDATE ON public.commercial_site_assessments
  FOR EACH ROW EXECUTE FUNCTION public.set_commercial_site_assessment_updated_at();
