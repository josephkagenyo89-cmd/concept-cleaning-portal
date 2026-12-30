-- Connect procurement supplier invoices to the existing Accounting expenses/payables ledger.
-- A supplier invoice is represented by one expenses row; the existing approval,
-- payment and double-entry journal workflows remain the single source of truth.
BEGIN;

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS supplier_invoice_number text,
  ADD COLUMN IF NOT EXISTS supplier_invoice_date date,
  ADD COLUMN IF NOT EXISTS grn_id uuid REFERENCES public.goods_received_notes(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS expenses_supplier_invoice_unique
  ON public.expenses (supplier_id, lower(btrim(supplier_invoice_number)))
  WHERE supplier_id IS NOT NULL AND supplier_invoice_number IS NOT NULL;

INSERT INTO public.accounting_accounts(code,name,account_type,is_control_account,is_system_account,description)
VALUES ('1300','Inventory – Cleaning Supplies & Goods','asset',true,true,'Inventory recognised when supplier invoice is approved against accepted GRN quantities')
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION public.accounting_post_approved_expense()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE expense_code text;
BEGIN
  IF TG_OP <> 'UPDATE' OR OLD.approval_status <> 'pending_approval'
     OR NEW.approval_status <> 'approved' THEN RETURN NEW; END IF;
  expense_code := CASE
    WHEN NEW.category = 'inventory_purchase' THEN '1300'
    WHEN NEW.category = 'equipment' THEN '1500'
    WHEN NEW.category = 'cleaning_chemicals' THEN '5000'
    WHEN NEW.category IN ('fuel','transport') THEN '5300'
    WHEN NEW.category = 'staff_payment' THEN '5100'
    WHEN NEW.category = 'marketing' THEN '5600'
    WHEN NEW.category = 'rent' THEN '5400'
    WHEN NEW.category = 'utilities' THEN '5500'
    WHEN NEW.category = 'repairs' THEN '5700'
    ELSE '6100'
  END;
  PERFORM public.accounting_create_posted_journal(
    NEW.date,COALESCE(NEW.description,'Approved expense'),'expense',NEW.id,
    NEW.created_by,NEW.approved_by,
    COALESCE(NEW.payment_reference,NEW.receipt_reference,NEW.supplier_invoice_number),
    jsonb_build_array(
      jsonb_build_object('account_code',expense_code,'debit',NEW.amount,'credit',0,'description',NEW.category),
      jsonb_build_object('account_code','2000','debit',0,'credit',NEW.amount,'description','Accounts payable')
    )
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_procurement_supplier_invoice(
  p_supplier_id uuid,p_lpo_id uuid,p_grn_id uuid,p_invoice_number text,
  p_invoice_date date,p_amount numeric,p_description text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_lpo public.lpos%ROWTYPE;
  v_grn public.goods_received_notes%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_grn_value numeric(18,2);
  v_id uuid;
  v_number text := NULLIF(BTRIM(p_invoice_number),'');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may record supplier invoices';
  END IF;
  IF v_number IS NULL OR p_invoice_date IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invoice number, date and a positive amount are required';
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
  SELECT COALESCE(SUM(accepted_quantity * unit_cost),0) INTO v_grn_value
  FROM public.goods_received_note_lines WHERE grn_id=p_grn_id;
  IF v_grn_value <= 0 THEN RAISE EXCEPTION 'The posted GRN has no accepted value to invoice'; END IF;
  IF p_amount > v_grn_value + 0.01 THEN
    RAISE EXCEPTION 'Invoice exceeds accepted GRN value (%). Resolve the quantity or price variance first.',v_grn_value;
  END IF;
  IF p_amount > v_lpo.total_amount + 0.01 THEN RAISE EXCEPTION 'Invoice exceeds the approved LPO value'; END IF;
  IF EXISTS(SELECT 1 FROM public.expenses WHERE supplier_id=p_supplier_id AND lower(btrim(supplier_invoice_number))=lower(v_number)) THEN
    RAISE EXCEPTION 'This supplier invoice number has already been recorded';
  END IF;
  INSERT INTO public.expenses(date,amount,category,description,created_by,supplier_name,
    receipt_reference,payment_method,approval_status,supplier_id,lpo_id,
    supplier_invoice_number,supplier_invoice_date,grn_id)
  VALUES(p_invoice_date,p_amount,'inventory_purchase',
    COALESCE(NULLIF(BTRIM(p_description),''),'Supplier invoice '||v_number),
    auth.uid(),v_supplier.name,v_number,'bank','pending_approval',
    p_supplier_id,p_lpo_id,v_number,p_invoice_date,p_grn_id)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_procurement_supplier_invoice(uuid,uuid,uuid,text,date,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_procurement_supplier_invoice(uuid,uuid,uuid,text,date,numeric,text) TO authenticated;

COMMIT;
