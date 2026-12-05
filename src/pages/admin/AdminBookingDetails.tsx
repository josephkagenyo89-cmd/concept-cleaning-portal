import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import QRCode from 'qrcode';
import { downloadCustomerBooking } from '@/lib/customerDownloads';
import StaffSignatureDialog from '@/components/booking/StaffSignatureDialog';
import {
  ArrowLeft, Plus, Save, FileText, CheckCircle2, MoreHorizontal, Bell,
  User as UserIcon, MapPin, Calendar as CalIcon, ShieldCheck,
  Pencil, Trash2, MessageCircle, ShieldAlert, BadgeCheck,
  Lock, Receipt, Award, Printer, Download, Phone, Mail, CreditCard,
} from 'lucide-react';


function fmt(n: number) {
  return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function shortBookingNo(id: string) {
  return 'BK-' + (id || '').replace(/-/g, '').slice(0, 10).toUpperCase();
}
function numberToWords(num: number): string {
  // Lightweight English converter sufficient for KES amounts.
  if (!isFinite(num)) return '';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const inWords = (n: number): string => {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
    if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + inWords(n % 100) : '');
    if (n < 1_000_000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + inWords(n % 1000) : '');
    return inWords(Math.floor(n / 1_000_000)) + ' Million' + (n % 1_000_000 ? ' ' + inWords(n % 1_000_000) : '');
  };
  const whole = Math.floor(num);
  const cents = Math.round((num - whole) * 100);
  const wholePart = whole === 0 ? 'Zero' : inWords(whole);
  return `Kenya Shillings ${wholePart}${cents ? ` and ${inWords(cents)} Cents` : ''} Only.`;
}

const StatusPill = ({ status }: { status: string }) => {
  const map: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    completed: 'bg-blue-50 text-blue-700 border-blue-200',
    fully_confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending_approval: 'bg-amber-50 text-amber-700 border-amber-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    not_required: 'bg-slate-50 text-slate-600 border-slate-200',
  };
  const label = (status || '').replace(/_/g, ' ').toUpperCase();
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${map[status] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
      {label}
    </span>
  );
};

const SectionCard = ({
  icon: Icon, title, children, className = '',
}: { icon: any; title: string; children: React.ReactNode; className?: string }) => (
  <Card className={`shadow-sm border-slate-200 ${className}`}>
    <CardContent className="p-4">
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
      </div>
      <div className="space-y-2 text-sm">{children}</div>
    </CardContent>
  </Card>
);

const Field = ({ label, value, valueClass = '' }: { label: string; value: React.ReactNode; valueClass?: string }) => (
  <div className="grid grid-cols-[110px_1fr] gap-2 items-start">
    <div className="text-xs text-slate-500">{label}</div>
    <div className={`text-sm text-slate-800 ${valueClass}`}>{value || '—'}</div>
  </div>
);

