import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, Share2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { downloadQuotationPdf, shareQuotationWhatsApp } from '@/lib/quotationPdf';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { saveDocumentRecord } from '@/lib/documentSaver';
import { listAdminUserIds, pushNotificationToUsers, triggerBrowserNotification } from '@/lib/customerNotifications';

interface LineItemInput {
  name: string;
  quantity?: number;
  unitPrice?: number;
  total: number;
}

interface QuotationActionsProps {
  clientName: string;
  clientId?: string;
  clientPhone: string;
  serviceName: string;
  serviceDate: Date | undefined;
  price: number;
  userId: string;
  userName: string;
  userRole: string;
  disabled?: boolean;
  lineItems?: LineItemInput[];
  salespersonName?: string;
  salespersonId?: string;
  salespersonRole?: string;
  leadId?: string;
  onCreated?: (quotationNumber: string) => void | Promise<void>;
}

export default function QuotationActions({
  clientName, clientPhone, serviceName, serviceDate, price, userId, userName, userRole, clientId, disabled,
  lineItems, salespersonName, salespersonId, salespersonRole, leadId, onCreated,
}: QuotationActionsProps) {
  const [generating, setGenerating] = useState(false);

  const getQuotationData = async (shareWithCustomer = false) => {
    const { data: numData, error: numError } = await supabase.rpc('next_quotation_number');
    if (numError || !numData) {
      toast({ title: 'Failed to generate quotation number', variant: 'destructive' });
      return null;
    }
    const quotationNumber = numData as string;
    const dateStr = serviceDate ? format(serviceDate, 'PPP') : format(new Date(), 'PPP');

    const resolvedItems: LineItemInput[] = lineItems && lineItems.length > 0
      ? lineItems
      : [{ name: serviceName, quantity: 1, unitPrice: price, total: price }];

    // Save to quotations table
    const { data: savedQuotation, error: saveError } = await supabase.from('quotations').insert({
      quotation_number: quotationNumber,
      client_id: clientId || null,
      lead_id: leadId || null,
      client_name: clientName,
      client_phone: clientPhone,
      service_name: resolvedItems.map(i => i.name).join(', '),
      service_date: serviceDate ? format(serviceDate, 'yyyy-MM-dd') : null,
      price,
      created_by: userId,
      created_by_name: userName,
      created_by_role: userRole,
      line_items: resolvedItems as any,
      salesperson_id: salespersonId || userId,
      salesperson_name: salespersonName || userName,
      salesperson_role: salespersonRole || userRole,
      customer_response_status: shareWithCustomer && Boolean(clientId) ? 'awaiting_response' : 'draft',
      customer_sent_at: shareWithCustomer && Boolean(clientId) ? new Date().toISOString() : null,
    } as any).select('id').single();

    if (saveError) {
      toast({ title: 'Failed to save quotation', description: saveError.message, variant: 'destructive' });
      return null;
    }

    // Auto-save to documents module
    await saveDocumentRecord({
      documentType: 'quotation',
      documentNumber: quotationNumber,
      dateCreated: format(new Date(), 'PPP'),
      createdBy: salespersonName || userName,
      createdByRole: userRole,
      clientName,
      clientPhone,
      lineItems: resolvedItems.map(i => ({
        name: i.name,
        quantity: i.quantity || 1,
        unitPrice: i.unitPrice || i.total,
        total: i.total,
      })),
      totalAmount: price,
      serviceDate: dateStr,
      createdById: userId,
      quotationId: (savedQuotation as any)?.id || undefined,
      status: 'draft',
    });

    await onCreated?.(quotationNumber);

    return {
      quotationNumber,
      quotationDate: format(new Date(), 'PPP'),
      clientName,
      clientPhone,
      serviceName: resolvedItems.map(i => i.name).join(', '),
      serviceDate: dateStr,
      price,
      lineItems: resolvedItems,
      salespersonName: salespersonName || userName,
    };
  };

  const handleDownload = async () => {
    setGenerating(true);
    const data = await getQuotationData();
    if (data) {
      downloadQuotationPdf(data);
      toast({ title: 'Quotation generated & saved', description: data.quotationNumber });

      // Notify admins about the new quotation
      try {
        const adminIds = await listAdminUserIds();
        if (adminIds.length) {
          const body = `Quotation ${data.quotationNumber} created for ${data.clientName} — ${data.serviceName}.`;
          triggerBrowserNotification('New quotation created', body);
          await pushNotificationToUsers({
            user_ids: adminIds,
            type: 'quotation',
            title: 'New quotation created',
            body,
            client_id: clientId || undefined,
            link: '/admin/quotations',
          });
          window.dispatchEvent(new Event('ccs-notifications-changed'));
        }
      } catch (e) {
        console.warn('Could not notify admins of quotation:', e);
      }
    }
    setGenerating(false);
  };

  const handleShare = async () => {
    setGenerating(true);
    const data = await getQuotationData(true);
    if (data) {
      shareQuotationWhatsApp(data);
      toast({ title: 'Quotation generated & WhatsApp opened', description: data.quotationNumber });
    }
    setGenerating(false);
  };

  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" size="sm" onClick={handleDownload} disabled={disabled || generating}>
        <FileText className="h-4 w-4 mr-1" />
        {generating ? 'Generating...' : 'Download Quotation'}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={handleShare} disabled={disabled || generating} className="text-[hsl(142,70%,45%)]">
        <Share2 className="h-4 w-4 mr-1" />
        Share to Client
      </Button>
    </div>
  );
}
