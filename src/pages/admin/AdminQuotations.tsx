import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Search, FileText, Trash2 } from 'lucide-react';
import { downloadQuotationPdf } from '@/lib/quotationPdf';
import { useAuth } from '@/contexts/AuthContext';

export default function AdminQuotations() {
  const { isSuperAdmin } = useAuth();
  const [quotations, setQuotations] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedQuotation, setSelectedQuotation] = useState<any | null>(null);

  const load = async () => {
    const { data } = await supabase.from('quotations' as any).select('*').order('created_at', { ascending: false });
    setQuotations((data as any[]) || []);
  };

  useEffect(() => { load(); }, []);

  const filtered = quotations.filter(q => {
    if (!search) return true;
    const s = search.toLowerCase();
    return q.client_name?.toLowerCase().includes(s) || q.quotation_number?.toLowerCase().includes(s) || q.service_name?.toLowerCase().includes(s);
  });

  const handleDownload = (q: any) => {
    downloadQuotationPdf({
      quotationNumber: q.quotation_number,
      quotationDate: format(new Date(q.created_at), 'PPP'),
      clientName: q.client_name,
      clientPhone: q.client_phone,
      clientLocation: q.client_location || undefined,
      serviceName: q.service_name,
      serviceDate: q.service_date ? format(new Date(q.service_date), 'PPP') : 'N/A',
      price: Number(q.price),
      subtotal: q.subtotal != null ? Number(q.subtotal) : undefined,
      discountAmount: Number(q.discount_amount) || 0,
      discountReason: q.discount_reason || undefined,
      discountType: q.discount_type || undefined,
      discountValue: q.discount_value != null ? Number(q.discount_value) : undefined,
      discountStatus: q.discount_approval_status || 'not_required',
      lineItems: Array.isArray(q.line_items) ? q.line_items.map((i: any) => ({
        name: i.name || i.service_name || q.service_name,
        quantity: Number(i.quantity) || 1,
        unitPrice: Number(i.unitPrice ?? i.unit_price ?? i.price) || 0,
        discount: Number(i.discount_amount ?? i.discount) || 0,
        total: Number(i.total) || 0,
      })) : undefined,
    });
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('quotations' as any).delete().eq('id', id);
    if (error) {
      toast({ title: 'Failed to delete', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Quotation deleted' });
      load();
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Quotations</h1>

      <div className="relative mb-4">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by client, number, service..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8" />
      </div>

      {filtered.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-muted-foreground">No quotations found</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {filtered.map(q => (
            <Card key={q.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div className="space-y-0.5">
                    <p className="font-semibold">{q.client_name}</p>
                    <p className="text-xs text-muted-foreground">{q.client_phone}</p>
                    {q.client_location && <p className="text-xs text-muted-foreground">{q.client_location}</p>}
                    <p className="text-xs text-muted-foreground">{q.service_name}</p>
                    <p className="text-xs text-muted-foreground">{format(new Date(q.created_at), 'PPP')}</p>
                  </div>
                  <div className="text-right space-y-1">
                    <Badge variant="outline" className="text-xs">{q.quotation_number}</Badge>
                    <p className="font-bold">Ksh {Number(q.price).toLocaleString()}</p>
                    <Badge variant="secondary" className="text-xs">{q.created_by_role}</Badge>
                    <Badge
                      variant="outline"
                      className={`text-xs capitalize ${
                        q.customer_response_status === 'accepted'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : q.customer_response_status === 'declined'
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : q.customer_response_status === 'awaiting_response'
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-border text-muted-foreground'
                      }`}
                    >
                      {(q.customer_response_status || 'draft').replaceAll('_', ' ')}
                    </Badge>
                    {q.customer_responded_at && (
                      <p className="text-[11px] text-muted-foreground">
                        Customer responded {format(new Date(q.customer_responded_at), 'PPp')}
                      </p>
                    )}
                    {q.customer_response_note && (
                      <p className="max-w-xs text-xs text-muted-foreground">
                        “{q.customer_response_note}”
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 mt-2">
                  <Button size="sm" variant="outline" onClick={() => setSelectedQuotation(q)}>
                    <FileText className="h-3 w-3 mr-1" />View document
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDownload(q)}>
                    <FileText className="h-3 w-3 mr-1" />Download PDF
                  </Button>
                  {isSuperAdmin && (
                    <Button size="sm" variant="destructive" onClick={() => handleDelete(q.id)}>
                      <Trash2 className="h-3 w-3 mr-1" />Delete
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!selectedQuotation} onOpenChange={(open) => !open && setSelectedQuotation(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Quotation document · {selectedQuotation?.quotation_number || 'Details'}</DialogTitle></DialogHeader>
          {selectedQuotation && <div className="space-y-4 text-sm">
            <section className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <p><strong>Client:</strong> {selectedQuotation.client_name || '—'}</p><p><strong>Phone:</strong> {selectedQuotation.client_phone || '—'}</p>
              <p><strong>Location:</strong> {selectedQuotation.client_location || '—'}</p><p><strong>Service:</strong> {selectedQuotation.service_name || '—'}</p>
              <p><strong>Quotation date:</strong> {selectedQuotation.created_at ? format(new Date(selectedQuotation.created_at), 'PPp') : '—'}</p>
              <p><strong>Service date:</strong> {selectedQuotation.service_date ? format(new Date(selectedQuotation.service_date), 'PPP') : '—'}</p>
              <p><strong>Prepared by:</strong> {selectedQuotation.created_by_role || '—'}</p><p><strong>Customer response:</strong> {(selectedQuotation.customer_response_status || 'awaiting response').replaceAll('_',' ')}</p>
            </section>
            <section className="rounded-lg border p-3"><h3 className="mb-2 font-semibold">Quoted services</h3>
              {Array.isArray(selectedQuotation.line_items) && selectedQuotation.line_items.length ? selectedQuotation.line_items.map((line:any,index:number)=><div key={index} className="flex justify-between gap-3 border-b py-2 last:border-0"><span>{line.name || line.service_name || selectedQuotation.service_name} × {Number(line.quantity)||1}</span><span>KES {Number(line.total ?? line.price ?? 0).toLocaleString()}</span></div>) : <p>{selectedQuotation.service_name || 'Service details not recorded'}</p>}
            </section>
            <section className="grid gap-2 rounded-lg bg-muted/50 p-3 sm:grid-cols-2"><p><strong>Subtotal:</strong> KES {Number(selectedQuotation.subtotal ?? selectedQuotation.price ?? 0).toLocaleString()}</p><p><strong>Discount:</strong> KES {Number(selectedQuotation.discount_amount || 0).toLocaleString()}</p><p className="text-base font-bold"><strong>Total:</strong> KES {Number(selectedQuotation.price || 0).toLocaleString()}</p><p><strong>Discount approval:</strong> {(selectedQuotation.discount_approval_status || 'Not required').replaceAll('_',' ')}</p></section>
            {selectedQuotation.customer_response_note && <p><strong>Customer response note:</strong> {selectedQuotation.customer_response_note}</p>}
            <Button onClick={() => handleDownload(selectedQuotation)}><FileText className="mr-2 h-4 w-4"/>Download quotation PDF</Button>
          </div>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
