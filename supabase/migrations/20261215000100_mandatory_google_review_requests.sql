ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS review_request_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_request_sent_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS review_request_sent_by_name text,
  ADD COLUMN IF NOT EXISTS review_request_channel text,
  ADD COLUMN IF NOT EXISTS review_request_google_url text;

CREATE INDEX IF NOT EXISTS idx_bookings_review_request_sent_at
  ON public.bookings (review_request_sent_at)
  WHERE review_request_sent_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_booking_review_request_completion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.review_request_sent_at IS NOT NULL THEN
    IF NEW.review_request_sent_by IS NULL
       OR coalesce(length(btrim(NEW.review_request_sent_by_name)), 0) = 0
       OR NEW.review_request_channel IS DISTINCT FROM 'whatsapp'
       OR coalesce(length(btrim(NEW.review_request_google_url)), 0) = 0
       OR NEW.review_request_google_url !~ '^https?://'
       OR NEW.staff_signature IS NULL THEN
      RAISE EXCEPTION 'A Google review request must have a sender, WhatsApp channel, review URL and staff sign-off';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.review_request_sent_at IS NOT NULL
     AND (
       NEW.review_request_sent_at IS DISTINCT FROM OLD.review_request_sent_at
       OR NEW.review_request_sent_by IS DISTINCT FROM OLD.review_request_sent_by
       OR NEW.review_request_sent_by_name IS DISTINCT FROM OLD.review_request_sent_by_name
       OR NEW.review_request_channel IS DISTINCT FROM OLD.review_request_channel
       OR NEW.review_request_google_url IS DISTINCT FROM OLD.review_request_google_url
     ) THEN
    RAISE EXCEPTION 'The recorded Google review request is immutable';
  END IF;

  IF NEW.status = 'fully_confirmed'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'fully_confirmed') THEN
    IF NEW.staff_signature IS NULL THEN
      RAISE EXCEPTION 'Staff sign-off is required before a booking can be fully confirmed';
    END IF;
    IF NEW.review_request_sent_at IS NULL
       AND NEW.client_signature IS NULL
       AND coalesce(NEW.client_signature_bypassed, false) = false THEN
      RAISE EXCEPTION 'A Google review request must be sent before a booking can be fully confirmed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_booking_review_request_completion ON public.bookings;
CREATE TRIGGER trg_enforce_booking_review_request_completion
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_review_request_completion();

REVOKE ALL ON FUNCTION public.enforce_booking_review_request_completion() FROM PUBLIC, anon, authenticated;
