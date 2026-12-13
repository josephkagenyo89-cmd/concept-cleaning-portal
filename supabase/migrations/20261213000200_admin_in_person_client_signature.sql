-- Allow an authorised administrator to capture the client's own signature
-- directly on the admin device during an in-person handover.
CREATE OR REPLACE FUNCTION public.admin_record_client_signature(
  p_booking_id uuid,
  p_signature text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_booking_id uuid;
  v_staff_signature text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only an administrator can open the in-person client signing flow';
  END IF;

  IF p_signature IS NULL
     OR length(p_signature) > 2000000
     OR p_signature NOT LIKE 'data:image/%' THEN
    RAISE EXCEPTION 'Invalid client signature image';
  END IF;

  UPDATE public.bookings
  SET
    client_signature = p_signature,
    client_signed_at = now(),
    client_consent = true
  WHERE id = p_booking_id
    AND status = 'completed'
    AND client_signature IS NULL
    AND COALESCE(client_signature_bypassed, false) = false
  RETURNING id, staff_signature INTO v_booking_id, v_staff_signature;

  IF v_booking_id IS NULL THEN
    RAISE EXCEPTION 'Booking is not eligible for a new client signature. Check that it is completed and has no existing signature or waiver.';
  END IF;

  IF v_staff_signature IS NOT NULL THEN
    UPDATE public.bookings
    SET status = 'fully_confirmed'
    WHERE id = v_booking_id;
  END IF;

  RETURN v_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_record_client_signature(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_record_client_signature(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_record_client_signature(uuid, text) TO authenticated;
