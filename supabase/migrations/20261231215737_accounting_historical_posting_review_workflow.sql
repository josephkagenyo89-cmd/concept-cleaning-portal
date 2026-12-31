-- Controlled review of historical approved source records before ledger posting.
-- This workflow records the current reviewer as posting authoriser; it never fabricates
-- an original source approver, payment transaction, or settlement.
CREATE TABLE IF NOT EXISTS public.accounting_historical_posting_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_type text NOT NULL CHECK (source_type IN ('income','invoice','expense','payroll_accrual')),
 source_id uuid NOT NULL,
 decision text NOT NULL CHECK (decision IN ('posted','excluded')),
 reviewed_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 note text NOT NULL,
 journal_entry_id uuid REFERENCES public.journal_entries(id) ON DELETE RESTRICT,
 source_snapshot jsonb NOT NULL,
 UNIQUE(source_type,source_id),
 CHECK ((decision='posted' AND journal_entry_id IS NOT NULL) OR (decision='excluded' AND journal_entry_id IS NULL))
);
ALTER TABLE public.accounting_historical_posting_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Accounting admins read historical posting reviews" ON public.accounting_historical_posting_reviews;
CREATE POLICY "Accounting admins read historical posting reviews" ON public.accounting_historical_posting_reviews
 FOR SELECT TO authenticated USING (public.is_admin_or_super(auth.uid()));
REVOKE ALL ON public.accounting_historical_posting_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.accounting_historical_posting_reviews TO authenticated;

