-- Customer quotation response workflow.
-- Existing quotations remain drafts until staff explicitly share them with a linked customer.

ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS customer_response_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS customer_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_responded_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_responded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_response_note text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quotations_customer_response_status_check'
      AND conrelid = 'public.quotations'::regclass
  ) THEN
    ALTER TABLE public.quotations
      ADD CONSTRAINT quotations_customer_response_status_check
      CHECK (customer_response_status IN ('draft', 'awaiting_response', 'accepted', 'declined'));
  END IF;
END;
$$;

COMMENT ON COLUMN public.quotations.customer_response_status IS
  'Customer-facing response state; only quotations explicitly shared with a linked customer are actionable.';
COMMENT ON COLUMN public.quotations.customer_sent_at IS
  'Timestamp staff marked the quotation for customer delivery.';
COMMENT ON COLUMN public.quotations.customer_responded_at IS
  'Timestamp the linked customer accepted or declined the quotation.';
COMMENT ON COLUMN public.quotations.customer_responded_by IS
  'Authenticated customer account that accepted or declined the quotation.';

CREATE OR REPLACE FUNCTION public.respond_to_customer_quotation(
  p_quotation_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote public.quotations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Decision must be accepted or declined';
  END IF;

  IF p_note IS NOT NULL AND pg_catalog.char_length(p_note) > 1000 THEN
    RAISE EXCEPTION 'Response note must be 1000 characters or fewer';
  END IF;

  UPDATE public.quotations AS q
  SET customer_response_status = p_decision,
      customer_responded_at = pg_catalog.now(),
      customer_responded_by = auth.uid(),
      customer_response_note = NULLIF(pg_catalog.btrim(p_note), '')
  WHERE q.id = p_quotation_id
    AND q.customer_response_status = 'awaiting_response'
    AND EXISTS (
      SELECT 1
      FROM public.clients AS c
      WHERE c.id = q.client_id
        AND c.user_id = auth.uid()
    )
  RETURNING q.* INTO v_quote;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This quotation is not available for response or has already been answered';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_quote.id,
    'customer_response_status', v_quote.customer_response_status,
    'customer_responded_at', v_quote.customer_responded_at,
    'customer_responded_by', v_quote.customer_responded_by,
    'customer_response_note', v_quote.customer_response_note
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.respond_to_customer_quotation(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_customer_quotation(uuid, text, text) TO authenticated;

-- Notify customers only when staff explicitly mark a quotation as shared.
CREATE OR REPLACE FUNCTION public.notify_customer_quotation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  cid uuid;
BEGIN
  IF NEW.customer_response_status IS DISTINCT FROM 'awaiting_response' THEN
    RETURN NEW;
  END IF;

  cid := NEW.client_id;
  IF cid IS NULL THEN
    SELECT id INTO cid
    FROM public.clients
    WHERE phone = NEW.client_phone
    LIMIT 1;
  END IF;

  IF cid IS NOT NULL THEN
    PERFORM public.notify_customer(
      cid,
      'quotation',
      'Quotation ready',
      'Quotation ' || NEW.quotation_number || ' for ' || NEW.service_name || ' is ready to view.',
      '/portal/documents'
    );
  END IF;

  RETURN NEW;
END;
$function$;
