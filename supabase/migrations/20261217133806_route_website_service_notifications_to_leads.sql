CREATE OR REPLACE FUNCTION public.notify_admin_new_website_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.notify_concept_admins(
    'service_request',
    'New website service request: ' || COALESCE(NEW.request_reference, 'Request'),
    COALESCE(NEW.customer_name, 'A client') || ' · ' ||
      COALESCE(NEW.customer_phone, '') || ' · ' ||
      COALESCE(NEW.service_location, ''),
    '/admin/leads'
  );
  RETURN NEW;
END;
$function$;
