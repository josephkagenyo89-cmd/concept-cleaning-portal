CREATE OR REPLACE FUNCTION public.decide_booking_discount_approval(
  p_booking_id uuid,
  p_decision text,
  p_comment text
) RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  b public.bookings%ROWTYPE;
  is_super boolean;
  comment_text text := NULLIF(btrim(COALESCE(p_comment,'')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid discount decision';
  END IF;
  IF comment_text IS NULL THEN
    RAISE EXCEPTION 'An approval or rejection comment is required';
  END IF;

  is_super := public.has_role(auth.uid(), 'super_admin'::public.app_role);

  SELECT * INTO b
  FROM public.bookings
  WHERE id=p_booking_id AND discount_approval_status='pending'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Discount request is not pending or has already been reviewed';
  END IF;
  IF b.created_by_user_id=auth.uid() AND NOT is_super THEN
    RAISE EXCEPTION 'Only a Super Admin may review their own discount request';
  END IF;

  UPDATE public.bookings
  SET discount_approval_status=p_decision,
      discount_approved_by=auth.uid(),
      discount_approved_at=now(),
      discount_approval_comment=comment_text
  WHERE id=p_booking_id
  RETURNING * INTO b;

  INSERT INTO public.audit_logs(admin_id,action,target_type,target_id,details)
  VALUES (
    auth.uid(),
    CASE WHEN p_decision='approved' THEN 'booking_discount_approved' ELSE 'booking_discount_rejected' END,
    'booking',
    p_booking_id,
    jsonb_build_object('comment',comment_text,'requester_user_id',b.created_by_user_id,
      'super_admin_override',is_super AND b.created_by_user_id=auth.uid())
  );
  RETURN b;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_booking_discount_approval(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.decide_booking_discount_approval(uuid,text,text) TO authenticated;
