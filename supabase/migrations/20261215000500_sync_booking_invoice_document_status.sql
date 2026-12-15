-- Keep the saved invoice document's displayed payment state in sync for booking invoices only.
CREATE OR REPLACE FUNCTION public.sync_booking_invoice_document_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NEW.booking_id IS NOT NULL AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    UPDATE public.documents
       SET payment_status = CASE
         WHEN NEW.payment_status = 'paid' THEN 'Paid'
         WHEN NEW.payment_status = 'partial' THEN 'Partial'
         ELSE 'Unpaid'
       END
     WHERE invoice_id = NEW.id
       AND document_type = 'invoice';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_booking_invoice_document_status ON public.invoices;
CREATE TRIGGER trg_sync_booking_invoice_document_status
AFTER UPDATE OF payment_status ON public.invoices
FOR EACH ROW
EXECUTE FUNCTION public.sync_booking_invoice_document_status();

UPDATE public.documents d
SET payment_status = CASE
  WHEN i.payment_status = 'paid' THEN 'Paid'
  WHEN i.payment_status = 'partial' THEN 'Partial'
  ELSE 'Unpaid'
END
FROM public.invoices i
WHERE d.invoice_id = i.id
  AND d.document_type = 'invoice'
  AND i.booking_id IS NOT NULL;

REVOKE ALL ON FUNCTION public.sync_booking_invoice_document_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_booking_invoice_document_status() FROM anon;
REVOKE ALL ON FUNCTION public.sync_booking_invoice_document_status() FROM authenticated;