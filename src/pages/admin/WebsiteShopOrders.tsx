import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { ClipboardList, RefreshCw, Truck } from "lucide-react";

type ShopOrder = {
  id: string; order_number: string; customer_name: string; customer_phone: string;
  customer_email: string | null; delivery_address: string; subtotal: number;
  delivery_fee: number; total_amount: number; order_status: string; payment_status: string;
  created_at: string; delivery_zone_id: string | null;
};
type ShopOrderItem = { id: string; order_id: string; product_name: string; product_sku: string | null; unit_price: number; quantity: number; line_total: number };
const statuses = [
  { value: "pending", label: "Pending" }, { value: "confirmed", label: "Confirm" },
  { value: "processing", label: "Processing" }, { value: "ready_for_delivery", label: "Ready for delivery" },
  { value: "out_for_delivery", label: "Out for delivery" }, { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancel order" },
];
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());

export default function WebsiteShopOrders() {
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [items, setItems] = useState<ShopOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("shop_orders" as any).select("*").order("created_at", { ascending: false }).limit(100);
    if (error) { toast({ title: "Could not load shop orders", description: error.message, variant: "destructive" }); setLoading(false); return; }
    const rows = (data ?? []) as ShopOrder[];
    setOrders(rows);
    if (rows.length) {
      const { data: lineItems, error: itemError } = await supabase.from("shop_order_items" as any).select("*").in("order_id", rows.map(o => o.id));
      if (itemError) toast({ title: "Order items could not be loaded", description: itemError.message, variant: "destructive" });
      setItems((lineItems ?? []) as ShopOrderItem[]);
    } else setItems([]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  const updateStatus = async (order: ShopOrder, status: string) => {
    setUpdating(order.id);
    const { error } = await supabase.from("shop_orders" as any).update({ order_status: status, updated_at: new Date().toISOString() } as any).eq("id", order.id);
    setUpdating(null);
    if (error) { toast({ title: "Order status could not be updated", description: error.message, variant: "destructive" }); return; }
    toast({ title: `Order ${order.order_number} updated`, description: `Status: ${label(status)}` });
    await load();
  };
  const grouped = (orderId: string) => items.filter(item => item.order_id === orderId);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><ClipboardList className="h-6 w-6" /> Shop Orders</h1><p className="text-sm text-muted-foreground">Review website orders, payment status and fulfilment progress.</p></div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button></div>
    {loading ? <p className="py-10 text-center text-muted-foreground">Loading shop orders…</p> : orders.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No website shop orders have been placed yet.</CardContent></Card> :
      <div className="space-y-3">{orders.map(order => <Card key={order.id}><CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">{order.order_number}</CardTitle><div className="flex gap-2"><Badge variant={order.order_status === "completed" ? "default" : "secondary"}>{label(order.order_status)}</Badge><Badge variant={order.payment_status === "paid" ? "default" : "outline"}>Payment: {label(order.payment_status)}</Badge></div></div></CardHeader>
        <CardContent className="space-y-3"><div className="grid gap-1 text-sm sm:grid-cols-2"><p><strong>Customer:</strong> {order.customer_name} · {order.customer_phone}</p><p><strong>Placed:</strong> {new Date(order.created_at).toLocaleString()}</p><p className="sm:col-span-2"><strong>Delivery:</strong> {order.delivery_address}</p></div>
          <div className="rounded-md bg-muted/50 p-3 text-sm space-y-1">{grouped(order.id).map(item => <div key={item.id} className="flex justify-between gap-3"><span>{item.product_name} × {item.quantity}</span><span>KES {Number(item.line_total).toLocaleString()}</span></div>)}</div>
          <div className="flex flex-wrap justify-between gap-3 border-t pt-3 text-sm"><div className="space-y-1"><p>Products: KES {Number(order.subtotal).toLocaleString()}</p><p>Delivery: {Number(order.delivery_fee) === 0 ? "FREE" : `KES ${Number(order.delivery_fee).toLocaleString()}`}</p><p className="font-bold text-primary">Total: KES {Number(order.total_amount).toLocaleString()}</p></div><div className="flex items-center gap-2 text-muted-foreground"><Truck className="h-4 w-4" /> Fulfilment</div></div>
          <div className="flex flex-wrap gap-2">{statuses.filter(s => s.value !== order.order_status).map(s => <Button key={s.value} size="sm" variant="outline" disabled={updating === order.id} onClick={() => void updateStatus(order, s.value)}>{s.label}</Button>)}</div>
        </CardContent></Card>)}</div>}
  </div>;
}
