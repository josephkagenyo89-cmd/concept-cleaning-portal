-- Ensure booking invoices and receipts use the approved booking total.
-- A pending discount is never applied until its separate discount approval is resolved.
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
  invoice_amount numeric;
  salesperson_name text;
  salesperson_role text;
BEGIN
  IF NEW.status NOT IN ('completed', 'fully_confirmed')
     OR NEW.staff_signature IS NULL
     OR NEW.discount_approval_status = 'pending' THEN
    RETURN NEW;
  END IF;

  invoice_amount := CASE
    WHEN NEW.discount_approval_status = 'approved'
      THEN COALESCE(NEW.price, NEW.subtotal, 0)
    ELSE COALESCE(NEW.subtotal, NEW.price, 0)
  END;

  SELECT id, invoice_number INTO existing_id, existing_number
  FROM public.invoices
  WHERE booking_id = NEW.id
  ORDER BY created_at DESC
  LIMIT 1;

  salesperson_name := COALESCE(NEW.salesperson_name, NEW.created_by_name, NEW.staff_signed_name, 'Administrator');
  salesperson_role := COALESCE(NEW.salesperson_role, NEW.created_by_role, 'admin');
  use_discount := NEW.discount_approval_status = 'approved'
                  AND COALESCE(NEW.discount_amount, 0) > 0;

  IF existing_id IS NOT NULL THEN
    UPDATE public.invoices
       SET amount = CASE WHEN payment_status IN ('pending_approval', 'unpaid') THEN invoice_amount ELSE amount END,
           subtotal = CASE WHEN payment_status IN ('pending_approval', 'unpaid') THEN NEW.subtotal ELSE subtotal END,
           discount_amount = CASE WHEN payment_status IN ('pending_approval', 'unpaid') AND use_discount THEN NEW.discount_amount
                                  WHEN payment_status IN ('pending_approval', 'unpaid') THEN 0 ELSE discount_amount END,
           discount_reason = CASE WHEN payment_status IN ('pending_approval', 'unpaid') AND use_discount THEN NEW.discount_reason
                                  WHEN payment_status IN ('pending_approval', 'unpaid') THEN NULL ELSE discount_reason END,
           discount_approval_comment = CASE WHEN payment_status IN ('pending_approval', 'unpaid') AND use_discount THEN NEW.discount_approval_comment
                                            WHEN payment_status IN ('pending_approval', 'unpaid') THEN NULL ELSE discount_approval_comment END,
           payment_status = CASE WHEN payment_status = 'pending_approval' THEN 'unpaid' ELSE payment_status END,
           updated_at = now()
     WHERE id = existing_id;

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
      WHERE booking_id = NEW.id AND invoice_id = existing_id AND document_type = 'invoice'
    ) THEN
      INSERT INTO public.documents (
        document_type, document_number, client_name, client_phone, client_location,
        service_name, amount, line_items, payment_status, created_by,
        created_by_name, created_by_role, booking_id, invoice_id, client_id, status
      )
      SELECT 'invoice', existing_number, NEW.client_name, NEW.client_phone, NEW.location,
        COALESCE(i.service, 'Cleaning Service'), i.amount, COALESCE(i.line_items, '[]'::jsonb),
        CASE WHEN i.payment_status = 'paid' THEN 'Paid'
             WHEN i.payment_status = 'partial' THEN 'Partial' ELSE 'Unpaid' END,
        COALESCE(NEW.last_modified_by, auth.uid()), salesperson_name, salesperson_role,
        NEW.id, existing_id, NEW.client_id, 'issued'
      FROM public.invoices i WHERE i.id = existing_id;
    ELSE
      UPDATE public.documents d
         SET amount = i.amount,
             line_items = COALESCE(i.line_items, '[]'::jsonb)
        FROM public.invoices i
       WHERE d.invoice_id = i.id
         AND i.id = existing_id
         AND d.document_type = 'invoice';
    END IF;
    RETURN NEW;
  END IF;

  SELECT s.name INTO primary_service
  FROM public.services s
  WHERE s.id = NEW.service_id;
  primary_service := COALESCE(primary_service, 'Cleaning Service');

  inv_num := 'CCS-INV-' || nextval('public.invoice_number_seq')::text;

  INSERT INTO public.invoices (
    invoice_number, client_name, client_phone, client_id, booking_id,
    service, amount, date, payment_status, created_by, line_items,
    salesperson_id, salesperson_name, salesperson_role, notes,
    subtotal, discount_amount, discount_reason, discount_approval_comment
  ) VALUES (
    inv_num, NEW.client_name, NEW.client_phone, NEW.client_id, NEW.id,
    primary_service, invoice_amount, CURRENT_DATE, 'unpaid',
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
  SELECT 'invoice', inv_num, NEW.client_name, NEW.client_phone, NEW.location,
    primary_service, invoice_amount, COALESCE(NEW.line_items, '[]'::jsonb), 'Unpaid',
    COALESCE(NEW.last_modified_by, auth.uid(), NEW.agent_id),
    salesperson_name, salesperson_role, NEW.id, i.id, NEW.client_id, 'issued'
  FROM public.invoices i
  WHERE i.booking_id = NEW.id AND i.invoice_number = inv_num;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_booking_invoice_paid_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_invoice_total numeric;
BEGIN
  IF NEW.discount_approval_status = 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT amount INTO v_invoice_total
  FROM public.invoices
  WHERE booking_id = NEW.id
  ORDER BY created_at DESC
  LIMIT 1;

  v_invoice_total := COALESCE(
    v_invoice_total,
    CASE WHEN NEW.discount_approval_status = 'approved'
      THEN COALESCE(NEW.price, NEW.subtotal, 0)
      ELSE COALESCE(NEW.subtotal, NEW.price, 0)
    END
  );

  IF NEW.amount_paid IS NOT NULL
     AND NEW.amount_paid >= v_invoice_total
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
  v_invoice_number text;
  v_receipt_id uuid;
  v_receipt_number text;
  v_booking_total numeric;
  v_amount_due numeric;
  v_service_name text;
  v_income_id uuid;
  v_reference text;
  v_receipt public.documents%ROWTYPE;
  v_created_by_name text;
  v_receipt_lines jsonb;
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
  IF v_booking.discount_approval_status = 'pending' THEN
    RAISE EXCEPTION 'Resolve the pending discount approval before collecting booking payment';
  END IF;

  v_booking_total := CASE
    WHEN v_booking.discount_approval_status = 'approved'
      THEN COALESCE(v_booking.price, v_booking.subtotal, 0)
    ELSE COALESCE(v_booking.subtotal, v_booking.price, 0)
  END;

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
      v_booking.client_id, v_booking.id, v_service_name, v_booking_total,
      CURRENT_DATE, 'unpaid', auth.uid(), COALESCE(v_booking.line_items, '[]'::jsonb),
      v_booking.salesperson_id, v_booking.salesperson_name, v_booking.salesperson_role,
      'Auto-generated during booking payment collection',
      v_booking.subtotal,
      CASE WHEN v_booking.discount_approval_status = 'approved' THEN COALESCE(v_booking.discount_amount, 0) ELSE 0 END,
      CASE WHEN v_booking.discount_approval_status = 'approved' THEN v_booking.discount_reason ELSE NULL END
    ) RETURNING * INTO v_invoice;
  ELSIF v_invoice.payment_status IN ('pending_approval', 'unpaid') THEN
    UPDATE public.invoices
       SET amount = v_booking_total,
           subtotal = v_booking.subtotal,
           discount_amount = CASE WHEN v_booking.discount_approval_status = 'approved' THEN COALESCE(v_booking.discount_amount, 0) ELSE 0 END,
           discount_reason = CASE WHEN v_booking.discount_approval_status = 'approved' THEN v_booking.discount_reason ELSE NULL END,
           payment_status = 'unpaid',
           updated_at = now()
     WHERE id = v_invoice.id
     RETURNING * INTO v_invoice;
  ELSE
    -- Preserve a legacy approved/partial invoice as the authoritative amount.
    v_booking_total := COALESCE(v_invoice.amount, v_booking_total);
  END IF;

  IF v_invoice.payment_status IN ('cancelled', 'void', 'rejected') THEN
    RAISE EXCEPTION 'Cannot collect payment against a cancelled or rejected booking invoice';
  END IF;

  v_amount_due := GREATEST(v_booking_total - COALESCE(v_booking.amount_paid, 0), 0);

  IF v_amount_due <= 0 THEN
    SELECT * INTO v_receipt
    FROM public.documents
    WHERE booking_id = p_booking_id AND document_type = 'receipt'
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

  UPDATE public.bookings
     SET amount_paid = v_booking_total,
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

  UPDATE public.accounting_approvals
     SET status = 'cancelled',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = 'Booking payment recorded directly from Booking Details; invoice approval is not required.'
   WHERE entity_type = 'invoice'
     AND entity_id = v_invoice.id
     AND status = 'pending_approval';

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

  IF v_amount_due < v_booking_total THEN
    v_receipt_lines := jsonb_build_array(jsonb_build_object(
      'name', 'Outstanding balance payment',
      'description', v_service_name,
      'quantity', 1,
      'unitPrice', v_amount_due,
      'total', v_amount_due
    ));
  ELSE
    v_receipt_lines := COALESCE(
      NULLIF(v_booking.line_items, '[]'::jsonb),
      jsonb_build_array(jsonb_build_object(
        'name', v_service_name,
        'quantity', COALESCE(v_booking.quantity, '1'),
        'unitPrice', v_amount_due,
        'total', v_amount_due
      ))
    );
  END IF;

  v_receipt_number := 'CCS-RCP-' || nextval('public.receipt_number_seq')::text;
  v_created_by_name := COALESCE(
    v_booking.last_modified_by_name,
    v_booking.staff_signed_name,
    v_booking.created_by_name,
    'Administrator'
  );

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
    v_booking.client_id, 'issued', v_receipt_lines, p_payment_method,
    v_reference, now(), v_invoice.invoice_number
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