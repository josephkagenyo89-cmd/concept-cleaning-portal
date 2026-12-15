-- Booking-only invoice and payment flow:
-- * create the booking invoice when staff sign-off is saved
-- * booking invoices do not enter the invoice approval queue
-- * Mark Paid records the payment and issues a receipt in one transaction
-- Other invoice and accounting approval workflows remain unchanged.

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_date timestamptz,
  ADD COLUMN IF NOT EXISTS invoice_number text;

CREATE OR REPLACE FUNCTION public.auto_create_invoice_on_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  inv_num text;
  existing_id uuid;
  existing_number text;
  primary_service text;
  use_discount boolean;
  salesperson_name text;
  salesperson_role text;
BEGIN
  -- A booking invoice is created only after service completion and internal staff sign-off.
  IF NEW.status NOT IN ('completed', 'fully_confirmed')
     OR NEW.staff_signature IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id, invoice_number
    INTO existing_id, existing_number
  FROM public.invoices
  WHERE booking_id = NEW.id
  ORDER BY created_at DESC
  LIMIT 1;

  salesperson_name := COALESCE(NEW.salesperson_name, NEW.created_by_name, NEW.staff_signed_name, 'Administrator');
  salesperson_role := COALESCE(NEW.salesperson_role, NEW.created_by_role, 'admin');

  IF existing_id IS NOT NULL THEN
    -- Migrate only this booking's old invoice state out of the approval queue.
    UPDATE public.invoices
       SET payment_status = 'unpaid',
           updated_at = now()
     WHERE id = existing_id
       AND payment_status = 'pending_approval';

    UPDATE public.accounting_approvals
       SET status = 'cancelled',
           decided_by = COALESCE(auth.uid(), NEW.last_modified_by),
           decided_at = now(),
           decision_note = 'Booking invoices are issued without a separate invoice approval.'
     WHERE entity_type = 'invoice'
       AND entity_id = existing_id
       AND status = 'pending_approval';

    IF NOT EXISTS (
      SELECT 1 FROM public.documents
      WHERE booking_id = NEW.id
        AND invoice_id = existing_id
        AND document_type = 'invoice'
    ) THEN
      INSERT INTO public.documents (
        document_type, document_number, client_name, client_phone, client_location,
        service_name, amount, line_items, payment_status, created_by,
        created_by_name, created_by_role, booking_id, invoice_id, client_id, status
      )
      SELECT
        'invoice', existing_number, NEW.client_name, NEW.client_phone, NEW.location,
        COALESCE(i.service, 'Cleaning Service'), i.amount, COALESCE(i.line_items, '[]'::jsonb),
        CASE WHEN i.payment_status = 'paid' THEN 'Paid' ELSE 'Unpaid' END,
        COALESCE(NEW.last_modified_by, auth.uid()), salesperson_name, salesperson_role,
        NEW.id, existing_id, NEW.client_id, 'issued'
      FROM public.invoices i
      WHERE i.id = existing_id;
    END IF;
    RETURN NEW;
  END IF;

  SELECT s.name INTO primary_service
  FROM public.services s
  WHERE s.id = NEW.service_id;

  primary_service := COALESCE(primary_service, 'Cleaning Service');
  inv_num := 'CCS-INV-' || nextval('public.invoice_number_seq')::text;
  use_discount := NEW.discount_approval_status = 'approved'
                  AND COALESCE(NEW.discount_amount, 0) > 0;

  INSERT INTO public.invoices (
    invoice_number, client_name, client_phone, client_id, booking_id,
    service, amount, date, payment_status, created_by, line_items,
    salesperson_id, salesperson_name, salesperson_role, notes,
    subtotal, discount_amount, discount_reason, discount_approval_comment
  ) VALUES (
    inv_num, NEW.client_name, NEW.client_phone, NEW.client_id, NEW.id,
    primary_service, NEW.price, CURRENT_DATE, 'unpaid',
    COALESCE(NEW.last_modified_by, auth.uid(), NEW.agent_id),
    COALESCE(NEW.line_items, '[]'::jsonb),
    NEW.salesperson_id, salesperson_name, salesperson_role,
    'Auto-generated after staff sign-off for booking ' || NEW.id::text,
    NEW.subtotal,
    CASE WHEN use_discount THEN NEW.discount_amount ELSE 0 END,
    CASE WHEN use_discount THEN NEW.discount_reason ELSE NULL END,
    CASE WHEN use_discount THEN NEW.discount_approval_comment ELSE NULL END
  );

  INSERT INTO public.documents (
    document_type, document_number, client_name, client_phone, client_location,
    service_name, amount, line_items, payment_status, created_by,
    created_by_name, created_by_role, booking_id, invoice_id, client_id, status
  )
  SELECT
    'invoice', inv_num, NEW.client_name, NEW.client_phone, NEW.location,
    primary_service, NEW.price, COALESCE(NEW.line_items, '[]'::jsonb), 'Unpaid',
    COALESCE(NEW.last_modified_by, auth.uid(), NEW.agent_id),
    salesperson_name, salesperson_role, NEW.id, i.id, NEW.client_id, 'issued'
  FROM public.invoices i
  WHERE i.booking_id = NEW.id
    AND i.invoice_number = inv_num;

  RETURN NEW;
