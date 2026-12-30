-- Extend Super Admin override to profile-edit approvals while retaining role hierarchy for Admins.
BEGIN;

CREATE OR REPLACE FUNCTION public.approve_profile_edit(request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  req public.profile_edit_requests%ROWTYPE;
  requester_role public.app_role;
  reviewer_is_admin boolean;
  reviewer_is_super boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_super(auth.uid()) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  SELECT * INTO req
  FROM public.profile_edit_requests
  WHERE id = request_id AND status = 'pending'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found or already processed';
  END IF;

  SELECT ur.role INTO requester_role
  FROM public.user_roles ur
  WHERE ur.user_id = req.user_id
  ORDER BY CASE ur.role WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 WHEN 'agent' THEN 3 ELSE 4 END
  LIMIT 1;

  reviewer_is_super := public.has_role(auth.uid(), 'super_admin'::public.app_role);
  reviewer_is_admin := public.is_admin_or_super(auth.uid());

  IF req.user_id = auth.uid() AND NOT reviewer_is_super THEN
    RAISE EXCEPTION 'Only a Super Admin may approve their own profile edit';
  END IF;

  IF requester_role IN ('admin','super_admin') AND NOT reviewer_is_super THEN
    RAISE EXCEPTION 'Only Super Admins can approve admin profile edits';
  END IF;

  IF requester_role = 'agent' AND NOT reviewer_is_admin THEN
    RAISE EXCEPTION 'Only Admins or Super Admins can approve agent profile edits';
  END IF;

  UPDATE public.profiles
  SET full_name = COALESCE(req.proposed_data->>'full_name', full_name),
      phone = COALESCE(req.proposed_data->>'phone', phone),
      town_estate = COALESCE(req.proposed_data->>'town_estate', town_estate),
      mpesa_number = COALESCE(req.proposed_data->>'mpesa_number', mpesa_number),
      updated_at = now()
  WHERE user_id = req.user_id;

  UPDATE public.profile_edit_requests
  SET status = 'approved',
      reviewer_id = auth.uid(),
      reviewed_at = now(),
      reviewer_notes = CASE
        WHEN req.user_id = auth.uid() AND reviewer_is_super
        THEN 'Approved by Super Admin override'
        ELSE reviewer_notes
      END
  WHERE id = request_id;

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'profile_edit_approved',
    'profile_edit_request',
    request_id,
    jsonb_build_object(
      'subject_user_id', req.user_id,
      'super_admin_override', reviewer_is_super AND req.user_id = auth.uid()
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_profile_edit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_profile_edit(uuid) TO authenticated;

COMMIT;
