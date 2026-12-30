import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Star, StarOff, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const STORAGE_BUCKET = "portfolio-images";
const TARGET_IMAGE_BYTES = 30 * 1024;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

type PortfolioForm = {
  title: string;
  description: string;
  category: string;
  location: string;
  before_image_urls: string[];
  after_image_urls: string[];
};
const emptyForm = (): PortfolioForm => ({
  title: "", description: "", category: "", location: "",
  before_image_urls: [], after_image_urls: [],
});
const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

async function compressToWebP(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Image must be smaller than 20 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    let width = Math.min(bitmap.width, 1800);
    let height = Math.round(bitmap.height * (width / bitmap.width));
    let best: Blob | null = null;
    for (let dimensionPass = 0; dimensionPass < 12; dimensionPass++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not process this image.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (let quality = 0.86; quality >= 0.18; quality -= 0.08) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
        if (!blob) continue;
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= TARGET_IMAGE_BYTES) {
          return new File([blob], `${slugify(file.name.replace(/\\.[^.]+$/, "")) || "portfolio-image"}.webp`, {
            type: "image/webp", lastModified: Date.now(),
          });
        }
      }
      width *= 0.72;
      height *= 0.72;
    }
    if (!best) throw new Error("Image compression failed.");
    throw new Error("This image could not be compressed to 30 KB or less. Please choose a smaller or less detailed photo.");
  } finally {
    bitmap.close();
  }
}

