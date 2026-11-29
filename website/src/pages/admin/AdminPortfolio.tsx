import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Pencil, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { compressImageUnderLimit, MAX_IMAGE_BYTES } from "../../../../src/lib/compress-image";

interface PortfolioPost {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string | null;
  category: string | null;
  location_label: string | null;
  cover_image_url: string | null;
  before_image_url: string | null;
  after_image_url: string | null;
  gallery_image_urls: string[];
  is_published: boolean;
  created_at: string;
}

type PortfolioDraft = Omit<PortfolioPost, "id" | "created_at">;
const blank: PortfolioDraft = {
  title: "", slug: "", summary: "", content: "", category: "",
  location_label: "", cover_image_url: null, before_image_url: null,
  after_image_url: null, gallery_image_urls: [], is_published: false,
};
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const AdminPortfolio = () => {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<PortfolioPost[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState<PortfolioDraft>(blank);

  const load = async () => {
    const [posts, services] = await Promise.all([
      supabase.from("portfolio_posts").select("*").order("created_at", { ascending: false }),
      supabase.from("services").select("category").eq("is_active", true),
    ]);
    if (posts.error) toast.error(`Could not load portfolio: ${posts.error.message}`);
    setItems((posts.data as PortfolioPost[]) ?? []);
    setCategories([...new Set((services.data ?? []).map((service: { category: string }) => service.category).filter(Boolean))]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const service = searchParams.get("service");
    if (service) {
      setForm((current) => ({ ...current, category: service, title: current.title || service }));
      setShowForm(true);
    }
  }, [searchParams]);

  const uploadImage = async (file: File, prefix: string) => {
    const compressed = await compressImageUnderLimit(file, MAX_IMAGE_BYTES);
    if (compressed.size > MAX_IMAGE_BYTES) throw new Error("Image exceeds the 10 KB upload limit.");
    const path = `${prefix}-${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from("portfolio-images").upload(path, compressed, {
      contentType: "image/webp", cacheControl: "3600", upsert: false,
    });
    if (error) throw error;
    return supabase.storage.from("portfolio-images").getPublicUrl(path).data.publicUrl;
  };

  const handleImageUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    field: "cover_image_url" | "before_image_url" | "after_image_url",
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file, field.replace("_image_url", ""));
      setForm((current) => ({ ...current, [field]: url }));
      toast.success("Image compressed to 10 KB or less and uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.category.trim()) {
      toast.error("Title and category are required");
      return;
    }
    const payload = {
      title: form.title.trim(),
      slug: slugify(form.slug || form.title),
      summary: form.summary?.trim() || null,
      content: form.content?.trim() || null,
      category: form.category,
      location_label: form.location_label?.trim() || null,
      cover_image_url: form.cover_image_url,
      before_image_url: form.before_image_url,
      after_image_url: form.after_image_url,
      gallery_image_urls: form.gallery_image_urls,
      is_published: form.is_published,
      published_at: form.is_published ? new Date().toISOString() : null,
    };
    const result = editingId
      ? await supabase.from("portfolio_posts").update(payload).eq("id", editingId)
      : await supabase.from("portfolio_posts").insert(payload);
    if (result.error) {
      toast.error(`Could not save portfolio post: ${result.error.message}`);
      return;
    }
    toast.success(form.is_published ? "Portfolio post published" : "Portfolio draft saved");
    resetForm();
    void load();
  };

  const resetForm = () => {
    setForm(blank);
    setShowForm(false);
    setEditingId(null);
  };

  const handleEdit = (item: PortfolioPost) => {
    const { id, created_at, ...draft } = item;
    setForm({ ...blank, ...draft, gallery_image_urls: draft.gallery_image_urls ?? [] });
    setEditingId(id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this portfolio entry?")) return;
    const { error } = await supabase.from("portfolio_posts").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Portfolio entry deleted");
    void load();
  };

  const togglePublished = async (item: PortfolioPost) => {
    const next = !item.is_published;
    const { error } = await supabase.from("portfolio_posts").update({
      is_published: next,
      published_at: next ? new Date().toISOString() : null,
    }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    setItems((current) => current.map((post) => post.id === item.id ? { ...post, is_published: next } : post));
  };

  const categoriesToShow = categories.length ? categories : ["Residential Cleaning", "Upholstery Cleaning", "Carpet Cleaning", "Fumigation & Pest Control", "Commercial Cleaning"];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Portfolio / Post Work</h2>
          <p className="text-xs text-muted-foreground">New entries are saved as drafts. Publish only verified work with approved photos.</p>
        </div>
        <Button size="sm" onClick={() => { resetForm(); setShowForm(true); }}><Plus className="w-4 h-4 mr-1" /> Add Post</Button>
      </div>

      {showForm && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="mb-1.5 block text-sm font-medium">Title *</label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, slug: form.slug || slugify(e.target.value) })} placeholder="Project title" /></div>
            <div><label className="mb-1.5 block text-sm font-medium">Slug</label><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} placeholder="project-slug" /></div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Category *</label>
              <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value })}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>{categoriesToShow.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><label className="mb-1.5 block text-sm font-medium">Location</label><Input value={form.location_label ?? ""} onChange={(e) => setForm({ ...form, location_label: e.target.value })} placeholder="e.g. Westlands" /></div>
          </div>
          <div><label className="mb-1.5 block text-sm font-medium">Summary</label><Textarea value={form.summary ?? ""} onChange={(e) => setForm({ ...form, summary: e.target.value })} rows={2} placeholder="Short portfolio summary" /></div>
          <div><label className="mb-1.5 block text-sm font-medium">Project details</label><Textarea value={form.content ?? ""} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={4} placeholder="Describe the verified work performed" /></div>

          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-medium">Images (each stored image must be 10 KB or smaller)</p>
            {([
              ["cover_image_url", "Cover image"],
              ["before_image_url", "Before image"],
              ["after_image_url", "After image"],
            ] as const).map(([field, label]) => (
              <div key={field} className="flex flex-wrap items-center gap-3">
                <label className="min-w-28 text-sm">{label}<Input className="mt-1 max-w-xs" type="file" accept="image/*" onChange={(event) => void handleImageUpload(event, field)} disabled={uploading} /></label>
                {form[field] && <div className="flex items-center gap-2"><img src={form[field] ?? ""} alt={label} className="h-16 w-16 rounded object-cover" /><Button size="icon" variant="ghost" onClick={() => setForm({ ...form, [field]: null })}><X className="h-4 w-4" /></Button></div>}
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} /> Publish this entry (only after verifying the project and image consent)</label>
          <div className="flex gap-2">
            <Button onClick={() => void handleSave()} disabled={uploading}><Upload className="mr-1 h-4 w-4" />{form.is_published ? "Publish Post" : "Save Draft"}</Button>
            <Button variant="outline" onClick={resetForm}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {loading && <p className="p-4 text-sm text-muted-foreground">Loading...</p>}
        {!loading && items.length === 0 && <p className="p-4 text-sm text-muted-foreground">No portfolio entries yet.</p>}
        {items.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-4 p-4">
            <div className="flex min-w-0 items-center gap-3">
              {(item.cover_image_url || item.after_image_url) && <img src={item.cover_image_url || item.after_image_url || ""} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.category} · {item.is_published ? "Published" : "Draft"}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => void togglePublished(item)}>{item.is_published ? "Unpublish" : "Publish"}</Button>
              <Button size="icon" variant="ghost" onClick={() => handleEdit(item)}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" onClick={() => void handleDelete(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminPortfolio;
