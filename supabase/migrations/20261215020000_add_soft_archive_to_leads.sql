-- Soft archive support for CRM leads.
-- Archiving hides a lead from the active pipeline without deleting the
-- lead, its linked booking, CRM activities, tasks, or audit history.

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_archived_created_at
  ON public.leads (archived_at, created_at DESC);

COMMENT ON COLUMN public.leads.archived_at IS
  'When set, the lead is temporarily archived and may be restored by an admin.';
COMMENT ON COLUMN public.leads.archived_by IS
  'User who last archived the lead; cleared when the lead is restored.';
