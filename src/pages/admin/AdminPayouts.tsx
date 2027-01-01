import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/agent/StatusBadge';
import { toast } from '@/hooks/use-toast';

type PayoutDecision = 'approved' | 'rejected';

export default function AdminPayouts() {
  const [payouts, setPayouts] = useState<any[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from('payout_requests')
      .select('*')
      .order('requested_at', { ascending: false });
    if (error) {
      toast({ title: 'Could not load payout requests', description: error.message, variant: 'destructive' });
      return;
    }
    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('user_id, full_name, mpesa_number');
    if (profileError) {
      toast({ title: 'Could not load agent details', description: profileError.message, variant: 'destructive' });
    }
    const profileMap: Record<string, any> = {};
    (profiles || []).forEach(p => { profileMap[p.user_id] = p; });
    setPayouts((data || []).map(p => ({ ...p, profile: profileMap[p.agent_id] || {} })));
  };

  useEffect(() => { load(); }, []);

  const handleAction = async (id: string, status: PayoutDecision) => {
    setProcessingId(id);
    const { error } = await (supabase as any).rpc('decide_payout_request', {
      p_payout_id: id,
      p_status: status,
    });
    setProcessingId(null);

    if (error) {
      toast({
        title: 'Payout decision failed',
        description: error.message || 'The payout and wallet ledger were not changed.',
        variant: 'destructive',
      });
      return;
    }

    toast({ title: `Payout ${status}`, description: status === 'approved'
      ? 'The payout was approved and its wallet debit was recorded together.'
      : 'The payout request was rejected.' });
    await load();
  };

  return (
    <div className="min-w-0 space-y-4">
      <h1 className="mb-2 text-xl font-semibold tracking-tight">Payout Management</h1>
      {payouts.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-muted-foreground">No payout requests</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {payouts.map(p => (
            <Card key={p.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="font-semibold">{p.profile?.full_name || 'Unknown'}</p>
                    <p className="text-xs text-muted-foreground">M-Pesa: {p.profile?.mpesa_number}</p>
                    <p className="text-xs text-muted-foreground">{new Date(p.requested_at).toLocaleDateString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">Ksh {Number(p.amount).toLocaleString()}</p>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
                {p.status === 'pending' && (
                  <div className="flex gap-2 mt-2">
                    <Button size="sm" disabled={processingId !== null} onClick={() => handleAction(p.id, 'approved')}>
                      {processingId === p.id ? 'Processing…' : 'Approve'}
                    </Button>
                    <Button size="sm" variant="destructive" disabled={processingId !== null} onClick={() => handleAction(p.id, 'rejected')}>
                      Reject
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
