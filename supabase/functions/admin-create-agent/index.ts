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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: 'Agent registration is not configured on the server.' }, 503);
  }

  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return json({ error: 'Authentication required.' }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return json({ error: 'Your session is invalid. Please sign in again.' }, 401);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: superRole, error: roleError } = await db
    .from('user_roles')
    .select('id')
    .eq('user_id', callerData.user.id)
    .eq('role', 'super_admin')
    .maybeSingle();

  if (roleError || !superRole) return json({ error: 'Only a Super Admin can register agents.' }, 403);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const townEstate = typeof input.town_estate === 'string' ? input.town_estate.trim() : '';
  const mpesaNumber = typeof input.mpesa_number === 'string' ? input.mpesa_number.trim() : '';

  if (!fullName || !email || !phone || !townEstate || !mpesaNumber) {
    return json({ error: 'Complete all agent details before submitting.' }, 400);
  }
  if (fullName.length > 120 || email.length > 254 || phone.length > 30 || townEstate.length > 120 || mpesaNumber.length > 30) {
    return json({ error: 'One or more fields exceed the allowed length.' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Enter a valid email address.' }, 400);
  }

  const redirectTo = 'https://concept-cleaning-portal-ozwi25qj7.vercel.app/reset-password';
  const { data: inviteData, error: inviteError } = await db.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName, phone, town_estate: townEstate, mpesa_number: mpesaNumber },
    redirectTo,
  });

  if (inviteError || !inviteData.user) {
    const message = inviteError?.message || 'Unable to create the invitation.';
    const duplicate = /already|registered|exists/i.test(message);
    return json({ error: duplicate ? 'An account with this email address already exists.' : message }, duplicate ? 409 : 400);
  }

  const agentId = inviteData.user.id;
  const { error: profileError } = await db
    .from('profiles')
    .update({
      full_name: fullName,
      email,
      phone,
      town_estate: townEstate,
      mpesa_number: mpesaNumber,
      status: 'approved',
    })
    .eq('user_id', agentId);

  if (profileError) {
    await db.auth.admin.deleteUser(agentId);
    return json({ error: 'The login invitation was created, but the agent profile could not be completed. Please retry.' }, 500);
  }

  const { error: agentRoleError } = await db.from('user_roles').insert({
    user_id: agentId,
    role: 'agent',
  });

  if (agentRoleError) {
    await db.auth.admin.deleteUser(agentId);
    return json({ error: 'The agent role could not be assigned. No agent account was retained; please retry.' }, 500);
  }

  const { error: auditError } = await db.from('audit_logs').insert({
    admin_id: callerData.user.id,
    action: 'agent_created_by_super_admin',
    target_type: 'profile',
    target_id: agentId,
    details: { email, agent_name: fullName, registration_source: 'erp_super_admin' },
  });

  if (auditError) {
    console.error('Agent created but audit logging failed:', auditError.message);
    await db.auth.admin.deleteUser(agentId);
    return json({ error: 'Agent registration could not be completed because the audit record failed. Please retry.' }, 500);
  }

  const { data: profile } = await db
    .from('profiles')
    .select('agent_code')
    .eq('user_id', agentId)
    .maybeSingle();

  return json({ success: true, agent_id: agentId, agent_code: profile?.agent_code ?? null });
});