CREATE OR REPLACE FUNCTION public.accounting_review_historical_posting(
 p_source_type text,p_source_id uuid,p_decision text,p_note text
) RETURNS public.accounting_historical_posting_reviews
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $function$
DECLARE
 v_creator uuid; v_date date; v_amount numeric(18,2); v_description text; v_reference text;
 v_service text; v_category text; v_method text; v_lines jsonb; v_revenue_code text;
 v_asset_code text; v_expense_code text; v_journal_id uuid; v_snapshot jsonb;
 v_row public.accounting_historical_posting_reviews%ROWTYPE;
 v_invoice_id uuid; v_status text; v_payroll_code text;
 v_gross numeric(18,2); v_net numeric(18,2); v_paye numeric(18,2);
 v_nssf numeric(18,2); v_shif numeric(18,2); v_housing numeric(18,2);
 v_other numeric(18,2); v_employer numeric(18,2);
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN RAISE EXCEPTION 'Only authorised accounting administrators can review historical posting'; END IF;
 IF p_source_type NOT IN ('income','invoice','expense','payroll_accrual') THEN RAISE EXCEPTION 'Unsupported historical source type'; END IF;
 IF p_decision NOT IN ('post','exclude') OR NULLIF(btrim(p_note),'') IS NULL THEN RAISE EXCEPTION 'Choose post or exclude and provide a review note'; END IF;
 IF EXISTS(SELECT 1 FROM public.accounting_historical_posting_reviews WHERE source_type=p_source_type AND source_id=p_source_id) THEN RAISE EXCEPTION 'This source has already been reviewed for historical posting'; END IF;
 IF EXISTS(SELECT 1 FROM public.journal_entries WHERE source_type=p_source_type AND source_id=p_source_id::text AND status='posted') THEN RAISE EXCEPTION 'This source already has a posted journal'; END IF;

 IF p_source_type='income' THEN
   SELECT created_by,date,amount,description,COALESCE(payment_reference,mpesa_code),service,payment_method,invoice_id,status
   INTO v_creator,v_date,v_amount,v_description,v_reference,v_service,v_method,v_invoice_id,v_status
   FROM public.income_records WHERE id=p_source_id;
   IF NOT FOUND OR v_status<>'approved' OR v_invoice_id IS NOT NULL THEN RAISE EXCEPTION 'Only approved standalone income records can be posted here; invoice-linked income is excluded to prevent double counting'; END IF;
   v_revenue_code:=CASE WHEN COALESCE(v_service,'') ILIKE ANY(ARRAY['%pest%','%fumigation%','%bedbug%','%cockroach%']) THEN '4100' WHEN COALESCE(v_service,'') ILIKE '%clean%' THEN '4000' ELSE '4200' END;
   v_asset_code:=CASE WHEN v_method='mpesa' THEN '1010' WHEN v_method IN ('bank','bank_transfer') THEN '1020' WHEN v_method='cash' THEN '1000' ELSE '1030' END;
   v_lines:=jsonb_build_array(jsonb_build_object('account_code',v_asset_code,'debit',v_amount,'credit',0,'description','Historical receipt - source approval verified for posting review'),jsonb_build_object('account_code',v_revenue_code,'debit',0,'credit',v_amount,'description',COALESCE(v_service,'Other service revenue')));
 ELSIF p_source_type='invoice' THEN
   SELECT created_by,date,amount,invoice_number,service,payment_status INTO v_creator,v_date,v_amount,v_reference,v_service,v_status FROM public.invoices WHERE id=p_source_id;
   IF NOT FOUND OR v_status NOT IN ('approved','partial','paid') THEN RAISE EXCEPTION 'Only approved, partially paid or paid invoices can be reviewed'; END IF;
   v_revenue_code:=CASE WHEN COALESCE(v_service,'') ILIKE ANY(ARRAY['%pest%','%fumigation%','%bedbug%','%cockroach%']) THEN '4100' WHEN COALESCE(v_service,'') ILIKE '%clean%' THEN '4000' ELSE '4200' END;
   v_description:='Historical invoice revenue recognition: '||COALESCE(v_reference,'');
   v_lines:=jsonb_build_array(jsonb_build_object('account_code','1100','debit',v_amount,'credit',0,'description','Accounts receivable'),jsonb_build_object('account_code',v_revenue_code,'debit',0,'credit',v_amount,'description',COALESCE(v_service,'Other service revenue')));
 ELSIF p_source_type='expense' THEN
   SELECT created_by,date,amount,description,COALESCE(payment_reference,receipt_reference),category,approval_status INTO v_creator,v_date,v_amount,v_description,v_reference,v_category,v_status FROM public.expenses WHERE id=p_source_id;
   IF NOT FOUND OR v_status<>'approved' THEN RAISE EXCEPTION 'Only approved expenses can be reviewed'; END IF;
   v_expense_code:=CASE WHEN v_category='equipment' THEN '1500' WHEN v_category='cleaning_chemicals' THEN '5000' WHEN v_category IN ('fuel','transport') THEN '5300' WHEN v_category='staff_payment' THEN '5100' WHEN v_category='marketing' THEN '5600' WHEN v_category='rent' THEN '5400' WHEN v_category='utilities' THEN '5500' WHEN v_category='repairs' THEN '5700' ELSE '6100' END;
   v_lines:=jsonb_build_array(jsonb_build_object('account_code',v_expense_code,'debit',v_amount,'credit',0,'description',COALESCE(v_category,'Expense')),jsonb_build_object('account_code','2000','debit',0,'credit',v_amount,'description','Accounts payable'));
 ELSIF p_source_type='payroll_accrual' THEN
   SELECT created_by,COALESCE(pay_date,end_date),payroll_code,status INTO v_creator,v_date,v_payroll_code,v_status FROM public.payroll_runs WHERE id=p_source_id;
   IF NOT FOUND OR v_status<>'approved' THEN RAISE EXCEPTION 'Only approved payroll runs can be reviewed'; END IF;
   SELECT COALESCE(sum(gross_salary),0),COALESCE(sum(net_salary),0),COALESCE(sum(net_paye),0),COALESCE(sum(nssf_tier1+nssf_tier2),0),COALESCE(sum(shif_amount),0),COALESCE(sum(housing_levy_amount),0),COALESCE(sum(other_deductions),0),COALESCE(sum(employer_nssf+employer_housing_levy),0)
   INTO v_gross,v_net,v_paye,v_nssf,v_shif,v_housing,v_other,v_employer FROM public.payroll_items WHERE payroll_run_id=p_source_id;
   IF v_gross<=0 THEN RAISE EXCEPTION 'Payroll run has no valid payroll items'; END IF;
   v_amount:=v_gross; v_reference:=v_payroll_code; v_description:='Historical payroll accrual: '||v_payroll_code;
   v_lines:=jsonb_build_array(
    jsonb_build_object('account_code','5100','debit',v_gross,'credit',0,'description','Gross salaries'),
    jsonb_build_object('account_code','5150','debit',v_employer,'credit',0,'description','Employer statutory contributions'),
    jsonb_build_object('account_code','2100','debit',0,'credit',v_net,'description','Net salaries payable'),
    jsonb_build_object('account_code','2300','debit',0,'credit',v_paye,'description','PAYE payable'),
    jsonb_build_object('account_code','2310','debit',0,'credit',v_nssf,'description','NSSF payable'),
    jsonb_build_object('account_code','2320','debit',0,'credit',v_shif,'description','SHIF payable'),
    jsonb_build_object('account_code','2330','debit',0,'credit',v_housing,'description','Housing levy payable'),
    jsonb_build_object('account_code','2340','debit',0,'credit',v_other,'description','Other deductions payable'));
 END IF;

 IF p_decision='post' THEN
   IF v_creator IS NULL OR v_creator=auth.uid() THEN RAISE EXCEPTION 'A different authorised reviewer from the original creator is required; creator/approver data must not be fabricated'; END IF;
   IF v_date IS NULL OR v_amount IS NULL OR v_amount<=0 THEN RAISE EXCEPTION 'Source date or amount is invalid'; END IF;
   v_snapshot:=jsonb_build_object('source_type',p_source_type,'source_id',p_source_id,'source_date',v_date,'amount',v_amount,'description',v_description,'reference',v_reference,'service',v_service,'category',v_category,'payment_method',v_method,'review_decision','post','note',btrim(p_note));
   v_journal_id:=public.accounting_create_posted_journal(v_date,COALESCE(v_description,'Historical source posting'),p_source_type,p_source_id,v_creator,auth.uid(),v_reference,v_lines);
 ELSE
   v_snapshot:=jsonb_build_object('source_type',p_source_type,'source_id',p_source_id,'review_decision','exclude','note',btrim(p_note));
 END IF;
 INSERT INTO public.accounting_historical_posting_reviews(source_type,source_id,decision,reviewed_by,note,journal_entry_id,source_snapshot)
 VALUES(p_source_type,p_source_id,CASE WHEN p_decision='post' THEN 'posted' ELSE 'excluded' END,auth.uid(),btrim(p_note),v_journal_id,v_snapshot)
 RETURNING * INTO v_row;
 RETURN v_row;
END;
$function$;
REVOKE ALL ON FUNCTION public.accounting_review_historical_posting(text,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accounting_review_historical_posting(text,uuid,text,text) TO authenticated;
