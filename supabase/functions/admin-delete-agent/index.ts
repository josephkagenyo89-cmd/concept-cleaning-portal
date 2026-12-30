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
  { table: 'booking_employee_assignments', column: 'assigned_by_user_id', label: 'employee assignment history' },
  { table: 'booking_engine_requests', column: 'customer_user_id', label: 'service request customer records' },
  { table: 'booking_engine_pricing_rules', column: 'created_by', label: 'pricing rule history' },
  { table: 'booking_engine_question_templates', column: 'created_by', label: 'service questionnaire history' },
  { table: 'booking_engine_service_config', column: 'created_by', label: 'service configuration history' },
  { table: 'booking_engine_setup_step_approvals', column: 'approved_by', label: 'service setup approval history' },
  { table: 'booking_engine_value_offers', column: 'created_by', label: 'service offer history' },
  { table: 'bookings', column: 'assigned_by_user_id', label: 'booking assignment history' },
  { table: 'bookings', column: 'archived_by_user_id', label: 'booking archive history' },
  { table: 'bookings', column: 'discount_approved_by', label: 'booking discount approvals' },
  { table: 'clients', column: 'created_by', label: 'client records created by this agent' },
  { table: 'crm_activities', column: 'created_by', label: 'CRM activity history' },
  { table: 'crm_tasks', column: 'created_by', label: 'CRM task history' },
  { table: 'customer_referrals', column: 'referrer_user_id', label: 'referral history' },
  { table: 'customer_referrals', column: 'referred_user_id', label: 'referral account history' },
  { table: 'customer_reward_redemptions', column: 'approved_by', label: 'reward approval history' },
  { table: 'customer_reward_redemptions', column: 'issued_by', label: 'reward issuance history' },
  { table: 'customer_reward_redemptions', column: 'created_by', label: 'reward redemption history' },
  { table: 'documents', column: 'created_by', label: 'document history' },
  { table: 'employee_timeline', column: 'created_by', label: 'employee timeline history' },
  { table: 'expenses', column: 'created_by', label: 'expense records' },
  { table: 'expenses', column: 'approved_by', label: 'expense approvals' },
  { table: 'hr_employee_contracts', column: 'created_by', label: 'employee contract history' },
  { table: 'hr_job_vacancies', column: 'created_by', label: 'recruitment history' },
  { table: 'hr_leave_balances', column: 'created_by', label: 'leave balance history' },
  { table: 'hr_leave_requests', column: 'created_by', label: 'leave request history' },
  { table: 'income_records', column: 'created_by', label: 'income records' },
  { table: 'income_records', column: 'approved_by', label: 'income approvals' },
  { table: 'inventory_items', column: 'created_by', label: 'inventory records' },
  { table: 'inventory_movements', column: 'created_by', label: 'inventory movement history' },
  { table: 'inventory_stocktakes', column: 'created_by', label: 'inventory stocktake history' },
  { table: 'invoice_payments', column: 'approved_by', label: 'invoice payment approvals' },
  { table: 'invoices', column: 'created_by', label: 'invoice creation history' },
  { table: 'invoices', column: 'approved_by', label: 'invoice approval history' },
  { table: 'journal_entries', column: 'created_by', label: 'journal entry history' },
  { table: 'journal_entries', column: 'approved_by', label: 'journal approvals' },
  { table: 'leads', column: 'created_by', label: 'lead creation history' },
  { table: 'lpos', column: 'created_by', label: 'purchase order history' },
  { table: 'lpos', column: 'approved_by', label: 'purchase order approvals' },
  { table: 'mass_emails', column: 'created_by', label: 'email campaign history' },
  { table: 'notices', column: 'created_by', label: 'notice creation history' },
  { table: 'payroll_runs', column: 'created_by', label: 'payroll run history' },
  { table: 'payroll_runs', column: 'approved_by', label: 'payroll approvals' },
  { table: 'pest_followups', column: 'created_by', label: 'pest control follow-up history' },
  { table: 'pest_jobs', column: 'created_by', label: 'pest control job history' },
  { table: 'petty_cash_funds', column: 'created_by', label: 'petty cash fund history' },
  { table: 'petty_cash_transactions', column: 'created_by', label: 'petty cash transaction history' },
  { table: 'petty_cash_transactions', column: 'approved_by', label: 'petty cash approvals' },
  { table: 'portfolio_posts', column: 'created_by', label: 'portfolio publication history' },
  { table: 'procurement_budgets', column: 'created_by', label: 'procurement budget history' },
  { table: 'procurement_rfqs', column: 'created_by', label: 'procurement request history' },
  { table: 'procurement_supplier_quotes', column: 'created_by', label: 'supplier quote history' },
  { table: 'purchase_requisitions', column: 'approved_by', label: 'purchase requisition approvals' },
  { table: 'quotations', column: 'created_by', label: 'quotation creation history' },
  { table: 'service_contract_schedules', column: 'created_by', label: 'service contract schedule history' },
  { table: 'service_contract_visits', column: 'created_by', label: 'service contract visit history' },
  { table: 'service_contracts', column: 'created_by', label: 'service contract history' },
  { table: 'service_contracts', column: 'approved_by', label: 'service contract approvals' },
  { table: 'signature_tokens', column: 'created_by', label: 'booking signature history' },
  { table: 'sponsored_campaign_billing_records', column: 'created_by', label: 'campaign billing history' },
  { table: 'sponsored_campaigns', column: 'created_by', label: 'campaign creation history' },
  { table: 'sponsored_campaigns', column: 'approved_by', label: 'campaign approval history' },
  { table: 'suppliers', column: 'created_by', label: 'supplier records' },
  { table: 'accounting_accounts', column: 'created_by', label: 'accounting account history' },
  { table: 'accounting_asset_depreciation', column: 'created_by', label: 'asset depreciation history' },
  { table: 'accounting_asset_depreciation', column: 'approved_by', label: 'asset depreciation approvals' },
  { table: 'accounting_bank_accounts', column: 'created_by', label: 'bank account setup history' },
  { table: 'accounting_bank_reconciliations', column: 'created_by', label: 'bank reconciliation history' },
  { table: 'accounting_bank_reconciliations', column: 'approved_by', label: 'bank reconciliation approvals' },
  { table: 'accounting_budgets', column: 'created_by', label: 'accounting budget history' },
  { table: 'accounting_budgets', column: 'approved_by', label: 'accounting budget approvals' },
  { table: 'accounting_financial_years', column: 'created_by', label: 'financial year setup history' },
  { table: 'accounting_fixed_assets', column: 'created_by', label: 'fixed asset history' },
  { table: 'accounting_fixed_assets', column: 'approved_by', label: 'fixed asset approvals' },
  { table: 'accounting_periods', column: 'created_by', label: 'accounting period history' },
  { table: 'accounting_accounts', column: 'updated_by', label: 'accounting account change history' },
  { table: 'accounting_approvals', column: 'submitted_by', label: 'accounting approval submissions' },
  { table: 'accounting_approvals', column: 'decided_by', label: 'accounting approval decisions' },
  { table: 'accounting_financial_years', column: 'closed_by', label: 'financial year closing history' },
  { table: 'accounting_fixed_assets', column: 'paid_by', label: 'fixed asset payment history' },
  { table: 'accounting_periods', column: 'closed_by', label: 'accounting period closing history' },
  { table: 'accounting_settings', column: 'updated_by', label: 'accounting settings history' },
  { table: 'bookings', column: 'last_modified_by', label: 'booking modification history' },
  { table: 'bookings', column: 'client_signature_bypassed_by', label: 'booking signature bypass history' },
  { table: 'bookings', column: 'review_request_sent_by', label: 'booking review request history' },
  { table: 'booking_engine_flags', column: 'resolved_by', label: 'service system issue resolution history' },
  { table: 'booking_engine_pricing_rules', column: 'updated_by', label: 'pricing rule change history' },
  { table: 'booking_engine_question_templates', column: 'updated_by', label: 'questionnaire change history' },
  { table: 'booking_engine_service_config', column: 'updated_by', label: 'service configuration change history' },
  { table: 'booking_engine_value_offers', column: 'updated_by', label: 'service offer change history' },
  { table: 'customer_account_link_requests', column: 'reviewed_by', label: 'customer account review history' },
  { table: 'customer_feedback', column: 'submitted_by', label: 'customer feedback submission history' },
  { table: 'customer_reward_catalog', column: 'created_by', label: 'reward catalogue history' },
  { table: 'expenses', column: 'paid_by', label: 'expense payment history' },
  { table: 'goods_received_notes', column: 'received_by', label: 'goods receipt history' },
  { table: 'goods_received_notes', column: 'posted_by', label: 'goods receipt posting history' },
  { table: 'guest_service_requests', column: 'converted_by', label: 'guest service conversion history' },
  { table: 'hr_attendance_records', column: 'recorded_by', label: 'staff attendance records' },
  { table: 'hr_attendance_records', column: 'updated_by', label: 'staff attendance change history' },
  { table: 'hr_employee_contracts', column: 'management_signed_by', label: 'employee contract signature history' },
  { table: 'hr_employee_contracts', column: 'updated_by', label: 'employee contract change history' },
  { table: 'hr_job_applications', column: 'reviewed_by', label: 'job application review history' },
  { table: 'hr_job_vacancies', column: 'updated_by', label: 'job vacancy change history' },
  { table: 'hr_leave_balances', column: 'updated_by', label: 'leave balance change history' },
  { table: 'hr_leave_requests', column: 'decided_by', label: 'leave request decisions' },
  { table: 'hr_leave_requests', column: 'updated_by', label: 'leave request change history' },
  { table: 'inventory_stocktakes', column: 'posted_by', label: 'inventory stocktake posting history' },
  { table: 'invoice_payments', column: 'recorded_by', label: 'invoice payment records' },
  { table: 'invoices', column: 'rejected_by', label: 'invoice rejection history' },
  { table: 'journal_entries', column: 'posted_by', label: 'journal posting history' },
  { table: 'journal_entries', column: 'voided_by', label: 'journal void history' },
  { table: 'leads', column: 'archived_by', label: 'lead archive history' },
  { table: 'pest_certificates', column: 'generated_by', label: 'pest control certificate history' },
  { table: 'pest_inspections', column: 'inspected_by', label: 'pest inspection history' },
  { table: 'pest_photos', column: 'uploaded_by', label: 'pest job photo history' },
  { table: 'pest_treatments', column: 'performed_by', label: 'pest treatment history' },
  { table: 'purchase_requisitions', column: 'requested_by', label: 'purchase requisition history' },
  { table: 'quotations', column: 'customer_responded_by', label: 'quotation response history' },
  { table: 'service_certificates', column: 'generated_by', label: 'service certificate history' },
  { table: 'service_certificates', column: 'signature_bypassed_by', label: 'service certificate signature bypass history' },
  { table: 'smtp_settings', column: 'updated_by', label: 'email settings change history' },
  { table: 'system_settings', column: 'updated_by', label: 'system settings change history' },
  { table: 'website_content', column: 'updated_by', label: 'website content change history' },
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

  if (input.action === 'list-agent-roles') {
    const { data: roles, error: rolesError } = await db.from('user_roles').select('user_id, role');
    if (rolesError) return json({ error: 'Unable to load account roles.' }, 500);
    return json({ roles: roles || [] });
  }

  const targetId = typeof input.user_id === 'string' ? input.user_id.trim() : '';
  if (!targetId || targetId.length > 64) return json({ error: 'A valid agent account ID is required.' }, 400);
  if (targetId === callerData.user.id) return json({ error: 'You cannot delete your own account.' }, 400);

  const { data: targetRoles, error: targetRoleError } = await db
    .from('user_roles')
    .select('role')
    .eq('user_id', targetId);

  if (targetRoleError) return json({ error: 'Unable to verify the target account role.' }, 500);

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('full_name, email, agent_code')
    .eq('user_id', targetId)
    .maybeSingle();

  if (profileError) return json({ error: 'Unable to verify the agent profile.' }, 500);
  if (!profile) return json({ error: 'The agent profile could not be found.' }, 404);

  // Older agent profiles predate user_roles entries. Allow those only when they
  // have the dedicated agent-code format and no conflicting role is assigned.
  const hasAgentRole = targetRoles?.some((row) => row.role === 'agent') ?? false;
  const hasConflictingRole = targetRoles?.some((row) => row.role !== 'agent') ?? false;
  const isLegacyAgent = (targetRoles?.length ?? 0) === 0 && /^CCS-AGT-\d{5}$/.test(profile.agent_code || '');
  if (hasConflictingRole || (!hasAgentRole && !isLegacyAgent)) {
    return json({ error: 'This action is only available for agent accounts, not admin or unrelated accounts.' }, 403);
  }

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
