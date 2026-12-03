import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { MapPin, Plus, Pencil, RefreshCw, Search } from "lucide-react";

type Zone = { id: string; zone_name: string; county: string | null; locations: string[]; delivery_fee: number; minimum_order_amount: number; estimated_delivery_days: number; is_active: boolean; sort_order: number; };
type Draft = Omit<Zone, "id">;
const blank: Draft = { zone_name: "", county: "", locations: [], delivery_fee: 0, minimum_order_amount: 0, estimated_delivery_days: 1, is_active: false, sort_order: 0 };

export default function WebsiteDeliveryZones() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [draft, setDraft] = useState<Draft>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("delivery_zones").select("*").order("sort_order").order("zone_name");
    if (error) toast({ title: "Could not load delivery zones", description: error.message, variant: "destructive" });
    setZones((data ?? []) as Zone[]); setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => zones.filter(z => [z.zone_name, z.county, ...(z.locations ?? [])].join(" ").toLowerCase().includes(search.toLowerCase())), [zones, search]);
  const reset = () => { setDraft({ ...blank, sort_order: zones.length ? Math.max(...zones.map(z => z.sort_order)) + 1 : 0 }); setEditingId(null); setEditing(false); };
  const edit = (zone: Zone) => { const { id, ...rest } = zone; setDraft({ ...blank, ...rest, locations: rest.locations ?? [] }); setEditingId(id); setEditing(true); };
  const save = async () => {
    if (!draft.zone_name.trim()) { toast({ title: "Zone name is required", variant: "destructive" }); return; }
    setSaving(true);
    const payload = { ...draft, zone_name: draft.zone_name.trim(), county: draft.county?.trim() || null, locations: draft.locations.map(x => x.trim()).filter(Boolean), delivery_fee: Math.max(0, Number(draft.delivery_fee) || 0), minimum_order_amount: Math.max(0, Number(draft.minimum_order_amount) || 0), estimated_delivery_days: Math.max(1, Math.floor(Number(draft.estimated_delivery_days) || 1)), sort_order: Math.floor(Number(draft.sort_order) || 0), updated_at: new Date().toISOString() };
    const result = editingId ? await supabase.from("delivery_zones").update(payload).eq("id", editingId) : await supabase.from("delivery_zones").insert(payload);
    setSaving(false);
    if (result.error) { toast({ title: "Delivery zone could not be saved", description: result.error.message, variant: "destructive" }); return; }
    toast({ title: editingId ? "Delivery zone updated" : "Delivery zone created" }); reset(); await load();
  };
  const toggle = async (zone: Zone) => {
    const { error } = await supabase.from("delivery_zones").update({ is_active: !zone.is_active, updated_at: new Date().toISOString() }).eq("id", zone.id);
    if (error) { toast({ title: "Could not update zone", description: error.message, variant: "destructive" }); return; }
    await load();
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><MapPin className="h-6 w-6" /> Website Delivery Zones</h1><p className="text-sm text-muted-foreground">Manage shop delivery areas, fees and minimum order amounts shown to customers.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button onClick={() => { reset(); setEditing(true); }}><Plus className="mr-2 h-4 w-4" />Add zone</Button></div></div>
    {editing && <Card><CardContent className="space-y-4 p-5"><h2 className="font-semibold">{editingId ? "Edit delivery zone" : "New delivery zone"}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div className="space-y-2"><Label>Zone name *</Label><Input value={draft.zone_name} onChange={e => setDraft(v => ({ ...v, zone_name: e.target.value }))} /></div>
      <div className="space-y-2"><Label>County</Label><Input value={draft.county ?? ""} onChange={e => setDraft(v => ({ ...v, county: e.target.value }))} placeholder="Nairobi" /></div>
      <div className="space-y-2"><Label>Delivery fee (KES)</Label><Input type="number" min="0" value={draft.delivery_fee} onChange={e => setDraft(v => ({ ...v, delivery_fee: Number(e.target.value) }))} /></div>
      <div className="space-y-2"><Label>Minimum order (KES)</Label><Input type="number" min="0" value={draft.minimum_order_amount} onChange={e => setDraft(v => ({ ...v, minimum_order_amount: Number(e.target.value) }))} /></div>
      <div className="space-y-2"><Label>Estimated delivery days</Label><Input type="number" min="1" value={draft.estimated_delivery_days} onChange={e => setDraft(v => ({ ...v, estimated_delivery_days: Number(e.target.value) }))} /></div>
      <div className="space-y-2"><Label>Display order</Label><Input type="number" min="0" value={draft.sort_order} onChange={e => setDraft(v => ({ ...v, sort_order: Number(e.target.value) }))} /></div></div>
      <div className="space-y-2"><Label>Covered locations (one per line)</Label><textarea className="min-h-28 w-full rounded-md border bg-background px-3 py-2 text-sm" value={draft.locations.join("\n")} onChange={e => setDraft(v => ({ ...v, locations: e.target.value.split("\n") }))} placeholder={"Westlands\nKilimani\nKaren"} /></div>
      <div className="flex items-center gap-3"><Switch checked={draft.is_active} onCheckedChange={value => setDraft(v => ({ ...v, is_active: value }))} /><Label>Available to customers on the website</Label></div>
      <div className="flex gap-2"><Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save zone"}</Button><Button variant="outline" onClick={reset} disabled={saving}>Cancel</Button></div>
    </CardContent></Card>}
    <div className="relative max-w-md"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search areas…" value={search} onChange={e => setSearch(e.target.value)} /></div>
    {loading ? <p className="py-10 text-center text-muted-foreground">Loading delivery zones…</p> : filtered.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No delivery zones found.</CardContent></Card> :
      <div className="grid gap-3 md:grid-cols-2">{filtered.map(zone => <Card key={zone.id}><CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold">{zone.zone_name}</h3><p className="text-xs text-muted-foreground">{zone.county || "County not set"} · {zone.locations?.length ?? 0} localities</p></div><Badge variant={zone.is_active ? "default" : "secondary"}>{zone.is_active ? "Live" : "Inactive"}</Badge></div>
        <p className="text-sm">{(zone.locations ?? []).join(" · ") || "No localities listed"}</p>
        <div className="grid grid-cols-3 gap-2 text-sm"><div><p className="text-xs text-muted-foreground">Delivery</p><strong>KES {Number(zone.delivery_fee).toLocaleString()}</strong></div><div><p className="text-xs text-muted-foreground">Minimum</p><strong>KES {Number(zone.minimum_order_amount).toLocaleString()}</strong></div><div><p className="text-xs text-muted-foreground">ETA</p><strong>{zone.estimated_delivery_days} day(s)</strong></div></div>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => edit(zone)}><Pencil className="mr-1 h-4 w-4" />Edit</Button><Button size="sm" variant="outline" onClick={() => void toggle(zone)}>{zone.is_active ? "Deactivate" : "Activate"}</Button></div>
      </CardContent></Card>)}</div>}
  </div>;
}
