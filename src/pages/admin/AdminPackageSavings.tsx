import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Gift, RefreshCw, Save, Plus, Trash2, PackagePlus } from "lucide-react";

type DbError = { message: string };
type DbResult = { data: unknown; error: DbError | null };
type DynamicQuery = PromiseLike<DbResult> & {
  select(columns: string): DynamicQuery;
  eq(column: string, value: unknown): DynamicQuery;
  order(column: string, options?: { ascending?: boolean }): DynamicQuery;
  limit(count: number): DynamicQuery;
  maybeSingle(): Promise<DbResult>;
  single(): Promise<DbResult>;
  insert(values: unknown): DynamicQuery;
  update(values: unknown): DynamicQuery;
  delete(): DynamicQuery;
};
const bookingEngineDb = supabase as unknown as { from: (table: string) => DynamicQuery };
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message :
  typeof error === "object" && error !== null && "message" in error ? String(error.message) :
  "Please check the details and try again.";

type Offer = { id: string; offer_key: string; title: string; price_value: number; display_order: number; active: boolean };
type PackageItem = {
  id: string; offer_id: string; item_label: string; size_label: string | null;
  quantity: number; individual_price: number; reference_unit_value: number;
  complimentary: boolean; display_order: number;
};
type CatalogService = { id: string; name: string; category: string; base_price: number; is_active: boolean };
type NewPackageItem = {
  service_id: string; item_label: string; size_label: string; quantity: string;
  individual_price: string; reference_unit_value: string; complimentary: boolean;
};
const money = (value: number) => Math.round(value).toLocaleString("en-KE");
const blankItem = (): NewPackageItem => ({
  service_id: "", item_label: "", size_label: "", quantity: "1",
  individual_price: "", reference_unit_value: "", complimentary: false,
});
const slugKey = (value: string) => value.toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);

