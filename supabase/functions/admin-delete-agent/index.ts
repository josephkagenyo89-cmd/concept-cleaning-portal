import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const linkedRecords = [
  { table: 'bookings', column: 'agent_id', label: 'bookings' },
  { table: 'bookings', column: 'salesperson_id', label: 'salesperson booking records' },
  { table: 'bookings', column: 'created_by_user_id', label: 'bookings created by this agent' },
  { table: 'bookings', column: 'assigned_to_user_id', label: 'bookings assigned to this agent' },
  { table: 'commissions', column: 'agent_id', label: 'commissions' },
  { table: 'payout_requests', column: 'agent_id', label: 'payout requests' },
  { table: 'wallet_ledger', column: 'agent_id', label: 'wallet transactions' },
  { table: 'conversations', column: 'agent_id', label: 'agent conversations' },
  { table: 'customer_feedback', column: 'agent_id', label: 'customer feedback records' },
  { table: 'invoices', column: 'salesperson_id', label: 'invoices' },
  { table: 'quotations', column: 'salesperson_id', label: 'quotations' },
  { table: 'booking_engine_requests', column: 'assigned_to', label: 'assigned service requests' },
  { table: 'booking_engine_request_events', column: 'actor_user_id', label: 'service request activity history' },
  { table: 'assets', column: 'user_id', label: 'uploaded assets' },
  { table: 'clients', column: 'user_id', label: 'client accounts' },
  { table: 'customer_account_link_requests', column: 'user_id', label: 'customer account requests' },
  { table: 'customer_booking_drafts', column: 'user_id', label: 'saved booking drafts' },
  { table: 'customer_loyalty_accounts', column: 'user_id', label: 'loyalty accounts' },
  { table: 'customer_loyalty_transactions', column: 'user_id', label: 'loyalty transactions' },
  { table: 'customer_notifications', column: 'user_id', label: 'customer notifications' },
  { table: 'customer_properties', column: 'user_id', label: 'customer properties' },
  { table: 'customer_property_assets', column: 'user_id', label: 'customer property assets' },
  { table: 'customer_reward_redemptions', column: 'user_id', label: 'reward redemptions' },
  { table: 'employees', column: 'user_id', label: 'employee records' },
  { table: 'notice_acknowledgements', column: 'user_id', label: 'notice acknowledgements' },
  { table: 'profile_edit_requests', column: 'user_id', label: 'profile change requests' },
  { table: 'profile_edit_requests', column: 'reviewer_id', label: 'profile review history' },
  { table: 'shop_orders', column: 'user_id', label: 'shop orders' },
  { table: 'website_analytics_events', column: 'user_id', label: 'website activity history' },
  { table: 'website_customer_profiles', column: 'user_id', label: 'website customer profiles' },
  { table: 'website_service_requests', column: 'user_id', label: 'website service requests' },
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: 'Agent deletion is not configured on the server.' }, 503);
  }

  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Authentication required.' }, 401);

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return json({ error: 'Your session is invalid. Please sign in again.' }, 401);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerRole, error: callerRoleError } = await db
    .from('user_roles')
    .select('id')
    .eq('user_id', callerData.user.id)
    .eq('role', 'super_admin')
    .maybeSingle();

  if (callerRoleError || !callerRole) return json({ error: 'Only a Super Admin can permanently delete an agent.' }, 403);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const targetId = typeof input.user_id === 'string' ? input.user_id.trim() : '';
  if (!targetId || targetId.length > 64) return json({ error: 'A valid agent account ID is required.' }, 400);
  if (targetId === callerData.user.id) return json({ error: 'You cannot delete your own account.' }, 400);

  const { data: targetRoles, error: targetRoleError } = await db
    .from('user_roles')
    .select('role')
    .eq('user_id', targetId);

  if (targetRoleError) return json({ error: 'Unable to verify the target account role.' }, 500);
  if (!targetRoles?.some((row) => row.role === 'agent') || targetRoles.some((row) => row.role !== 'agent')) {
    return json({ error: 'This action is only available for accounts that have the agent role and no other role.' }, 403);
  }

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('full_name, email, agent_code')
    .eq('user_id', targetId)
    .maybeSingle();

  if (profileError) return json({ error: 'Unable to verify the agent profile.' }, 500);
  if (!profile) return json({ error: 'The agent profile could not be found.' }, 404);

  const checks = await Promise.all(linkedRecords.map(async (reference) => {
    const { count, error } = await db
      .from(reference.table)
      .select('*', { count: 'exact', head: true })
      .eq(reference.column, targetId);
    return { ...reference, count: count ?? 0, error };
  }));

  const failedCheck = checks.find((check) => check.error);
  if (failedCheck) {
    console.error('Agent deletion preflight failed:', failedCheck.table, failedCheck.column, failedCheck.error?.message);
    return json({ error: 'The system could not verify all linked records. No account data was deleted. Please try again or contact support.' }, 500);
  }

  const dependencies = checks.filter((check) => (check.count ?? 0) > 0);
  if (dependencies.length > 0) {
    return json({
      code: 'AGENT_HAS_HISTORY',
      error: `Permanent deletion is blocked because this agent has linked records: ${dependencies.map((item) => item.label).join(', ')}. Suspend the agent instead so the business history remains intact.`,
      linked_record_types: dependencies.map((item) => item.label),
    }, 409);
  }

  const { error: deleteError } = await db.auth.admin.deleteUser(targetId, false);
  if (deleteError) {
    console.error('Agent account deletion failed:', deleteError.message);
    return json({
      error: 'The account could not be deleted. A linked database record may still depend on it; no business records were removed.',
    }, 409);
  }

  // This project does not define foreign keys from agent profile/role rows to auth.users.
  // Clean up those identity rows explicitly after the Auth account is successfully removed.
  const { error: roleCleanupError } = await db.from('user_roles').delete().eq('user_id', targetId);
  const { error: profileCleanupError } = await db.from('profiles').delete().eq('user_id', targetId);
  if (roleCleanupError || profileCleanupError) {
    console.error('Agent Auth account deleted, but profile cleanup failed:', {
      roleCleanupError: roleCleanupError?.message,
      profileCleanupError: profileCleanupError?.message,
    });
  }

  const { error: auditError } = await db.from('audit_logs').insert({
    admin_id: callerData.user.id,
    action: 'agent_permanently_deleted',
    target_type: 'agent_account',
    target_id: targetId,
    details: {
      email: profile.email,
      agent_name: profile.full_name,
      agent_code: profile.agent_code,
      deleted_by: callerData.user.id,
      deletion_mode: 'permanent_auth_user_deletion',
    },
  });

  if (auditError) console.error('Agent was deleted but audit logging failed:', auditError.message);

  return json({
    success: true,
    audit_warning: auditError ? 'The account was deleted, but the audit log could not be written.' : null,
    cleanup_warning: roleCleanupError || profileCleanupError ? 'The Auth account was deleted, but one or more profile records require manual cleanup.' : null,
  });
});
