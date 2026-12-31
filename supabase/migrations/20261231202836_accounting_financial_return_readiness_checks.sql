-- Prevent incomplete monthly/annual returns from being submitted or used to close a period.
CREATE OR REPLACE FUNCTION public.accounting_build_return_snapshot(p_start date,p_end date,p_year_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
  v_snapshot jsonb;
  v_drafts integer;
  v_pending_journals integer;
  v_months_approved integer := 0;
  v_months_total integer := 0;
  v_unposted_income_count integer := 0;
  v_unposted_income_amount numeric(18,2) := 0;
  v_unposted_expense_count integer := 0;
  v_unposted_expense_amount numeric(18,2) := 0;
  v_unposted_payroll_count integer := 0;
  v_unposted_payroll_amount numeric(18,2) := 0;
  v_pending_income_count integer := 0;
  v_pending_expense_count integer := 0;
  v_pending_invoice_count integer := 0;
  v_pending_payroll_count integer := 0;
BEGIN
  SELECT count(*) INTO v_drafts FROM public.journal_entries WHERE entry_date BETWEEN p_start AND p_end AND status='draft';
  SELECT count(*) INTO v_pending_journals FROM public.journal_entries WHERE entry_date BETWEEN p_start AND p_end AND approval_status='pending_approval';
  SELECT count(*),coalesce(sum(i.amount),0) INTO v_unposted_income_count,v_unposted_income_amount
  FROM public.income_records i WHERE i.date BETWEEN p_start AND p_end AND i.status='approved' AND i.invoice_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.status='posted' AND je.source_type='income' AND je.source_id=i.id::text);
  SELECT count(*),coalesce(sum(e.amount),0) INTO v_unposted_expense_count,v_unposted_expense_amount
  FROM public.expenses e WHERE e.date BETWEEN p_start AND p_end AND e.approval_status='approved'
    AND NOT EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.status='posted' AND je.source_type='expense' AND je.source_id=e.id::text);
  SELECT count(*),coalesce(sum(pr.total_net),0) INTO v_unposted_payroll_count,v_unposted_payroll_amount
  FROM public.payroll_runs pr WHERE coalesce(pr.pay_date,pr.end_date) BETWEEN p_start AND p_end AND pr.status='approved'
    AND NOT EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.status='posted' AND je.source_type='payroll_accrual' AND je.source_id=pr.id::text);
  SELECT count(*) INTO v_pending_income_count FROM public.income_records WHERE date BETWEEN p_start AND p_end AND status='pending_approval';
  SELECT count(*) INTO v_pending_expense_count FROM public.expenses WHERE date BETWEEN p_start AND p_end AND approval_status='pending_approval';
  SELECT count(*) INTO v_pending_invoice_count FROM public.invoices WHERE date BETWEEN p_start AND p_end AND payment_status='pending_approval';
  SELECT count(*) INTO v_pending_payroll_count FROM public.payroll_runs WHERE coalesce(pay_date,end_date) BETWEEN p_start AND p_end AND status='pending_approval';
  IF p_year_id IS NOT NULL THEN
    SELECT count(*) INTO v_months_total FROM public.accounting_periods WHERE financial_year_id=p_year_id;
    SELECT count(*) INTO v_months_approved FROM public.accounting_financial_returns r
      JOIN public.accounting_periods p ON p.id=r.period_id
      WHERE r.return_type='monthly' AND r.status='approved' AND p.financial_year_id=p_year_id;
  END IF;
  SELECT jsonb_build_object(
    'basis','Posted general-ledger journals only','period_start',p_start,'period_end',p_end,
    'accounts',coalesce(jsonb_agg(jsonb_build_object('code',a.code,'name',a.name,'account_type',a.account_type,'debit',a.debit,'credit',a.credit,'balance',a.balance) ORDER BY a.code),'[]'::jsonb),
    'income',coalesce(sum(CASE WHEN a.account_type='income' THEN a.balance ELSE 0 END),0),
    'expenses',coalesce(sum(CASE WHEN a.account_type='expense' THEN a.balance ELSE 0 END),0),
    'profit_loss',coalesce(sum(CASE WHEN a.account_type='income' THEN a.balance WHEN a.account_type='expense' THEN -a.balance ELSE 0 END),0),
    'assets',coalesce(sum(CASE WHEN a.account_type='asset' THEN a.balance ELSE 0 END),0),
    'liabilities',coalesce(sum(CASE WHEN a.account_type='liability' THEN a.balance ELSE 0 END),0),
    'equity',coalesce(sum(CASE WHEN a.account_type='equity' THEN a.balance ELSE 0 END),0),
    'posted_journal_count',(SELECT count(*) FROM public.journal_entries WHERE entry_date BETWEEN p_start AND p_end AND status='posted'),
    'draft_journal_count',v_drafts,'pending_journal_approval_count',v_pending_journals,
    'unposted_approved_income_count',v_unposted_income_count,'unposted_approved_income_amount',v_unposted_income_amount,
    'unposted_approved_expense_count',v_unposted_expense_count,'unposted_approved_expense_amount',v_unposted_expense_amount,
    'unposted_approved_payroll_count',v_unposted_payroll_count,'unposted_approved_payroll_amount',v_unposted_payroll_amount,
    'pending_income_approval_count',v_pending_income_count,'pending_expense_approval_count',v_pending_expense_count,
    'pending_invoice_approval_count',v_pending_invoice_count,'pending_payroll_approval_count',v_pending_payroll_count,
    'approved_monthly_returns_count',v_months_approved,'monthly_periods_count',v_months_total,
    'return_ready',(v_drafts=0 AND v_pending_journals=0 AND v_unposted_income_count=0 AND v_unposted_expense_count=0
      AND v_unposted_payroll_count=0 AND v_pending_income_count=0 AND v_pending_expense_count=0
      AND v_pending_invoice_count=0 AND v_pending_payroll_count=0
      AND (p_year_id IS NULL OR (v_months_total=12 AND v_months_approved=12))),
    'generated_at',now()
  ) INTO v_snapshot
  FROM (
    SELECT ac.code,ac.name,ac.account_type,sum(l.debit)::numeric(18,2) AS debit,sum(l.credit)::numeric(18,2) AS credit,
      (CASE WHEN ac.account_type IN ('liability','equity','income') THEN sum(l.credit)-sum(l.debit) ELSE sum(l.debit)-sum(l.credit) END)::numeric(18,2) AS balance
    FROM public.journal_entries je JOIN public.journal_lines l ON l.journal_entry_id=je.id
    JOIN public.accounting_accounts ac ON ac.id=l.account_id
    WHERE je.status='posted' AND je.entry_date BETWEEN p_start AND p_end
    GROUP BY ac.id,ac.code,ac.name,ac.account_type
  ) a;
  RETURN v_snapshot;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_submit_financial_return(p_return_id uuid)
