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
import { downloadDocumentPdf } from '@/lib/documentPdf';
import { generateServiceCertificate, downloadCertificate, CertificateRecord } from '@/lib/serviceCertificates';
import BookingReviewRequestButton from '@/components/booking/BookingReviewRequestButton';
import { appendDetergentRewardLines } from '@/lib/detergentRewards';
import {
  ArrowLeft, Plus, Save, FileText, CheckCircle2, MoreHorizontal, Bell,
  User as UserIcon, MapPin, Calendar as CalIcon, ShieldCheck,
  Pencil, Trash2, MessageCircle, ShieldAlert, BadgeCheck,
  Lock, Receipt, Award, Printer, Download, Phone, Mail, CreditCard,
  PenLine, RotateCcw, Copy, RefreshCw, Clock, ExternalLink, Users, Star, Images,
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
  const [bookingTeam, setBookingTeam] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState(false);
  const [comment, setComment] = useState('');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [serviceDraft, setServiceDraft] = useState<any[]>([]);
  const [serviceCatalog, setServiceCatalog] = useState<any[]>([]);
  const [newServiceId, setNewServiceId] = useState('');
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const [linkedInvoice, setLinkedInvoice] = useState<any>(null);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [invoiceGenerating, setInvoiceGenerating] = useState(false);
  const [documentsDialogOpen, setDocumentsDialogOpen] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [bookingReceipts, setBookingReceipts] = useState<any[]>([]);
  const [bookingCertificates, setBookingCertificates] = useState<CertificateRecord[]>([]);
  const [certificateGenerating, setCertificateGenerating] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'cash' | 'bank'>('mpesa');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [completionDialogOpen, setCompletionDialogOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [editDraft, setEditDraft] = useState({ client_name: '', client_phone: '', location: '', service_date: '', service_time: '', price: '', size_sqm: '' });
  const staffSignatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const customerSignatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const [customerSignatureDrawn, setCustomerSignatureDrawn] = useState(false);
  const [customerSignatureDrawing, setCustomerSignatureDrawing] = useState(false);
  const [customerSignatureSaving, setCustomerSignatureSaving] = useState(false);
  const [customerSignatureConsent, setCustomerSignatureConsent] = useState(false);
  const [staffSignerName, setStaffSignerName] = useState(profile?.full_name || '');
  const [staffSignatureDrawn, setStaffSignatureDrawn] = useState(false);
  const [staffSignatureDrawing, setStaffSignatureDrawing] = useState(false);
  const [staffSignatureSaving, setStaffSignatureSaving] = useState(false);
  const [signatureToken, setSignatureToken] = useState<any>(null);
  const [signatureRequestCreating, setSignatureRequestCreating] = useState(false);
  const [signoffDialog, setSignoffDialog] = useState<'staff-signature' | 'staff-details' | 'customer-signature' | 'customer-details' | 'customer-link' | null>(null);
  const [signatureBypassOpen, setSignatureBypassOpen] = useState(false);
  const [signatureBypassReason, setSignatureBypassReason] = useState('');
  const [signatureBypassSaving, setSignatureBypassSaving] = useState(false);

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
    if (data) {
      const { data: teamRows, error: teamError } = await (supabase as any)
        .from('booking_employee_assignments')
        .select('id, assignment_role, employees(full_name, first_name, last_name, employee_code, phone)')
        .eq('booking_id', id)
        .order('assignment_role', { ascending: true });
      if (teamError) {
        console.error('Unable to load booking field team:', teamError);
        setBookingTeam([]);
      } else {
        setBookingTeam(teamRows || []);
      }
      const { data: latestToken, error: tokenError } = await supabase
        .from('signature_tokens')
        .select('id,token,expires_at,used,completed_at,created_at')
        .eq('booking_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (tokenError) {
        console.error('Unable to load booking signature session:', tokenError);
        setSignatureToken(null);
      } else {
        setSignatureToken(latestToken);
      }
    } else {
      setBookingTeam([]);
      setSignatureToken(null);
    }
    setComment((data as any)?.discount_approval_comment || '');
    if (data) setEditDraft({ client_name: data.client_name || '', client_phone: data.client_phone || '', location: data.location || '', service_date: data.service_date || '', service_time: data.service_time || '', price: String(data.price ?? ''), size_sqm: data.size_sqm == null ? '' : String(data.size_sqm) });
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    if (profile?.full_name && !staffSignerName) setStaffSignerName(profile.full_name);
  }, [profile?.full_name, staffSignerName]);

  useEffect(() => {
    if (!booking || booking.client_signature || booking.client_signature_bypassed || booking.status !== 'completed' || signoffDialog !== 'customer-signature') return;
    const canvas = customerSignatureCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = Math.max(1, Math.floor(rect.width * 2));
    canvas.height = 320;
    context.scale(2, 2);
    context.strokeStyle = '#172033';
    context.lineWidth = 2.2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    setCustomerSignatureDrawn(false);
    setCustomerSignatureConsent(false);
  }, [booking?.id, booking?.status, booking?.client_signature, booking?.client_signature_bypassed, signoffDialog]);

  useEffect(() => {
    if (!booking || booking.staff_signature || booking.status !== 'completed' || signoffDialog !== 'staff-signature') return;
    const canvas = staffSignatureCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = Math.max(1, Math.floor(rect.width * 2));
    canvas.height = 280;
    context.scale(2, 2);
    context.strokeStyle = '#172033';
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
  }, [booking?.id, booking?.status, booking?.staff_signature, signoffDialog]);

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

  useEffect(() => {
    if (!booking?.id || !booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status)) return;
    let active = true;
    (async () => {
      const { data: invoice, error } = await supabase.from('invoices').select('id,line_items,amount')
        .eq('booking_id', booking.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error || !invoice || !active) return;
      const serviceLines = Array.isArray(invoice.line_items) ? invoice.line_items : [];
      const rewardLines = appendDetergentRewardLines(serviceLines, Number(invoice.amount ?? totals.grand));
      if (rewardLines.length === serviceLines.length) return;
      const { error: invoiceUpdateError } = await supabase.from('invoices').update({ line_items: rewardLines } as any).eq('id', invoice.id);
      if (invoiceUpdateError) {
        console.error('Could not attach detergent gifts to booking invoice:', invoiceUpdateError);
        return;
      }
      await supabase.from('documents').update({ line_items: rewardLines } as any)
        .eq('booking_id', booking.id).eq('invoice_id', invoice.id).eq('document_type', 'invoice');
      if (active) setLinkedInvoice((current: any) => current?.id === invoice.id ? { ...current, line_items: rewardLines } : current);
    })();
    return () => { active = false; };
  }, [booking?.id, booking?.status, booking?.staff_signature, totals.grand]);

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
    if (booking.status !== 'confirmed') {
      toast({ title: 'Booking cannot be completed', description: 'Confirm the booking before marking the service as completed.', variant: 'destructive' });
      return;    }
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

  const staffSignaturePointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const startStaffSignature = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setStaffSignatureDrawing(true);
    setStaffSignatureDrawn(true);
    const context = event.currentTarget.getContext('2d');
    if (!context) return;
    const point = staffSignaturePointer(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
  };

  const drawStaffSignature = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!staffSignatureDrawing) return;
    event.preventDefault();
    const context = event.currentTarget.getContext('2d');
    if (!context) return;
    const point = staffSignaturePointer(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const clearStaffSignature = () => {
    const canvas = staffSignatureCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    setStaffSignatureDrawn(false);
  };

  const saveStaffSignature = async () => {
    if (!booking || !user || staffSignatureSaving || !staffSignatureDrawn) return;
    if (booking.status !== 'completed') {
      return toast({ title: 'Booking not completed', description: 'Staff sign-off is available only after the booking is marked completed.', variant: 'destructive' });
    }
    if (booking.staff_signature) return toast({ title: 'Staff signature already recorded', description: 'The original staff signature is locked and cannot be replaced.', variant: 'destructive' });
    if (!staffSignerName.trim()) return toast({ title: 'Staff name required', description: 'Enter the name of the staff member signing this completion.', variant: 'destructive' });
    const canvas = staffSignatureCanvasRef.current;
    if (!canvas) return;
    setStaffSignatureSaving(true);
    const signedAt = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from('bookings')
      .update({
        staff_signature: canvas.toDataURL('image/png'),
        staff_signed_at: signedAt,
        staff_signed_name: staffSignerName.trim().slice(0, 160),
      } as any)
      .eq('id', booking.id)
      .is('staff_signature', null)
      .select('id')
      .maybeSingle();
    setStaffSignatureSaving(false);
    setStaffSignatureDrawing(false);
    if (error) {
      return toast({ title: 'Staff signature could not be saved', description: error.message, variant: 'destructive' });
    }
    if (!updated) {
      await load();
      return toast({ title: 'Signature already recorded', description: 'This booking already has a staff signature. The saved signature cannot be replaced.', variant: 'destructive' });
    }
    setBooking((current: any) => ({
      ...current,
      staff_signature: canvas.toDataURL('image/png'),
      staff_signed_at: signedAt,
      staff_signed_name: staffSignerName.trim().slice(0, 160),
    }));
    setStaffSignatureDrawn(false);
    toast({ title: 'Staff sign-off saved', description: 'Next, send the mandatory Google review request to the client.' });
    await load();
  };

  const startCustomerSignature = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (booking?.client_signature || booking?.client_signature_bypassed || booking?.status !== 'completed') return;
    event.preventDefault();
    const canvas = customerSignatureCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    canvas.setPointerCapture?.(event.pointerId);
    const rect = canvas.getBoundingClientRect();
    context.beginPath();
    context.moveTo(event.clientX - rect.left, event.clientY - rect.top);
    setCustomerSignatureDrawing(true);
    setCustomerSignatureDrawn(true);
  };

  const drawCustomerSignature = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!customerSignatureDrawing) return;
    event.preventDefault();
    const canvas = customerSignatureCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const rect = canvas.getBoundingClientRect();
    context.lineTo(event.clientX - rect.left, event.clientY - rect.top);
    context.stroke();
  };

  const clearCustomerSignature = () => {
    const canvas = customerSignatureCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    setCustomerSignatureDrawn(false);
    setCustomerSignatureConsent(false);
  };

  const saveCustomerSignature = async () => {
    if (!booking || !user || !customerSignatureDrawn || !customerSignatureConsent || customerSignatureSaving) return;
    if (booking.status !== 'completed') return toast({ title: 'Booking not completed', description: 'Complete the booking before recording customer sign-off.', variant: 'destructive' });
    if (booking.client_signature || booking.client_signature_bypassed) return toast({ title: 'Customer sign-off already recorded', description: 'This booking already has a signature or an approved waiver.', variant: 'destructive' });
    const canvas = customerSignatureCanvasRef.current;
    if (!canvas) return;
    setCustomerSignatureSaving(true);
    const { error } = await (supabase as any).rpc('admin_record_client_signature', {
      p_booking_id: booking.id,
      p_signature: canvas.toDataURL('image/png'),
    });
    setCustomerSignatureSaving(false);
    setCustomerSignatureDrawing(false);
    if (error) return toast({ title: 'Customer signature could not be saved', description: error.message, variant: 'destructive' });
    setSignoffDialog(null);
    toast({ title: 'Customer signature saved', description: 'The client sign-off has been recorded on this booking.' });
    await load();
  };

  const recordClientSignatureBypass = async () => {
    if (!booking || !user || signatureBypassSaving) return;
    const reason = signatureBypassReason.trim();
    if (!reason) return toast({ title: 'Reason required', description: 'Enter why the customer signature is being waived.', variant: 'destructive' });
    if (reason.length > 1000) return toast({ title: 'Reason too long', description: 'Keep the reason within 1,000 characters.', variant: 'destructive' });
    setSignatureBypassSaving(true);
    const { error } = await (supabase as any).from('bookings').update({
      client_signature_bypassed: true,
      client_signature_bypass_reason: reason,
      updated_at: new Date().toISOString(),
    }).eq('id', booking.id).eq('client_signature_bypassed', false);
    setSignatureBypassSaving(false);
    if (error) return toast({ title: 'Signature waiver failed', description: error.message, variant: 'destructive' });
    setSignatureBypassOpen(false);
    setSignatureBypassReason('');
    toast({ title: 'Customer signature waived', description: 'The administrator, reason and timestamp have been recorded.' });
    await load();
  };

  const createCustomerSignatureRequest = async () => {
    if (!booking || !user || signatureRequestCreating) return;
    if (booking.status !== 'completed' || !booking.staff_signature) {
      return toast({ title: 'Staff sign-off required', description: 'Complete the staff signature before requesting the customer signature.', variant: 'destructive' });
    }
    if (booking.client_signature) {
      return toast({ title: 'Customer already signed', description: 'This booking already has the customer signature.', variant: 'destructive' });
    }
    setSignatureRequestCreating(true);
    try {
      const now = new Date().toISOString();
      const { data: activeTokens, error: lookupError } = await supabase
        .from('signature_tokens')
        .select('id,token,expires_at,used,completed_at,created_at')
        .eq('booking_id', booking.id)
        .eq('used', false)
        .is('completed_at', null)
        .gt('expires_at', now)
        .order('created_at', { ascending: false });
      if (lookupError) throw lookupError;
      let tokenRow = activeTokens?.[0] || null;

      // Keep only one usable customer link per booking. Older active links are expired.
      const duplicateTokenIds = (activeTokens || []).slice(1).map((row: any) => row.id);
      if (duplicateTokenIds.length) {
        const { error: expireError } = await supabase
          .from('signature_tokens')
          .update({ expires_at: now })
          .in('id', duplicateTokenIds);
        if (expireError) throw expireError;
      }

      if (!tokenRow) {
        const token = crypto.randomUUID() + '-' + Date.now().toString(36);
        const { data: created, error: createError } = await supabase
          .from('signature_tokens')
          .insert({
            booking_id: booking.id,
            token,
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            created_by: user.id,
            client_id: booking.client_id || null,
          })
          .select('id,token,expires_at,used,completed_at,created_at')
          .single();
        if (createError) throw createError;
        tokenRow = created;
      }
      setSignatureToken(tokenRow);
      toast({ title: 'Customer signing link ready', description: 'The secure link is valid for 7 days and can be shared with the customer.' });
    } catch (error: any) {
      toast({ title: 'Could not create signing request', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setSignatureRequestCreating(false);
    }
  };

  const signatureTokenIsActive = !!signatureToken?.token
    && signatureToken.used === false
    && !signatureToken.completed_at
    && !!signatureToken.expires_at
    && new Date(signatureToken.expires_at).getTime() > Date.now();
  const customerSignatureUrl = signatureTokenIsActive
    ? 'https://www.conceptcleaningservices.co.ke/sign?token=' + encodeURIComponent(signatureToken.token)
    : '';

  const copyCustomerSignatureUrl = async () => {
    if (!customerSignatureUrl) return;
    try {
      await navigator.clipboard.writeText(customerSignatureUrl);
      toast({ title: 'Signing link copied' });
    } catch {
      toast({ title: 'Copy unavailable', description: 'Select and copy the signing link manually.', variant: 'destructive' });
    }
  };

  const shareCustomerSignatureOnWhatsApp = () => {
    if (!customerSignatureUrl || !booking) return;
    const rawPhone = String(booking.client_phone || '').replace(/[\s()-]/g, '');
    if (!rawPhone) return toast({ title: 'Customer phone number missing', variant: 'destructive' });
    const phone = rawPhone.startsWith('+') ? rawPhone.slice(1) : rawPhone.startsWith('0') ? '254' + rawPhone.slice(1) : rawPhone.startsWith('254') ? rawPhone : '254' + rawPhone;
    const message = [
      'Hello ' + (booking.client_name || 'there') + ',',
      '',
      'Thank you for choosing Concept Cleaning Services.',
      'Our team has completed and internally confirmed your service.',
      'Please review your booking and sign to acknowledge service completion:',
      customerSignatureUrl,
      '',
      'This secure link is valid for 7 days and can only be completed once.',
      'Thank you.',
    ].join('\n');
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  };

  const refreshSignatureStatus = async () => {
    await load();
    toast({ title: 'Signing status refreshed' });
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

  const openBookingInvoice = async () => {
    if (!booking) return;
    const { data, error } = await supabase.from('invoices').select('*')
      .eq('booking_id', booking.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) return toast({ title: 'Unable to load booking invoice', description: error.message, variant: 'destructive' });
    setLinkedInvoice(data || null);
    setInvoiceDialogOpen(true);
  };

  const createBookingInvoice = async () => {
    if (!booking || !user) return;
    if (!booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status)) {
      return toast({ title: 'Staff sign-off required', description: 'The booking invoice is generated after the staff member signs the completed service.', variant: 'destructive' });
    }
    if (booking.discount_approval_status === 'pending') {
      return toast({ title: 'Discount approval required', description: 'Resolve the requested discount before generating the invoice.', variant: 'destructive' });
    }
    if (booking.discount_approval_status === 'rejected') {
      return toast({ title: 'Discount was rejected', description: 'Update the booking discount before generating the invoice.', variant: 'destructive' });
    }
    setInvoiceGenerating(true);
    try {
      const { data: existing, error: lookupError } = await supabase.from('invoices').select('*')
        .eq('booking_id', booking.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        setLinkedInvoice(existing);
        toast({ title: 'Invoice already exists', description: existing.invoice_number + ' · ' + String(existing.payment_status).replace(/_/g, ' ') });
        return;
      }
      const { data: invoiceNumberData, error: numberError } = await supabase.rpc('next_invoice_number' as any);
      if (numberError) throw numberError;
      const invoiceNumber = (invoiceNumberData as string) || ('CCS-INV-' + Date.now());
      const serviceNames = lineItems.map((item: any) => item.name || item.serviceName).filter(Boolean);
      const serviceInvoiceLines = lineItems.map((item: any) => ({
        name: item.name || item.serviceName || 'Cleaning service',
        description: item.description || '',
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.unitPrice ?? item.unit_price ?? item.price ?? 0),
        total: Number(item.total ?? item.amount ?? 0),
      }));
      // Rewards are determined by the final approved service total, after discounts.
      // They are stored on the invoice as zero-value lines so the receipt inherits them.
      const invoiceLines = appendDetergentRewardLines(serviceInvoiceLines, totals.grand);
      const salespersonName = booking.salesperson_name || booking.created_by_name || profile?.full_name || 'Admin';
      const salespersonRole = booking.salesperson_role || booking.created_by_role || 'admin';
      const invoicePayload = {
        invoice_number: invoiceNumber,
        client_name: booking.client_name,
        client_phone: booking.client_phone || null,
        client_id: booking.client_id || null,
        booking_id: booking.id,
        service: serviceNames.join(', ') || booking.services?.name || 'Cleaning Service',
        amount: totals.grand,
        date: new Date().toISOString().slice(0, 10),
        due_date: null,
        payment_status: 'unpaid',
        notes: 'Generated from completed booking ' + bookingNo,
        created_by: user.id,
        line_items: invoiceLines,
        subtotal: totals.subtotal,
        discount_amount: totals.approved ? totals.discountAmount : 0,
        discount_reason: booking.discount_reason || null,
        salesperson_id: booking.salesperson_id || null,
        salesperson_name: salespersonName,
        salesperson_role: salespersonRole,
      };
      const { data: created, error: createError } = await supabase.from('invoices').insert(invoicePayload as any).select('*').single();
      if (createError) throw createError;
      const { error: documentError } = await supabase.from('documents').insert({
        document_type: 'invoice',
        document_number: invoiceNumber,
        client_name: booking.client_name,
        client_phone: booking.client_phone || null,
        client_location: booking.location || null,
        service_name: invoicePayload.service,
        amount: totals.grand,
        line_items: invoiceLines,
        payment_status: 'Unpaid',
        created_by: user.id,
        created_by_name: salespersonName,
        created_by_role: salespersonRole,
        booking_id: booking.id,
        invoice_id: created.id,
        client_id: booking.client_id || null,
        status: 'issued',
      } as any);
      if (documentError) console.error('Invoice document registry could not be saved:', documentError.message);
      setLinkedInvoice(created);
      toast({ title: 'Invoice generated', description: invoiceNumber + ' is ready. No separate invoice approval is required.' });
    } catch (error: any) {
      toast({ title: 'Invoice generation failed', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setInvoiceGenerating(false);
    }
  };
  const openInvoice = () => openBookingInvoice();

  const openRecordPayment = async () => {
    if (!booking) return;
    if (!booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status)) {
      return toast({ title: 'Booking not ready for payment', description: 'Complete the service and record staff sign-off first.', variant: 'destructive' });
    }
    if (booking.discount_approval_status === 'pending') {
      return toast({ title: 'Discount approval pending', description: 'Resolve the discount approval before issuing the invoice or recording payment.', variant: 'destructive' });
    }
    const { data: invoice, error } = await supabase.from('invoices').select('id,invoice_number,amount,payment_status,booking_id').eq('booking_id', booking.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) return toast({ title: 'Unable to check booking invoice', description: error.message, variant: 'destructive' });
    if (!invoice) {
      return toast({ title: 'Invoice is being prepared', description: 'The booking invoice is generated automatically after staff sign-off. Refresh the booking in a moment.' });
    }
    const outstanding = Math.max(0, Number(totals.grand || invoice.amount || 0) - Number(booking.amount_paid || 0));
    if (outstanding <= 0 || invoice.payment_status === 'paid') {
      return toast({ title: 'Booking already paid', description: 'The balance is settled. Open Receipt to view the issued receipt.' });
    }
    if (['cancelled', 'void', 'rejected'].includes(invoice.payment_status)) {
      return toast({ title: 'Invoice cannot be paid', description: 'The linked invoice is cancelled or rejected. Contact an administrator.', variant: 'destructive' });
    }
    setPaymentHistory(Number(booking.amount_paid || 0) > 0 ? [{
      id: 'booking-payment',
      amount: Number(booking.amount_paid),
      payment_method: booking.payment_method || 'recorded',
      payment_reference: booking.payment_reference || '',
      payment_date: booking.payment_date || '',
      approval_status: 'recorded',
    }] : []);
    setPaymentInvoice({ ...invoice, outstanding });
    setPaymentMethod('mpesa');
    setPaymentReference('');
  };

  const submitBookingPayment = async () => {
    if (!paymentInvoice || !user || !booking) return;
    if (paymentMethod !== 'cash' && !paymentReference.trim()) return toast({ title: 'Payment reference required', description: 'M-Pesa and bank payments require a reference.', variant: 'destructive' });
    setPaymentSubmitting(true);
    const { data, error } = await (supabase as any).rpc('collect_booking_payment', {
      p_booking_id: booking.id,
      p_payment_method: paymentMethod,
      p_payment_reference: paymentReference.trim() || null,
    });
    setPaymentSubmitting(false);
    if (error) return toast({ title: 'Payment could not be recorded', description: error.message, variant: 'destructive' });
    setPaymentInvoice(null);
    setPaymentHistory([{ id: 'booking-payment-' + Date.now(), amount: Number(data?.amount_paid || 0), payment_method: paymentMethod, payment_reference: paymentReference.trim(), payment_date: new Date().toISOString().slice(0, 10), approval_status: 'recorded' }]);
    await load();
    const receiptNumber = data?.receipt_number;
    if (receiptNumber) {
      const { data: receiptDoc, error: receiptError } = await supabase.from('documents').select('*')
        .eq('booking_id', booking.id).eq('document_type', 'receipt').eq('document_number', receiptNumber).maybeSingle();
      if (receiptError) {
        toast({ title: 'Payment recorded; receipt lookup failed', description: receiptError.message, variant: 'destructive' });
      } else if (receiptDoc) {
        const receiptLines = appendDetergentRewardLines(
          Array.isArray(receiptDoc.line_items) ? receiptDoc.line_items : [],
          totals.grand,
        );
        const receiptWithRewards = { ...receiptDoc, line_items: receiptLines };
        if (receiptLines.length !== (Array.isArray(receiptDoc.line_items) ? receiptDoc.line_items.length : 0)) {
          const { error: rewardUpdateError } = await supabase.from('documents').update({ line_items: receiptLines } as any).eq('id', receiptDoc.id);
          if (rewardUpdateError) console.error('Could not attach detergent gifts to receipt:', rewardUpdateError);
        }
        downloadBookingReceipt(receiptWithRewards);
        setBookingReceipts((current) => [receiptWithRewards, ...current.filter((item) => item.id !== receiptDoc.id)]);
        toast({ title: 'Booking marked Paid', description: 'Receipt ' + receiptNumber + ' generated and ready to download.' });
      } else {
        toast({ title: 'Payment recorded', description: 'The receipt is saved in Booking Documents.' });
      }
    } else {
      toast({ title: 'Booking marked Paid', description: 'The payment has been recorded.' });
    }
  };
  const openQuotation = () => navigate('/admin/quotations');
  const openBookingDocuments = async () => {
    if (!booking) return;
    setDocumentsLoading(true);
    setDocumentsDialogOpen(true);
    const [receiptResult, certificateResult] = await Promise.all([
      supabase.from('documents').select('*').eq('booking_id', booking.id).eq('document_type', 'receipt').order('created_at', { ascending: false }),
      (supabase as any).from('service_certificates').select('*').eq('booking_id', booking.id).order('created_at', { ascending: false }),
    ]);
    setDocumentsLoading(false);
    if (receiptResult.error) toast({ title: 'Could not load receipts', description: receiptResult.error.message, variant: 'destructive' });
    else setBookingReceipts(receiptResult.data || []);
    if (certificateResult.error) toast({ title: 'Could not load certificates', description: certificateResult.error.message, variant: 'destructive' });
    else setBookingCertificates((certificateResult.data || []) as CertificateRecord[]);
  };

  const downloadBookingReceipt = (doc: any) => {
    const isBalancePayment = Number(doc.amount || 0) < Number(booking.price || 0);
    const items = isBalancePayment
      ? [{
          name: 'Outstanding balance payment',
          description: doc.service_name || 'Completed service',
          quantity: 1,
          unitPrice: Number(doc.amount || 0),
          total: Number(doc.amount || 0),
        }]
      : Array.isArray(doc.line_items) && doc.line_items.length
        ? doc.line_items.map((item: any) => ({
            name: item.name || item.serviceName || 'Service',
            description: item.description || undefined,
            quantity: item.quantity || 1,
            unitPrice: Number(item.unitPrice ?? item.unit_price ?? 0),
            total: Number(item.total ?? doc.amount ?? 0),
          }))
        : [{ name: doc.service_name || 'Cleaning service', quantity: doc.quantity || 1, unitPrice: Number(doc.unit_price || doc.amount || 0), total: Number(doc.amount || 0) }];
    downloadDocumentPdf({
      documentType: 'receipt',
      documentNumber: doc.document_number,
      dateCreated: format(new Date(doc.created_at), 'PPP'),
      createdBy: doc.created_by_name || profile?.full_name || 'Admin',
      createdByRole: doc.created_by_role || 'admin',
      clientName: doc.client_name || booking.client_name,
      clientPhone: doc.client_phone || booking.client_phone || undefined,
      clientLocation: doc.client_location || booking.location || undefined,
      lineItems: items,
      totalAmount: Number(doc.amount || 0),
      paymentStatus: doc.payment_status || 'Paid',
      paymentMethod: doc.payment_method || undefined,
      paymentReference: doc.payment_reference || undefined,
      mpesaCode: doc.payment_method === 'mpesa' ? doc.payment_reference || undefined : undefined,
      paymentDate: doc.payment_date ? format(new Date(doc.payment_date), 'dd MMM yyyy') : undefined,
      invoiceNumber: doc.invoice_number || undefined,
      amountPaid: Number(doc.amount || 0),
    });
  };
  const generateBookingCertificate = async () => {
    if (!booking || !user) return;
    setCertificateGenerating(true);
    const result = await generateServiceCertificate({
      bookingId: booking.id,
      generatedById: user.id,
      generatedByName: profile?.full_name || 'Administrator',
      generatedByRole: profile?.role || 'admin',
    });
    setCertificateGenerating(false);
    if (!result.ok || !result.certificate) {
      toast({ title: 'Certificate not generated', description: result.reason || 'Check payment and sign-off requirements.', variant: 'destructive' });
      return;
    }
    setBookingCertificates((current) => [result.certificate!, ...current]);
    downloadCertificate(result.certificate);
    toast({ title: 'Service certificate generated', description: result.certificate.certificate_number });
  };

  const openReceipt = () => openBookingDocuments();
  const openCertificate = () => openBookingDocuments();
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
    <div className="space-y-4 -mx-2 sm:mx-0">      {/* Top action bar */}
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
          {['completed', 'fully_confirmed'].includes(booking.status) && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/admin/website/portfolio?booking_id=${booking.id}`)} className="border-violet-200 text-violet-700 hover:bg-violet-50">
              <Images className="h-3.5 w-3.5 mr-1" /> Portfolio
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={confirmBooking} disabled={booking.status === 'confirmed' || booking.status === 'completed' || booking.status === 'fully_confirmed'} className="border-emerald-200 text-emerald-700 hover:bg-emerald-50">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Confirm
          </Button>
          {booking.status === 'confirmed' && <Button size="sm" onClick={() => setCompletionDialogOpen(true)} className="bg-emerald-600 text-white hover:bg-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Booking Completed
          </Button>}
          {booking.status === 'completed' && <Badge className="bg-blue-100 text-blue-800 border border-blue-200"><Lock className="h-3 w-3 mr-1" /> Completed — Review Request Pending</Badge>}
          {booking.status === 'fully_confirmed' && <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200"><Lock className="h-3 w-3 mr-1" /> Fully Confirmed — Review Request Sent</Badge>}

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

      {/* Mandatory post-service Google review request replaces customer signature. */}
      <Card className="border-emerald-200 shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="rounded-lg bg-emerald-50 p-2 shrink-0"><Star className="h-5 w-5 text-emerald-700" /></div>
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-800">Service Completion & Google Review</h2>
                <p className="text-xs text-slate-500">Record staff completion, then send every client a thank-you message with the services received and our Google review link.</p>
              </div>
            </div>
            <Badge className={booking.review_request_sent_at ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>
              {booking.review_request_sent_at ? 'Review request sent' : 'Review request pending'}
            </Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-200 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">Staff sign-off</span>
                <Badge className={booking.staff_signature ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>
                  {booking.staff_signature ? 'Signed' : 'Pending'}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">{booking.staff_signature ? (booking.staff_signed_name || 'Staff signature recorded') : 'Internal service confirmation'}</p>
              <Button size="sm" variant="outline" className="w-full" disabled={!booking.staff_signature && booking.status !== 'completed'} onClick={() => setSignoffDialog(booking.staff_signature ? 'staff-details' : 'staff-signature')}>
                <PenLine className="h-4 w-4 mr-2" /> {booking.staff_signature ? 'View staff signature' : booking.status === 'completed' ? 'Record staff signature' : 'Complete booking to sign'}
              </Button>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 flex flex-col justify-center gap-2">
              <p className="text-xs font-semibold text-slate-600">Google review request</p>
              {booking.staff_signature ? <BookingReviewRequestButton booking={booking} onSent={load} /> : <p className="text-xs text-muted-foreground">Record the staff sign-off first. The client does not need to sign.</p>}
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={signoffDialog === 'staff-signature'} onOpenChange={(open) => setSignoffDialog(open ? 'staff-signature' : null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg max-h-[85dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Record staff sign-off</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-slate-500">This confirms internally that the completed service has been carried out. The saved signature cannot be replaced.</p>
            {booking.status !== 'completed' ? (
              <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">Mark this booking as completed before signing.</p>
            ) : (
              <>
                <label className="block space-y-1 text-sm font-medium text-slate-700">
                  Staff member name
                  <input value={staffSignerName} onChange={(event) => setStaffSignerName(event.target.value)} maxLength={160} placeholder="Enter staff member name" className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-700">Staff signature</p>
                  <Button size="sm" variant="ghost" onClick={clearStaffSignature} disabled={staffSignatureSaving}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Clear</Button>
                </div>
                <div className="overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-white">
                  <canvas ref={staffSignatureCanvasRef} className="block h-[160px] w-full touch-none" onPointerDown={startStaffSignature} onPointerMove={drawStaffSignature} onPointerUp={() => setStaffSignatureDrawing(false)} onPointerCancel={() => setStaffSignatureDrawing(false)} />
                </div>
                <p className="text-center text-xs text-slate-500">Sign using a mouse, stylus or finger.</p>
              </>
            )}
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setSignoffDialog(null)} disabled={staffSignatureSaving}>Close</Button>
            {booking.status === 'completed' && <Button className="w-full sm:w-auto" onClick={async () => { await saveStaffSignature(); }} disabled={!staffSignerName.trim() || !staffSignatureDrawn || staffSignatureSaving}>{staffSignatureSaving ? 'Saving…' : 'Save staff signature'}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={signoffDialog === 'staff-details'} onOpenChange={(open) => setSignoffDialog(open ? 'staff-details' : null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md">
          <DialogHeader><DialogTitle>Staff signature record</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="rounded-lg border bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-800">{booking.staff_signed_name || 'Staff member'}</p>
              <p className="text-xs text-slate-500 mt-1">{booking.staff_signed_at ? format(new Date(booking.staff_signed_at), 'dd MMM yyyy · h:mm a') : 'Timestamp not recorded'}</p>
            </div>
            {booking.staff_signature && <img src={booking.staff_signature} alt="Recorded staff signature" className="max-h-40 w-full object-contain rounded-md border bg-white p-3" />}
          </div>
          <DialogFooter><Button className="w-full sm:w-auto" onClick={() => setSignoffDialog(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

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

        <SectionCard icon={Users} title="Assigned Field Team">
          {bookingTeam.length ? (
            <div className="space-y-2">
              {bookingTeam.map((row: any) => {
                const employee = row.employees || {};
                const name = employee.full_name || [employee.first_name, employee.last_name].filter(Boolean).join(' ');
                return (
                  <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                    <div className="min-w-0">
                      <p className="font-medium">{name || 'Employee'}</p>
                      <p className="text-xs text-muted-foreground">{employee.employee_code || ''}{employee.phone ? ' · ' + employee.phone : ''}</p>
                    </div>
                    <Badge variant={row.assignment_role === 'primary' ? 'default' : 'secondary'}>
                      {row.assignment_role === 'primary' ? 'Lead' : 'Support'}
                    </Badge>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{booking.assigned_to_name || 'No field team assigned yet.'}</p>
          )}
          <Button asChild size="sm" variant="outline" className="w-full mt-2">
            <Link to="/admin/operations">Open Job Operations</Link>
          </Button>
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
          <Button size="sm" className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700" onClick={openRecordPayment} disabled={!booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status) || booking.discount_approval_status === 'pending' || Number(booking.amount_paid || 0) >= totals.grand}>
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> {Number(booking.amount_paid || 0) >= totals.grand ? 'Paid' : 'Mark Paid'}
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
                    <Button size="sm" variant="outline" onClick={openRecordPayment} disabled={!booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status) || Number(booking.amount_paid || 0) >= totals.grand} className="h-7 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Mark Paid
                    </Button>
                  </div>
                  <div className="rounded-md border border-slate-200 p-3 space-y-2">{paymentHistory.length === 0 ? <p className="text-xs text-slate-500">No payment has been recorded for this booking yet.</p> : paymentHistory.map((payment: any) => <div key={payment.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0 last:pb-0 text-xs"><div><p className="font-medium">{String(payment.payment_method).toUpperCase()} · {payment.payment_reference || "No reference"}</p><p className="text-slate-500">{payment.payment_date} · {payment.approval_status === 'recorded' ? 'Recorded' : String(payment.approval_status).replace(/_/g, " ")}</p></div><strong>KES {fmt(Number(payment.amount))}</strong></div>)}</div>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="activity" className="p-4 mt-0"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm"><div><p className="text-xs text-slate-500">Created by</p><p className="font-medium">{booking.created_by_name || 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Responsible owner</p><p className="font-medium">{booking.assigned_to_name || booking.created_by_name || 'Creator'}</p><p className="text-[11px] text-muted-foreground">{booking.assigned_to_user_id ? 'Assigned account recorded' : 'Owner account will be linked for new bookings'}</p></div><div><p className="text-xs text-slate-500">Created on</p><p className="font-medium">{booking.created_at ? format(new Date(booking.created_at), 'dd MMM yyyy · h:mm a') : 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Last modified by</p><p className="font-medium">{booking.last_modified_by_name || 'Not recorded'}</p></div><div><p className="text-xs text-slate-500">Last modified on</p><p className="font-medium">{booking.last_modified_at ? format(new Date(booking.last_modified_at), 'dd MMM yyyy · h:mm a') : 'Not recorded'}</p></div></div><p className="mt-3 text-xs text-muted-foreground">This is the audit information currently stored on the booking record. Detailed event history, notes and file attachments are not yet supported by the production booking schema.</p></TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Dialog open={documentsDialogOpen} onOpenChange={setDocumentsDialogOpen}>
        <DialogContent className="max-w-xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Booking Documents</DialogTitle></DialogHeader>
          {documentsLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Loading booking documents…</p> : (
            <div className="space-y-4">
              <section className="space-y-2">
                <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Payment Receipts</h3><Badge variant="outline">{bookingReceipts.length}</Badge></div>
                {bookingReceipts.length === 0 ? <p className="rounded-md border p-3 text-xs text-muted-foreground">No receipt is available yet. A receipt is generated immediately when the booking is marked Paid.</p> : bookingReceipts.map((doc: any) => (
                  <div key={doc.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                    <div className="min-w-0"><p className="text-sm font-medium">{doc.document_number}</p><p className="text-xs text-muted-foreground">KES {fmt(Number(doc.amount || 0))} · {doc.created_at ? format(new Date(doc.created_at), 'dd MMM yyyy') : '—'}</p></div>
                    <Button size="sm" variant="outline" onClick={() => downloadBookingReceipt(doc)}><Download className="mr-1 h-3.5 w-3.5" />PDF</Button>
                  </div>
                ))}
              </section>
              <Separator />
              <section className="space-y-2">
                <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Service Certificates</h3><Badge variant="outline">{bookingCertificates.length}</Badge></div>
                {bookingCertificates.length === 0 ? <p className="rounded-md border p-3 text-xs text-muted-foreground">No service certificate has been issued for this booking.</p> : bookingCertificates.map((cert) => (
                  <div key={cert.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                    <div className="min-w-0"><p className="text-sm font-medium">{cert.certificate_number}</p><p className="text-xs text-muted-foreground">{cert.date_created ? format(new Date(cert.date_created), 'dd MMM yyyy') : '—'}</p></div>
                    <Button size="sm" variant="outline" onClick={() => downloadCertificate(cert)}><Download className="mr-1 h-3.5 w-3.5" />PDF</Button>
                  </div>
                ))}
                <Button className="w-full" onClick={generateBookingCertificate} disabled={certificateGenerating || !['completed', 'fully_confirmed'].includes(booking.status) || !(booking.review_request_sent_at || booking.client_signature) || Number(booking.amount_paid || 0) < totals.grand}>
                  {certificateGenerating ? 'Generating certificate…' : 'Generate Service Certificate'}
                </Button>
                <p className="text-[11px] text-muted-foreground">Certificate generation requires completed service, full payment, staff sign-off and a recorded Google review request. Historical client sign-offs remain valid.</p>
              </section>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDocumentsDialogOpen(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={invoiceDialogOpen} onOpenChange={setInvoiceDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Booking Invoice</DialogTitle></DialogHeader>
          {linkedInvoice ? (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border bg-muted/40 p-3 space-y-1">
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Invoice</span><strong>{linkedInvoice.invoice_number}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Amount</span><strong>KES {fmt(Number(linkedInvoice.amount || 0))}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Status</span><StatusPill status={linkedInvoice.payment_status || 'pending_approval'} /></div>
              </div>
              {linkedInvoice.payment_status !== 'paid' && <p className="text-xs text-muted-foreground">Booking invoices do not require a separate invoice approval. Use Mark Paid in Booking Details to record payment and generate the receipt.</p>}
              {linkedInvoice.payment_status !== 'paid' && <Button className="w-full" onClick={() => { setInvoiceDialogOpen(false); openRecordPayment(); }}>Mark Paid & Generate Receipt</Button>}
              {linkedInvoice.payment_status === 'paid' && <p className="text-xs text-emerald-700">This invoice is fully paid.</p>}
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border bg-muted/40 p-3 space-y-1">
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Booking</span><strong>{bookingNo}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Client</span><strong>{booking.client_name}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Invoice total</span><strong>KES {fmt(totals.grand)}</strong></div>
              </div>
              <p className="text-xs text-muted-foreground">The invoice is generated as unpaid. No separate invoice approval is required, and the Paid action records payment and issues the receipt.</p>
              <Button className="w-full" onClick={createBookingInvoice} disabled={invoiceGenerating || totals.grand <= 0 || !booking.staff_signature || !['completed', 'fully_confirmed'].includes(booking.status) || booking.discount_approval_status === 'pending'}>
                {invoiceGenerating ? 'Generating invoice…' : 'Generate Booking Invoice'}
              </Button>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setInvoiceDialogOpen(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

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
            <p className="text-xs text-muted-foreground">This marks the job completed and locks booking details from editing. The invoice is generated automatically after staff sign-off. Payment is recorded later using the Paid button, which generates the receipt.</p>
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
          <DialogHeader><DialogTitle>Mark Booking as Paid</DialogTitle></DialogHeader>
          {paymentInvoice && <div className="space-y-3">
            <div className="rounded-md bg-muted p-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Invoice</span><strong>{paymentInvoice.invoice_number}</strong></div><div className="mt-1 flex justify-between"><span className="text-muted-foreground">Invoice amount</span><strong>KES {fmt(Number(paymentInvoice.amount))}</strong></div><div className="mt-1 flex justify-between"><span className="text-muted-foreground">Available balance</span><strong>KES {fmt(Number(paymentInvoice.outstanding))}</strong></div></div>
            <div className="rounded-md border p-3 text-sm"><span className="text-muted-foreground">Amount to record as paid</span><p className="text-lg font-bold">KES {fmt(Number(paymentInvoice.outstanding || 0))}</p></div>
            <label className="block space-y-1 text-sm"><span className="font-medium">Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as any)} className="h-10 w-full rounded-md border bg-background px-3"><option value="mpesa">M-Pesa</option><option value="cash">Cash</option><option value="bank">Bank</option></select></label>
            {paymentMethod !== 'cash' && <label className="block space-y-1 text-sm"><span className="font-medium">{paymentMethod === 'mpesa' ? 'M-Pesa code' : 'Bank reference'}</span><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3" /></label>}
            <p className="text-xs text-muted-foreground">Confirm that the outstanding booking balance has been received. This records the payment immediately and generates the receipt without a separate receipt approval.</p>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setPaymentInvoice(null)} disabled={paymentSubmitting}>Cancel</Button><Button onClick={submitBookingPayment} disabled={paymentSubmitting || !paymentInvoice}>{paymentSubmitting ? 'Recording…' : 'Confirm Paid & Generate Receipt'}</Button></DialogFooter>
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