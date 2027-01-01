-- Make payout status changes and their wallet ledger effect one atomic operation.
-- SECURITY INVOKER preserves the existing RLS and grants on both tables.

BEGIN;

CREATE OR REPLACE FUNCTION public.decide_payout_request(
  p_payout_id uuid,
  p_status public.payout_status
) RETURNS public.payout_requests
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_payout public.payout_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('approved'::public.payout_status, 'rejected'::public.payout_status) THEN
    RAISE EXCEPTION 'Only approval or rejection decisions are allowed';
  END IF;

  SELECT * INTO v_payout
  FROM public.payout_requests
  WHERE id = p_payout_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found';
  END IF;

  IF v_payout.status <> 'pending'::public.payout_status THEN
    RAISE EXCEPTION 'Only pending payout requests can be processed';
  END IF;

  IF p_status = 'approved'::public.payout_status THEN
    IF v_payout.amount IS NULL OR v_payout.amount <= 0 THEN
      RAISE EXCEPTION 'Payout amount must be greater than zero';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.wallet_ledger
      WHERE reference_id = p_payout_id
        AND type = 'debit'::public.ledger_type
    ) THEN
      RAISE EXCEPTION 'A wallet debit already exists for this payout request';
    END IF;

    INSERT INTO public.wallet_ledger (
      agent_id, type, amount, description, reference_id
    ) VALUES (
      v_payout.agent_id,
      'debit'::public.ledger_type,
      v_payout.amount,
      'Payout approved',
      p_payout_id
    );
  END IF;

  UPDATE public.payout_requests
  SET status = p_status,
      processed_at = now()
  WHERE id = p_payout_id
  RETURNING * INTO v_payout;

  INSERT INTO public.audit_logs (
    admin_id, action, target_type, target_id, details
  ) VALUES (
    auth.uid(),
    CASE WHEN p_status = 'approved'::public.payout_status THEN 'payout_approved' ELSE 'payout_rejected' END,
    'payout_request',
    p_payout_id,
    jsonb_build_object(
      'agent_id', v_payout.agent_id,
      'amount', v_payout.amount,
      'wallet_debit_created', p_status = 'approved'::public.payout_status
    )
  );

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_payout_request(uuid, public.payout_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_payout_request(uuid, public.payout_status) TO authenticated;

COMMIT;
