CREATE OR REPLACE FUNCTION public.reject_profile_edit(request_id uuid, rejection_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  req public.profile_edit_requests%ROWTYPE;
  requester_role public.app_role;
  reviewer_is_super boolean;
  note_text text := NULLIF(btrim(COALESCE(rejection_note,'')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF note_text IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  SELECT * INTO req
  FROM public.profile_edit_requests
  WHERE id=request_id AND status='pending'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found or already processed';
  END IF;

  SELECT ur.role INTO requester_role
  FROM public.user_roles ur
  WHERE ur.user_id=req.user_id
  ORDER BY CASE ur.role WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 WHEN 'agent' THEN 3 ELSE 4 END
  LIMIT 1;

  reviewer_is_super := public.has_role(auth.uid(), 'super_admin'::public.app_role);
  IF req.user_id=auth.uid() AND NOT reviewer_is_super THEN
    RAISE EXCEPTION 'Only a Super Admin may reject their own profile edit';
  END IF;
  IF requester_role IN ('admin','super_admin') AND NOT reviewer_is_super THEN
    RAISE EXCEPTION 'Only Super Admins can reject admin profile edits';
  END IF;

  UPDATE public.profile_edit_requests
  SET status='rejected', reviewer_id=auth.uid(), reviewed_at=now(), reviewer_notes=note_text
  WHERE id=request_id;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (auth.uid(), 'profile_edit_rejected', 'profile_edit_request', request_id,
    jsonb_build_object('subject_user_id',req.user_id,'reason',note_text,
      'super_admin_override',reviewer_is_super AND req.user_id=auth.uid()));
END;
$$;

REVOKE ALL ON FUNCTION public.reject_profile_edit(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_profile_edit(uuid,text) TO authenticated;
