import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { BookOpen, Pencil, RefreshCw, Search, ExternalLink } from "lucide-react";

type ServiceRow = {
  id: string; name: string; category: string; description: string | null; short_description: string | null;
  slug: string | null; base_price: number; price_max: number | null; pricing_model: string; pricing_unit: string;
  image_url: string | null; gallery_images: string[]; estimated_duration: string | null; service_features: string[];
  meta_title: string | null; meta_description: string | null; keywords: string | null; is_active: boolean;
};
type Draft = {
  short_description: string; slug: string; description: string; image_url: string; gallery_images: string[];
  estimated_duration: string; service_features: string[]; price_max: string;
  meta_title: string; meta_description: string; keywords: string;
};
const blank: Draft = { short_description: "", slug: "", description: "", image_url: "", gallery_images: [], estimated_duration: "", service_features: [], price_max: "", meta_title: "", meta_description: "", keywords: "" };
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function WebsiteCatalogueAdmin() {
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [selected, setSelected] = useState<ServiceRow | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("services").select("*").order("category").order("name");
    if (error) toast({ title: "Could not load website service catalogue", description: error.message, variant: "destructive" });
    setServices((data ?? []) as ServiceRow[]); setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => services.filter(s => [s.name, s.category, s.slug].join(" ").toLowerCase().includes(search.toLowerCase())), [services, search]);
  const edit = (service: ServiceRow) => {
    setSelected(service);
    setDraft({
      short_description: service.short_description ?? "", slug: service.slug ?? slugify(service.name),
      description: service.description ?? "", image_url: service.image_url ?? "",
      gallery_images: service.gallery_images ?? [], estimated_duration: service.estimated_duration ?? "",
      service_features: service.service_features ?? [], price_max: service.price_max == null ? "" : String(service.price_max),
      meta_title: service.meta_title ?? "", meta_description: service.meta_description ?? "", keywords: service.keywords ?? "",
    });
  };
  const save = async () => {
    if (!selected) return;
    if (!draft.slug.trim()) { toast({ title: "A URL slug is required", variant: "destructive" }); return; }
    setSaving(true);
    const payload = {
      slug: slugify(draft.slug), short_description: draft.short_description.trim() || null,
      description: draft.description.trim() || null, image_url: draft.image_url.trim() || null,
      gallery_images: draft.gallery_images.map(v => v.trim()).filter(Boolean),
      estimated_duration: draft.estimated_duration.trim() || null,
      service_features: draft.service_features.map(v => v.trim()).filter(Boolean),
      price_max: draft.price_max.trim() === "" ? null : Math.max(0, Number(draft.price_max) || 0),
      meta_title: draft.meta_title.trim() || null, meta_description: draft.meta_description.trim() || null,
      keywords: draft.keywords.trim() || null, updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("services").update(payload as never).eq("id", selected.id);
    setSaving(false);
    if (error) { toast({ title: "Website content could not be saved", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Website service content updated" }); setSelected(null); await load();
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><BookOpen className="h-6 w-6" /> Website Services & Packages</h1><p className="text-sm text-muted-foreground">Manage public descriptions, page URLs, images, features and search metadata. Prices and categories remain managed in Services.</p></div><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button></div>
    {selected && <Card><CardContent className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-lg">{selected.name}</h2><p className="text-xs text-muted-foreground">{selected.category} · Current price KES {Number(selected.base_price).toLocaleString()}</p></div><Badge variant={selected.is_active ? "default" : "secondary"}>{selected.is_active ? "Active on website" : "Inactive"}</Badge></div>
      <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Public URL slug *</Label><Input value={draft.slug} onChange={e => setDraft(v => ({ ...v, slug: e.target.value }))} /></div><div className="space-y-2"><Label>Short description</Label><Input value={draft.short_description} onChange={e => setDraft(v => ({ ...v, short_description: e.target.value }))} /></div></div>
      <div className="space-y-2"><Label>Full service / package description</Label><Textarea rows={5} value={draft.description} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))} /></div>
      <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Primary image URL</Label><Input value={draft.image_url} onChange={e => setDraft(v => ({ ...v, image_url: e.target.value }))} placeholder="https://..." />{draft.image_url && <img src={draft.image_url} alt="Service preview" className="h-32 w-full rounded-lg object-cover" />}</div><div className="space-y-2"><Label>Estimated duration</Label><Input value={draft.estimated_duration} onChange={e => setDraft(v => ({ ...v, estimated_duration: e.target.value }))} placeholder="e.g. 2–3 hours" /><Label>Maximum / upper price (KES)</Label><Input type="number" min="0" value={draft.price_max} onChange={e => setDraft(v => ({ ...v, price_max: e.target.value }))} placeholder="Optional" /></div></div>
      <div className="space-y-2"><Label>Gallery image URLs (one per line)</Label><Textarea rows={3} value={draft.gallery_images.join("\n")} onChange={e => setDraft(v => ({ ...v, gallery_images: e.target.value.split("\n") }))} /></div>
      <div className="space-y-2"><Label>Service features / package inclusions (one per line)</Label><Textarea rows={5} value={draft.service_features.join("\n")} onChange={e => setDraft(v => ({ ...v, service_features: e.target.value.split("\n") }))} placeholder={"Professional equipment\nTrained cleaning team\nComplimentary service"} /></div>
      <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>SEO title</Label><Input value={draft.meta_title} onChange={e => setDraft(v => ({ ...v, meta_title: e.target.value }))} /></div><div className="space-y-2"><Label>SEO keywords</Label><Input value={draft.keywords} onChange={e => setDraft(v => ({ ...v, keywords: e.target.value }))} /></div></div>
      <div className="space-y-2"><Label>SEO description</Label><Textarea rows={2} value={draft.meta_description} onChange={e => setDraft(v => ({ ...v, meta_description: e.target.value }))} /></div>
      <div className="flex gap-2"><Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save website content"}</Button><Button variant="outline" onClick={() => setSelected(null)} disabled={saving}>Cancel</Button></div>
    </CardContent></Card>}
    <div className="relative max-w-md"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search services and packages…" value={search} onChange={e => setSearch(e.target.value)} /></div>
    {loading ? <p className="py-10 text-center text-muted-foreground">Loading catalogue…</p> : <div className="grid gap-3">{filtered.map(service => <Card key={service.id}><CardContent className="flex flex-wrap items-center gap-4 p-4">
      {service.image_url ? <img src={service.image_url} alt="" className="h-16 w-20 rounded-md object-cover" /> : <div className="h-16 w-20 rounded-md bg-muted" />}
      <div className="min-w-0 flex-1"><p className="font-semibold">{service.name}</p><p className="text-xs text-muted-foreground">{service.category} · {service.slug || "No URL slug"} · KES {Number(service.base_price).toLocaleString()}</p></div>
      <Badge variant={service.is_active ? "default" : "secondary"}>{service.is_active ? "Active" : "Inactive"}</Badge>
      {service.slug && <Button size="sm" variant="ghost" onClick={() => window.open(`/services/${service.slug}`, "_blank", "noopener,noreferrer")}><ExternalLink className="h-4 w-4" /></Button>}
      <Button size="sm" variant="outline" onClick={() => edit(service)}><Pencil className="mr-1 h-4 w-4" />Edit content</Button>
    </CardContent></Card>)}</div>}
  </div>;
}
