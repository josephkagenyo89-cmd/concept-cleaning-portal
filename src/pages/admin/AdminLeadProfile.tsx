// @ts-nocheck
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import QuotationActions from '@/components/booking/QuotationActions';
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  UserRound,
  Calendar,
  CheckCircle2,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';

const STATUS_OPTIONS = [
  ['new', 'New'],
  ['contacted', 'Contacted'],
  ['qualified', 'Qualified'],
  ['proposal', 'Proposal'],
  ['negotiation', 'Negotiation'],
  ['won', 'Won'],
  ['lost', 'Lost'],
  ['converted', 'Converted'],
];

const statusClass = (status: string) => {
  switch (status) {
    case 'new':
      return 'bg-blue-100 text-blue-700';
    case 'contacted':
      return 'bg-sky-100 text-sky-700';
    case 'qualified':
      return 'bg-emerald-100 text-emerald-700';
    case 'proposal':
      return 'bg-amber-100 text-amber-700';
    case 'negotiation':
      return 'bg-orange-100 text-orange-700';
    case 'won':
    case 'converted':
      return 'bg-green-100 text-green-700';
    case 'lost':
      return 'bg-red-100 text-red-700';
    default:
      return '';
  }
};

const statusLabel = (value: string) =>
  STATUS_OPTIONS.find(([key]) => key === value)?.[1] || value;

