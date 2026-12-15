import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Award, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { generateServiceCertificate, downloadCertificate } from '@/lib/serviceCertificates';
import { toast } from '@/hooks/use-toast';
import FeedbackDialog from '@/components/feedback/FeedbackDialog';
import { supabase } from '@/integrations/supabase/client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface Props {
  bookingId: string;
  size?: 'sm' | 'default' | 'lg';
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  className?: string;
  onGenerated?: () => void;
}

/**
 * Manual trigger button — issues a Service Completion Certificate only after
 * staff sign-off and a recorded Google review request (legacy signed bookings remain supported).
 */
export default function GenerateCertificateButton({ bookingId, size = 'sm', variant = 'outline', className, onGenerated }: Props) {
  const { user, profile, isAdmin, isSuperAdmin } = useAuth();
  const [busy, setBusy] = useState(false);
  const [bypassOpen, setBypassOpen] = useState(false);
  const [bypassReason, setBypassReason] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCtx, setFeedbackCtx] = useState<{
    clientName: string; clientId?: string; clientPhone?: string;
    agentId?: string; agentName?: string; serviceName?: string;
  }>({ clientName: '' });

  const loadFeedbackContext = async () => {
    const { data: b } = await supabase
      .from('bookings')
      .select('client_id, client_name, client_phone, agent_id, services(name)')
      .eq('id', bookingId)
      .maybeSingle();
    if (!b) return;
    let agentName = '';
    if (b.agent_id) {
      const { data: ap } = await supabase.from('profiles').select('full_name').eq('user_id', b.agent_id).maybeSingle();
      agentName = ap?.full_name || '';
    }
    setFeedbackCtx({
      clientName: b.client_name,
      clientId: b.client_id || undefined,
      clientPhone: b.client_phone || undefined,
      agentId: b.agent_id || undefined,
      agentName,
      serviceName: (b as any).services?.name,
    });
    setFeedbackOpen(true);
  };

  const run = async () => {
    if (!user) return;
    setBusy(true);
    const res = await generateServiceCertificate({
      bookingId,
      generatedById: user.id,
      generatedByName: profile?.full_name || 'Admin',
      generatedByRole: isSuperAdmin ? 'super_admin' : 'admin',
      ...opts,
    });
    setBusy(false);
    if (!res.ok || !res.certificate) {
      toast({ title: 'Cannot generate certificate', description: res.reason, variant: 'destructive' });
      return;
    }
    toast({
      title: 'Certificate generated',
      description: res.certificate.certificate_number,
    });
    downloadCertificate(res.certificate);
    onGenerated?.();
    await loadFeedbackContext();
  };

  const handleClick = async () => {
    if (!user) return;
    if (!isAdmin && !isSuperAdmin) {
      toast({ title: 'Only Admins can issue certificates', variant: 'destructive' });
      return;
    }
    await run();
  };

  return (
    <>
      <Button size={size} variant={variant} onClick={handleClick} disabled={busy} className={className}>
        {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Award className="h-4 w-4 mr-2" />}
        Generate Certificate
      </Button>

      <FeedbackDialog
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        bookingId={bookingId}
        clientId={feedbackCtx.clientId}
        clientName={feedbackCtx.clientName}
        clientPhone={feedbackCtx.clientPhone}
        agentId={feedbackCtx.agentId}
        agentName={feedbackCtx.agentName}
        serviceName={feedbackCtx.serviceName}
      />
    </>
  );
}
