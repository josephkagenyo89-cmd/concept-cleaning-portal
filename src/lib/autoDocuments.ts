import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

interface AutoQuotationParams {
  clientName: string;
  clientPhone: string;
  clientLocation?: string;
  lineItems: { name: string; description?: string; serviceCode?: string | null; quantity?: number; unitPrice?: number; total: number }[];
  totalAmount: number;
  subtotal?: number;
  discountAmount?: number;
  discountReason?: string;
  serviceDate?: Date;
  createdById: string;
  createdBy: string;
  createdByRole: string;
  bookingId?: string;
  clientId?: string;
  salespersonName?: string;
}

/**
 * Auto-creates a quotation record in the `quotations` table AND in the `documents`
 * registry as soon as a booking is created. The user can later download/share the
 * PDF from the Documents page or via the QuotationActions buttons on the booking form.
 */
export async function autoCreateQuotationForBooking(params: AutoQuotationParams) {
  const { data, error } = await supabase.rpc('create_central_quotation' as any, {
    p_client_name: params.clientName,
    p_client_phone: params.clientPhone,
    p_client_location: params.clientLocation || null,
    p_service_name: params.lineItems.map(i => i.name).join(', '),
    p_service_date: params.serviceDate ? format(params.serviceDate, 'yyyy-MM-dd') : null,
    p_price: params.totalAmount,
    p_subtotal: params.subtotal ?? params.totalAmount,
    p_discount_amount: params.discountAmount ?? 0,
    p_discount_reason: params.discountReason ?? null,
    p_line_items: params.lineItems as any,
    p_booking_id: params.bookingId || null,
    p_client_id: params.clientId || null,
    p_created_by_name: params.salespersonName || params.createdBy,
    p_created_by_role: params.createdByRole,
    p_salesperson_id: params.createdById,
    p_salesperson_name: params.salespersonName || params.createdBy,
    p_salesperson_role: params.createdByRole,
  } as any);
  if (error) throw error;
  const quotationNumber = (data as any)?.quotation_number;
  if (!quotationNumber) throw new Error('The central quotation service did not return a quotation number.');
  return quotationNumber as string;
}
