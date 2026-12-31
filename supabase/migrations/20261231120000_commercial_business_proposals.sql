-- Commercial business proposal generator.
-- Proposals are independent sales documents; accepting one never activates a contract.
CREATE SEQUENCE IF NOT EXISTS public.commercial_proposal_number_seq;
REVOKE ALL ON SEQUENCE public.commercial_proposal_number_seq FROM anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.commercial_proposal_number_seq TO authenticated;

CREATE TABLE IF NOT EXISTS public.commercial_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_number text NOT NULL DEFAULT (
    'CCS-BP-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.commercial_proposal_number_seq')::text, 5, '0')
  ),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  proposal_type text NOT NULL DEFAULT 'custom' CHECK (proposal_type IN ('standard','custom')),
  parent_proposal_id uuid REFERENCES public.commercial_proposals(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  company_legal_name text NOT NULL,
  company_registration_number text,
  contact_person text,
  contact_email text,
  contact_phone text,
  industry text,
  site_address text,
  assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  proposal_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  currency text NOT NULL DEFAULT 'KES' CHECK (currency = 'KES'),
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  validity_days integer NOT NULL DEFAULT 30 CHECK (validity_days > 0),
  valid_until date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','sent','accepted','rejected','expired','converted')),
  sent_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  rejection_reason text,
  contract_id uuid REFERENCES public.service_contracts(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proposal_number, version)
);

CREATE INDEX IF NOT EXISTS idx_commercial_proposals_status_created
  ON public.commercial_proposals(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_commercial_proposals_client
  ON public.commercial_proposals(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_commercial_proposals_parent
  ON public.commercial_proposals(parent_proposal_id);

ALTER TABLE public.commercial_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commercial_proposals FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.commercial_proposals TO authenticated;

CREATE POLICY "Commercial proposal admins read proposals"
  ON public.commercial_proposals FOR SELECT TO authenticated
  USING (public.is_admin_or_super(auth.uid()));

CREATE POLICY "Commercial proposal admins create proposals"
  ON public.commercial_proposals FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super(auth.uid()) AND created_by = auth.uid());

CREATE POLICY "Commercial proposal admins update proposals"
  ON public.commercial_proposals FOR UPDATE TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));

CREATE OR REPLACE FUNCTION public.set_commercial_proposal_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_proposals_updated_at ON public.commercial_proposals;
CREATE TRIGGER trg_commercial_proposals_updated_at
  BEFORE UPDATE ON public.commercial_proposals
  FOR EACH ROW EXECUTE FUNCTION public.set_commercial_proposal_updated_at();