export default function AdminLeadProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, roles } = useAuth();

  const [lead, setLead] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [transaction, setTransaction] = useState<any>(null);
  const [websiteRequest, setWebsiteRequest] = useState<any>(null);
  const [websiteRequestItems, setWebsiteRequestItems] = useState<any[]>([]);
  const [quoteUnitPrices, setQuoteUnitPrices] = useState<Record<string, string>>({});

  const loadTransaction = async (bookingId: string | null) => {
    if (!bookingId) {
      setTransaction(null);
      return;
    }

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, booking_code, status, price, amount_paid, service_date, client_id')
      .eq('id', bookingId)
      .maybeSingle();

    if (!booking) {
      setTransaction(null);
      return;
    }

    const [{ data: quotation }, { data: invoice }] = await Promise.all([
      supabase
        .from('quotations')
        .select('id, quotation_number, local_id, price, subtotal, discount_amount')
        .eq('local_id', booking.booking_code)
        .maybeSingle(),
      supabase
        .from('invoices')
        .select('id, invoice_number, amount, payment_status, mpesa_code, payment_date, booking_id')
        .eq('booking_id', booking.id)
        .maybeSingle(),
    ]);

    const invoiceAmount = Number(invoice?.amount || 0);
    const amountPaid = Number(booking.amount_paid || 0);

    setTransaction({
      booking,
      quotation,
      invoice,
      invoiceAmount,
      amountPaid,
      balance: Math.max(0, invoiceAmount - amountPaid),
    });
  };
  const [saving, setSaving] = useState(false);
  const [activityText, setActivityText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');

  useEffect(() => {
    if (id) loadData();
  }, [id]);

  useEffect(() => {
    if (!websiteRequestItems.length) return;
    setQuoteUnitPrices((current) => {
      const next = { ...current };
      websiteRequestItems.forEach((item: any) => {
        if (next[item.id] === undefined) {
          next[item.id] = String(Number(item.base_price_snapshot || 0));
        }
      });
      return next;
    });
  }, [websiteRequestItems]);

  const loadData = async () => {
    setLoading(true);

    const [leadResult, activitiesResult, tasksResult, websiteRequestResult] = await Promise.all([
      supabase.from('leads').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('crm_activities')
        .select('*')
        .eq('lead_id', id)
        .order('activity_date', { ascending: false }),
      supabase
        .from('crm_tasks')
        .select('*')
        .eq('lead_id', id)
        .order('due_at', { ascending: true }),
      supabase.from('website_service_requests').select('*').eq('lead_id', id).maybeSingle(),
    ]);

    if (leadResult.error) {
      toast({
        title: 'Unable to load lead',
        description: leadResult.error.message,
        variant: 'destructive',
      });
    }

    setLead(leadResult.data);
    setActivities(activitiesResult.data || []);
    setTasks(tasksResult.data || []);
    setWebsiteRequest(websiteRequestResult.data || null);
    if (websiteRequestResult.data?.id) {
      const { data: requestItems } = await supabase
        .from('website_service_request_items')
        .select('*')
        .eq('request_id', websiteRequestResult.data.id)
        .order('created_at', { ascending: true });
      setWebsiteRequestItems(requestItems || []);
    } else {
      setWebsiteRequestItems([]);
    }

    if (leadResult.data?.booking_id) {
      await loadTransaction(leadResult.data.booking_id);
    } else {
      setTransaction(null);
    }

    setLoading(false);
  };

  const updateStatus = async (status: string) => {
    if (!id) return;

    const { error } = await supabase
      .from('leads')
      .update({ status })
      .eq('id', id);

    if (error) {
      toast({
        title: 'Unable to update status',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }

    setLead((current: any) => ({ ...current, status }));
    toast({ title: 'Lead status updated' });
  };

  const saveActivity = async () => {
    if (!id || !activityText.trim()) return;

    setSaving(true);

    const { error } = await supabase.from('crm_activities').insert({
      lead_id: id,
      activity_type: 'note',
      subject: 'CRM Note',
      description: activityText.trim(),
      activity_date: new Date().toISOString(),
      created_by: user?.id,
    });

    if (error) {
      toast({
        title: 'Unable to save activity',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setActivityText('');
      await loadData();
      toast({ title: 'Activity added' });
    }

    setSaving(false);
  };

  const addTask = async () => {
    if (!id || !taskTitle.trim()) return;

    setSaving(true);

    const { error } = await supabase.from('crm_tasks').insert({
      lead_id: id,
      title: taskTitle.trim(),
      task_type: 'follow_up',
      status: 'pending',
      priority: 'normal',
      assigned_to: user?.id,
      created_by: user?.id,
    });

    if (error) {
      toast({
        title: 'Unable to create task',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setTaskTitle('');
      await loadData();
      toast({ title: 'Follow-up task created' });
    }

    setSaving(false);
  };

  const completeTask = async (taskId: string) => {
    const { error } = await supabase
      .from('crm_tasks')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    if (error) {
      toast({
        title: 'Unable to complete task',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }

    await loadData();
  };

  const convertToClient = async () => {
    if (!lead || !user?.id) return;

    if (!lead.phone) {
      toast({
        title: 'Phone number required',
        description: 'Add a phone number to the lead before converting it.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);

    const { data: existingClient, error: lookupError } = await supabase
      .from('clients')
      .select('id, full_name, phone, client_code')
      .eq('phone', lead.phone)
      .maybeSingle();

    if (lookupError) {
      toast({
        title: 'Unable to check existing clients',
        description: lookupError.message,
        variant: 'destructive',
      });
      setSaving(false);
      return;
    }

    let client = existingClient;

    if (!client) {
      const { data: createdClient, error: createError } = await supabase
        .from('clients')
        .insert({
          full_name: lead.full_name,
          phone: lead.phone,
          whatsapp_number: lead.whatsapp_number || null,
          location: lead.location || null,
          notes: lead.notes || null,
          status: 'new',
          created_by: user.id,
          created_by_role: 'admin',
        })
        .select('id, full_name, phone, client_code')
        .single();

      if (createError) {
        toast({
          title: 'Unable to create client',
          description: createError.message,
          variant: 'destructive',
        });
        setSaving(false);
        return;
      }

      client = createdClient;
    }

    const { error: leadUpdateError } = await supabase
      .from('leads')
      .update({
        status: 'converted',
        converted_client_id: client.id,
        converted_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (leadUpdateError) {
      toast({
        title: 'Unable to convert lead',
        description: leadUpdateError.message,
        variant: 'destructive',
      });
      setSaving(false);
      return;
    }

    await supabase.from('crm_activities').insert({
      lead_id: id,
      client_id: client.id,
      activity_type: 'other',
      subject: 'Lead converted to client',
      description: `Lead converted to existing client ${client.client_code || client.id}.`,
      activity_date: new Date().toISOString(),
      created_by: user.id,
    });

    toast({
      title: 'Lead converted',
      description: 'The existing Clients CRM record is now linked to this lead. You can now prepare the quotation.',
    });

    setSaving(false);
    await loadData();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 rounded-full border-4 border-muted border-t-primary animate-spin" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Lead not found</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => navigate('/admin/leads')}
        >
          Back to Leads
        </Button>
      </div>
    );
  }

  const bundleSnapshot = websiteRequest?.bundle_snapshot && typeof websiteRequest.bundle_snapshot === 'object'
    ? websiteRequest.bundle_snapshot
    : null;
  const bundleItems = Array.isArray(bundleSnapshot?.items) ? bundleSnapshot.items : [];
  const includedQuantities = bundleItems.reduce((result: Record<string, number>, item: any) => {
    if (item.service_id) result[item.service_id] = (result[item.service_id] || 0) + (Number(item.quantity) || 0);
    return result;
  }, {});
  const quoteExtras = websiteRequestItems.map((item: any) => {
    const requestedQuantity = Math.max(0, Number(item.quantity) || 0);
    const includedQuantity = bundleSnapshot ? (includedQuantities[item.service_id] || 0) : 0;
    const extraQuantity = Math.max(0, requestedQuantity - includedQuantity);
    const unitPrice = Number(quoteUnitPrices[item.id] ?? item.base_price_snapshot ?? 0);
    return { id: item.id, name: item.service_name, quantity: extraQuantity, unitPrice, total: extraQuantity * unitPrice };
  }).filter((item: any) => item.quantity > 0);
  const bundlePrice = bundleSnapshot ? Number(bundleSnapshot.starting_price || 0) : 0;
  const bundleLine = bundleSnapshot ? [{
    id: 'bundle-base',
    name: bundleSnapshot.title || 'Selected service bundle',
    quantity: 1,
    unitPrice: bundlePrice,
    total: bundlePrice,
  }] : [];
  const quoteLineItems = bundleSnapshot
    ? [...bundleLine, ...quoteExtras]
    : websiteRequestItems.map((item: any) => {
        const quantity = Number(item.quantity) || 1;
        const unitPrice = Number(quoteUnitPrices[item.id] ?? item.base_price_snapshot ?? 0);
        return { id: item.id, name: item.service_name, quantity, unitPrice, total: quantity * unitPrice };
      });
  const quoteTotal = quoteLineItems.reduce((sum: number, item: any) => sum + item.total, 0);
  const quoteServiceSummary = quoteLineItems.map((item: any) => `${item.name} × ${item.quantity}`).join(', ');
  const quoteServiceDate = websiteRequest?.preferred_date
    ? new Date(`${websiteRequest.preferred_date}T00:00:00`)
    : undefined;
  const quoteRole = roles.includes('super_admin') ? 'super_admin' : 'admin';
  const quoteReady = quoteLineItems.length > 0 && quoteTotal > 0 && quoteLineItems.every((item: any) => Number.isFinite(item.unitPrice) && item.unitPrice >= 0) && (!bundleSnapshot || bundlePrice > 0);

  const waNumber = ((lead.whatsapp_number || lead.phone || '') as string).replace(/\D/g, '');
  const waFormatted = waNumber.startsWith('0')
    ? `254${waNumber.slice(1)}`
    : waNumber;

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate('/admin/leads')}
      >
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back to Leads
      </Button>

      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold">{lead.full_name}</h1>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">
                  {lead.lead_code}
                </span>
              </div>

              <div className="mt-1 space-y-1 text-sm text-muted-foreground">
                {lead.phone && <p>{lead.phone}</p>}
                {lead.email && <p>{lead.email}</p>}
                {lead.location && <p>{lead.location}</p>}
                {lead.service_interest && (
                  <p>Interested in: {lead.service_interest}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge className={statusClass(lead.status)}>
                {statusLabel(lead.status)}
              </Badge>
              <Badge variant="outline" className="capitalize">
                {lead.priority}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            {lead.phone && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(`tel:${lead.phone}`)}
              >
                <Phone className="h-3.5 w-3.5 mr-1" />
                Call
              </Button>
            )}

            {waNumber && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  window.open(`https://wa.me/${waFormatted}`, '_blank')
                }
              >
                <MessageCircle className="h-3.5 w-3.5 mr-1" />
                WhatsApp
              </Button>
            )}

            {!lead.converted_client_id && (
              <Button size="sm" onClick={convertToClient} disabled={saving}>
                <UserRound className="h-3.5 w-3.5 mr-1" />
                {saving ? 'Converting...' : 'Convert to Client'}
              </Button>
            )}

            {lead.converted_client_id && (
              <Button
                size="sm"
                onClick={() =>
                  navigate(`/admin/clients/${lead.converted_client_id}`)
                }
              >
                View Client
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            )}
          </div>

          <div className="mt-5">
            <p className="text-sm font-medium mb-2">Lead Status</p>
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map(([value, label]) => (
                <Button
                  key={value}
                  variant={lead.status === value ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => updateStatus(value)}
                  disabled={lead.status === value}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {websiteRequest && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Website Service Request</CardTitle>
              <Badge variant="outline">{websiteRequest.request_reference}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-muted-foreground">Request status</p><p className="font-medium capitalize">{websiteRequest.status.replaceAll('_', ' ')}</p></div>
              <div><p className="text-xs text-muted-foreground">Customer type</p><p className="font-medium capitalize">{websiteRequest.customer_type}</p></div>
              <div><p className="text-xs text-muted-foreground">Preferred date</p><p className="font-medium">{websiteRequest.preferred_date || 'Not specified'}</p></div>
              <div><p className="text-xs text-muted-foreground">Preferred time</p><p className="font-medium">{websiteRequest.preferred_time || 'Not specified'}</p></div>
              <div><p className="text-xs text-muted-foreground">Property type</p><p className="font-medium">{websiteRequest.property_type || 'Not specified'}</p></div>
              <div><p className="text-xs text-muted-foreground">Payment preference</p><p className="font-medium">{websiteRequest.payment_preference || 'To be discussed'}</p></div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Requested services</p>
              <div className="divide-y rounded-lg border">
                {websiteRequestItems.map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span>{item.service_name} × {item.quantity}</span>
                    <span className="text-muted-foreground">Starting price: KES {Number(item.base_price_snapshot || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2">Starting prices are reference information only. Confirm scope and pricing before creating an ERP quotation.</p>
            </div>
            {websiteRequest.property_name && <p className="text-sm"><span className="text-muted-foreground">Property: </span>{websiteRequest.property_name}</p>}
            {websiteRequest.selected_assets?.length > 0 && <div className="text-sm"><p className="text-xs text-muted-foreground mb-1">Selected items</p><p>{websiteRequest.selected_assets.map((item: any) => typeof item === 'string' ? item : item.name || '').filter(Boolean).join(', ')}</p></div>}
            {websiteRequest.instructions && <div className="rounded-lg bg-muted/50 p-3 text-sm"><p className="text-xs text-muted-foreground mb-1">Customer instructions</p>{websiteRequest.instructions}</div>}
            <p className="text-xs text-muted-foreground">This is a service request, not an approved booking or quotation. Verify the customer, convert the lead when appropriate, and prepare the quotation through the existing ERP workflow.</p>
          </CardContent>
        </Card>
      )}

      {websiteRequest && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Prepare ERP Quotation</CardTitle>
            <p className="text-xs text-muted-foreground">
              Review each line and enter the unit price to quote. This creates a quotation linked to this lead; it does not create an operational booking.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {!lead.converted_client_id ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Verify the customer's details and use <strong>Convert to Client</strong> above before preparing the quotation. This keeps the quotation attached to a verified ERP client record.
              </div>
            ) : websiteRequestItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">No service lines are available for this request.</p>
            ) : (
              <>
                <div className="rounded-lg bg-muted/40 p-3 text-sm">
                  <p className="font-medium">{lead.full_name}</p>
                  <p className="text-muted-foreground">{lead.phone}</p>
                  <p className="text-xs text-muted-foreground mt-1">Linked client ID: {lead.converted_client_id}</p>
                </div>
                <div className="space-y-3">
                  {bundleSnapshot && (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
                      <p className="font-semibold">{bundleSnapshot.title}</p>
                      <p className="text-xs text-muted-foreground mt-1">Package starting price: KES {bundlePrice.toLocaleString()}. Included complimentary items are not charged separately.</p>
                      <div className="mt-2 space-y-1">
                        {bundleItems.map((item: any, index: number) => (
                          <p key={item.id || index} className="text-xs text-muted-foreground">
                            {item.label || item.catalogue_name} × {item.quantity} {item.complimentary ? '· Complimentary' : '· Included in package'}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                  {quoteExtras.length > 0 && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Additional services outside the bundle</p>}
                  {bundleSnapshot && quoteExtras.length === 0 && <p className="text-sm text-muted-foreground">No additional services to price separately.</p>}
                  {(bundleSnapshot ? quoteExtras : websiteRequestItems).map((item: any) => (
                    <div key={item.id} className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2 items-center rounded-lg border p-3">
                      <div>
                        <p className="text-sm font-medium">{item.name || item.service_name} × {item.quantity}</p>
                        <p className="text-xs text-muted-foreground">Additional quantity outside the bundle</p>
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">Unit price (KES)</label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={quoteUnitPrices[item.id] ?? String(Number(item.base_price_snapshot || 0))}
                          onChange={(event) => setQuoteUnitPrices((current) => ({ ...current, [item.id]: event.target.value }))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t pt-3">
                  <span className="text-sm font-medium">Quotation total</span>
                  <span className="text-lg font-bold">KES {quoteTotal.toLocaleString()}</span>
                </div>
                <QuotationActions
                  clientName={lead.full_name}
                  clientId={lead.converted_client_id}
                  clientPhone={lead.phone || websiteRequest.customer_phone}
                  serviceName={quoteServiceSummary}
                  serviceDate={quoteServiceDate}
                  price={quoteTotal}
                  userId={user?.id || ''}
                  userName={profile?.full_name || user?.email || 'ERP Staff'}
                  userRole={quoteRole}
                  leadId={lead.id}
                  lineItems={quoteLineItems}
                  disabled={!quoteReady || !user?.id}
                  onCreated={async () => {
                    const { error } = await supabase.from('leads').update({ status: 'proposal' }).eq('id', lead.id);
                    if (error) {
                      toast({ title: 'Quotation saved, but lead status could not be updated', description: error.message, variant: 'destructive' });
                    } else {
                      setLead((current: any) => ({ ...current, status: 'proposal' }));
                      toast({ title: 'Lead moved to Proposal' });
                    }
                  }}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {transaction && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Transaction 360</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  Complete commercial lifecycle for this lead
                </p>
              </div>
              <Badge variant="secondary">
                {transaction.invoice?.payment_status === 'paid'
                  ? transaction.booking?.status === 'completed'
                    ? 'Completed · Paid'
                    : 'Paid'
                  : transaction.invoice
                    ? transaction.invoice.payment_status === 'partial'
                      ? 'Partially Paid'
                      : 'Invoiced'
                    : transaction.quotation
                      ? 'Quoted'
                      : 'Booked'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border p-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Booking</p>
                <p className="font-semibold mt-1">{transaction.booking.booking_code || transaction.booking.id}</p>
                <p className="text-sm text-muted-foreground capitalize mt-1">
                  {String(transaction.booking.status || "").replace(/_/g, " ")}
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Service: {transaction.booking.service_date}
                </p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => navigate(`/admin/bookings/${transaction.booking.id}`)}>
                  View Booking
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quotation</p>
                {transaction.quotation ? (
                  <>
                    <p className="font-semibold mt-1">{transaction.quotation.quotation_number}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      KSh {Number(transaction.quotation.price || 0).toLocaleString()}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground mt-2">No quotation generated yet.</p>
                )}
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Invoice & Payment</p>
                {transaction.invoice ? (
                  <>
                    <p className="font-semibold mt-1">{transaction.invoice.invoice_number}</p>
                    <p className="text-sm text-muted-foreground mt-1">Amount: KSh {transaction.invoiceAmount.toLocaleString()}</p>
                    <p className="text-sm mt-1 capitalize">Status: {String(transaction.invoice.payment_status || "").replace(/_/g, " ")}</p>
                    <p className="text-sm text-muted-foreground mt-1">Paid: KSh {transaction.amountPaid.toLocaleString()}</p>
                    <p className="text-sm font-medium mt-1">Balance: KSh {transaction.balance.toLocaleString()}</p>
                    {transaction.invoice.mpesa_code && <p className="text-xs text-muted-foreground mt-2">M-Pesa: {transaction.invoice.mpesa_code}</p>}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground mt-2">Invoice not generated yet.</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {lead.notes && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Lead Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{lead.notes}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Add CRM Activity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Textarea
            value={activityText}
            onChange={(e) => setActivityText(e.target.value)}
            placeholder="Record a call, WhatsApp conversation, meeting, enquiry or other interaction..."
            rows={3}
          />
          <Button
            size="sm"
            onClick={saveActivity}
            disabled={saving || !activityText.trim()}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Activity
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Activity Timeline ({activities.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No CRM activities yet.
            </p>
          ) : (
            <div className="space-y-3">
              {activities.map((activity) => (
                <div
                  key={activity.id}
                  className="border-l-2 border-primary/20 pl-4"
                >
                  <p className="font-medium text-sm">
                    {activity.subject || activity.activity_type}
                  </p>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {activity.description}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date(activity.activity_date), 'dd MMM yyyy, HH:mm')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Follow-Up Tasks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Textarea
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Call client tomorrow about sofa cleaning quotation"
              rows={2}
            />
            <Button
              size="sm"
              className="shrink-0"
              onClick={addTask}
              disabled={saving || !taskTitle.trim()}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add
            </Button>
          </div>

          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No follow-up tasks yet.
            </p>
          ) : (
            <div className="space-y-2">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/30"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        task.status === 'completed'
                          ? 'line-through text-muted-foreground'
                          : ''
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {task.priority} · {task.status.replace('_', ' ')}
                    </p>
                  </div>

                  {task.status !== 'completed' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => completeTask(task.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      Complete
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Calendar className="h-4 w-4" />
            Lead created{' '}
            {format(new Date(lead.created_at), 'dd MMM yyyy, HH:mm')}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
