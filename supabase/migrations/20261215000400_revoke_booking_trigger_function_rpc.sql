-- Trigger-only functions must not be exposed as callable RPC endpoints.
REVOKE ALL ON FUNCTION public.auto_create_invoice_on_lock() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auto_create_invoice_on_lock() FROM anon;
REVOKE ALL ON FUNCTION public.auto_create_invoice_on_lock() FROM authenticated;

REVOKE ALL ON FUNCTION public.sync_booking_invoice_paid_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_booking_invoice_paid_status() FROM anon;
REVOKE ALL ON FUNCTION public.sync_booking_invoice_paid_status() FROM authenticated;