export default function AdminPackageSavings() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [items, setItems] = useState<PackageItem[]>([]);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [creatingPackage, setCreatingPackage] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriceMode, setNewPriceMode] = useState<"starting_from" | "fixed">("starting_from");
  const [newItems, setNewItems] = useState<NewPackageItem[]>([blankItem()]);

  const load = async () => {
    setLoading(true);
    const [offerResult, itemResult, serviceResult] = await Promise.all([
      bookingEngineDb.from("booking_engine_value_offers")
        .select("id,offer_key,title,price_value,display_order,active")
        .eq("offer_type", "package").eq("active", true).order("display_order"),
      bookingEngineDb.from("booking_engine_package_items")
        .select("id,offer_id,item_label,size_label,quantity,individual_price,reference_unit_value,complimentary,display_order")
        .eq("active", true).order("display_order"),
      supabase.from("services").select("id,name,category,base_price,is_active")
        .eq("is_active", true).order("category").order("name"),
    ]);
    if (offerResult.error || itemResult.error) {
      toast({ title: "Package values could not be loaded", description: offerResult.error?.message || itemResult.error?.message, variant: "destructive" });
      setOffers([]); setItems([]); setLoading(false); return;
    }
    if (serviceResult.error) {
      toast({ title: "Package builder could not load services", description: serviceResult.error.message, variant: "destructive" });
      setServices([]);
    } else {
      setServices((serviceResult.data ?? []) as CatalogService[]);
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

  const newPackageTotals = useMemo(() => {
    const normalValue = newItems.reduce((sum, item) =>
      sum + Math.max(0, Number(item.reference_unit_value) || 0) * Math.max(0, Number(item.quantity) || 0), 0);
    const packagePrice = newItems.reduce((sum, item) =>
      sum + (item.complimentary ? 0 : Math.max(0, Number(item.individual_price) || 0) * Math.max(0, Number(item.quantity) || 0)), 0);
    return { normalValue, packagePrice, savings: normalValue - packagePrice };
  }, [newItems]);

  const updateNewItem = (index: number, patch: Partial<NewPackageItem>) => {
    setNewItems(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  };

  const selectService = (index: number, serviceId: string) => {
    const service = services.find(row => row.id === serviceId);
    if (!service) {
      updateNewItem(index, { service_id: "", item_label: "", individual_price: "", reference_unit_value: "" });
      return;
    }
    const basePrice = Math.max(0, Number(service.base_price ?? 0));
    updateNewItem(index, {
      service_id: service.id,
      item_label: service.name,
      individual_price: String(basePrice),
      reference_unit_value: String(basePrice),
    });
  };

  const savePackage = async () => {
    const title = newTitle.trim();
    const validItems = newItems.filter(item => item.service_id);
    if (!title) {
      toast({ title: "Package name is required", variant: "destructive" });
      return;
    }
    if (validItems.length === 0 || validItems.length !== newItems.length) {
      toast({ title: "Add a service to every package line", variant: "destructive" });
      return;
    }
    for (const item of validItems) {
      const quantity = Number(item.quantity);
      const normalValue = Number(item.reference_unit_value);
      const charge = item.complimentary ? 0 : Number(item.individual_price);
      if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(normalValue) || normalValue <= 0) {
        toast({ title: "Check package quantities and normal values", description: "Every line needs a quantity above zero and a normal standalone value above zero.", variant: "destructive" });
        return;
      }
      if (!item.complimentary && (!Number.isFinite(charge) || charge <= 0)) {
        toast({ title: "Enter a valid package charge", description: "Paid services need a charge above zero. Complimentary services are always charged KES 0.", variant: "destructive" });
        return;
      }
    }
    if (newPackageTotals.packagePrice <= 0) {
      toast({ title: "Package price must be above zero", description: "Add at least one paid service to the package.", variant: "destructive" });
      return;
    }
    if (newPackageTotals.savings <= 0) {
      toast({ title: "Package has no customer savings", description: "The combined normal standalone value must be greater than the package charge before the package can be published.", variant: "destructive" });
      return;
    }

    const offerKey = slugKey(title);
    if (offerKey.length < 2) {
      toast({ title: "Choose a longer package name", variant: "destructive" });
      return;
    }

    setCreatingPackage(true);
    let createdOfferId: string | null = null;
    try {
      const { data: existingKey, error: keyError } = await bookingEngineDb
        .from("booking_engine_value_offers").select("id").eq("offer_key", offerKey).maybeSingle();
      if (keyError) throw keyError;
      if (existingKey) throw new Error("A package with this name or URL key already exists. Choose a different name.");

      const { data: lastOfferData, error: orderError } = await bookingEngineDb
        .from("booking_engine_value_offers").select("display_order")
        .eq("offer_type", "package").order("display_order", { ascending: false }).limit(1).maybeSingle();
      if (orderError) throw orderError;
      const lastOffer = lastOfferData as { display_order?: number } | null;

      const { data: offerData, error: offerError } = await bookingEngineDb
        .from("booking_engine_value_offers")
        .insert({
          offer_key: offerKey,
          offer_type: "package",
          title,
          description: newDescription.trim() || null,
          price_mode: newPriceMode,
          price_value: newPackageTotals.packagePrice,
          currency: "KES",
          active: false,
          featured: false,
          display_order: Number(lastOffer?.display_order ?? 0) + 1,
        })
        .select("id").single();
      if (offerError) throw offerError;
      const offer = offerData as { id: string };
      createdOfferId = offer.id;

      const itemRows = validItems.map((item, index) => ({
        offer_id: offer.id,
        service_id: item.service_id,
        item_label: item.item_label.trim(),
        size_label: item.size_label.trim() || null,
        quantity: Number(item.quantity),
        individual_price: item.complimentary ? 0 : Number(item.individual_price),
        reference_unit_value: Number(item.reference_unit_value),
        complimentary: item.complimentary,
        display_order: index + 1,
        active: true,
      }));
      const { error: itemError } = await bookingEngineDb
        .from("booking_engine_package_items").insert(itemRows);
      if (itemError) throw itemError;

      const { error: activateError } = await bookingEngineDb
        .from("booking_engine_value_offers").update({ active: true, updated_at: new Date().toISOString() })
        .eq("id", offer.id);
      if (activateError) throw activateError;

      toast({
        title: "Package added to the website catalogue",
        description: `${title} · Package charge KES ${money(newPackageTotals.packagePrice)} · Customer savings KES ${money(newPackageTotals.savings)}`,
      });
      setNewTitle("");
      setNewDescription("");
      setNewPriceMode("starting_from");
      setNewItems([blankItem()]);
      setShowAddPackage(false);
      await load();
    } catch (error: unknown) {
      if (createdOfferId) {
        const { error: cleanupError } = await bookingEngineDb
          .from("booking_engine_value_offers").delete().eq("id", createdOfferId);
        if (cleanupError) {
          toast({ title: "Package creation needs attention", description: `${errorMessage(error)} The incomplete package record could not be cleaned up: ${cleanupError.message}`, variant: "destructive" });
          setCreatingPackage(false);
          return;
        }
      }
      toast({ title: "Package could not be created", description: errorMessage(error), variant: "destructive" });
    } finally {
      setCreatingPackage(false);
    }
  };

  const savePackageValues = async (offer: Offer, packageItems: PackageItem[]) => {
    setSaving(offer.id);
    const updates = packageItems.map(async item => {
      const value = Number(drafts[item.id] ?? item.reference_unit_value ?? 0);
      if (!Number.isFinite(value) || value < 0) throw new Error("Every normal value must be zero or greater.");
      const { error } = await bookingEngineDb.from("booking_engine_package_items")
        .update({ reference_unit_value: value, updated_at: new Date().toISOString() }).eq("id", item.id);
      if (error) throw error;
      return value;
    });
    try {
      await Promise.all(updates);
      toast({ title: "Package values saved", description: offer.title + " savings will now use these normal service values." });
      await load();
    } catch (error: any) {
      toast({ title: "Could not save package values", description: errorMessage(error), variant: "destructive" });
    } finally { setSaving(null); }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Gift className="h-6 w-6" /> Package Values & Savings</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Set the normal standalone value of every package item. Complimentary items remain KES 0 on the package; their normal value contributes to the customer's visible savings.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setShowAddPackage(value => !value)} disabled={creatingPackage}><PackagePlus className="mr-2 h-4 w-4" />{showAddPackage ? "Close package form" : "Add Package"}</Button>
        <Button variant="outline" onClick={() => void load()} disabled={loading || creatingPackage}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>
    </div>
    <div className="rounded-xl border bg-muted/30 p-4 text-sm">
      <strong>Pricing rule:</strong> Normal value = sum of all included items at their normal standalone rates. Package charge = sum of paid item charges. Customer savings = normal value minus package charge. Complimentary items are always charged KES 0.
    </div>

    {showAddPackage && <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><PackagePlus className="h-5 w-5" />Create website package</CardTitle>
        <p className="text-sm text-muted-foreground">Choose services from the existing service catalogue, set quantities and normal values, then mark any free add-ons as complimentary.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1"><label className="text-sm font-medium">Package name *</label><Input value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="e.g. Premium Family Home Care" maxLength={120} /></div>
          <div className="space-y-1"><label className="text-sm font-medium">Website price display</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newPriceMode} onChange={event => setNewPriceMode(event.target.value as "starting_from" | "fixed")}><option value="starting_from">Starting from</option><option value="fixed">Fixed package price</option></select></div>
        </div>
        <div className="space-y-1"><label className="text-sm font-medium">Package description</label><Textarea rows={3} value={newDescription} onChange={event => setNewDescription(event.target.value)} placeholder="Describe who the package is for and what it covers." /></div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Package services</h3><Button type="button" size="sm" variant="outline" onClick={() => setNewItems(current => [...current, blankItem()])}><Plus className="mr-1 h-4 w-4" />Add service</Button></div>
          {newItems.map((item, index) => {
            const selectedService = services.find(service => service.id === item.service_id);
            return <div key={index} className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">Service {index + 1}</p><Button type="button" size="icon" variant="ghost" disabled={newItems.length === 1} onClick={() => setNewItems(current => current.filter((_, i) => i !== index))} aria-label="Remove service"><Trash2 className="h-4 w-4" /></Button></div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1"><label className="text-xs font-medium">Service from catalogue *</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={item.service_id} onChange={event => selectService(index, event.target.value)}><option value="">Select a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.category} — {service.name}</option>)}</select></div>
                <div className="space-y-1"><label className="text-xs font-medium">Display label</label><Input value={item.item_label} onChange={event => updateNewItem(index, { item_label: event.target.value })} placeholder={selectedService?.name || "Service name"} /></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1"><label className="text-xs font-medium">Size / scope</label><Input value={item.size_label} onChange={event => updateNewItem(index, { size_label: event.target.value })} placeholder="e.g. 4x6, 5 seats" /></div>
                <div className="space-y-1"><label className="text-xs font-medium">Quantity</label><Input type="number" min="0.01" step="0.01" value={item.quantity} onChange={event => updateNewItem(index, { quantity: event.target.value })} /></div>
                <div className="space-y-1"><label className="text-xs font-medium">Normal unit value (KES) *</label><Input type="number" min="0" step="1" value={item.reference_unit_value} onChange={event => updateNewItem(index, { reference_unit_value: event.target.value })} /></div>
                <div className="space-y-1"><label className="text-xs font-medium">Package charge / unit (KES)</label><Input type="number" min="0" step="1" disabled={item.complimentary} value={item.complimentary ? "0" : item.individual_price} onChange={event => updateNewItem(index, { individual_price: event.target.value })} placeholder="Paid item charge" /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={item.complimentary} onChange={event => updateNewItem(index, { complimentary: event.target.checked, individual_price: event.target.checked ? "0" : (selectedService ? String(Math.max(0, Number(selectedService.base_price ?? 0))) : "") })} />Complimentary service (customer charge KES 0)</label>
            </div>;
          })}
        </div>

        <div className="grid gap-3 rounded-lg bg-muted/40 p-4 sm:grid-cols-3">
          <div><p className="text-xs text-muted-foreground">Total normal value</p><p className="text-lg font-bold tabular-nums">KES {money(newPackageTotals.normalValue)}</p></div>
          <div><p className="text-xs text-muted-foreground">Package selling price</p><p className="text-lg font-bold tabular-nums">KES {money(newPackageTotals.packagePrice)}</p></div>
          <div><p className="text-xs text-muted-foreground">Customer savings</p><p className={`text-lg font-extrabold tabular-nums ${newPackageTotals.savings > 0 ? "text-emerald-700" : "text-destructive"}`}>KES {money(Math.max(0, newPackageTotals.savings))}</p></div>
        </div>
        <p className="text-xs text-muted-foreground">The package selling price is calculated from the paid service charges. Free services stay at KES 0 while their normal standalone value is included in the savings calculation. Packages are published only when savings are greater than zero.</p>
        <div className="flex flex-wrap gap-2"><Button onClick={() => void savePackage()} disabled={creatingPackage || services.length === 0 || newPackageTotals.savings <= 0}><Save className="mr-2 h-4 w-4" />{creatingPackage ? "Creating package…" : "Save & publish package"}</Button><Button variant="outline" onClick={() => setShowAddPackage(false)} disabled={creatingPackage}>Cancel</Button></div>
      </CardContent>
    </Card>}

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
            <Button onClick={() => void savePackageValues(offer, offer.items)} disabled={saving === offer.id || offer.items.length === 0}><Save className="mr-2 h-4 w-4" />{saving === offer.id ? "Saving…" : "Save package values"}</Button>
          </div>
        </CardContent>
      </Card>;
    })}
  </div>;
}
