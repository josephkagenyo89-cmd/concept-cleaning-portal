import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Gift, RefreshCw, Save } from "lucide-react";

type Offer = { id: string; title: string; price_value: number; display_order: number };
type PackageItem = {
  id: string; offer_id: string; item_label: string; size_label: string | null;
  quantity: number; individual_price: number; reference_unit_value: number;
  complimentary: boolean; display_order: number;
};
const money = (value: number) => Math.round(value).toLocaleString("en-KE");

export default function AdminPackageSavings() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [items, setItems] = useState<PackageItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [offerResult, itemResult] = await Promise.all([
      (supabase as any).from("booking_engine_value_offers")
        .select("id,title,price_value,display_order")
        .eq("offer_type", "package").eq("active", true).order("display_order"),
      (supabase as any).from("booking_engine_package_items")
        .select("id,offer_id,item_label,size_label,quantity,individual_price,reference_unit_value,complimentary,display_order")
        .eq("active", true).order("display_order"),
    ]);
    if (offerResult.error || itemResult.error) {
      toast({ title: "Package values could not be loaded", description: offerResult.error?.message || itemResult.error?.message, variant: "destructive" });
      setOffers([]); setItems([]); setLoading(false); return;
    }
    const nextOffers = (offerResult.data ?? []) as Offer[];
    const nextItems = (itemResult.data ?? []) as PackageItem[];
    setOffers(nextOffers);
    setItems(nextItems);
    setDrafts(Object.fromEntries(nextItems.map(item => [item.id, String(Number(item.reference_unit_value ?? 0))])));
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const grouped = useMemo(() => offers.map(offer => ({
    ...offer,
    items: items.filter(item => item.offer_id === offer.id),
  })), [offers, items]);

  const savePackage = async (offer: Offer, packageItems: PackageItem[]) => {
    setSaving(offer.id);
    const updates = packageItems.map(async item => {
      const value = Number(drafts[item.id] ?? item.reference_unit_value ?? 0);
      if (!Number.isFinite(value) || value < 0) throw new Error("Every normal value must be zero or greater.");
      const { error } = await (supabase as any).from("booking_engine_package_items")
        .update({ reference_unit_value: value, updated_at: new Date().toISOString() }).eq("id", item.id);
      if (error) throw error;
      return value;
    });
    try {
      await Promise.all(updates);
      toast({ title: "Package values saved", description: offer.title + " savings will now use these normal service values." });
      await load();
    } catch (error: any) {
      toast({ title: "Could not save package values", description: error?.message || "Please try again.", variant: "destructive" });
    } finally { setSaving(null); }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Gift className="h-6 w-6" /> Package Values & Savings</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Set the normal standalone value of every package item. Complimentary items remain KES 0 on the package; their normal value contributes to the customer's visible savings.</p>
      </div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
    </div>
    <div className="rounded-xl border bg-muted/30 p-4 text-sm">
      <strong>Pricing rule:</strong> Normal value = sum of all included items at their normal standalone rates. Customer savings = normal value minus package price. A complimentary item is never charged even when its normal value is entered here.
    </div>
    {loading ? <p className="py-12 text-center text-muted-foreground">Loading active packages…</p> : grouped.map(offer => {
      const normalValue = offer.items.reduce((sum, item) => sum + Math.max(0, Number(drafts[item.id] ?? item.reference_unit_value ?? 0)) * Number(item.quantity ?? 1), 0);
      const savings = Math.max(0, normalValue - Number(offer.price_value ?? 0));
      const needsValue = offer.items.filter(item => Number(drafts[item.id] ?? item.reference_unit_value ?? 0) <= 0);
      return <Card key={offer.id}>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><CardTitle className="text-lg">{offer.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{offer.items.length} included items · Package price KES {money(Number(offer.price_value))}</p></div>
            <div className="text-right"><p className="text-xs text-muted-foreground">Current calculated saving</p><p className="text-xl font-extrabold text-emerald-700">KES {money(savings)}</p></div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {offer.items.length === 0 && <p className="text-sm text-amber-700">No active package breakdown. Add the package items before publishing this offer.</p>}
          {offer.items.map(item => <div key={item.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_170px] sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2"><p className="font-medium text-sm">{item.item_label}</p>{item.complimentary && <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Complimentary · charged KES 0</Badge>}</div>
              <p className="mt-1 text-xs text-muted-foreground">{item.size_label || "Scope to be confirmed"} · Quantity {item.quantity}</p>
              {item.complimentary && <p className="mt-1 text-xs text-emerald-700">This is the normal value only. The customer still pays KES 0 for this line.</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Normal unit value (KES)</label>
              <Input type="number" min="0" step="50" value={drafts[item.id] ?? "0"} onChange={event => setDrafts(current => ({ ...current, [item.id]: event.target.value }))} />
            </div>
          </div>)}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <p className="text-xs text-muted-foreground">{needsValue.length ? needsValue.length + " item(s) still need a normal value." : "All included items have normal values."}</p>
            <Button onClick={() => void savePackage(offer, offer.items)} disabled={saving === offer.id || offer.items.length === 0}><Save className="mr-2 h-4 w-4" />{saving === offer.id ? "Saving…" : "Save package values"}</Button>
          </div>
        </CardContent>
      </Card>;
    })}
  </div>;
}
