-- Allow an administrator to waive the customer service-confirmation signature.
-- The waiver is immutable and records the approving administrator, reason and timestamp.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS client_signature_bypassed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS client_signature_bypass_reason text,
  ADD COLUMN IF NOT EXISTS client_signature_bypassed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS client_signature_bypassed_by_name text,
  ADD COLUMN IF NOT EXISTS client_signature_bypassed_at timestamptz;

CREATE OR REPLACE FUNCTION public.enforce_booking_client_signature_waiver()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_admin_name text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.client_signature_bypassed IS TRUE THEN
    IF NEW.client_signature_bypassed IS NOT DISTINCT FROM OLD.client_signature_bypassed
       AND NEW.client_signature_bypass_reason IS NOT DISTINCT FROM OLD.client_signature_bypass_reason
       AND NEW.client_signature_bypassed_by IS NOT DISTINCT FROM OLD.client_signature_bypassed_by
       AND NEW.client_signature_bypassed_by_name IS NOT DISTINCT FROM OLD.client_signature_bypassed_by_name
       AND NEW.client_signature_bypassed_at IS NOT DISTINCT FROM OLD.client_signature_bypassed_at
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'A recorded client-signature waiver is immutable';
  END IF;

  IF NEW.client_signature_bypassed IS TRUE THEN
    IF auth.uid() IS NULL OR NOT coalesce(public.is_admin_or_super(auth.uid()), false) THEN
      RAISE EXCEPTION 'Only an Admin or Super Admin may waive the client signature';
    END IF;
    IF coalesce(length(btrim(NEW.client_signature_bypass_reason)), 0) = 0 THEN
      RAISE EXCEPTION 'A reason is required to waive the client signature';
    END IF;
    IF length(NEW.client_signature_bypass_reason) > 1000 THEN
      RAISE EXCEPTION 'The waiver reason must be 1000 characters or fewer';
    END IF;
    SELECT nullif(btrim(p.full_name), '') INTO v_admin_name
      FROM public.profiles p WHERE p.user_id = auth.uid();
    IF v_admin_name IS NULL THEN
      RAISE EXCEPTION 'The approving administrator must have a profile name';
    END IF;
    NEW.client_signature_bypassed_by := auth.uid();
    NEW.client_signature_bypassed_by_name := v_admin_name;
    NEW.client_signature_bypassed_at := now();
  ELSIF NEW.client_signature_bypass_reason IS NOT NULL
     OR NEW.client_signature_bypassed_by IS NOT NULL
     OR NEW.client_signature_bypassed_by_name IS NOT NULL
     OR NEW.client_signature_bypassed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Waiver details may only be set when client_signature_bypassed is true';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_booking_client_signature_waiver ON public.bookings;
CREATE TRIGGER trg_enforce_booking_client_signature_waiver
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_client_signature_waiver();

REVOKE ALL ON FUNCTION public.enforce_booking_client_signature_waiver() FROM PUBLIC, anon, authenticated;

-- The existing certificate-level bypass is retained, but normal Admins may use it too.
-- A drawn admin signature is not required; the authenticated administrator and reason are audited.
CREATE OR REPLACE FUNCTION public.enforce_super_admin_certificate_waiver()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_approver_name text;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.signature_bypassed IS NOT DISTINCT FROM OLD.signature_bypassed
     AND NEW.signature_bypass_reason IS NOT DISTINCT FROM OLD.signature_bypass_reason
     AND NEW.signature_bypassed_by IS NOT DISTINCT FROM OLD.signature_bypassed_by
     AND NEW.signature_bypassed_by_name IS NOT DISTINCT FROM OLD.signature_bypassed_by_name
     AND NEW.signature_bypassed_at IS NOT DISTINCT FROM OLD.signature_bypassed_at
     AND NEW.signature_bypass_admin_signature IS NOT DISTINCT FROM OLD.signature_bypass_admin_signature
  THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.signature_bypassed IS TRUE THEN
    RAISE EXCEPTION 'A recorded client-signature waiver is immutable';
  END IF;

  IF NEW.signature_bypassed IS TRUE THEN
    IF auth.uid() IS NULL OR NOT coalesce(public.is_admin_or_super(auth.uid()), false) THEN
      RAISE EXCEPTION 'Only an Admin or Super Admin may waive a client signature';
    END IF;
    IF NEW.signature_bypassed_by IS NULL
       OR NOT coalesce(public.is_admin_or_super(NEW.signature_bypassed_by), false) THEN
      RAISE EXCEPTION 'The recorded waiver approver must be an Admin or Super Admin';
    END IF;
    IF coalesce(length(btrim(NEW.signature_bypass_reason)), 0) = 0 THEN
      RAISE EXCEPTION 'A reason is required to waive the client signature';
    END IF;
    IF length(NEW.signature_bypass_reason) > 1000 THEN
      RAISE EXCEPTION 'The waiver reason must be 1000 characters or fewer';
    END IF;
    SELECT nullif(btrim(p.full_name), '') INTO v_approver_name
      FROM public.profiles p WHERE p.user_id = NEW.signature_bypassed_by;
    IF v_approver_name IS NULL THEN
      RAISE EXCEPTION 'The approving administrator must have a profile name';
    END IF;
    NEW.signature_bypassed_by_name := v_approver_name;
    NEW.signature_bypassed_at := coalesce(NEW.signature_bypassed_at, now());
    -- signature_bypass_admin_signature is intentionally optional.
  ELSIF NEW.signature_bypass_admin_signature IS NOT NULL
     OR NEW.signature_bypass_reason IS NOT NULL
     OR NEW.signature_bypassed_by IS NOT NULL
     OR NEW.signature_bypassed_by_name IS NOT NULL
     OR NEW.signature_bypassed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Waiver approval fields may only be set when signature_bypassed is true';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_super_admin_certificate_waiver ON public.service_certificates;
CREATE TRIGGER trg_enforce_super_admin_certificate_waiver
BEFORE INSERT OR UPDATE ON public.service_certificates
FOR EACH ROW EXECUTE FUNCTION public.enforce_super_admin_certificate_waiver();

REVOKE ALL ON FUNCTION public.enforce_super_admin_certificate_waiver() FROM PUBLIC, anon, authenticated;
