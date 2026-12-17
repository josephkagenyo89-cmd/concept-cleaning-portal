CREATE OR REPLACE FUNCTION public.link_guest_service_request_to_lead(p_request_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_request public.guest_service_requests%ROWTYPE;
  v_lead public.leads%ROWTYPE;
  v_phone text;
  v_service_id uuid;
  v_is_test boolean;
  v_description text;
BEGIN
  SELECT * INTO v_request
    FROM public.guest_service_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Guest service request not found';
  END IF;

  IF v_request.lead_id IS NOT NULL THEN
    RETURN v_request.lead_id;
  END IF;

  v_phone := regexp_replace(coalesce(v_request.customer_phone, ''), '[^0-9]', '', 'g');
  IF left(v_phone, 3) <> '254' THEN
    IF left(v_phone, 1) = '0' THEN
      v_phone := '254' || substr(v_phone, 2);
    ELSIF length(v_phone) = 9 THEN
      v_phone := '254' || v_phone;
    END IF;
  END IF;

  v_is_test :=
    lower(btrim(coalesce(v_request.customer_name, ''))) = 'test'
    OR lower(btrim(coalesce(v_request.location, ''))) = 'pipeline'
    OR coalesce(v_request.customer_notes, '') ILIKE '%system test only%';

  v_service_id := NULL;
  IF v_request.service_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT s.id INTO v_service_id
      FROM public.services s
     WHERE s.id = v_request.service_id::uuid;
  END IF;

  SELECT l.* INTO v_lead
    FROM public.leads l
   WHERE v_phone <> ''
     AND (
       CASE
         WHEN left(regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g'), 3) = '254'
           THEN regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g')
         WHEN left(regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g'), 1) = '0'
           THEN '254' || substr(regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g'), 2)
         WHEN length(regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g')) = 9
           THEN '254' || regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g')
         ELSE regexp_replace(coalesce(l.phone, ''), '[^0-9]', '', 'g')
       END
     ) = v_phone
   ORDER BY l.created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.leads (
      full_name, phone, whatsapp_number, location, service_interest, service_id,
      source, status, priority, estimated_value, notes
    ) VALUES (
      coalesce(nullif(btrim(v_request.customer_name), ''), 'Guest enquiry'),
      v_request.customer_phone,
      v_request.customer_phone,
      v_request.location,
      btrim(v_request.service_name),
      v_service_id,
      'guest_service_request',
      CASE WHEN v_is_test OR v_request.status IN ('rejected', 'closed') THEN 'lost' ELSE 'new' END,
      'normal',
      coalesce(v_request.estimated_amount, 0),
      format(
        'Imported from guest request %s. Original request status: %s. Type: %s. Preferred date: %s; preferred time: %s; size: %s sqm; estimate: KES %s; discount: KES %s.%s',
        v_request.request_reference,
        v_request.status,
        v_request.request_type,
        v_request.preferred_date,
        v_request.preferred_time,
        coalesce(v_request.size_sqm::text, 'not provided'),
        v_request.estimated_amount,
        v_request.discount_amount,
        CASE WHEN v_is_test THEN ' TEST RECORD — DO NOT CONTACT.' ELSE '' END
      )
    ) RETURNING * INTO v_lead;
  END IF;

  v_description := format(
    'Guest enquiry %s imported into CRM. Original request status: %s. Type: %s. Service: %s. Category: %s. Location: %s. Preferred date/time: %s %s. Size: %s sqm. Estimate: KES %s; discount: KES %s. Phone: %s.%s',
    v_request.request_reference,
    v_request.status,
    v_request.request_type,
    v_request.service_name,
    coalesce(v_request.service_category, 'not specified'),
    v_request.location,
    v_request.preferred_date,
    v_request.preferred_time,
    coalesce(v_request.size_sqm::text, 'not provided'),
    v_request.estimated_amount,
    v_request.discount_amount,
    v_request.customer_phone,
    CASE WHEN v_is_test THEN ' TEST RECORD — DO NOT CONTACT.' ELSE '' END
  );

  INSERT INTO public.crm_activities (
    lead_id, activity_type, subject, description, activity_date
  )
  SELECT v_lead.id, 'other',
         'Guest enquiry received: ' || v_request.request_reference,
         v_description,
         v_request.created_at
  WHERE NOT EXISTS (
    SELECT 1 FROM public.crm_activities a
     WHERE a.lead_id = v_lead.id
       AND a.subject = 'Guest enquiry received: ' || v_request.request_reference
  );

  UPDATE public.guest_service_requests
     SET lead_id = v_lead.id,
         status = 'converted_to_lead',
         converted_at = coalesce(converted_at, now()),
         updated_at = now()
   WHERE id = v_request.id;

  RETURN v_lead.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.link_guest_service_request_to_lead(uuid)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_lead_from_guest_service_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.link_guest_service_request_to_lead(NEW.id);
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_lead_from_guest_service_request()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_create_lead_from_guest_service_request
  ON public.guest_service_requests;

CREATE TRIGGER trg_create_lead_from_guest_service_request
AFTER INSERT ON public.guest_service_requests
FOR EACH ROW
EXECUTE FUNCTION public.create_lead_from_guest_service_request();

CREATE OR REPLACE FUNCTION public.create_lead_from_booking_engine_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_client public.clients%ROWTYPE;
  v_lead_id uuid;
  v_name text;
  v_phone text;
  v_location text;
  v_service text;
  v_notes text;
BEGIN
  IF NEW.submitted_at IS NULL OR NEW.lead_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.customer_id IS NOT NULL THEN
    SELECT * INTO v_client
      FROM public.clients
     WHERE id = NEW.customer_id;
  END IF;

  v_name := coalesce(nullif(btrim(v_client.full_name), ''), 'Website customer');
  v_phone := nullif(btrim(v_client.phone), '');
  v_location := coalesce(nullif(btrim(NEW.service_location), ''), nullif(btrim(v_client.location), ''));
  v_service := coalesce(
    nullif(btrim(NEW.extracted_facts->>'service_type'), ''),
    nullif(btrim(NEW.original_customer_request), ''),
    'Website service enquiry'
  );

  v_notes := concat_ws(E'\n',
    'Created from Booking Engine request ' || NEW.request_number || '.',
    'Original request: ' || coalesce(NEW.original_customer_request, 'Not provided'),
    'Requested date: ' || coalesce(NEW.requested_date::text, 'Not specified'),
    'Requested time: ' || coalesce(NEW.requested_time::text, 'Not specified'),
    'Service location: ' || coalesce(v_location, 'Not provided'),
    'Customer notes: ' || coalesce(NEW.customer_notes, 'None'),
    'Extracted facts: ' || coalesce(NEW.extracted_facts::text, '{}')
  );

  INSERT INTO public.leads (
    full_name, phone, location, service_interest, source, status,
    priority, estimated_value, notes
  ) VALUES (
    v_name, v_phone, v_location, v_service, 'booking_engine', 'new',
    'normal', 0, v_notes
  ) RETURNING id INTO v_lead_id;

  INSERT INTO public.crm_activities (
    lead_id, activity_type, subject, description, activity_date
  ) VALUES (
    v_lead_id, 'other',
    'Booking Engine enquiry received: ' || NEW.request_number,
    v_notes,
    coalesce(NEW.submitted_at, NEW.created_at)
  );

  UPDATE public.booking_engine_requests
     SET lead_id = v_lead_id,
         updated_at = now()
   WHERE id = NEW.id
     AND lead_id IS NULL;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_lead_from_booking_engine_request()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_create_lead_from_booking_engine_request
  ON public.booking_engine_requests;

CREATE TRIGGER trg_create_lead_from_booking_engine_request
AFTER INSERT OR UPDATE OF submitted_at ON public.booking_engine_requests
FOR EACH ROW
WHEN (NEW.submitted_at IS NOT NULL)
EXECUTE FUNCTION public.create_lead_from_booking_engine_request();

CREATE OR REPLACE FUNCTION public.notify_admin_new_booking_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.submitted_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.submitted_at IS NULL) THEN
    PERFORM public.notify_concept_admins(
      CASE WHEN NEW.quotation_id IS NOT NULL THEN 'quotation_request' ELSE 'service_request' END,
      CASE WHEN NEW.quotation_id IS NOT NULL THEN 'New quotation request' ELSE 'New website service request' END,
      'Request ' || coalesce(NEW.request_number, '') || ' · ' ||
        coalesce(NEW.original_customer_request, 'Client submitted a request'),
      '/admin/leads'
    );
  END IF;
  RETURN NEW;
END;
$function$;

DO $backfill$
DECLARE
  request_row record;
BEGIN
  FOR request_row IN
    SELECT id
      FROM public.guest_service_requests
     WHERE lead_id IS NULL
     ORDER BY created_at, id
  LOOP
    PERFORM public.link_guest_service_request_to_lead(request_row.id);
  END LOOP;
END;
$backfill$;
