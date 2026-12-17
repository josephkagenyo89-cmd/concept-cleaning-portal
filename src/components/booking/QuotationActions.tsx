import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, Share2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { downloadQuotationPdf, shareQuotationWhatsApp } from '@/lib/quotationPdf';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { listAdminUserIds, pushNotificationToUsers, triggerBrowserNotification } from '@/lib/customerNotifications';
import { appendDetergentRewardLines } from '@/lib/detergentRewards';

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
    const dateStr = serviceDate ? format(serviceDate, 'PPP') : format(new Date(), 'PPP');
    const baseItems: LineItemInput[] = lineItems && lineItems.length > 0
      ? lineItems
      : [{ name: serviceName, quantity: 1, unitPrice: price, total: price }];
    // The quoted price is the final service charge; gifts are separate zero-value lines.
    const resolvedItems: LineItemInput[] = appendDetergentRewardLines(baseItems, price);
    const { data: savedQuotation, error: saveError } = await supabase.rpc('create_central_quotation' as any, {
      p_client_name: clientName,
      p_client_phone: clientPhone,
      p_service_name: resolvedItems.map(i => i.name).join(', '),
      p_service_date: serviceDate ? format(serviceDate, 'yyyy-MM-dd') : null,
      p_price: price,
      p_line_items: resolvedItems as any,
      p_client_id: clientId || null,
      p_lead_id: leadId || null,
      p_created_by_name: userName,
      p_created_by_role: userRole,
      p_salesperson_id: salespersonId || userId,
      p_salesperson_name: salespersonName || userName,
      p_salesperson_role: salespersonRole || userRole,
      p_customer_response_status: shareWithCustomer && Boolean(clientId) ? 'awaiting_response' : 'draft',
      p_customer_sent_at: shareWithCustomer && Boolean(clientId) ? new Date().toISOString() : null,
    } as any);
    if (saveError) {
      toast({ title: 'Failed to save quotation', description: saveError.message, variant: 'destructive' });
      return null;
    }
    const quotationNumber = (savedQuotation as any)?.quotation_number;
    if (!quotationNumber) {
      toast({ title: 'Failed to save quotation', description: 'The central quotation service returned no quotation number.', variant: 'destructive' });
      return null;
    }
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
