import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Package, Plus, Pencil, RefreshCw, Save, X } from "lucide-react";

type Product = {
  id: string; sku: string | null; name: string; slug: string; description: string | null;
  category: string | null; image_url: string | null; image_urls: string[]; price: number;
  compare_at_price: number | null; stock_quantity: number; track_inventory: boolean;
  is_active: boolean; sort_order: number;
};
type Draft = Omit<Product, "id">;
const blank: Draft = {
  sku: "", name: "", slug: "", description: "", category: "Cleaning Products",
  image_url: "", image_urls: [], price: 0, compare_at_price: null, stock_quantity: 0,
  track_inventory: true, is_active: false, sort_order: 0,
};
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function WebsiteShopProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<Draft>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("shop_products" as any).select("*").order("sort_order").order("name");
    if (error) toast({ title: "Could not load shop products", description: error.message, variant: "destructive" });
    setProducts((data ?? []) as Product[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const reset = () => {
    setDraft({ ...blank, sort_order: products.length ? Math.max(...products.map(p => p.sort_order)) + 10 : 10 });
    setEditingId(null);
    setEditing(false);
  };
  const edit = (product: Product) => {
    const { id, ...rest } = product;
    setDraft({ ...blank, ...rest, image_urls: rest.image_urls ?? [] });
    setEditingId(id);
    setEditing(true);
  };
  const save = async () => {
    if (!draft.name.trim()) { toast({ title: "Product name is required", variant: "destructive" }); return; }
    if (draft.price < 0 || draft.stock_quantity < 0) { toast({ title: "Price and stock cannot be negative", variant: "destructive" }); return; }
    const slug = slugify(draft.slug || draft.name);
    if (!slug) { toast({ title: "A valid product URL is required", variant: "destructive" }); return; }
    if (draft.is_active && draft.price <= 0) { toast({ title: "Set a selling price before activating this product", variant: "destructive" }); return; }
    if (draft.is_active && draft.track_inventory && draft.stock_quantity <= 0) { toast({ title: "Add available stock before activating this product", variant: "destructive" }); return; }
    setSaving(true);
    const payload = {
      ...draft, sku: draft.sku?.trim() || null, name: draft.name.trim(), slug,
      description: draft.description?.trim() || null, category: draft.category?.trim() || null,
      image_url: draft.image_url?.trim() || null,
      image_urls: (draft.image_urls || []).map(v => v.trim()).filter(Boolean),
      price: Number(draft.price), compare_at_price: draft.compare_at_price == null || Number(draft.compare_at_price) <= 0 ? null : Number(draft.compare_at_price),
      stock_quantity: Math.floor(Number(draft.stock_quantity) || 0), sort_order: Math.floor(Number(draft.sort_order) || 0),
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await supabase.from("shop_products" as any).update(payload as any).eq("id", editingId)
      : await supabase.from("shop_products" as any).insert(payload as any);
    setSaving(false);
    if (result.error) { toast({ title: "Product could not be saved", description: result.error.message, variant: "destructive" }); return; }
    toast({ title: editingId ? "Shop product updated" : "Shop product created" });
    reset(); await load();
  };
  const toggle = async (product: Product) => {
    if (!product.is_active && (Number(product.price) <= 0 || (product.track_inventory && product.stock_quantity <= 0))) {
      toast({ title: "Product needs a price and available stock before activation", variant: "destructive" }); return;
    }
    const { error } = await supabase.from("shop_products" as any).update({ is_active: !product.is_active, updated_at: new Date().toISOString() } as any).eq("id", product.id);
    if (error) { toast({ title: "Product status could not be changed", description: error.message, variant: "destructive" }); return; }
    await load();
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold"><Package className="h-6 w-6" /> Shop Products & Inventory</h1>
        <p className="text-sm text-muted-foreground">Manage products sold on the public website, prices, stock and visibility. Products stay hidden until activated.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button onClick={() => { reset(); setEditing(true); }}><Plus className="mr-2 h-4 w-4" />Add product</Button></div>
    </div>
    {editing && <Card><CardContent className="space-y-4 p-5">
      <div className="flex items-center justify-between"><h2 className="font-semibold">{editingId ? "Edit shop product" : "New shop product"}</h2><Button size="icon" variant="ghost" onClick={reset}><X className="h-4 w-4" /></Button></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2"><Label>Product name *</Label><Input value={draft.name} onChange={e => setDraft(v => ({ ...v, name: e.target.value }))} /></div>
        <div className="space-y-2"><Label>SKU</Label><Input value={draft.sku ?? ""} onChange={e => setDraft(v => ({ ...v, sku: e.target.value }))} /></div>
        <div className="space-y-2"><Label>URL slug</Label><Input value={draft.slug} onChange={e => setDraft(v => ({ ...v, slug: e.target.value }))} placeholder={slugify(draft.name)} /></div>
        <div className="space-y-2"><Label>Category</Label><Input value={draft.category ?? ""} onChange={e => setDraft(v => ({ ...v, category: e.target.value }))} /></div>
        <div className="space-y-2"><Label>Selling price (KES) *</Label><Input type="number" min="0" value={draft.price} onChange={e => setDraft(v => ({ ...v, price: Number(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>Compare-at price (KES)</Label><Input type="number" min="0" value={draft.compare_at_price ?? ""} onChange={e => setDraft(v => ({ ...v, compare_at_price: e.target.value === "" ? null : Number(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>Available stock</Label><Input type="number" min="0" value={draft.stock_quantity} onChange={e => setDraft(v => ({ ...v, stock_quantity: Number(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>Display order</Label><Input type="number" min="0" value={draft.sort_order} onChange={e => setDraft(v => ({ ...v, sort_order: Number(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>Main image URL</Label><Input value={draft.image_url ?? ""} onChange={e => setDraft(v => ({ ...v, image_url: e.target.value }))} /></div>
      </div>
      <div className="space-y-2"><Label>Description</Label><Textarea rows={3} value={draft.description ?? ""} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))} /></div>
      <div className="space-y-2"><Label>Additional image URLs (one per line)</Label><Textarea rows={2} value={(draft.image_urls ?? []).join("\n")} onChange={e => setDraft(v => ({ ...v, image_urls: e.target.value.split("\n") }))} /></div>
      <div className="flex flex-wrap gap-6"><div className="flex items-center gap-2"><Switch checked={draft.track_inventory} onCheckedChange={value => setDraft(v => ({ ...v, track_inventory: value }))} /><Label>Track inventory</Label></div>
        <div className="flex items-center gap-2"><Switch checked={draft.is_active} onCheckedChange={value => setDraft(v => ({ ...v, is_active: value }))} /><Label>Visible on website</Label></div></div>
      <div className="flex gap-2"><Button onClick={() => void save()} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save product"}</Button><Button variant="outline" onClick={reset} disabled={saving}>Cancel</Button></div>
    </CardContent></Card>}
    {loading ? <p className="py-10 text-center text-muted-foreground">Loading products…</p> : products.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No shop products yet.</CardContent></Card> :
      <div className="grid gap-3 md:grid-cols-2">{products.map(product => <Card key={product.id}><CardContent className="flex gap-3 p-4">
        {product.image_url ? <img src={product.image_url} alt="" className="h-20 w-20 rounded-md object-cover" /> : <div className="h-20 w-20 rounded-md bg-muted flex items-center justify-center"><Package className="h-7 w-7 text-muted-foreground" /></div>}
        <div className="min-w-0 flex-1 space-y-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{product.name}</p><Badge variant={product.is_active ? "default" : "secondary"}>{product.is_active ? "Live" : "Draft"}</Badge></div>
          <p className="text-xs text-muted-foreground">{product.sku || product.slug} · {product.category || "Uncategorised"}</p>
          <p className="text-sm font-semibold">KES {Number(product.price).toLocaleString()} · Stock: {product.track_inventory ? product.stock_quantity : "Not tracked"}</p>
          <div className="flex flex-wrap gap-2 pt-1"><Button size="sm" variant="outline" onClick={() => edit(product)}><Pencil className="mr-1 h-4 w-4" />Edit</Button><Button size="sm" variant="outline" onClick={() => void toggle(product)}>{product.is_active ? "Hide from website" : "Publish product"}</Button></div>
        </div>
      </CardContent></Card>)}</div>}
  </div>;
}
