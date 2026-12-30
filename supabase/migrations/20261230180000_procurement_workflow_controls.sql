-- Tighten procurement approvals, GRN posting permissions and supplier invoice matching.
-- Additive migration: preserves existing procurement, stock and accounting records.

BEGIN;

-- LPO approval is a separate controlled decision. Authorised admins may
-- approve LPOs they created; the decision remains recorded in the approval audit fields.
CREATE OR REPLACE FUNCTION public.decide_procurement_lpo(
  p_lpo_id uuid,
  p_approve boolean,
  p_reason text DEFAULT NULL
) RETURNS public.lpos
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_lpo public.lpos%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorised to approve purchase orders';
  END IF;

  SELECT * INTO v_lpo
  FROM public.lpos
  WHERE id = p_lpo_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF NOT p_approve AND NULLIF(btrim(COALESCE(p_reason,'')),'') IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;
  IF v_lpo.approval_status NOT IN ('pending','draft','pending_approval') THEN
    RAISE EXCEPTION 'Only pending purchase orders can be decided';
  END IF;
  UPDATE public.lpos
  SET approval_status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      approved_by = CASE WHEN p_approve THEN auth.uid() ELSE NULL END,
      approved_at = CASE WHEN p_approve THEN now() ELSE NULL END,
      notes = CASE WHEN NOT p_approve AND NULLIF(btrim(p_reason),'') IS NOT NULL
                   THEN concat_ws(E'\\n', notes, 'Rejection reason: ' || btrim(p_reason))
                   ELSE notes END
  WHERE id = p_lpo_id
  RETURNING * INTO v_lpo;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_approve THEN 'purchase_order_approved' ELSE 'purchase_order_rejected' END,
    'lpo',
    p_lpo_id,
    jsonb_build_object('reason', NULLIF(btrim(p_reason),''), 'self_approval_allowed', true)
  );

  RETURN v_lpo;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_procurement_lpo(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_procurement_lpo(uuid,boolean,text) TO authenticated;

-- The GRN posting RPC must be callable only by authenticated admins.
-- SECURITY DEFINER is retained because receipt movements are intentionally
-- blocked from direct client inserts; the function validates the admin itself.
REVOKE ALL ON FUNCTION public.post_goods_received_note(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_goods_received_note(uuid) TO authenticated;

-- Add an explicit purchase classification so inventory, equipment and service
-- purchases are not all forced into the inventory asset account.
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS procurement_purchase_type text;

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_procurement_purchase_type_check;
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_procurement_purchase_type_check
  CHECK (procurement_purchase_type IS NULL OR procurement_purchase_type IN
    ('inventory','equipment_asset','cleaning_chemicals','office_supplies','service','repair','other'));

-- Replace the invoice matching RPC. Invoice value is checked against all posted
-- GRNs for the LPO, less invoices already recorded against that LPO. This
-- supports staged deliveries while preventing cumulative over-invoicing.
CREATE OR REPLACE FUNCTION public.record_procurement_supplier_invoice(
  p_supplier_id uuid,
  p_lpo_id uuid,
  p_grn_id uuid,
  p_invoice_number text,
  p_invoice_date date,
  p_amount numeric,
  p_description text DEFAULT NULL,
  p_purchase_type text DEFAULT 'inventory'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_lpo public.lpos%ROWTYPE;
  v_grn public.goods_received_notes%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_accepted_value numeric(18,2);
  v_previously_invoiced numeric(18,2);
  v_id uuid;
  v_number text := NULLIF(BTRIM(p_invoice_number),'');
  v_category text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may record supplier invoices';
  END IF;
  IF v_number IS NULL OR p_invoice_date IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invoice number, date and a positive amount are required';
  END IF;
  IF p_purchase_type NOT IN ('inventory','equipment_asset','cleaning_chemicals','office_supplies','service','repair','other') THEN
    RAISE EXCEPTION 'Select a valid purchase classification';
  END IF;

  SELECT * INTO v_lpo FROM public.lpos WHERE id=p_lpo_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF v_lpo.supplier_id <> p_supplier_id THEN RAISE EXCEPTION 'Supplier does not match the purchase order'; END IF;
  IF v_lpo.approval_status <> 'approved' THEN RAISE EXCEPTION 'Only an approved LPO can be invoiced'; END IF;

  SELECT * INTO v_supplier FROM public.suppliers WHERE id=p_supplier_id AND is_active=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active supplier not found'; END IF;

  SELECT * INTO v_grn FROM public.goods_received_notes WHERE id=p_grn_id FOR UPDATE;
  IF NOT FOUND OR v_grn.status <> 'posted' THEN RAISE EXCEPTION 'A posted GRN is required before supplier invoice matching'; END IF;
  IF v_grn.lpo_id <> p_lpo_id OR v_grn.supplier_id <> p_supplier_id THEN
    RAISE EXCEPTION 'GRN, supplier and LPO do not match';
  END IF;

  SELECT COALESCE(SUM(gl.accepted_quantity * gl.unit_cost),0)
  INTO v_accepted_value
  FROM public.goods_received_note_lines gl
  JOIN public.goods_received_notes gh ON gh.id=gl.grn_id
  WHERE gh.lpo_id=p_lpo_id AND gh.status='posted';

  SELECT COALESCE(SUM(e.amount),0)
  INTO v_previously_invoiced
  FROM public.expenses e
  WHERE e.lpo_id=p_lpo_id
    AND e.supplier_id=p_supplier_id
    AND e.supplier_invoice_number IS NOT NULL
    AND COALESCE(e.approval_status,'') <> 'rejected';

  IF v_accepted_value <= 0 THEN
    RAISE EXCEPTION 'The LPO has no accepted goods value available for invoicing';
  END IF;
  IF v_previously_invoiced + p_amount > v_accepted_value + 0.01 THEN
    RAISE EXCEPTION 'Invoice exceeds the remaining accepted value. Accepted: %, already invoiced: %, this invoice: %',
      v_accepted_value, v_previously_invoiced, p_amount;
  END IF;
  IF v_previously_invoiced + p_amount > v_lpo.total_amount + 0.01 THEN
    RAISE EXCEPTION 'Cumulative supplier invoices exceed the approved LPO value';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.expenses
    WHERE supplier_id=p_supplier_id
      AND lower(btrim(supplier_invoice_number))=lower(v_number)
  ) THEN
    RAISE EXCEPTION 'This supplier invoice number has already been recorded';
  END IF;

  v_category := CASE p_purchase_type
    WHEN 'inventory' THEN 'inventory_purchase'
    WHEN 'equipment_asset' THEN 'equipment'
    WHEN 'cleaning_chemicals' THEN 'cleaning_chemicals'
    WHEN 'office_supplies' THEN 'office_supplies'
    WHEN 'service' THEN 'services'
    WHEN 'repair' THEN 'repairs'
    ELSE 'other'
  END;

  INSERT INTO public.expenses(
    date,amount,category,description,created_by,supplier_name,receipt_reference,
    payment_method,approval_status,supplier_id,lpo_id,supplier_invoice_number,
    supplier_invoice_date,grn_id,procurement_purchase_type
  ) VALUES (
    p_invoice_date,p_amount,v_category,
    COALESCE(NULLIF(BTRIM(p_description),''),'Supplier invoice '||v_number),
    auth.uid(),v_supplier.name,v_number,'bank','pending_approval',
    p_supplier_id,p_lpo_id,v_number,p_invoice_date,p_grn_id,p_purchase_type
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_procurement_supplier_invoice(uuid,uuid,uuid,text,date,numeric,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_procurement_supplier_invoice(uuid,uuid,uuid,text,date,numeric,text,text) TO authenticated;

COMMIT;