export default function AdminBookingDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState(false);
  const [comment, setComment] = useState('');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [serviceDraft, setServiceDraft] = useState<any[]>([]);
  const [serviceCatalog, setServiceCatalog] = useState<any[]>([]);
  const [newServiceId, setNewServiceId] = useState('');
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'cash' | 'bank'>('mpesa');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [completionDialogOpen, setCompletionDialogOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [staffSignatureDialogOpen, setStaffSignatureDialogOpen] = useState(false);
  const [signatureRequestSending, setSignatureRequestSending] = useState(false);
  const signatureWhatsAppWindowRef = useRef<Window | null>(null);
  const signatureRequestProcessingRef = useRef(false);
  const [editDraft, setEditDraft] = useState({ client_name: '', client_phone: '', location: '', service_date: '', service_time: '', price: '', size_sqm: '' });

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('bookings')
      .select('*, services(name, category)')
      .eq('id', id)
      .maybeSingle();
    if (error) toast({ title: 'Failed to load booking', description: error.message, variant: 'destructive' });
    setBooking(data);
    setComment((data as any)?.discount_approval_comment || '');
    if (data) setEditDraft({ client_name: data.client_name || '', client_phone: data.client_phone || '', location: data.location || '', service_date: data.service_date || '', service_time: data.service_time || '', price: String(data.price ?? ''), size_sqm: data.size_sqm == null ? '' : String(data.size_sqm) });
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    if (!booking) return;
    QRCode.toDataURL(`CCS-VERIFY:${booking.id}`, { margin: 1, width: 160 })
      .then(setQrUrl).catch(() => setQrUrl(''));
  }, [booking?.id]);

  const lineItems = useMemo(() => {
    const raw = (booking?.line_items as any[]) || [];
    if (Array.isArray(raw) && raw.length) return raw;
    if (booking?.services?.name) {
      return [{
        id: booking.service_id,
        serviceName: booking.services.name,
        description: booking.services.category || '',
        quantity: Number(booking.quantity) || 1,
        unit: 'JOB',
        unitPrice: Number(booking.system_price || booking.price) / (Number(booking.quantity) || 1),
        discountPercent: 0,
        discountAmount: 0,
      }];
    }
    return [];
  }, [booking]);

  const totals = useMemo(() => {
    const subtotal = Number(booking?.subtotal || booking?.system_price || booking?.price || 0);
    const discountAmount = Number(booking?.discount_amount || 0);
    const approved = booking?.discount_approval_status === 'approved' || booking?.discount_approval_status === 'not_required';
    const afterDiscount = approved ? subtotal - discountAmount : subtotal;
    const grand = afterDiscount;
    return { subtotal, discountAmount, afterDiscount, vat: 0, grand, approved };
  }, [booking]);

  const approveDiscount = async (decision: 'approved' | 'rejected') => {
    if (!booking || !user) return;
    if (!comment.trim()) {
      toast({ title: 'Comment required', description: 'Please add an approval comment.', variant: 'destructive' });
      return;
    }
    setApproving(true);
    const { error } = await supabase.from('bookings').update({
      discount_approval_status: decision,
      discount_approval_comment: comment.trim(),
      discount_approved_at: new Date().toISOString(),
      discount_approved_by: user.id,
    } as any).eq('id', booking.id);
    setApproving(false);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    toast({ title: `Discount ${decision}` });
    load();
  };

  const startEditing = async () => {
    if (['completed', 'fully_confirmed'].includes(booking?.status)) return toast({ title: 'Booking is locked', description: 'Completed or fully confirmed bookings cannot be edited.', variant: 'destructive' });
    setServiceDraft(lineItems.map((item: any) => ({ ...item })));
    const { data, error } = await supabase.from('services').select('id,name,description,base_price,service_code').eq('is_active', true).order('name');
    if (error) toast({ title: 'Could not load service catalogue', description: error.message, variant: 'destructive' });
    else setServiceCatalog(data || []);
    setEditing(true);
  };

  const addServiceToDraft = () => {
    const service = serviceCatalog.find((item: any) => item.id === newServiceId);
    if (!service) return;
    setServiceDraft((current) => [...current, { id: service.id, serviceName: service.name, name: service.name, description: service.description || '', quantity: 1, unit: 'JOB', unitPrice: Number(service.base_price || 0), discountPercent: 0, discountAmount: 0 }]);
    setNewServiceId('');
  };

  const updateServiceDraft = (index: number, patch: Record<string, any>) => setServiceDraft((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));

  const saveBooking = async () => {
    if (['completed', 'fully_confirmed'].includes(booking?.status)) return toast({ title: 'Booking is locked', description: 'Completed or fully confirmed bookings cannot be edited.', variant: 'destructive' });
    if (!booking || !editDraft.client_name.trim() || !editDraft.location.trim() || !editDraft.service_date || serviceDraft.length === 0) {
      toast({ title: 'Check booking details', description: 'Customer name, location, service date and at least one service are required.', variant: 'destructive' });
      return;
    }
    const normalizedLines = serviceDraft.map((item: any) => {
      const quantity = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = Math.max(0, Number(item.unitPrice ?? item.price) || 0);
      const discountAmount = Math.min(quantity * unitPrice, Math.max(0, Number(item.discountAmount ?? item.discount) || 0));
      return { ...item, id: item.id || item.service_id, serviceName: item.serviceName || item.name, name: item.name || item.serviceName, quantity, unitPrice, discountAmount, discountPercent: quantity * unitPrice > 0 ? discountAmount / (quantity * unitPrice) * 100 : 0, total: quantity * unitPrice - discountAmount };
    });
    const calculatedSubtotal = normalizedLines.reduce((sum: number, item: any) => sum + item.quantity * item.unitPrice, 0);
    const calculatedDiscount = normalizedLines.reduce((sum: number, item: any) => sum + item.discountAmount, 0);
    const calculatedTotal = calculatedSubtotal - calculatedDiscount;
    const pricingChanged = calculatedSubtotal !== Number(booking.subtotal ?? booking.system_price ?? booking.price ?? 0) || calculatedDiscount !== Number(booking.discount_amount || 0);
    const { error } = await supabase.from('bookings').update({
      client_name: editDraft.client_name.trim(),
      client_phone: editDraft.client_phone.trim(),
      location: editDraft.location.trim(),
      service_date: editDraft.service_date,
      service_time: editDraft.service_time || null,
      price: calculatedTotal,
      subtotal: calculatedSubtotal,
      discount_amount: calculatedDiscount,
      ...(pricingChanged ? { discount_approval_status: calculatedDiscount > 0 ? 'pending' : 'not_required', discount_approved_by: null, discount_approved_at: null, discount_approval_comment: null } : {}),
      line_items: normalizedLines,
      service_id: normalizedLines[0].id,
      quantity: String(normalizedLines.reduce((sum: number, item: any) => sum + item.quantity, 0)),
      size_sqm: editDraft.size_sqm.trim() ? Number(editDraft.size_sqm) : null,
      updated_at: new Date().toISOString(),
      last_modified_by: user?.id || null,
      last_modified_by_name: profile?.full_name || 'Administrator',
      last_modified_at: new Date().toISOString(),
    } as any).eq('id', booking.id);
    if (error) return toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    setEditing(false);
    toast({ title: 'Booking details saved' });
    await load();
  };

  const confirmBooking = async () => {
    if (!booking) return;
    const { error } = await supabase.from('bookings').update({ status: 'confirmed', updated_at: new Date().toISOString() } as any).eq('id', booking.id);
    if (error) return toast({ title: 'Confirmation failed', description: error.message, variant: 'destructive' });
    toast({ title: 'Booking confirmed' });
    await load();
  };

  const completeBooking = async () => {
    if (!booking || !user) return;
    if (!['confirmed', 'fully_confirmed'].includes(booking.status)) {
      toast({ title: 'Booking cannot be completed', description: 'Confirm the booking before marking the service as completed.', variant: 'destructive' });
      return;
    }
    if (booking.status === 'completed') {
      toast({ title: 'Already completed', description: 'This booking is already marked as completed.' });
      return;
    }
    setCompleting(true);
    const completedAt = new Date().toISOString();
    const { data: completedRow, error } = await supabase.from('bookings').update({
      status: 'completed',
      updated_at: completedAt,
      last_modified_by: user.id,
      last_modified_by_name: profile?.full_name || 'Administrator',
      last_modified_at: completedAt,
    } as any).eq('id', booking.id).in('status', ['confirmed', 'fully_confirmed']).select('id').maybeSingle();
    if (error || !completedRow) {
      setCompleting(false);
      return toast({ title: 'Completion failed', description: error?.message || 'The booking status changed. Refresh and try again.', variant: 'destructive' });
    }

    // Preserve the existing agent commission rules: admin-created bookings earn no commission,
    // and commission is created only once for agent-originated bookings.
    if (booking.created_by_role !== 'admin' && booking.agent_id && !booking.commission_created) {
      const { data: completedBookings, error: revenueError } = await supabase
        .from('bookings').select('price').eq('agent_id', booking.agent_id).eq('status', 'completed');
      if (revenueError) {
        toast({ title: 'Booking completed; commission needs review', description: revenueError.message, variant: 'destructive' });
      } else {
        const cumulativeRevenue = (completedBookings || []).reduce((sum: number, item: any) => sum + Number(item.price || 0), 0);
        const { getTier, calculateCommission } = await import('@/lib/commission');
        const tier = getTier(cumulativeRevenue);
        const commission = calculateCommission(Number(booking.price || 0), tier);
        const { error: commissionError } = await supabase.from('commissions').insert({
          booking_id: booking.id,
          agent_id: booking.agent_id,
          amount: commission.commission,
          bonus_amount: commission.bonus,
          tier_at_time: tier,
        });
        if (commissionError && commissionError.code !== '23505' && !commissionError.message.toLowerCase().includes('duplicate')) {
          toast({ title: 'Booking completed; commission needs review', description: commissionError.message, variant: 'destructive' });
        } else if (!commissionError) {
          const { error: ledgerError } = await supabase.from('wallet_ledger').insert({
            agent_id: booking.agent_id,
            type: 'credit',
            amount: commission.total,
            description: 'Commission for booking',
            reference_id: booking.id,
          });
          if (ledgerError) toast({ title: 'Booking completed; wallet credit needs review', description: ledgerError.message, variant: 'destructive' });
          await supabase.from('bookings').update({ commission_created: true } as any).eq('id', booking.id);
        }
        await supabase.from('audit_logs').insert({
          admin_id: user.id,
          action: 'booking_completed',
          target_type: 'booking',
          target_id: booking.id,
          details: { commission: commission.total, tier, booking_status: 'completed', locked: true },
        });
      }
    }

    setCompleting(false);
    setCompletionDialogOpen(false);
    toast({ title: 'Booking completed and locked', description: 'The booking is now read-only. Any outstanding balance remains due for payment.' });
    await load();
  };

  const normalizeSignatureWhatsAppPhone = (raw: string): string | null => {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = '254' + digits.slice(1);
    else if (!digits.startsWith('254') && digits.length === 9) digits = '254' + digits;
    return /^\d{10,15}$/.test(digits) ? digits : null;
  };

  const closeSignatureWhatsAppWindow = () => {
    const target = signatureWhatsAppWindowRef.current;
    if (target && !target.closed) target.close();
    signatureWhatsAppWindowRef.current = null;
  };

  const prepareClientSignatureWhatsApp = async (targetWindow: Window) => {
    if (!booking || !user) {
      if (!targetWindow.closed) targetWindow.close();
      signatureWhatsAppWindowRef.current = null;
      return;
    }

    setSignatureRequestSending(true);
    try {
      const token = crypto.randomUUID() + '-' + Date.now().toString(36);
      const { error: tokenError } = await supabase.from('signature_tokens').insert({
        booking_id: booking.id,
        token,
        expires_at: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
        created_by: user.id,
      } as any);
      if (tokenError) throw tokenError;

      const signUrl = 'https://concept-cleaning-portal.vercel.app/sign?token=' + encodeURIComponent(token);
      const message = encodeURIComponent(
        'Hello ' + (booking.client_name || 'Client') + ',\n\n' +
        'Thank you for choosing Concept Cleaning Services.\n\n' +
        'Your cleaning service has been marked as completed. Kindly review the service details, sign to acknowledge completion, and share your feedback using this secure link:\n\n' +
        signUrl + '\n\n' +
        'The link is valid for 12 hours. After signing, you will be invited to leave a review.\n\n' +
        'Thank you.'
      );
      if (targetWindow.closed) throw new Error('The WhatsApp window was closed before the request could be opened.');
      targetWindow.location.href = 'https://wa.me/' + normalizeSignatureWhatsAppPhone(booking.client_phone) + '?text=' + message;
      signatureWhatsAppWindowRef.current = null;

      // This records preparation of the request; WhatsApp still requires the administrator
      // to review the pre-filled message and press Send.
      await supabase.from('audit_logs').insert({
        admin_id: user.id,
        action: 'client_signature_request_prepared',
        target_type: 'booking',
        target_id: booking.id,
        details: { channel: 'whatsapp', link_expires_in_hours: 12 },
      });
      toast({
        title: 'Signature request prepared',
        description: 'WhatsApp has opened with the client message. Review it and tap Send to deliver the signature and review link.',
      });
      await load();
    } catch (err: any) {
      if (!targetWindow.closed) targetWindow.close();
      signatureWhatsAppWindowRef.current = null;
      toast({
        title: 'Could not prepare signature request',
        description: err?.message || 'Please try again. Your staff signature, if already saved, remains recorded.',
        variant: 'destructive',
      });
    } finally {
      setSignatureRequestSending(false);
    }
  };

  const startClientSignatureRequest = () => {
    if (!booking || !user) return;
    if (booking.status !== 'completed') {
      toast({ title: 'Booking must be completed first', description: 'Complete and lock the booking before requesting the client signature.', variant: 'destructive' });
      return;
    }
    const needsClientSignature = !booking.client_signature;
    const phone = needsClientSignature ? normalizeSignatureWhatsAppPhone(booking.client_phone || '') : null;
    if (needsClientSignature && !phone) {
      toast({ title: 'Valid client phone required', description: 'Add a valid WhatsApp number to the booking before requesting the signature.', variant: 'destructive' });
      return;
    }

    if (!booking.staff_signature) {
      // Wait until the administrator presses Confirm & Sign before opening the
      // WhatsApp tab, so the signature prompt remains in the foreground on mobile.
      signatureWhatsAppWindowRef.current = null;
      setStaffSignatureDialogOpen(true);
      return;
    }

    // The staff signature already exists, so this click can open WhatsApp directly.
    const targetWindow = needsClientSignature ? window.open('about:blank', '_blank') : null;
    if (needsClientSignature && !targetWindow) {
      toast({ title: 'Allow pop-ups to continue', description: 'Please allow pop-ups for the ERP, then click Request Client Signature again.', variant: 'destructive' });
      return;
    }
    signatureWhatsAppWindowRef.current = targetWindow;
    if (targetWindow) void prepareClientSignatureWhatsApp(targetWindow);
  };

  const openWhatsAppWindowBeforeStaffSave = (): Window | null => {
    if (booking?.client_signature) return null;
    const targetWindow = window.open('about:blank', '_blank');
    if (!targetWindow) {
      toast({ title: 'Allow pop-ups to continue', description: 'The staff signature will still be saved. After signing, click Request Client Signature again to open WhatsApp.', variant: 'destructive' });
      return null;
    }
    signatureWhatsAppWindowRef.current = targetWindow;
    return targetWindow;
  };

  const handleStaffSignatureSaved = async (handoffWindow?: Window | null) => {
    signatureRequestProcessingRef.current = true;
    const targetWindow = handoffWindow ?? signatureWhatsAppWindowRef.current;
    try {
      await load();
      if (booking.client_signature) {
        closeSignatureWhatsAppWindow();
        toast({ title: 'Staff signature saved', description: 'Both signatures are now recorded. The booking can proceed to certificate review.' });
        return;
      }
      if (!targetWindow || targetWindow.closed) {
        signatureWhatsAppWindowRef.current = null;
        toast({
          title: 'Staff signature saved',
          description: 'The WhatsApp tab was closed. Click Request Client Signature again to prepare the client message.',
        });
        return;
      }
      await prepareClientSignatureWhatsApp(targetWindow);
    } finally {
      signatureRequestProcessingRef.current = false;
    }
  };

  const openWhatsApp = () => {
    const phone = String(booking?.client_phone || '').replace(/\D/g, '');
    if (!phone) return toast({ title: 'No client phone number', variant: 'destructive' });
    const wa = phone.startsWith('0') ? '254' + phone.slice(1) : phone.startsWith('254') ? phone : '254' + phone;
    const message = encodeURIComponent('Hello ' + (booking.client_name || 'Client') + ',\n\nRegarding your booking ' + bookingNo + ': ' + (booking.services?.name || 'Cleaning Service') + '.\n\nConcept Cleaning Services');
    window.open('https://wa.me/' + wa + '?text=' + message, '_blank');
  };

  const openLocation = () => {
    const query = booking?.gps_coordinates || booking?.location;
    if (!query) return toast({ title: 'No service location available', variant: 'destructive' });
    window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query), '_blank');
  };

  const openInvoice = () => navigate('/admin/erp/invoices');

  const openRecordPayment = async () => {
    if (!booking) return;
    const { data: invoice, error } = await supabase.from('invoices').select('id,invoice_number,amount,payment_status,booking_id').eq('booking_id', booking.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) return toast({ title: 'Unable to check booking invoice', description: error.message, variant: 'destructive' });
    if (!invoice) {
      toast({ title: 'No invoice linked to this booking', description: 'Create or generate the booking invoice before recording a payment.', variant: 'destructive' });
      navigate('/admin/erp/invoices');
      return;
    }
    if (!['approved', 'partial'].includes(invoice.payment_status)) {
      toast({ title: 'Invoice is not ready for payment', description: invoice.payment_status === 'pending_approval' ? 'The invoice must be approved first in the Approval Centre.' : 'Invoice status: ' + invoice.payment_status, variant: 'destructive' });
      if (invoice.payment_status === 'pending_approval') navigate('/admin/approval-centre');
      return;
    }
    const { data: history, error: historyError } = await supabase.from('invoice_payments').select('id,amount,payment_method,payment_reference,payment_date,approval_status,created_at').eq('invoice_id', invoice.id).order('created_at', { ascending: false });
    if (historyError) return toast({ title: 'Unable to load payment history', description: historyError.message, variant: 'destructive' });
    const reserved = (history || []).filter((payment: any) => ['approved', 'pending_approval'].includes(payment.approval_status)).reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
    setPaymentHistory(history || []);
    setPaymentInvoice({ ...invoice, outstanding: Math.max(0, Number(invoice.amount || 0) - reserved) });
    setPaymentAmount(String(Math.max(0, Number(invoice.amount || 0) - reserved)));
    setPaymentMethod('mpesa');
    setPaymentReference('');
    setPaymentDate(new Date().toISOString().slice(0, 10));
  };

  const submitBookingPayment = async () => {
    if (!paymentInvoice || !user) return;
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(paymentInvoice.outstanding || 0)) return toast({ title: 'Invalid payment amount', description: 'Enter an amount within the outstanding invoice balance.', variant: 'destructive' });
    if (paymentMethod !== 'cash' && !paymentReference.trim()) return toast({ title: 'Payment reference required', description: 'M-Pesa and bank payments require a reference.', variant: 'destructive' });
    if (!paymentDate || paymentDate > new Date().toISOString().slice(0, 10)) return toast({ title: 'Invalid payment date', description: 'Payment date cannot be in the future.', variant: 'destructive' });
    setPaymentSubmitting(true);
    const { data, error } = await (supabase as any).rpc('record_invoice_payment', { p_invoice_id: paymentInvoice.id, p_amount: amount, p_payment_method: paymentMethod, p_payment_reference: paymentReference.trim() || null, p_payment_date: paymentDate });
    setPaymentSubmitting(false);
    if (error) return toast({ title: 'Payment could not be recorded', description: error.message, variant: 'destructive' });
    setPaymentInvoice(null);
    toast({ title: 'Payment submitted for approval', description: 'Invoice ' + paymentInvoice.invoice_number + ' · KES ' + amount.toLocaleString() });
    await load();
  };
  const openQuotation = () => navigate('/admin/quotations');
  const openReceipt = () => navigate('/admin/documents');
  const openCertificate = () => navigate('/admin/certificates');
  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading booking…</div>;
  }
  if (!booking) {
    return (
      <div className="p-6">
        <p className="text-sm">Booking not found.</p>
        <Button asChild variant="link" className="px-0"><Link to="/admin/bookings">Back to Bookings</Link></Button>
      </div>
    );
  }

  const bookingNo = shortBookingNo(booking.id);
  const clientCode = booking.client_id ? 'CCS' + booking.client_id.replace(/-/g, '').slice(0, 7).toUpperCase() : '—';
  const locationCode = (booking.location || '').slice(0, 3).toUpperCase() || '—';

  return (
    <div className="space-y-4 -mx-2 sm:mx-0">
      {/* Top action bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center gap-2 flex-wrap shadow-sm">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="text-slate-600">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="text-sm">
          <span className="text-slate-500">Welcome, </span>
          <span className="font-semibold text-primary">{profile?.full_name || 'Admin'}</span>
          <div className="text-[11px] text-slate-500">Role: Administrator</div>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button asChild size="sm" variant="outline" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50">
            <Link to="/admin/book-service"><Plus className="h-3.5 w-3.5 mr-1" /> New Booking</Link>
          </Button>
          <Button size="sm" variant="outline" onClick={() => editing ? setEditing(false) : startEditing()} disabled={['completed', 'fully_confirmed'].includes(booking.status) && !editing} className="border-blue-200 text-blue-700 hover:bg-blue-50">
            <Pencil className="h-3.5 w-3.5 mr-1" /> {editing ? 'Cancel Edit' : 'Edit Booking'}
          </Button>
          {editing && <Button size="sm" onClick={saveBooking} className="border-blue-200">
            <Save className="h-3.5 w-3.5 mr-1" /> Save Changes
          </Button>}
          <Button size="sm" variant="outline" onClick={openQuotation} className="border-blue-200 text-blue-700 hover:bg-blue-50">
            <FileText className="h-3.5 w-3.5 mr-1" /> Quotation
          </Button>
          <Button size="sm" variant="outline" onClick={confirmBooking} disabled={booking.status === 'confirmed' || booking.status === 'completed' || booking.status === 'fully_confirmed'} className="border-emerald-200 text-emerald-700 hover:bg-emerald-50">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Confirm
          </Button>
          {['confirmed', 'fully_confirmed'].includes(booking.status) && <Button size="sm" onClick={() => setCompletionDialogOpen(true)} className="bg-emerald-600 text-white hover:bg-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Booking Completed
          </Button>}
          {booking.status === 'completed' && <Badge className="bg-blue-100 text-blue-800 border border-blue-200"><Lock className="h-3 w-3 mr-1" /> Completed & Locked</Badge>}
          {booking.status === 'completed' && (!booking.client_signature || !booking.staff_signature) && <Button size="sm" variant="outline" onClick={startClientSignatureRequest} disabled={signatureRequestSending || staffSignatureDialogOpen} className="border-emerald-200 text-emerald-700 hover:bg-emerald-50">
            <MessageCircle className="h-3.5 w-3.5 mr-1" /> {signatureRequestSending ? 'Preparing WhatsApp…' : booking.client_signature ? 'Staff Sign' : booking.staff_signature ? 'Request Client Signature' : 'Staff Sign & Request Signature'}
          </Button>}
          {booking.client_signature && <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200"><CheckCircle2 className="h-3 w-3 mr-1" /> Client Signed</Badge>}

          <Button size="sm" variant="outline" onClick={openInvoice} className="border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <FileText className="h-3.5 w-3.5 mr-1" /> Invoice
          </Button>
          <Button size="sm" variant="outline" onClick={openReceipt} className="border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <Receipt className="h-3.5 w-3.5 mr-1" /> Receipt
          </Button>
          <Button size="sm" variant="outline" onClick={openCertificate} className="border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <Award className="h-3.5 w-3.5 mr-1" /> Certificate
          </Button>
          <Button size="sm" variant="outline" onClick={openWhatsApp} className="border-emerald-200 text-emerald-700 hover:bg-emerald-50">
            <MessageCircle className="h-3.5 w-3.5 mr-1" /> WhatsApp
          </Button>
          <Button size="sm" variant="outline" className="border-slate-200 text-slate-700 hover:bg-slate-50" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5 mr-1" /> Print
          </Button>
          <Button size="sm" variant="outline" onClick={() => downloadCustomerBooking(booking)} className="border-slate-200 text-slate-700 hover:bg-slate-50">
            <Download className="h-3.5 w-3.5 mr-1" /> PDF
          </Button>
        </div>
        <Button size="icon" variant="ghost" onClick={() => navigate('/admin/notices')} className="relative text-slate-600">
          <Bell className="h-4 w-4" />
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">3</span>
        </Button>
        <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold">
          {(profile?.full_name || 'A').split(' ').map(s => s[0]).slice(0, 2).join('')}
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="px-1">
        <h1 className="text-xl font-bold text-slate-800">Booking Details</h1>
        <div className="text-xs text-slate-500 mt-0.5">
          <Link to="/admin" className="hover:text-primary">Home</Link>
          <span className="mx-1.5">›</span>
          <Link to="/admin/bookings" className="hover:text-primary">Bookings</Link>
          <span className="mx-1.5">›</span>
          <span className="text-slate-700">Booking Details</span>
        </div>
      </div>

      {editing && (
        <Card className="border-blue-200 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div>
              <h2 className="font-semibold text-slate-800">Edit Booking</h2>
              <p className="text-xs text-slate-500">Update the operational booking details here. Changes are saved to this booking record.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {([
                ['client_name', 'Customer name', 'text'],
                ['client_phone', 'Customer phone', 'tel'],
                ['location', 'Service location', 'text'],
                ['service_date', 'Service date', 'date'],
                ['service_time', 'Service time', 'time'],
                ['size_sqm', 'Area size (sqm)', 'number'],
              ] as const).map(([key, label, type]) => (
                <label key={key} className="space-y-1 text-xs font-medium text-slate-600">
                  {label}
                  <input
                    type={type}
                    min={type === 'number' ? '0' : undefined}
                    step={key === 'price' || key === 'size_sqm' ? '0.01' : undefined}
                    value={editDraft[key]}
                    onChange={(event) => setEditDraft((current) => ({ ...current, [key]: event.target.value }))}
                    className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={saveBooking}><Save className="mr-2 h-4 w-4" />Save booking</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Booking summary header */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 items-center">
            <div>
              <p className="text-xs text-slate-500">Booking No.</p>
              <p className="text-lg font-bold text-primary">{bookingNo}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Booking Date</p>
              <p className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                {format(new Date(booking.service_date || booking.created_at), 'dd/MM/yyyy')}
                <CalIcon className="h-3.5 w-3.5 text-slate-400" />
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Status</p>
              <StatusPill status={booking.status} />
            </div>
            <div>
              <p className="text-xs text-slate-500">Booking Type</p>
              <p className="text-sm font-semibold text-slate-800">Regular</p>
            </div>
            <div className="flex items-center gap-2 justify-end">
              {qrUrl ? (
                <img src={qrUrl} alt="Verification QR" className="h-16 w-16 border border-slate-200 rounded" />
              ) : <div className="h-16 w-16 bg-slate-50 border border-slate-200 rounded" />}
              <div className="text-[11px] text-slate-500 leading-tight">
                Scan to Verify<br />Booking
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Info grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <SectionCard icon={UserIcon} title="Client Information">
          <Field label="Client Code" value={clientCode} />
          <Field label="Client Name" value={<span className="font-semibold uppercase">{booking.client_name}</span>} />
          <Field label="Phone" value={booking.client_phone} />
          <Field label="Email" value={booking.client_email || '—'} />
          <Field label="Address" value={booking.location} />
          <Field label="Category" value={<Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50">{booking.client_category || 'Regular'}</Badge>} />
          <div className="grid grid-cols-2 gap-1.5 pt-2">
            {booking.client_id && (
              <Button asChild size="sm" variant="outline" className="border-blue-200 text-blue-700 hover:bg-blue-50 col-span-2">
                <Link to={`/admin/clients/${booking.client_id}`}>View Client Profile</Link>
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => booking.client_id ? navigate('/admin/clients/' + booking.client_id) : navigate('/admin/clients')} className="border-slate-200 h-8">
              <Pencil className="h-3 w-3 mr-1" /> Edit
            </Button>
            {booking.client_phone && (
              <Button asChild size="sm" variant="outline" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 h-8">
                <a href={`tel:${booking.client_phone}`}><Phone className="h-3 w-3 mr-1" /> Call</a>
              </Button>
            )}
            {booking.client_phone && (
              <Button asChild size="sm" variant="outline" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 h-8 col-span-2">
                <a href={`https://wa.me/${booking.client_phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
                  <MessageCircle className="h-3 w-3 mr-1" /> WhatsApp
                </a>
              </Button>
            )}
          </div>
        </SectionCard>

        <SectionCard icon={MapPin} title="Service Location">
          <Field label="Site Name" value={<span className="font-semibold uppercase">{(booking.location || '').split(',')[0]}</span>} />
          <Field label="Address" value={booking.location} />
          <Field label="GPS" value={booking.gps_coordinates || '—'} />
          <Field label="Contact" value={booking.site_contact_name || booking.client_name || '—'} />
          <Field label="Contact Phone" value={booking.site_contact_phone || booking.client_phone || '—'} />
          <Button size="sm" variant="outline" onClick={openLocation} className="w-full mt-2 border-blue-200 text-blue-700 hover:bg-blue-50">View Location</Button>
        </SectionCard>

        <SectionCard icon={CalIcon} title="Booking Information">
          <Field label="Salesperson" value={<span className="font-semibold uppercase text-primary">{booking.salesperson_name || booking.created_by_name || '—'}</span>} />
          <Field label="Technician" value={booking.assigned_technician || '—'} />
          <Field label="Preferred Date" value={format(new Date(booking.service_date || booking.created_at), 'dd/MM/yyyy')} />
          <Field label="Preferred Time" value={booking.service_time || booking.preferred_time || '09:00 AM'} />
          <Field label="Payment Terms" value={booking.payment_terms || 'Cash'} />
          <Field label="Booking Source" value={booking.source || 'Not recorded'} />
          <Field label="Created By" value={booking.created_by_name || '—'} />
        </SectionCard>

        <SectionCard icon={ShieldCheck} title="Status & Approval">
          <div>
            <p className="text-xs text-slate-500 mb-1">Booking Status</p>
            <StatusPill status={booking.status} />
          </div>
          <div className="mt-2">
            <p className="text-xs text-slate-500 mb-1">Approval Status</p>
            <StatusPill status={booking.discount_approval_status || 'not_required'} />
          </div>
          <Field label="Approved By" value={booking.discount_approved_by ? 'Admin User' : '—'} />
          <Field label="Approved On" value={booking.discount_approved_at ? format(new Date(booking.discount_approved_at), 'dd/MM/yyyy hh:mm a') : '—'} />
          <div className="mt-2">
            <p className="text-xs text-slate-500 mb-1">Locked</p>
            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${['completed', 'fully_confirmed'].includes(booking.status) ? 'bg-slate-100 text-slate-700 border-slate-300' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
              <Lock className="h-3 w-3" /> {['completed', 'fully_confirmed'].includes(booking.status) ? 'Locked' : 'Unlocked'}
            </span>
          </div>
        </SectionCard>
      </div>

      {/* Services table */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-0">
          <div className="flex items-center justify-between p-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-slate-700">Services</h3>
            </div>
            {editing ? <div className="flex items-center gap-2"><select aria-label="Select service to add" className="h-8 max-w-[220px] rounded-md border bg-white px-2 text-xs" value={newServiceId} onChange={(event) => setNewServiceId(event.target.value)}><option value="">Choose service…</option>{serviceCatalog.map((service: any) => <option key={service.id} value={service.id}>{service.name}</option>)}</select><Button size="sm" className="h-8" onClick={addServiceToDraft} disabled={!newServiceId}><Plus className="h-3.5 w-3.5 mr-1" />Add</Button></div> : <Button size="sm" className="h-8" onClick={startEditing}><Pencil className="h-3.5 w-3.5 mr-1" />Edit Services</Button>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">#</th>
                  <th className="px-3 py-2 text-left font-semibold">Service</th>
                  <th className="px-3 py-2 text-left font-semibold">Description</th>
                  <th className="px-3 py-2 text-center font-semibold">Qty</th>
                  <th className="px-3 py-2 text-center font-semibold">Unit</th>
                  <th className="px-3 py-2 text-right font-semibold">Unit Price (KES)</th>
                  <th className="px-3 py-2 text-right font-semibold">Discount (%)</th>
                  <th className="px-3 py-2 text-right font-semibold">Discount (KES)</th>
                  <th className="px-3 py-2 text-right font-semibold">VAT</th>
                  <th className="px-3 py-2 text-right font-semibold">Total (KES)</th>
                  <th className="px-3 py-2 text-center font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {(editing ? serviceDraft : lineItems).map((it: any, i: number) => {
                  const qty = Number(it.quantity || 1);
                  const unitPrice = Number(it.unitPrice || 0);
                  const gross = qty * unitPrice;
                  const lineDiscPct = Number(it.discountPercent || 0);
                  const lineDiscAmt = Number(it.discountAmount || (gross * lineDiscPct / 100));
                  const afterDisc = gross - lineDiscAmt;
                  const vat = 0;
                  const total = afterDisc;
                  return (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">{it.serviceName || it.name}</td>
                      <td className="px-3 py-2 text-slate-600">{it.description || ''}</td>
                      <td className="px-3 py-2 text-center">{editing ? <input aria-label="Service quantity" type="number" min="1" className="w-16 rounded border px-1 py-1 text-center" value={it.quantity || 1} onChange={(event) => updateServiceDraft(i, { quantity: Math.max(1, Number(event.target.value) || 1) })} /> : qty}</td>
                      <td className="px-3 py-2 text-center text-slate-600">{it.unit || 'JOB'}</td>
                      <td className="px-3 py-2 text-right">{editing ? <input aria-label="Unit price" type="number" min="0" className="w-24 rounded border px-1 py-1 text-right" value={it.unitPrice ?? it.price ?? 0} onChange={(event) => updateServiceDraft(i, { unitPrice: Math.max(0, Number(event.target.value) || 0) })} /> : fmt(unitPrice)}</td>
                      <td className="px-3 py-2 text-right">{lineDiscPct.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{editing ? <input aria-label="Line discount" type="number" min="0" className="w-24 rounded border px-1 py-1 text-right" value={it.discountAmount ?? it.discount ?? 0} onChange={(event) => updateServiceDraft(i, { discountAmount: Math.max(0, Number(event.target.value) || 0) })} /> : fmt(lineDiscAmt)}</td>
                      <td className="px-3 py-2 text-right">{fmt(vat)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800">{fmt(total)}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-center gap-1.5">
                          <button onClick={() => navigate('/admin/book-service')} className="text-blue-600 hover:bg-blue-50 p-1 rounded" title="Edit booking services"><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={() => toast({ title: 'Service removal', description: 'Use Book Service to edit the booking services before saving.' })} className="text-red-600 hover:bg-red-50 p-1 rounded" title="Edit services"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200">
                  <td colSpan={5} className="px-3 py-2 text-sm font-semibold text-slate-700">Total Items: {(editing ? serviceDraft : lineItems).length}</td>
                  <td colSpan={4} className="px-3 py-2 text-right text-sm font-semibold text-slate-700">Sub Total (Before Discount):</td>
                  <td className="px-3 py-2 text-right text-sm font-bold text-slate-900">KES {fmt(totals.subtotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Discount + Approval + Price Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        <SectionCard icon={ShieldAlert} title="Discount">
          <Field label="Discount Type" value={booking.discount_type === 'percent' ? 'Percentage (%)' : booking.discount_type === 'fixed' ? 'Fixed (KES)' : '—'} />
          <Field label="Discount Value" value={booking.discount_value ? (booking.discount_type === 'percent' ? `${booking.discount_value} %` : `KES ${fmt(Number(booking.discount_value))}`) : '—'} />
          <Field label="Discount Amount" value={`KES ${fmt(Number(booking.discount_amount || 0))}`} valueClass="font-semibold" />
          <div>
            <p className="text-xs text-slate-500 mb-1">Discount Reason *</p>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-sm text-slate-700 min-h-[60px]">
              {booking.discount_reason || '—'}
            </div>
          </div>
          <Separator className="my-2" />
          <Field label="Requested By" value={booking.created_by_name || '—'} />
          <Field label="Requested On" value={booking.discount_requested_at ? format(new Date(booking.discount_requested_at), 'dd/MM/yyyy hh:mm a') : '—'} />
        </SectionCard>

        <SectionCard icon={ShieldCheck} title="Discount Approval">
          <div>
            <p className="text-xs text-slate-500 mb-1">Status</p>
            <StatusPill status={booking.discount_approval_status || 'not_required'} />
          </div>
          <Field label="Approved By" value={booking.discount_approved_by ? 'Admin User' : '—'} />
          <Field label="Approved On" value={booking.discount_approved_at ? format(new Date(booking.discount_approved_at), 'dd/MM/yyyy hh:mm a') : '—'} />
          <div>
            <p className="text-xs text-slate-500 mb-1">Approval Comment</p>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Approved as per management discretion."
              className="min-h-[72px] text-sm"
              disabled={booking.discount_approval_status === 'approved' || booking.discount_approval_status === 'rejected'}
            />
          </div>
          {(booking.discount_approval_status === 'pending') && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button size="sm" onClick={() => approveDiscount('approved')} disabled={approving} className="bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve Discount
              </Button>
              <Button size="sm" variant="destructive" onClick={() => approveDiscount('rejected')} disabled={approving}>
                Reject Discount
              </Button>
            </div>
          )}
        </SectionCard>

        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-3 pb-2 border-b border-slate-100">Price Breakdown</h3>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Sub Total (Before Discount)</span>
                <span className="font-semibold text-slate-800">KES {fmt(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Discount{booking.discount_value ? ` (${booking.discount_type === 'percent' ? booking.discount_value + '%' : 'fixed'})` : ''}</span>
                <span className="font-semibold text-red-600">- KES {fmt(totals.approved ? totals.discountAmount : 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sub Total (After Discount)</span>
                <span className="font-semibold text-slate-800">KES {fmt(totals.afterDiscount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">VAT</span>
                <span className="font-semibold text-slate-800">+ KES {fmt(totals.vat)}</span>
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between items-center bg-blue-50 -mx-2 px-3 py-2 rounded-md">
                <span className="text-base font-bold text-slate-800">Grand Total</span>
                <span className="text-lg font-extrabold text-primary">KES {fmt(totals.grand)}</span>
              </div>
              <div className="mt-3 rounded-md border border-emerald-100 bg-emerald-50 p-2.5">
                <p className="text-[11px] font-semibold text-emerald-700 mb-0.5">Amount in Words</p>
                <p className="text-xs text-emerald-900 leading-snug">{numberToWords(totals.grand)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <SectionCard icon={CreditCard} title="Payment Summary">
          <Field label="Payment Terms" value={booking.payment_terms || 'Cash'} />
          <Field label="Deposit" value={`KES ${fmt(Number(booking.deposit_amount || 0))}`} />
          <Field label="Amount Paid" value={<span className="text-emerald-700 font-semibold">KES {fmt(Number(booking.amount_paid || 0))}</span>} />
          <Field label="Balance" value={<span className="text-red-600 font-bold">KES {fmt(Math.max(0, totals.grand - Number(booking.amount_paid || 0)))}</span>} />
          <div className="mt-1">
            <p className="text-xs text-slate-500 mb-1">Payment Status</p>
            <StatusPill status={Number(booking.amount_paid || 0) >= totals.grand && totals.grand > 0 ? 'paid' : Number(booking.amount_paid || 0) > 0 ? 'partial' : 'unpaid'} />
          </div>
          <Button size="sm" className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700" onClick={openRecordPayment}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Record Payment
          </Button>
        </SectionCard>
      </div>

      {/* Tabs: Payments / Attachments / Notes / History / Activity */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-0">
          <Tabs defaultValue="payments">
            <TabsList className="bg-transparent border-b border-slate-100 w-full justify-start rounded-none px-3 h-auto">
              {['payments', 'activity'].map(t => (
                <TabsTrigger
                  key={t}
                  value={t}
                  className="capitalize data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary rounded-none px-3 py-2.5"
                >
                  {t === 'activity' ? 'Record Activity' : t}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="payments" className="p-4 mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Field label="Payment Terms" value={booking.payment_terms || 'Cash'} />
                  <Field label="Deposit Amount" value={`KES ${fmt(Number(booking.deposit_amount || 0))}`} />
                  <Field label="Amount Paid" value={`KES ${fmt(Number(booking.amount_paid || 0))}`} />
                  <Field label="Balance Amount" value={`KES ${fmt(Math.max(0, totals.grand - Number(booking.amount_paid || 0)))}`} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold text-slate-600 uppercase">Payment History</h4>
                    <Button size="sm" variant="outline" onClick={openRecordPayment} className="h-7 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
                      <Plus className="h-3 w-3 mr-1" /> Record Payment
                    </Button>
                  </div>
                  <div className="rounded-md border border-slate-200 p-3 space-y-2">{paymentHistory.length === 0 ? <p className="text-xs text-slate-500">No invoice payment entries loaded. Use Record Payment to check the linked invoice.</p> : paymentHistory.map((payment: any) => <div key={payment.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0 last:pb-0 text-xs"><div><p className="font-medium">{String(payment.payment_method).toUpperCase()} · {payment.payment_reference || "No reference"}</p><p className="text-slate-500">{payment.payment_date} · {String(payment.approval_status).replace(/_/g, " ")}</p></div><strong>KES {fmt(Number(payment.amount))}</strong></div>)}</div>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="activity" className="p-4 mt-0"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm"><div><p className="text-xs text-slate-500">Created by</p><p className="font-medium">{booking.created_by_name || 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Created on</p><p className="font-medium">{booking.created_at ? format(new Date(booking.created_at), 'dd MMM yyyy · h:mm a') : 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Last modified by</p><p className="font-medium">{booking.last_modified_by_name || 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Last modified on</p><p className="font-medium">{booking.last_modified_at ? format(new Date(booking.last_modified_at), 'dd MMM yyyy · h:mm a') : 'Not recorded'}</p></div></div><p className="mt-3 text-xs text-muted-foreground">This is the audit information currently stored on the booking record. Detailed event history, notes and file attachments are not yet supported by the production booking schema.</p></TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <StaffSignatureDialog
        bookingId={booking.id}
        open={staffSignatureDialogOpen}
        onOpenChange={(open) => {
          setStaffSignatureDialogOpen(open);
          if (!open && !signatureRequestProcessingRef.current) closeSignatureWhatsAppWindow();
        }}
        onSigned={handleStaffSignatureSaved}
        onBeforeSubmit={openWhatsAppWindowBeforeStaffSave}
        hasClientSignature={!!booking.client_signature}
      />

      <Dialog open={completionDialogOpen} onOpenChange={(open) => { if (!completing) setCompletionDialogOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Complete and Lock Booking?</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            <p>Confirm that the cleaning or fumigation service has been carried out.</p>
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p><span className="text-muted-foreground">Booking:</span> <strong>{bookingNo}</strong></p>
              <p><span className="text-muted-foreground">Client:</span> <strong>{booking.client_name}</strong></p>
              <p><span className="text-muted-foreground">Outstanding balance:</span> <strong>KES {fmt(Math.max(0, totals.grand - Number(booking.amount_paid || 0)))}</strong></p>
            </div>
            <p className="text-xs text-muted-foreground">This marks the job completed and locks booking details from editing. It does not record payment or issue a certificate. Any unpaid balance remains due and must follow the normal invoice approval and payment process.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompletionDialogOpen(false)} disabled={completing}>Cancel</Button>
            <Button onClick={completeBooking} disabled={completing} className="bg-emerald-600 hover:bg-emerald-700">
              {completing ? 'Completing…' : 'Confirm Completion & Lock'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!paymentInvoice} onOpenChange={(open) => { if (!open && !paymentSubmitting) setPaymentInvoice(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Record Booking Payment</DialogTitle></DialogHeader>
          {paymentInvoice && <div className="space-y-3">
            <div className="rounded-md bg-muted p-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Invoice</span><strong>{paymentInvoice.invoice_number}</strong></div><div className="mt-1 flex justify-between"><span className="text-muted-foreground">Invoice amount</span><strong>KES {fmt(Number(paymentInvoice.amount))}</strong></div><div className="mt-1 flex justify-between"><span className="text-muted-foreground">Available balance</span><strong>KES {fmt(Number(paymentInvoice.outstanding))}</strong></div></div>
            <label className="block space-y-1 text-sm"><span className="font-medium">Payment amount (KES)</span><input type="number" min="0.01" max={paymentInvoice.outstanding} step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3" /></label>
            <label className="block space-y-1 text-sm"><span className="font-medium">Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as any)} className="h-10 w-full rounded-md border bg-background px-3"><option value="mpesa">M-Pesa</option><option value="cash">Cash</option><option value="bank">Bank</option></select></label>
            {paymentMethod !== 'cash' && <label className="block space-y-1 text-sm"><span className="font-medium">{paymentMethod === 'mpesa' ? 'M-Pesa code' : 'Bank reference'}</span><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3" /></label>}
            <label className="block space-y-1 text-sm"><span className="font-medium">Payment date</span><input type="date" max={new Date().toISOString().slice(0, 10)} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3" /></label>
            <p className="text-xs text-muted-foreground">Payments are submitted to the existing independent approval workflow. They are not treated as received until approved.</p>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setPaymentInvoice(null)} disabled={paymentSubmitting}>Cancel</Button><Button onClick={submitBookingPayment} disabled={paymentSubmitting || !paymentInvoice || Number(paymentAmount) <= 0}>{paymentSubmitting ? 'Submitting…' : 'Submit Payment'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Verification Footer */}
      <div className="rounded-lg border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-blue-50 p-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BadgeCheck className="h-8 w-8 text-emerald-600" />
            <div>
              <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Verification Code</p>
              <p className="text-sm font-mono font-bold text-slate-800">{bookingNo}-{(booking.id || '').slice(-6).toUpperCase()}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs text-slate-600 flex-1 md:px-6">
            <div>
              <p className="font-semibold text-slate-700 text-[10px] uppercase">Generated On</p>
              <p>{format(new Date(booking.created_at), 'dd/MM/yyyy hh:mm a')}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700 text-[10px] uppercase">Generated By</p>
              <p>{booking.created_by_name || 'Admin'}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <div>
                <p className="font-semibold text-emerald-700 text-[10px] uppercase">Secured Document</p>
                <p>Official Booking</p>
              </div>
            </div>
          </div>
          {qrUrl && (
            <div className="flex flex-col items-center">
              <img src={qrUrl} alt="Verify" className="h-16 w-16 border-2 border-emerald-300 rounded bg-white p-0.5" />
              <p className="text-[9px] text-slate-500 mt-1">Scan to verify</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