END;
$function$;

-- When a booking is marked paid, synchronise its linked invoice from inside a
-- booking trigger. The nested update remains compatible with the accounting
-- ledger's posted-source protection and keeps all other invoice flows intact.
CREATE OR REPLACE FUNCTION public.sync_booking_invoice_paid_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NEW.amount_paid IS NOT NULL
     AND NEW.price IS NOT NULL
     AND NEW.amount_paid >= NEW.price
     AND COALESCE(OLD.amount_paid, 0) < NEW.amount_paid THEN
    UPDATE public.invoices
       SET payment_status = 'paid',
           payment_method = NEW.payment_method,
           payment_reference = NEW.payment_reference,
           mpesa_code = CASE WHEN NEW.payment_method = 'mpesa' THEN NEW.payment_reference ELSE NULL END,
           payment_date = COALESCE(NEW.payment_date, now()),
           updated_at = now()
     WHERE booking_id = NEW.id
       AND payment_status <> 'paid';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_booking_invoice_paid_status ON public.bookings;
CREATE TRIGGER trg_sync_booking_invoice_paid_status
AFTER UPDATE OF amount_paid, payment_method, payment_reference, payment_date
ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.sync_booking_invoice_paid_status();

-- Existing booking invoices no longer wait in the invoice approval queue.
UPDATE public.invoices
   SET payment_status = 'unpaid',
       updated_at = now()
 WHERE booking_id IS NOT NULL
   AND payment_status = 'pending_approval';

UPDATE public.accounting_approvals a
   SET status = 'cancelled',
       decided_at = now(),
       decision_note = 'Booking invoices are issued without a separate invoice approval.'
 WHERE a.entity_type = 'invoice'
   AND a.status = 'pending_approval'
   AND EXISTS (
     SELECT 1 FROM public.invoices i
     WHERE i.id = a.entity_id
       AND i.booking_id IS NOT NULL
       AND i.payment_status = 'unpaid'
   );

