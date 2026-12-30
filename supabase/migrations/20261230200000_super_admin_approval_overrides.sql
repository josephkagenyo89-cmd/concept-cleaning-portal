-- Grant Super Admins universal approval override for core document queues.
-- Ordinary Admins retain existing self-approval restrictions.
-- This migration changes approval decisions only; it does not grant payment execution
-- or unrestricted editing rights.

BEGIN;

CREATE OR REPLACE FUNCTION public.approve_purchase_requisition(
  p_id uuid,
  p_approve boolean,
  p_reason text DEFAULT NULL
) RETURNS public.purchase_requisitions
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v public.purchase_requisitions%ROWTYPE;
  v_super_admin boolean;
  v_reason text := NULLIF(btrim(p_reason), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorised';
  END IF;
  v_super_admin := public.has_role(auth.uid(), 'super_admin'::public.app_role);

  IF NOT p_approve AND v_reason IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  SELECT * INTO v
  FROM public.purchase_requisitions
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND OR v.status NOT IN ('pending','draft') THEN
    RAISE EXCEPTION 'Only draft or pending requisitions can be decided';
  END IF;
  IF v.requested_by = auth.uid() AND p_approve AND NOT v_super_admin THEN
    RAISE EXCEPTION 'Only a Super Admin may approve their own requisition';
  END IF;

  UPDATE public.purchase_requisitions
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      approved_by = CASE WHEN p_approve THEN auth.uid() ELSE NULL END,
      approved_at = CASE WHEN p_approve THEN now() ELSE NULL END,
      rejection_reason = CASE WHEN p_approve THEN NULL ELSE v_reason END,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_approve THEN 'purchase_requisition_approved' ELSE 'purchase_requisition_rejected' END,
    'purchase_requisition',
    p_id,
    jsonb_build_object('reason', v_reason, 'super_admin_override', v_super_admin AND v.requested_by = auth.uid())
  );

  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.commercial_contract_decide(
  p_contract_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_contract public.service_contracts%ROWTYPE;
  v_super_admin boolean;
  v_note text := NULLIF(btrim(COALESCE(p_note,'')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  v_super_admin := public.has_role(auth.uid(), 'super_admin'::public.app_role);

  IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid contract decision';
  END IF;
  IF p_decision = 'rejected' AND v_note IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  SELECT * INTO v_contract
  FROM public.service_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  IF v_contract.approval_status <> 'pending_approval' THEN
    RAISE EXCEPTION 'Contract is not awaiting approval';
  END IF;
  IF v_contract.created_by = auth.uid() AND NOT v_super_admin THEN
    RAISE EXCEPTION 'Only a Super Admin may approve or reject a contract they submitted';
  END IF;

  UPDATE public.service_contracts
  SET approval_status = p_decision,
      status = CASE WHEN p_decision = 'approved' THEN 'active' ELSE 'draft' END,
      approval_note = v_note,
      approved_by = CASE WHEN p_decision = 'approved' THEN auth.uid() ELSE NULL END,
      approved_at = CASE WHEN p_decision = 'approved' THEN now() ELSE NULL END,
      updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_decision = 'approved' THEN 'commercial_contract_approved' ELSE 'commercial_contract_rejected' END,
    'service_contract',
    p_contract_id,
    jsonb_build_object('reason', v_note, 'super_admin_override', v_super_admin AND v_contract.created_by = auth.uid())
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.accounting_decide_approval(
  p_approval_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
) RETURNS public.accounting_approvals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  a public.accounting_approvals%ROWTYPE;
  changed integer;
  note_text text := NULLIF(BTRIM(p_note),'');
  v_super_admin boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may review approvals';
  END IF;
  v_super_admin := public.has_role(auth.uid(), 'super_admin'::public.app_role);

  IF p_decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid approval decision';
  END IF;
  IF p_decision='rejected' AND note_text IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  SELECT * INTO a
  FROM public.accounting_approvals
  WHERE id=p_approval_id AND status='pending_approval'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending approval not found or already processed';
  END IF;
  IF a.submitted_by=auth.uid() AND NOT v_super_admin THEN
    RAISE EXCEPTION 'Only a Super Admin may approve or reject a record they submitted';
  END IF;

  CASE a.entity_type
    WHEN 'income' THEN
      UPDATE public.income_records SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'expense' THEN
      UPDATE public.expenses SET approval_status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND approval_status='pending_approval';
    WHEN 'invoice' THEN
      UPDATE public.invoices SET payment_status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejected_by=CASE WHEN p_decision='rejected' THEN auth.uid() END,
        rejected_at=CASE WHEN p_decision='rejected' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND payment_status='pending_approval';
    WHEN 'journal' THEN
      UPDATE public.journal_entries SET approval_status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND approval_status='pending_approval';
    WHEN 'petty_cash' THEN
      UPDATE public.petty_cash_transactions SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'payroll' THEN
      UPDATE public.payroll_runs SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'asset' THEN
      UPDATE public.accounting_fixed_assets SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'budget' THEN
      UPDATE public.accounting_budgets SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'bank_reconciliation' THEN
      UPDATE public.accounting_bank_reconciliations SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    WHEN 'depreciation' THEN
      UPDATE public.accounting_asset_depreciation SET status=p_decision,
        approved_by=CASE WHEN p_decision='approved' THEN auth.uid() END,
        approved_at=CASE WHEN p_decision='approved' THEN now() END,
        rejection_reason=CASE WHEN p_decision='rejected' THEN note_text END
      WHERE id=a.entity_id AND status='pending_approval';
    ELSE
      RAISE EXCEPTION 'Unsupported approval type';
  END CASE;

  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>1 THEN
    RAISE EXCEPTION 'Source record is no longer awaiting approval';
  END IF;

  IF a.entity_type='expense' THEN
    IF p_decision='approved' THEN
      UPDATE public.petty_cash_transactions
      SET status='approved',approved_by=auth.uid(),approved_at=now()
      WHERE expense_id=a.entity_id AND status='pending_approval';
      UPDATE public.expenses SET paid_by=auth.uid(),paid_at=now()
      WHERE id=a.entity_id AND payment_method='petty_cash';
    ELSE
      UPDATE public.petty_cash_transactions
      SET status='rejected',rejection_reason=note_text
      WHERE expense_id=a.entity_id AND status='pending_approval';
    END IF;
  END IF;

  UPDATE public.accounting_approvals
  SET status=p_decision,
      decided_by=auth.uid(),
      decided_at=now(),
      decision_note=note_text
  WHERE id=p_approval_id
  RETURNING * INTO a;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_decision='approved' THEN 'accounting_document_approved' ELSE 'accounting_document_rejected' END,
    a.entity_type,
    a.entity_id,
    jsonb_build_object(
      'approval_id', p_approval_id,
      'decision', p_decision,
      'reason', note_text,
      'submitted_by', a.submitted_by,
      'super_admin_override', v_super_admin AND a.submitted_by=auth.uid()
    )
  );

  RETURN a;
END;
$$;

COMMIT;
