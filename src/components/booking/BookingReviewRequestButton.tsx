import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { loadAllSettings } from '@/lib/settings';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { MessageCircle, Star, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface BookingReviewRequest {
  id: string;
  client_name?: string | null;
  client_phone?: string | null;
  service_date?: string | null;
  line_items?: any[] | null;
  services?: { name?: string | null } | null;
  staff_signature?: string | null;
  status?: string | null;
  review_request_sent_at?: string | null;
  review_request_sent_by_name?: string | null;
}

interface Props {
  booking: BookingReviewRequest;
  onSent?: () => void;
}

function normalizeKenyanPhone(value: string) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('254')) return digits;
  if (digits.startsWith('0')) return '254' + digits.slice(1);
  if (digits.startsWith('7') || digits.startsWith('1')) return '254' + digits;
  return digits;
}

function serviceLines(booking: BookingReviewRequest) {
  const items = Array.isArray(booking.line_items) ? booking.line_items : [];
  const names = items.map((item: any) => {
    const name = item.name || item.serviceName || item.service_name || item.title;
    if (!name) return '';
    const quantity = Number(item.quantity || 1);
    return quantity > 1 ? name + ' × ' + quantity : name;
  }).filter(Boolean);
  return names.length ? names : [booking.services?.name || 'Cleaning service'];
}

export default function BookingReviewRequestButton({ booking, onSent }: Props) {
  const { user, profile } = useAuth();
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadAllSettings(true)
      .then((settings) => {
        if (active) setGoogleReviewUrl(String(settings.integrations?.google_review_url || '').trim());
      })
      .catch(() => {
        if (active) setGoogleReviewUrl('');
      })
      .finally(() => {
        if (active) setSettingsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const openWhatsAppRequest = () => {
    if (!['completed', 'fully_confirmed'].includes(String(booking.status || ''))) {
      toast({ title: 'Booking not completed', description: 'Complete the booking before sending the review request.', variant: 'destructive' });
      return;
    }
    if (!booking.staff_signature) {
      toast({ title: 'Staff sign-off required', description: 'Record the staff service confirmation before sending the review request.', variant: 'destructive' });
      return;
    }
    if (booking.review_request_sent_at) {
      toast({ title: 'Review request already recorded', description: 'This booking already has a recorded Google review request.' });
      return;
    }
    const phone = normalizeKenyanPhone(booking.client_phone || '');
    if (!phone) {
      toast({ title: 'Client phone number missing', description: 'Add the client phone number before sending the review request.', variant: 'destructive' });
      return;
    }
    if (!googleReviewUrl || !/^https?:\/\//i.test(googleReviewUrl)) {
      toast({ title: 'Google review link unavailable', description: 'Set a valid Google Business Review URL in Settings → Integrations.', variant: 'destructive' });
      return;
    }

    const services = serviceLines(booking);
    const serviceDate = booking.service_date
      ? new Date(booking.service_date + 'T00:00:00').toLocaleDateString('en-KE')
      : '';
    const message = [
      'Hello ' + (booking.client_name || 'Valued Client') + ',',
      '',
      'Thank you for choosing Concept Cleaning Services. We truly appreciate your trust in our team.',
      '',
      'The service completed for you:',
      ...services.map((service) => '• ' + service),
      ...(serviceDate ? ['', 'Service date: ' + serviceDate] : []),
      '',
      'If you have a moment, we would appreciate an honest Google review about your experience. Your feedback helps us improve and helps other customers choose with confidence.',
      googleReviewUrl,
      '',
      'Visit our website: https://www.conceptcleaningservices.co.ke/',
      '',
      'Thank you once again for choosing Concept Cleaning Services.',
      'We look forward to serving you again.'
    ].join('\n');

    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(message), '_blank');
    setConfirmOpen(true);
  };

  const confirmSent = async () => {
    if (!user || saving) return;
    if (!booking.staff_signature) {
      toast({ title: 'Staff sign-off required', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const sentAt = new Date().toISOString();
    const { data, error } = await (supabase as any)
      .from('bookings')
      .update({
        review_request_sent_at: sentAt,
        review_request_sent_by: user.id,
        review_request_sent_by_name: profile?.full_name || 'Administrator',
        review_request_channel: 'whatsapp',
        review_request_google_url: googleReviewUrl,
        status: 'fully_confirmed',
        updated_at: sentAt,
      })
      .eq('id', booking.id)
      .in('status', ['completed', 'fully_confirmed'])
      .is('review_request_sent_at', null)
      .select('id')
      .maybeSingle();
    setSaving(false);
    if (error) {
      toast({ title: 'Could not record review request', description: error.message, variant: 'destructive' });
      return;
    }
    if (!data) {
      setConfirmOpen(false);
      toast({ title: 'Review request already recorded', description: 'Refresh the booking to see its latest status.' });
      onSent?.();
      return;
    }
    setConfirmOpen(false);
    toast({ title: 'Google review request recorded', description: 'The booking is now fully confirmed. The client is free to leave a review whenever they wish.' });
    onSent?.();
  };

  if (booking.review_request_sent_at) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
          <CheckCircle2 className="h-3 w-3 mr-1" /> Google review request sent
        </Badge>
        <span className="text-xs text-muted-foreground">
          {booking.review_request_sent_by_name ? 'By ' + booking.review_request_sent_by_name + ' · ' : ''}
          {new Date(booking.review_request_sent_at).toLocaleString('en-KE')}
        </span>
      </div>
    );
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={openWhatsAppRequest} disabled={settingsLoading || saving || !booking.staff_signature}>
        {settingsLoading ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Star className="h-3.5 w-3.5 mr-1" />}
        {settingsLoading ? 'Loading review link…' : 'Send Google Review Request'}
      </Button>
      {!booking.staff_signature && (
        <p className="text-xs text-muted-foreground">Complete staff sign-off first.</p>
      )}
      <Dialog open={confirmOpen} onOpenChange={(open) => { if (!saving) setConfirmOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Confirm Google review request</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
              <p className="font-semibold">{booking.client_name || 'Client'}</p>
              <p className="text-xs text-muted-foreground">Services completed</p>
              <ul className="list-disc pl-5">
                {serviceLines(booking).map((service, index) => <li key={index}>{service}</li>)}
              </ul>
            </div>
            <p>WhatsApp has opened with a thank-you message and the Google review link. Send that message to the client, then return here and confirm.</p>
            <p className="text-xs text-muted-foreground">This records that your team sent the invitation. It does not mean the client has posted a review, and no review is required from them.</p>
          </div>
          <DialogFooter className="flex-col-reverse sm:flex-row">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={saving}>Not sent yet</Button>
            <Button onClick={confirmSent} disabled={saving}>
              {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Recording…</> : <><MessageCircle className="h-4 w-4 mr-2" />I sent the WhatsApp message</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
