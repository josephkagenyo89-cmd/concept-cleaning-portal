-- Internal monthly and annual financial returns with controlled review and year-end closing.
-- Returns are snapshots of posted double-entry ledger activity; they do not file anything externally.

CREATE TABLE IF NOT EXISTS public.accounting_financial_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_type text NOT NULL CHECK (return_type IN ('monthly','annual')),
  period_id uuid REFERENCES public.accounting_periods(id) ON DELETE RESTRICT,
  financial_year_id uuid REFERENCES public.accounting_financial_years(id) ON DELETE RESTRICT,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected')),
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_at timestamptz NOT NULL DEFAULT now(),
  generated_by uuid,
  submitted_at timestamptz,
  submitted_by uuid,
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_start <= period_end),
  CHECK (
    (return_type='monthly' AND period_id IS NOT NULL AND financial_year_id IS NULL)
    OR (return_type='annual' AND financial_year_id IS NOT NULL AND period_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_financial_returns_month_uidx
  ON public.accounting_financial_returns(period_id) WHERE return_type='monthly';
CREATE UNIQUE INDEX IF NOT EXISTS accounting_financial_returns_year_uidx
  ON public.accounting_financial_returns(financial_year_id) WHERE return_type='annual';
CREATE INDEX IF NOT EXISTS accounting_financial_returns_status_idx
  ON public.accounting_financial_returns(status, period_end DESC);

ALTER TABLE public.accounting_financial_returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Accounting admins manage financial returns"
  ON public.accounting_financial_returns FOR ALL TO authenticated
  USING (public.is_admin_or_super(auth.uid()))
  WITH CHECK (public.is_admin_or_super(auth.uid()));
GRANT SELECT, INSERT, UPDATE ON public.accounting_financial_returns TO authenticated;

CREATE OR REPLACE FUNCTION public.accounting_build_return_snapshot(p_start date, p_end date, p_year_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
  v_snapshot jsonb;
  v_drafts integer;
  v_pending integer;
  v_months_approved integer := 0;
BEGIN
  SELECT count(*) INTO v_drafts
  FROM public.journal_entries
  WHERE entry_date BETWEEN p_start AND p_end AND status='draft';

  SELECT count(*) INTO v_pending
  FROM public.journal_entries
  WHERE entry_date BETWEEN p_start AND p_end
    AND approval_status='pending_approval';

  IF p_year_id IS NOT NULL THEN
    SELECT count(*) INTO v_months_approved
    FROM public.accounting_financial_returns r
    JOIN public.accounting_periods p ON p.id=r.period_id
    WHERE r.return_type='monthly' AND r.status='approved'
      AND p.financial_year_id=p_year_id;
  END IF;

  SELECT jsonb_build_object(
    'basis','Posted general-ledger journals only',
    'period_start',p_start,
    'period_end',p_end,
    'accounts',COALESCE(jsonb_agg(jsonb_build_object(
      'code',account_totals.code,
      'name',account_totals.name,
      'account_type',account_totals.account_type,
      'debit',account_totals.debit,
      'credit',account_totals.credit,
      'balance',account_totals.balance
    ) ORDER BY account_totals.code),'[]'::jsonb),
    'income',COALESCE(sum(CASE WHEN account_type='income' THEN balance ELSE 0 END),0),
    'expenses',COALESCE(sum(CASE WHEN account_type='expense' THEN balance ELSE 0 END),0),
    'profit_loss',COALESCE(sum(CASE WHEN account_type='income' THEN balance WHEN account_type='expense' THEN -balance ELSE 0 END),0),
    'assets',COALESCE(sum(CASE WHEN account_type='asset' THEN balance ELSE 0 END),0),
    'liabilities',COALESCE(sum(CASE WHEN account_type='liability' THEN balance ELSE 0 END),0),
    'equity',COALESCE(sum(CASE WHEN account_type='equity' THEN balance ELSE 0 END),0),
    'posted_journal_count',(SELECT count(*) FROM public.journal_entries WHERE entry_date BETWEEN p_start AND p_end AND status='posted'),
    'draft_journal_count',v_drafts,
    'pending_journal_approval_count',v_pending,
    'approved_monthly_returns_count',v_months_approved,
    'generated_at',now()
  ) INTO v_snapshot
  FROM (
    SELECT a.code,a.name,a.account_type,
      sum(l.debit)::numeric(18,2) AS debit,
      sum(l.credit)::numeric(18,2) AS credit,
      (CASE WHEN a.account_type IN ('liability','equity','income')
        THEN sum(l.credit)-sum(l.debit) ELSE sum(l.debit)-sum(l.credit) END)::numeric(18,2) AS balance
    FROM public.journal_entries je
    JOIN public.journal_lines l ON l.journal_entry_id=je.id
    JOIN public.accounting_accounts a ON a.id=l.account_id
    WHERE je.status='posted' AND je.entry_date BETWEEN p_start AND p_end
    GROUP BY a.id,a.code,a.name,a.account_type
  ) account_totals;

  RETURN v_snapshot;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_generate_period_return(p_period_id uuid)
RETURNS public.accounting_financial_returns
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
  p public.accounting_periods%ROWTYPE;
  r public.accounting_financial_returns%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may generate returns';
  END IF;
  SELECT * INTO p FROM public.accounting_periods WHERE id=p_period_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Accounting period not found'; END IF;
  IF p.ends_on > (now() AT TIME ZONE 'Africa/Nairobi')::date THEN
    RAISE EXCEPTION 'A monthly return can only be generated after the period end date';
  END IF;
  IF p.status='closed' THEN
    SELECT * INTO r FROM public.accounting_financial_returns WHERE return_type='monthly' AND period_id=p.id;
    IF FOUND THEN RETURN r; END IF;
    RAISE EXCEPTION 'A closed period must have its approved return on record';
  END IF;

  INSERT INTO public.accounting_financial_returns(
    return_type,period_id,period_start,period_end,status,snapshot,generated_by,generated_at,updated_at
  ) VALUES (
    'monthly',p.id,p.starts_on,p.ends_on,'draft',
    public.accounting_build_return_snapshot(p.starts_on,p.ends_on),
    auth.uid(),now(),now()
  )
  ON CONFLICT (period_id) WHERE return_type='monthly'
  DO UPDATE SET snapshot=EXCLUDED.snapshot,status='draft',generated_by=auth.uid(),
    generated_at=now(),submitted_at=NULL,submitted_by=NULL,reviewed_at=NULL,reviewed_by=NULL,
    review_note=NULL,updated_at=now()
  WHERE public.accounting_financial_returns.status IN ('draft','rejected')
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'This return has already been submitted or approved and cannot be regenerated'; END IF;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_generate_annual_return(p_year_id uuid)
RETURNS public.accounting_financial_returns
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
  y public.accounting_financial_years%ROWTYPE;
  r public.accounting_financial_returns%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may generate annual returns';
  END IF;
  SELECT * INTO y FROM public.accounting_financial_years WHERE id=p_year_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Financial year not found'; END IF;
  IF y.ends_on > (now() AT TIME ZONE 'Africa/Nairobi')::date THEN
    RAISE EXCEPTION 'An annual return can only be generated after the financial year end date';
  END IF;
  IF y.status='closed' THEN
    SELECT * INTO r FROM public.accounting_financial_returns WHERE return_type='annual' AND financial_year_id=y.id;
    IF FOUND THEN RETURN r; END IF;
    RAISE EXCEPTION 'A closed financial year must have its approved annual return on record';
  END IF;

  INSERT INTO public.accounting_financial_returns(
    return_type,financial_year_id,period_start,period_end,status,snapshot,generated_by,generated_at,updated_at
  ) VALUES (
    'annual',y.id,y.starts_on,y.ends_on,'draft',
    public.accounting_build_return_snapshot(y.starts_on,y.ends_on,y.id),
    auth.uid(),now(),now()
  )
  ON CONFLICT (financial_year_id) WHERE return_type='annual'
  DO UPDATE SET snapshot=EXCLUDED.snapshot,status='draft',generated_by=auth.uid(),
    generated_at=now(),submitted_at=NULL,submitted_by=NULL,reviewed_at=NULL,reviewed_by=NULL,
    review_note=NULL,updated_at=now()
  WHERE public.accounting_financial_returns.status IN ('draft','rejected')
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'This annual return has already been submitted or approved and cannot be regenerated'; END IF;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_submit_financial_return(p_return_id uuid)
RETURNS public.accounting_financial_returns
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_financial_returns%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may submit returns';
  END IF;
  UPDATE public.accounting_financial_returns
  SET status='submitted',submitted_by=auth.uid(),submitted_at=now(),updated_at=now()
  WHERE id=p_return_id AND status IN ('draft','rejected')
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only draft or rejected returns can be submitted'; END IF;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_review_financial_return(p_return_id uuid,p_decision text,p_note text DEFAULT NULL)
RETURNS public.accounting_financial_returns
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_financial_returns%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may review returns';
  END IF;
  IF p_decision NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'Decision must be approved or rejected'; END IF;
  IF p_decision='rejected' AND NULLIF(btrim(p_note),'') IS NULL THEN
    RAISE EXCEPTION 'A reason is required when rejecting a return';
  END IF;
  SELECT * INTO r FROM public.accounting_financial_returns WHERE id=p_return_id AND status='submitted' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submitted return not found'; END IF;
  IF r.submitted_by=auth.uid() THEN RAISE EXCEPTION 'A different authorised administrator must review this return'; END IF;
  UPDATE public.accounting_financial_returns
  SET status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=NULLIF(btrim(p_note),''),
      updated_at=now()
  WHERE id=p_return_id RETURNING * INTO r;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_generate_due_returns()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
  local_today date := (now() AT TIME ZONE 'Africa/Nairobi')::date;
  p record;
  y record;
  generated integer := 0;
BEGIN
  IF (local_today + 1) <> (date_trunc('month',local_today::timestamp) + interval '1 month')::date THEN
    RETURN 0;
  END IF;
  FOR p IN SELECT id,starts_on,ends_on FROM public.accounting_periods
    WHERE ends_on=local_today AND status='open'
  LOOP
    INSERT INTO public.accounting_financial_returns(return_type,period_id,period_start,period_end,status,snapshot,generated_at)
    VALUES('monthly',p.id,p.starts_on,p.ends_on,'draft',
      public.accounting_build_return_snapshot(p.starts_on,p.ends_on),now())
    ON CONFLICT (period_id) WHERE return_type='monthly' DO NOTHING;
    generated:=generated+1;
  END LOOP;
  IF extract(month from local_today)=12 THEN
    FOR y IN SELECT id,starts_on,ends_on FROM public.accounting_financial_years
      WHERE ends_on=local_today AND status='open'
    LOOP
      INSERT INTO public.accounting_financial_returns(return_type,financial_year_id,period_start,period_end,status,snapshot,generated_at)
      VALUES('annual',y.id,y.starts_on,y.ends_on,'draft',
        public.accounting_build_return_snapshot(y.starts_on,y.ends_on,y.id),now())
      ON CONFLICT (financial_year_id) WHERE return_type='annual' DO NOTHING;
      generated:=generated+1;
    END LOOP;
  END IF;
  RETURN generated;
END;
$function$;

-- Daily at 23:55 Nairobi time. The function itself checks the local month-end date.
DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname='accounting-auto-generate-returns';
    PERFORM cron.schedule('accounting-auto-generate-returns','55 20 * * *',
      'SELECT public.accounting_generate_due_returns()');
  END IF;
EXCEPTION WHEN undefined_table OR undefined_function THEN
  RAISE NOTICE 'pg_cron is not available; month-end returns remain available through the ERP Generate action.';
END;
$schedule$;

CREATE OR REPLACE FUNCTION public.accounting_close_period(p_period_id uuid)
RETURNS public.accounting_periods
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_periods%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may close periods';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.accounting_financial_returns fr
    WHERE fr.return_type='monthly' AND fr.period_id=p_period_id AND fr.status='approved') THEN
    RAISE EXCEPTION 'Approve the monthly financial return before closing this period';
  END IF;
  UPDATE public.accounting_periods p SET status='closed'
  WHERE p.id=p_period_id AND p.status='open'
    AND NOT EXISTS(SELECT 1 FROM public.journal_entries je WHERE je.period_id=p.id AND je.status='draft')
    AND NOT EXISTS(SELECT 1 FROM public.accounting_approvals a
      WHERE a.status='pending_approval' AND a.entity_type='journal'
      AND a.entity_id IN (SELECT id FROM public.journal_entries WHERE period_id=p.id))
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Period cannot be closed: it may already be closed or still contain draft/pending journals'; END IF;
  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accounting_close_financial_year(p_year_id uuid)
RETURNS public.accounting_financial_years
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE r public.accounting_financial_years%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators may close financial years';
  END IF;
  IF EXISTS(SELECT 1 FROM public.accounting_periods WHERE financial_year_id=p_year_id AND status<>'closed') THEN
    RAISE EXCEPTION 'All monthly periods must be closed before closing the financial year';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.accounting_financial_returns fr
    WHERE fr.return_type='annual' AND fr.financial_year_id=p_year_id AND fr.status='approved') THEN
    RAISE EXCEPTION 'Approve the annual financial return before closing the financial year';
  END IF;
  IF EXISTS(SELECT 1 FROM public.accounting_approvals a
    JOIN public.journal_entries je ON a.entity_type='journal' AND a.entity_id=je.id
    JOIN public.accounting_periods p ON p.id=je.period_id
    WHERE p.financial_year_id=p_year_id AND a.status='pending_approval') THEN
    RAISE EXCEPTION 'Pending journal approvals remain in this financial year';
  END IF;
  UPDATE public.accounting_financial_years SET status='closed',closed_at=now(),closed_by=auth.uid()
  WHERE id=p_year_id AND status='open' RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Financial year not found or already closed'; END IF;
  RETURN r;
END;
$function$;

REVOKE ALL ON FUNCTION public.accounting_build_return_snapshot(date,date,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_generate_period_return(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_generate_annual_return(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_submit_financial_return(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_review_financial_return(uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_generate_due_returns() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.accounting_close_period(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accounting_close_financial_year(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accounting_generate_period_return(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_generate_annual_return(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_submit_financial_return(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_review_financial_return(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_close_period(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accounting_close_financial_year(uuid) TO authenticated;
