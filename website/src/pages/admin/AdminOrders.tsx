import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Truck, RefreshCw } from "lucide-react";

type ShopOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  delivery_address: string;
  delivery_instructions: string | null;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  order_status: string;
  payment_status: string;
  payment_method: string | null;
  created_at: string;
  items: ShopOrderItem[];
};
type ShopOrderItem = {
  id: string;
  product_name: string;
  product_sku: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
};

const STATUSES = [
  ["pending", "Pending"],
  ["confirmed", "Confirmed"],
  ["processing", "Processing"],
  ["ready_for_delivery", "Ready for delivery"],
  ["out_for_delivery", "Out for delivery"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
] as const;
const labelFor = (value: string) =>
  STATUSES.find(([status]) => status === value)?.[1] ?? value.replace(/_/g, " ");

const AdminOrders = () => {
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("shop_orders").select("*").order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Could not load shop orders", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const orderRows = data ?? [];
    const ids = orderRows.map((order) => order.id);
    const { data: itemRows, error: itemError } = ids.length
      ? await supabase.from("shop_order_items").select("*").in("order_id", ids)
      : { data: [], error: null };
    if (itemError) toast({ title: "Could not load order items", description: itemError.message, variant: "destructive" });
    const grouped = new Map<string, ShopOrderItem[]>();
    for (const item of itemRows ?? []) {
      grouped.set(item.order_id, [...(grouped.get(item.order_id) ?? []), item as ShopOrderItem]);
    }
    setOrders(orderRows.map((order) => ({ ...order, items: grouped.get(order.id) ?? [] })) as ShopOrder[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const updateStatus = async (order: ShopOrder, status: string) => {
    setUpdating(order.id);
    const { error } = await supabase.from("shop_orders").update({
      order_status: status,
      updated_at: new Date().toISOString(),
    }).eq("id", order.id);
    setUpdating(null);
    if (error) {
      toast({ title: "Order status update failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `Order ${order.order_number} updated to ${labelFor(status)}` });
    await load();

    const message = `Hello ${order.customer_name}, your Concept Cleaning shop order ${order.order_number} is now ${labelFor(status).toLowerCase()}. We will keep you updated.`;
    const phone = order.customer_phone.replace(/\D/g, "");
    const normalizedPhone = phone.startsWith("0") ? `254${phone.slice(1)}` : phone;
    if (normalizedPhone) window.open(`https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><Truck className="w-5 h-5" /> Shop Orders & Delivery</h2>
          <p className="text-xs text-muted-foreground">Orders placed through the public website shop.</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading orders…</p>}
      {!loading && orders.length === 0 && <p className="text-muted-foreground text-center py-8">No shop orders yet.</p>}
      <div className="space-y-3">
        {orders.map((order) => (
          <Card key={order.id}>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold">{order.order_number}</CardTitle>
                <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold">{labelFor(order.order_status)}</span>
              </div>
              <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString()}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm space-y-1">
                <p><strong>Customer:</strong> {order.customer_name} · {order.customer_phone}</p>
                {order.customer_email && <p><strong>Email:</strong> {order.customer_email}</p>}
                <p><strong>Delivery:</strong> {order.delivery_address}</p>
                {order.delivery_instructions && <p><strong>Instructions:</strong> {order.delivery_instructions}</p>}
              </div>
              <div className="rounded-md bg-muted/40 p-3 text-sm space-y-1">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3">
                    <span>{item.product_name} × {item.quantity}</span>
                    <span className="whitespace-nowrap">KES {Number(item.line_total).toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <p>Subtotal: <strong>KES {Number(order.subtotal).toLocaleString()}</strong></p>
                <p>Delivery: <strong>KES {Number(order.delivery_fee).toLocaleString()}</strong></p>
                <p>Payment: <strong>{labelFor(order.payment_status)}</strong></p>
                <p className="text-primary">Total: <strong>KES {Number(order.total_amount).toLocaleString()}</strong></p>
              </div>
              <div className="flex flex-wrap gap-2">
                {STATUSES.filter(([status]) => status !== order.order_status).map(([status, label]) => (
                  <Button key={status} size="sm" variant="outline" disabled={updating === order.id}
                    onClick={() => void updateStatus(order, status)}>{label}</Button>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default AdminOrders;