const AdminPortfolio = () => {
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get("booking_id");
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<PortfolioForm>(emptyForm());

  const load = async () => {
    setLoading(true);
    const [posts, svcs] = await Promise.all([
      supabase.from("portfolio_posts").select("*").order("created_at", { ascending: false }),
      supabase.from("services").select("category").eq("is_active", true),
    ]);
    if (posts.error) toast.error("Could not load portfolio posts.");
    setItems(posts.data ?? []);
    setCategories([...new Set((svcs.data ?? []).map((s: any) => s.category).filter(Boolean))] as string[]);
    setLoading(false);
    return posts.data ?? [];
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    const openBookingPortfolio = async () => {
      const { data: booking, error } = await supabase
        .from("bookings")
        .select("id,status,services(name,category)")
        .eq("id", bookingId)
        .maybeSingle();
      if (cancelled) return;
      if (error || !booking) { toast.error("Could not find the linked booking."); return; }
      if (booking.status !== "completed" && booking.status !== "fully_confirmed") {
        toast.error("Portfolio publishing is available after a booking is completed.");
        return;
      }
      const { data: existing, error: existingError } = await supabase
        .from("portfolio_posts").select("*").eq("booking_id", bookingId).maybeSingle();
      if (cancelled) return;
      if (existingError) { toast.error("Could not load the booking's portfolio post."); return; }
      if (existing) {
        setItems(current => current.some(item => item.id === existing.id) ? current : [existing, ...current]);
        setForm({
          title: existing.title ?? "",
          description: existing.summary ?? existing.content ?? "",
          category: existing.category ?? "",
          location: existing.location_label ?? "Nairobi & surrounding areas",
          before_image_urls: existing.before_image_urls?.length ? existing.before_image_urls : (existing.before_image_url ? [existing.before_image_url] : []),
          after_image_urls: existing.after_image_urls?.length ? existing.after_image_urls : (existing.after_image_url ? [existing.after_image_url] : []),
        });
        setEditingId(existing.id);
      } else {
        const service = (booking as any).services;
        const category = searchParams.get("service") || service?.category || service?.name || "";
        setForm({
          ...emptyForm(),
          title: category ? `${category} cleaning project` : "Completed cleaning project",
          category,
          location: "Nairobi & surrounding areas",
          description: "Professional cleaning work completed by Concept Cleaning Services.",
        });
        setEditingId(null);
      }
      setShowForm(true);
    };
    void openBookingPortfolio();
    return () => { cancelled = true; };
  }, [bookingId, searchParams]);

  const uploadImage = async (originalFile: File, prefix: string): Promise<string> => {
    const file = await compressToWebP(originalFile);
    if (file.size > TARGET_IMAGE_BYTES || file.type !== "image/webp") {
      throw new Error("Upload blocked: every portfolio image must be WebP and 30 KB or smaller.");
    }
    const path = `${prefix}/${Date.now()}-${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
      contentType: "image/webp", cacheControl: "31536000", upsert: false,
    });
    if (error) throw error;
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    toast.success(`Compressed to ${(file.size / 1024).toFixed(1)} KB and uploaded.`);
    return data.publicUrl;
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>, field: "before_image_urls" | "after_image_urls") => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files) urls.push(await uploadImage(file, field === "before_image_urls" ? "before" : "after"));
      setForm(current => ({ ...current, [field]: [...current[field], ...urls] }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Image upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const removeImage = (field: "before_image_urls" | "after_image_urls", index: number) => {
    setForm(current => ({ ...current, [field]: current[field].filter((_, i) => i !== index) }));
  };

  const resetForm = () => {
    setForm(emptyForm());
    setShowForm(false);
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error("Enter a project title."); return; }
    if (!form.category) { toast.error("Select a category."); return; }
    if (!form.before_image_urls.length && !form.after_image_urls.length) {
      toast.error("Upload at least one before or after image."); return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    const baseSlug = slugify(form.title) || "cleaning-project";
    const payload: any = {
      title: form.title.trim(),
      slug: editingId ? (items.find(item => item.id === editingId)?.slug || `${baseSlug}-${Date.now()}`) : `${baseSlug}-${Date.now()}`,
      summary: form.description.trim() || null,
      content: form.description.trim() || null,
      category: form.category,
      location_label: form.location.trim() || "Nairobi & surrounding areas",
      before_image_urls: form.before_image_urls,
      after_image_urls: form.after_image_urls,
      before_image_url: form.before_image_urls[0] || null,
      after_image_url: form.after_image_urls[0] || null,
      cover_image_url: form.after_image_urls[0] || form.before_image_urls[0] || null,
      gallery_image_urls: [...form.before_image_urls, ...form.after_image_urls],
      is_published: true,
      published_at: items.find(item => item.id === editingId)?.published_at || now,
      updated_at: now,
      ...(bookingId ? { booking_id: bookingId } : {}),
    };
    const query = supabase.from("portfolio_posts" as any);
    const result = editingId
      ? await query.update(payload).eq("id", editingId)
      : await query.insert(payload);
    if (result.error) {
      toast.error(`Could not save portfolio post: ${result.error.message}`);
      setSaving(false); return;
    }
    toast.success(editingId ? "Gallery project updated on the website." : "Gallery project published to the website.");
    resetForm();
    await load();
    setSaving(false);
  };

  const handleEdit = (item: any) => {
    setForm({
      title: item.title ?? "",
      description: item.summary ?? item.content ?? "",
      category: item.category ?? "",
      location: item.location_label ?? "Nairobi & surrounding areas",
      before_image_urls: item.before_image_urls?.length ? item.before_image_urls : (item.before_image_url ? [item.before_image_url] : []),
      after_image_urls: item.after_image_urls?.length ? item.after_image_urls : (item.after_image_url ? [item.after_image_url] : []),
    });
    setEditingId(item.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this portfolio post? This will not remove its uploaded image files.")) return;
    const { error } = await supabase.from("portfolio_posts").delete().eq("id", id);
    if (error) { toast.error("Could not delete post."); return; }
    setItems(current => current.filter(item => item.id !== id));
    toast.success("Portfolio post deleted.");
  };

  const toggleFeatured = async (item: any) => {
    const nextOrder = item.sort_order < 0 ? 0 : -1;
    const { error } = await supabase.from("portfolio_posts").update({ sort_order: nextOrder }).eq("id", item.id);
    if (error) { toast.error("Could not update featured status."); return; }
    setItems(current => current.map(post => post.id === item.id ? { ...post, sort_order: nextOrder } : post));
  };

  const imageField = (label: string, field: "before_image_urls" | "after_image_urls") => (
    <div className="space-y-2">
      <label className="text-sm font-medium block">{label} images</label>
      <Input type="file" accept="image/*" multiple onChange={e => void handleImageUpload(e, field)} disabled={uploading} />
      <p className="text-xs text-muted-foreground">Upload multiple photos at once or add more whenever needed. Each image is converted to WebP and compressed to 30 KB or less before upload.</p>
      <div className="flex flex-wrap gap-2">
        {form[field].map((url, index) => (
          <div key={url} className="relative">
            <img src={url} alt={`${label} ${index + 1}`} className="w-20 h-20 rounded-lg object-cover border" />
            <button type="button" aria-label="Remove image" onClick={() => removeImage(field, index)} className="absolute -top-2 -right-2 bg-background border rounded-full p-1"><X className="w-3 h-3" /></button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Website Gallery</h2>
          {bookingId && <p className="text-xs text-muted-foreground">Linked to completed booking. Saving publishes the post automatically.</p>}
        </div>
        {!bookingId && <Button size="sm" onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}><Plus className="w-4 h-4 mr-1" /> Add Gallery Project</Button>}
      </div>
      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          {bookingId ? (
            <div className="rounded-lg bg-muted/50 border p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><p className="text-xs text-muted-foreground">Portfolio title</p><p className="text-sm font-medium">{form.title}</p></div>
              <div><p className="text-xs text-muted-foreground">Service category</p><p className="text-sm font-medium">{form.category || "Cleaning service"}</p></div>
              <p className="text-xs text-muted-foreground sm:col-span-2">Booking information is prefilled. Add the before and after photos below, then publish.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1.5 block">Title *</label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Project title" /></div>
              <div><label className="text-sm font-medium mb-1.5 block">Category *</label>
                <Select value={form.category} onValueChange={value => setForm({ ...form, category: value })}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>{categories.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          )}
          {!bookingId && <><div><label className="text-sm font-medium mb-1.5 block">Location</label><Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Nairobi" /></div>
          <div><label className="text-sm font-medium mb-1.5 block">Project description</label><Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} /></div></>}
          {bookingId && <p className="text-xs text-muted-foreground">Booking details are prefilled. Customer identity, contact details, exact address, invoice and payment information are never published.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{imageField("Before", "before_image_urls")}{imageField("After", "after_image_urls")}</div>
          <div className="flex gap-2">
            <Button onClick={() => void handleSave()} disabled={uploading || saving}>{saving ? "Saving..." : editingId ? "Save & Publish Updates" : "Publish to Website"}</Button>
            {!bookingId && <Button variant="outline" onClick={resetForm} disabled={saving}>Cancel</Button>}
          </div>
        </div>
      )}
      <div className="bg-card border border-border rounded-xl divide-y divide-border">
        {loading && <p className="p-4 text-sm text-muted-foreground">Loading...</p>}
        {!loading && items.length === 0 && <p className="p-4 text-sm text-muted-foreground">No portfolio posts yet.</p>}
        {items.map(item => (
          <div key={item.id} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {(item.after_image_url || item.cover_image_url) && <img src={item.after_image_url || item.cover_image_url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
              <div className="min-w-0"><p className="font-medium text-sm truncate">{item.title}</p><p className="text-xs text-muted-foreground">{item.category || "Uncategorised"} · {new Date(item.created_at).toLocaleDateString()}</p><p className="text-xs text-muted-foreground">{item.is_published ? "Published" : "Draft"}</p></div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => void toggleFeatured(item)} title={item.sort_order < 0 ? "Unfeature" : "Feature"}>{item.sort_order < 0 ? <Star className="w-4 h-4 text-amber-500 fill-amber-500" /> : <StarOff className="w-4 h-4" />}</Button>
              <Button variant="ghost" size="sm" onClick={() => handleEdit(item)} className="text-xs">Edit</Button>
              <Button variant="ghost" size="sm" onClick={() => void handleDelete(item.id)} className="text-destructive"><Trash2 className="w-4 h-4" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default AdminPortfolio;
