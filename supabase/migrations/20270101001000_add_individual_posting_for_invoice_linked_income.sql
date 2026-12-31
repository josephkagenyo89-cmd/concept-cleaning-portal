CREATE OR REPLACE FUNCTION public.accounting_post_historical_invoice_linked_income(
  p_income_id uuid,
  p_note text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $function$
DECLARE
  v_income public.income_records%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_asset_code text;
  v_journal_id uuid;
  v_snapshot jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Only authorised accounting administrators can post historical invoice payments';
  END IF;
  IF NULLIF(btrim(p_note),'') IS NULL THEN RAISE EXCEPTION 'A posting note is required'; END IF;
  SELECT * INTO v_income FROM public.income_records WHERE id=p_income_id FOR UPDATE;
  IF NOT FOUND OR v_income.status<>'approved' OR v_income.invoice_id IS NULL THEN
    RAISE EXCEPTION 'Only approved income records linked to an invoice can be posted as invoice payments';
  END IF;
  IF v_income.created_by IS NULL OR v_income.created_by=auth.uid() THEN
    RAISE EXCEPTION 'A different authorised reviewer from the original creator is required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.journal_entries WHERE source_type='income' AND source_id=p_income_id::text AND status='posted')
     OR EXISTS (SELECT 1 FROM public.accounting_historical_posting_reviews WHERE source_type='income' AND source_id=p_income_id) THEN
    RAISE EXCEPTION 'This income record has already been posted or reviewed';
  END IF;
  SELECT * INTO v_invoice FROM public.invoices WHERE id=v_income.invoice_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked invoice was not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.journal_entries WHERE source_type='invoice' AND source_id=v_invoice.id::text AND status='posted') THEN
    RAISE EXCEPTION 'Post the linked invoice revenue before posting this payment';
  END IF;
  IF v_income.amount<=0 OR v_income.date IS NULL THEN RAISE EXCEPTION 'Income date or amount is invalid'; END IF;
  v_asset_code:=CASE WHEN v_income.payment_method='mpesa' THEN '1010'
    WHEN v_income.payment_method IN ('bank','bank_transfer') THEN '1020'
    WHEN v_income.payment_method='cash' THEN '1000' ELSE '1030' END;
  v_journal_id:=public.accounting_create_posted_journal(
    v_income.date,'Historical invoice payment received: '||v_invoice.invoice_number,
    'income',v_income.id,v_income.created_by,auth.uid(),
    COALESCE(v_income.payment_reference,v_income.mpesa_code,v_invoice.invoice_number),
    jsonb_build_array(
      jsonb_build_object('account_code',v_asset_code,'debit',v_income.amount,'credit',0,'description','Approved invoice-linked receipt'),
      jsonb_build_object('account_code','1100','debit',0,'credit',v_income.amount,'description','Reduce accounts receivable')
    )
  );
  v_snapshot:=jsonb_build_object('source_type','income','source_id',v_income.id,'invoice_id',v_invoice.id,
    'invoice_number',v_invoice.invoice_number,'source_date',v_income.date,'amount',v_income.amount,
    'payment_method',v_income.payment_method,'payment_reference',COALESCE(v_income.payment_reference,v_income.mpesa_code),
    'review_decision','post','note',btrim(p_note),
    'posting_treatment','Invoice payment; debit cash/bank and credit accounts receivable');
  INSERT INTO public.accounting_historical_posting_reviews(
    source_type,source_id,decision,reviewed_by,note,journal_entry_id,source_snapshot
  ) VALUES('income',v_income.id,'posted',auth.uid(),btrim(p_note),v_journal_id,v_snapshot);
  RETURN v_journal_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.accounting_post_historical_invoice_linked_income(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accounting_post_historical_invoice_linked_income(uuid,text) TO authenticated;