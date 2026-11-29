export interface DeliveryZone {
  id: string;
  zone_name: string;
  areas: string[];
  fee: number;
  minimum_order_amount: number;
}
export const getDeliveryFee = (productTotal: number, location: string, zones: DeliveryZone[]) => {
  const needle = location.toLowerCase().trim();
  const match = zones.filter(z => z.areas.some(a => a.trim() && needle.includes(a.toLowerCase().trim())))
    .sort((a,b) => Math.max(...b.areas.map(x=>x.trim().length)) - Math.max(...a.areas.map(x=>x.trim().length)))[0];
  if (!match) return { fee: 0, zone: null as string | null, freeDelivery: false, minimumOrder: 0, eligible: false };
  return { fee: match.fee, zone: match.zone_name, freeDelivery: false, minimumOrder: match.minimum_order_amount, eligible: productTotal >= match.minimum_order_amount };
};
export const deliveryStatusMessages: Record<string, string> = {
  Pending: "Hello, your order has been received and is being processed.",
  Confirmed: "Your order has been confirmed and will be prepared for delivery.",
  "Out for Delivery": "Your order is on the way 🚚",
  Delivered: "Your order has been delivered successfully. Thank you for choosing us!",
};