RETURNS public.accounting_financial_returns LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_financial_returns%ROWTYPE; v_snapshot jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN RAISE EXCEPTION 'Only authorised accounting administrators may submit returns'; END IF;
  SELECT * INTO r FROM public.accounting_financial_returns WHERE id=p_return_id AND status IN ('draft','rejected') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only draft or rejected returns can be submitted'; END IF;
  v_snapshot:=public.accounting_build_return_snapshot(r.period_start,r.period_end,r.financial_year_id);
  IF coalesce((v_snapshot->>'return_ready')::boolean,false)=false THEN
    RAISE EXCEPTION 'Return is not ready: reconcile unposted approved transactions, clear pending approvals and draft journals, and approve all monthly returns before annual submission';
  END IF;
  UPDATE public.accounting_financial_returns SET snapshot=v_snapshot,status='submitted',submitted_by=auth.uid(),submitted_at=now(),updated_at=now()
  WHERE id=p_return_id RETURNING * INTO r;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_review_financial_return(p_return_id uuid,p_decision text,p_note text DEFAULT NULL)
RETURNS public.accounting_financial_returns LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_financial_returns%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN RAISE EXCEPTION 'Only authorised accounting administrators may review returns'; END IF;
  IF p_decision NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'Decision must be approved or rejected'; END IF;
  IF p_decision='rejected' AND NULLIF(btrim(p_note),'') IS NULL THEN RAISE EXCEPTION 'A reason is required when rejecting a return'; END IF;
  SELECT * INTO r FROM public.accounting_financial_returns WHERE id=p_return_id AND status='submitted' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submitted return not found'; END IF;
  IF r.submitted_by=auth.uid() THEN RAISE EXCEPTION 'A different authorised administrator must review this return'; END IF;
  IF coalesce((r.snapshot->>'return_ready')::boolean,false)=false THEN RAISE EXCEPTION 'This return has unresolved accounting exceptions and cannot be approved'; END IF;
  UPDATE public.accounting_financial_returns SET status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),
    review_note=NULLIF(btrim(p_note),''),updated_at=now() WHERE id=p_return_id RETURNING * INTO r;
  RETURN r;
END;
$function$;
REVOKE ALL ON FUNCTION public.accounting_build_return_snapshot(date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accounting_submit_financial_return(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_review_financial_return(uuid,text,text) TO authenticated;