import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { getTier } from '@/lib/commission';
import TierBadge from '@/components/agent/TierBadge';
import { cn } from '@/lib/utils';
import { Loader2, Plus, Trash2, UserPlus, X } from 'lucide-react';
import type { Database } from '@/integrations/supabase/types';

type AgentProfile = Database['public']['Tables']['profiles']['Row'] & { cumulativeRevenue: number; role: string | null };

type AgentForm = {
  full_name: string;
  email: string;
  phone: string;
  town_estate: string;
  mpesa_number: string;
};

const emptyForm: AgentForm = {
  full_name: '',
  email: '',
  phone: '',
  town_estate: '',
  mpesa_number: '',
};

export default function AdminAgents() {
  const { user, isSuperAdmin } = useAuth();
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null);
  const [form, setForm] = useState<AgentForm>(emptyForm);

  const load = async () => {
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (profilesError) {
      toast({ title: 'Unable to load agents', description: profilesError.message, variant: 'destructive' });
      return;
    }

    // Keep legacy agent profiles visible, but distinguish actual agents from admin accounts.
    const [{ data: bookings }, { data: roleResult, error: roleError }] = await Promise.all([
      supabase.from('bookings').select('agent_id, price').eq('status', 'completed'),
      isSuperAdmin
        ? supabase.functions.invoke('admin-delete-agent', { body: { action: 'list-agent-roles' } })
        : Promise.resolve({ data: { roles: [] }, error: null }),
    ]);

    const revenueMap: Record<string, number> = {};
    (bookings || []).forEach(b => {
      if (b.agent_id) revenueMap[b.agent_id] = (revenueMap[b.agent_id] || 0) + Number(b.price || 0);
    });

    if (roleError || roleResult?.error || !Array.isArray(roleResult?.roles)) {
      if (isSuperAdmin) {
        toast({
          title: 'Unable to verify agent roles',
          description: 'Permanent deletion is disabled until the system can verify account roles.',
          variant: 'destructive',
        });
      }
      setAgents((profiles || []).map(p => ({
        ...p,
        role: 'unknown',
        cumulativeRevenue: revenueMap[p.user_id] || 0,
      })));
      return;
    }

    const roleMap = new Map<string, string>();
    (roleResult.roles as Array<{ user_id: string; role: string }>).forEach(r => {
      roleMap.set(r.user_id, roleMap.has(r.user_id) ? 'conflict' : r.role);
    });
    setAgents((profiles || []).map(p => ({
      ...p,
      role: roleMap.get(p.user_id) ?? null,
      cumulativeRevenue: revenueMap[p.user_id] || 0,
    })));
  };

  useEffect(() => { void load(); }, []);

  const updateStatus = async (agentUserId: string, status: Database['public']['Enums']['agent_status']) => {
    const { error } = await supabase.from('profiles').update({ status }).eq('user_id', agentUserId);
    if (error) {
      toast({ title: 'Failed', description: error.message, variant: 'destructive' });
      return;
    }
    if (user) {
      await supabase.from('audit_logs').insert({
        admin_id: user.id,
        action: `agent_${status}`,
        target_type: 'profile',
        target_id: agentUserId,
      });
    }
    toast({ title: `Agent ${status}` });
    void load();
  };

  const handleDeleteAgent = async (agent: AgentProfile) => {
    if (!isSuperAdmin || !agent?.user_id || deletingAgentId) return;

    const identity = agent.email || agent.agent_code || agent.user_id;
    const confirmed = window.confirm(
      `Permanently delete agent account for ${agent.full_name || 'this agent'} ( ${identity} )?\n\nThis can only proceed if the account has no bookings, commissions, payouts or other linked records. This action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingAgentId(agent.user_id);
    const { data, error } = await supabase.functions.invoke('admin-delete-agent', {
      body: { user_id: agent.user_id },
    });
    setDeletingAgentId(null);

    // Supabase FunctionsHttpError stores the Edge Function Response in error.context.
    // Read its JSON body so deliberate 409 safeguards show their real explanation
    // instead of the generic "Edge Function returned a non-2xx status code".
    let functionError: { error?: string; code?: string } | null = null;
    if (error?.context && typeof error.context === 'object' && 'json' in error.context) {
      try {
        functionError = await (error.context as Response).clone().json();
      } catch {
        functionError = null;
      }
    }

    const failureCode = data?.code || functionError?.code;
    const failureMessage = data?.error || functionError?.error || error?.message;
    if (error || data?.error) {
      toast({
        title: failureCode === 'AGENT_HAS_HISTORY' ? 'Deletion blocked — records retained' : 'Unable to delete agent',
        description: failureMessage || 'The server rejected the request. No account data was deleted.',
        variant: 'destructive',
      });
      return;
    }

    const warnings = [data?.audit_warning, data?.cleanup_warning].filter((message): message is string => typeof message === 'string' && message.length > 0);
    toast({
      title: warnings.length ? 'Agent deleted — review warning' : 'Agent permanently deleted',
      description: warnings.join(' ') || `${agent.full_name || 'The agent'} no longer has an account.`,
    });
    void load();
  };

  const handleCreateAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSuperAdmin) {
      toast({ title: 'Access denied', description: 'Only a Super Admin can register an agent.', variant: 'destructive' });
      return;
    }

    setCreating(true);
    const { data, error } = await supabase.functions.invoke('admin-create-agent', {
      body: {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        town_estate: form.town_estate.trim(),
        mpesa_number: form.mpesa_number.trim(),
      },
    });
    setCreating(false);

    if (error || data?.error) {
      toast({
        title: 'Agent registration failed',
        description: data?.error || error?.message || 'Please try again.',
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: 'Agent registered',
      description: `An invitation has been sent to ${form.email.trim()}.`,
    });
    setForm(emptyForm);
    setShowAddForm(false);
    void load();
  };

  const statusColor = (s: string) => {
    if (s === 'approved') return 'bg-success/20 text-success';
    if (s === 'suspended') return 'bg-destructive/20 text-destructive';
    return 'bg-warning/20 text-warning-foreground';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Agents</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage agent accounts, approval status and sales performance.</p>
        </div>
        {isSuperAdmin && (
          <Button onClick={() => setShowAddForm(value => !value)}>
            {showAddForm ? <X className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
            {showAddForm ? 'Close' : 'Add Agent'}
          </Button>
        )}
      </div>

      {showAddForm && isSuperAdmin && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-primary/10 p-2"><UserPlus className="h-5 w-5 text-primary" /></div>
              <div>
                <CardTitle>Register a new agent</CardTitle>
                <CardDescription>The agent will receive an email invitation to set their password. Their account will be activated after registration.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateAgent} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="agent-full-name">Full name</Label>
                  <Input id="agent-full-name" value={form.full_name} onChange={e => setForm(v => ({ ...v, full_name: e.target.value }))} autoComplete="name" required maxLength={120} placeholder="Agent's full name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="agent-email">Email address</Label>
                  <Input id="agent-email" type="email" value={form.email} onChange={e => setForm(v => ({ ...v, email: e.target.value }))} autoComplete="email" required maxLength={254} placeholder="agent@example.com" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="agent-phone">Phone number</Label>
                  <Input id="agent-phone" type="tel" value={form.phone} onChange={e => setForm(v => ({ ...v, phone: e.target.value }))} autoComplete="tel" required maxLength={30} placeholder="07XX XXX XXX" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="agent-location">Town / Estate</Label>
                  <Input id="agent-location" value={form.town_estate} onChange={e => setForm(v => ({ ...v, town_estate: e.target.value }))} required maxLength={120} placeholder="e.g. Ruaka" />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="agent-mpesa">M-Pesa number</Label>
                  <Input id="agent-mpesa" type="tel" value={form.mpesa_number} onChange={e => setForm(v => ({ ...v, mpesa_number: e.target.value }))} required maxLength={30} placeholder="Number used for commission payments" />
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => { setShowAddForm(false); setForm(emptyForm); }} disabled={creating}>Cancel</Button>
                <Button type="submit" disabled={creating}>
                  {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {creating ? 'Registering…' : 'Register Agent & Send Invitation'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {agents.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-muted-foreground">No agents registered yet.</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {agents.map(a => (
            <Card key={a.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2 gap-3">
                  <div>
                    <p className="font-semibold">{a.full_name}</p>
                    <p className="text-xs font-mono text-primary mt-0.5">Agent ID: {a.agent_code || 'Code pending'}</p>
                    <p className="text-xs text-muted-foreground">{a.phone} · {a.town_estate}</p>
                    <p className="text-xs text-muted-foreground">M-Pesa: {a.mpesa_number}</p>
                    {a.email && <p className="text-xs text-muted-foreground">{a.email}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={cn('capitalize', statusColor(a.status))}>{a.status}</Badge>
                    <TierBadge tier={getTier(a.cumulativeRevenue)} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-2">Revenue: Ksh {a.cumulativeRevenue.toLocaleString()}</p>
                <div className="flex flex-wrap gap-2">
                  {isSuperAdmin && (a.role === 'agent' || (!a.role && /^CCS-AGT-\d{5}$/.test(a.agent_code || ''))) && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-destructive/40 text-destructive hover:bg-destructive/10"
                      onClick={() => void handleDeleteAgent(a)}
                      disabled={deletingAgentId !== null}
                    >
                      {deletingAgentId === a.user_id ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1" />}
                      {deletingAgentId === a.user_id ? 'Deleting…' : 'Delete'}
                    </Button>
                  )}
                  {a.status === 'pending' && (
                    <>
                      <Button size="sm" onClick={() => updateStatus(a.user_id, 'approved')}>Approve</Button>
                      <Button size="sm" variant="destructive" onClick={() => updateStatus(a.user_id, 'suspended')}>Reject</Button>
                    </>
                  )}
                  {a.status === 'approved' && (
                    <Button size="sm" variant="destructive" onClick={() => updateStatus(a.user_id, 'suspended')}>Suspend</Button>
                  )}
                  {a.status === 'suspended' && (
                    <Button size="sm" onClick={() => updateStatus(a.user_id, 'approved')}>Activate</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