CREATE OR REPLACE FUNCTION public.collect_booking_payment(
  p_booking_id uuid,
  p_payment_method text,
  p_payment_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_invoice_id uuid;
  v_invoice_number text;
  v_receipt_id uuid;
  v_receipt_number text;
  v_amount_due numeric;
  v_service_name text;
  v_income_id uuid;
  v_reference text;
  v_receipt public.documents%ROWTYPE;
  v_created_by_name text;
BEGIN
  IF NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to collect booking payment';
  END IF;

  v_reference := NULLIF(TRIM(p_payment_reference), '');

  IF p_payment_method IS NULL OR p_payment_method NOT IN ('mpesa', 'cash', 'bank') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  IF p_payment_method IN ('mpesa', 'bank') AND v_reference IS NULL THEN
    RAISE EXCEPTION 'Payment reference is required for M-Pesa and Bank payments';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.status NOT IN ('completed', 'fully_confirmed')
     OR v_booking.staff_signature IS NULL THEN
    RAISE EXCEPTION 'The booking must be completed and signed by staff before payment can be recorded';
  END IF;

  v_amount_due := GREATEST(COALESCE(v_booking.price, 0) - COALESCE(v_booking.amount_paid, 0), 0);

  -- Idempotent recovery: if the payment already completed, return its saved receipt.
  IF v_amount_due <= 0 THEN
    SELECT * INTO v_receipt
    FROM public.documents
    WHERE booking_id = p_booking_id
      AND document_type = 'receipt'
    ORDER BY created_at DESC
    LIMIT 1;
    IF v_receipt.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'success', true, 'booking_id', p_booking_id,
        'receipt_id', v_receipt.id, 'receipt_number', v_receipt.document_number,
        'invoice_number', v_receipt.invoice_number,
        'amount_paid', v_receipt.amount, 'already_recorded', true
      );
    END IF;
    RAISE EXCEPTION 'Booking has no outstanding balance, but no receipt was found. Contact an administrator.';
  END IF;

  IF p_payment_method = 'mpesa' AND EXISTS (
    SELECT 1 FROM public.income_records
    WHERE UPPER(TRIM(COALESCE(mpesa_code, ''))) = UPPER(TRIM(v_reference))
  ) THEN
    RAISE EXCEPTION 'This M-Pesa transaction code has already been recorded';
  END IF;

  SELECT s.name INTO v_service_name
  FROM public.services s
  WHERE s.id = v_booking.service_id;
  v_service_name := COALESCE(v_service_name, 'Cleaning Service');

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE booking_id = p_booking_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_invoice.id IS NULL THEN
    v_invoice_number := 'CCS-INV-' || nextval('public.invoice_number_seq')::text;
    INSERT INTO public.invoices (
      invoice_number, client_name, client_phone, client_id, booking_id,
      service, amount, date, payment_status, created_by, line_items,
      salesperson_id, salesperson_name, salesperson_role, notes,
      subtotal, discount_amount, discount_reason
    ) VALUES (
      v_invoice_number, v_booking.client_name, v_booking.client_phone,
      v_booking.client_id, v_booking.id, v_service_name, v_booking.price,
      CURRENT_DATE, 'unpaid', auth.uid(), COALESCE(v_booking.line_items, '[]'::jsonb),
      v_booking.salesperson_id, v_booking.salesperson_name, v_booking.salesperson_role,
      'Auto-generated during booking payment collection',
      v_booking.subtotal, COALESCE(v_booking.discount_amount, 0), v_booking.discount_reason
    ) RETURNING * INTO v_invoice;
  END IF;

  IF v_invoice.payment_status IN ('cancelled', 'void', 'rejected') THEN
    RAISE EXCEPTION 'Cannot collect payment against a cancelled or rejected booking invoice';
  END IF;

  IF COALESCE(v_invoice.amount, 0) <> COALESCE(v_booking.price, 0) THEN
    RAISE EXCEPTION 'Invoice amount does not match the booking final price';
  END IF;

  -- Set the booking payment first; the booking trigger updates the linked invoice
  -- to Paid inside the same database transaction.
  UPDATE public.bookings
     SET amount_paid = v_booking.price,
         payment_method = p_payment_method,
         payment_reference = v_reference,
         mpesa_code = CASE WHEN p_payment_method = 'mpesa' THEN v_reference ELSE mpesa_code END,
         payment_date = now(),
         last_modified_by = auth.uid(),
         last_modified_at = now()
   WHERE id = p_booking_id;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = v_invoice.id
  FOR UPDATE;

  IF v_invoice.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'The linked booking invoice could not be marked Paid';
  END IF;

  -- Cancel any legacy invoice approval request; the payment receipt is not gated by it.
  UPDATE public.accounting_approvals
     SET status = 'cancelled',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = 'Booking payment recorded directly from Booking Details; invoice approval is not required.'
   WHERE entity_type = 'invoice'
     AND entity_id = v_invoice.id
     AND status = 'pending_approval';

  -- Preserve the existing accounting income submission/audit workflow.
  SELECT id INTO v_income_id
  FROM public.income_records
  WHERE invoice_id = v_invoice.id
  LIMIT 1;

  IF v_income_id IS NULL THEN
    INSERT INTO public.income_records (
      date, amount, description, service, payment_method, source,
      booking_id, invoice_id, created_by, client_id, mpesa_code,
      payment_reference, status
    ) VALUES (
      CURRENT_DATE, v_amount_due,
      'Payment for completed booking ' || v_booking.id::text,
      v_service_name, p_payment_method, 'client_payment',
      v_booking.id, v_invoice.id, auth.uid(), v_booking.client_id,
      CASE WHEN p_payment_method = 'mpesa' THEN v_reference ELSE NULL END,
      v_reference, 'pending_approval'
    ) RETURNING id INTO v_income_id;
  END IF;

  v_receipt_number := 'CCS-RCP-' || nextval('public.receipt_number_seq')::text;
  v_created_by_name := COALESCE(v_booking.last_modified_by_name, v_booking.staff_signed_name, v_booking.created_by_name, 'Administrator');

  INSERT INTO public.documents (
    document_type, document_number, client_name, client_phone, client_location,
    service_name, quantity, unit_price, amount, description, payment_status,
    created_by, created_by_name, created_by_role, booking_id, invoice_id,
    client_id, status, line_items, payment_method, payment_reference,
    payment_date, invoice_number
  ) VALUES (
    'receipt', v_receipt_number, v_booking.client_name, v_booking.client_phone,
    v_booking.location, v_service_name, COALESCE(v_booking.quantity, '1'),
    v_amount_due, v_amount_due,
    'Payment received for booking ' || COALESCE(v_booking.booking_code, v_booking.id::text),
    'Paid', auth.uid(), v_created_by_name, 'admin', v_booking.id, v_invoice.id,
    v_booking.client_id, 'issued',
    COALESCE(NULLIF(v_booking.line_items, '[]'::jsonb),
      jsonb_build_array(jsonb_build_object(
        'name', v_service_name, 'quantity', COALESCE(v_booking.quantity, '1'),
        'unitPrice', v_amount_due, 'total', v_amount_due
      ))),
    p_payment_method, v_reference, now(), v_invoice.invoice_number
  ) RETURNING id INTO v_receipt_id;

  RETURN jsonb_build_object(
    'success', true,
    'booking_id', p_booking_id,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'income_id', v_income_id,
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_number,
    'amount_paid', v_amount_due,
    'amount_due', 0,
    'payment_method', p_payment_method,
    'payment_reference', v_reference
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.collect_booking_payment(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.collect_booking_payment(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.collect_booking_payment(uuid, text, text) TO authenticated;
