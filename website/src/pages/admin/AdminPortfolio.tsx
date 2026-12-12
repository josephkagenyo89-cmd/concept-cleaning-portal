import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Star, StarOff } from "lucide-react";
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
  before_image_url: string;
  after_image_url: string;
  featured: boolean;
};

const emptyForm = (): PortfolioForm => ({
  title: "", description: "", category: "", location: "",
  before_image_url: "", after_image_url: "", featured: false,
});

const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

async function compressToWebP(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Image must be smaller than 20 MB.");

  const bitmap = await createImageBitmap(file);
  try {
    let width = Math.min(bitmap.width, 1800);
    let height = Math.round(bitmap.height * (width / bitmap.width));
    let best: Blob | null = null;

    for (let dimensionPass = 0; dimensionPass < 8; dimensionPass++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not process this image.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (let quality = 0.86; quality >= 0.38; quality -= 0.08) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/webp", quality)
        );
        if (!blob) continue;
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= TARGET_IMAGE_BYTES) {
          return new File([blob], `${slugify(file.name.replace(/\.[^.]+$/, "")) || "portfolio-image"}.webp`, {
            type: "image/webp", lastModified: Date.now(),
          });
        }
      }
      width *= 0.82;
      height *= 0.82;
    }

    if (!best) throw new Error("Image compression failed.");
    if (best.size > TARGET_IMAGE_BYTES) {
      throw new Error("This photo could not be reduced to 30 KB. Please choose a smaller or less detailed image.");
    }
    return new File([best], `${slugify(file.name.replace(/\.[^.]+$/, "")) || "portfolio-image"}.webp`, {
      type: "image/webp", lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

const AdminPortfolio = () => {
  const [searchParams] = useSearchParams();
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
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const service = searchParams.get("service");
    if (searchParams.get("booking_id")) {
      setForm((current) => ({
        ...current,
        category: service ?? current.category,
        title: service ? `${service} project` : current.title,
      }));
      setShowForm(true);
    }
  }, [searchParams]);

  const uploadImage = async (originalFile: File, prefix: string): Promise<string> => {
    const file = await compressToWebP(originalFile);
    const path = `${prefix}/${Date.now()}-${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw error;
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    toast.success(`Compressed to ${(file.size / 1024).toFixed(1)} KB and uploaded.`);
    return data.publicUrl;
  };

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    field: "before_image_url" | "after_image_url",
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file, field === "before_image_url" ? "before" : "after");
      setForm((current) => ({ ...current, [field]: url }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Image upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const resetForm = () => {
    setForm(emptyForm());
    setShowForm(false);
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error("Enter a project title."); return; }
    if (!form.category) { toast.error("Select a category."); return; }
    if (!form.before_image_url && !form.after_image_url) {
      toast.error("Upload at least a before or after image.");
      return;
    }

    setSaving(true);
    const now = new Date().toISOString();
    const baseSlug = slugify(form.title) || "cleaning-project";
    const payload = {
      title: form.title.trim(),
      slug: editingId ? (items.find((item) => item.id === editingId)?.slug || `${baseSlug}-${Date.now()}`) : `${baseSlug}-${Date.now()}`,
      summary: form.description.trim() || null,
      content: form.description.trim() || null,
      category: form.category,
      location_label: form.location.trim() || null,
      before_image_url: form.before_image_url || null,
      after_image_url: form.after_image_url || null,
      cover_image_url: form.after_image_url || form.before_image_url || null,
      is_published: true,
      published_at: items.find((item) => item.id === editingId)?.published_at || now,
      updated_at: now,
    };

    const query = supabase.from("portfolio_posts" as any);
    const result = editingId
      ? await query.update(payload).eq("id", editingId)
      : await query.insert(payload);
    if (result.error) {
      toast.error(`Could not save portfolio post: ${result.error.message}`);
      setSaving(false);
      return;
    }
    toast.success(editingId ? "Portfolio post updated." : "Portfolio post published.");
    resetForm();
    await load();
    setSaving(false);
  };

  const handleEdit = (item: any) => {
    setForm({
      title: item.title ?? "",
      description: item.summary ?? item.content ?? "",
      category: item.category ?? "",
      location: item.location_label ?? "",
      before_image_url: item.before_image_url ?? "",
      after_image_url: item.after_image_url ?? "",
      featured: item.sort_order < 0,
    });
    setEditingId(item.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this portfolio post? This will not remove its uploaded image files.")) return;
    const { error } = await supabase.from("portfolio_posts").delete().eq("id", id);
    if (error) { toast.error("Could not delete post."); return; }
    setItems((current) => current.filter((item) => item.id !== id));
    toast.success("Portfolio post deleted.");
  };

  const toggleFeatured = async (item: any) => {
    const nextOrder = item.sort_order < 0 ? 0 : -1;
    const { error } = await supabase.from("portfolio_posts").update({ sort_order: nextOrder }).eq("id", item.id);
    if (error) { toast.error("Could not update featured status."); return; }
    setItems((current) => current.map((post) => post.id === item.id ? { ...post, sort_order: nextOrder } : post));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Portfolio / Post Work</h2>
        <Button size="sm" onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}>
          <Plus className="w-4 h-4 mr-1" /> Add Post
        </Button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Title *</label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Project title" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Category *</label>
              <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value })}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Location</label>
            <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Westlands" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Project description</label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe the work completed..." rows={3} />
          </div>
          <p className="text-xs text-muted-foreground">Images are converted to WebP and compressed towards 30 KB before upload. Very detailed photos may remain slightly larger to protect image quality.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Before image</label>
              <Input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e, "before_image_url")} disabled={uploading} />
              {form.before_image_url && <img src={form.before_image_url} alt="Before work preview" className="mt-2 w-28 h-28 rounded-lg object-cover" />}
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">After image</label>
              <Input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e, "after_image_url")} disabled={uploading} />
              {form.after_image_url && <img src={form.after_image_url} alt="After work preview" className="mt-2 w-28 h-28 rounded-lg object-cover" />}
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void handleSave()} disabled={uploading || saving}>{saving ? "Saving..." : editingId ? "Update Post" : "Publish Post"}</Button>
            <Button variant="outline" onClick={resetForm} disabled={saving}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl divide-y divide-border">
        {loading && <p className="p-4 text-sm text-muted-foreground">Loading...</p>}
        {!loading && items.length === 0 && <p className="p-4 text-sm text-muted-foreground">No portfolio posts yet.</p>}
        {items.map((item) => (
          <div key={item.id} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {(item.after_image_url || item.cover_image_url) && <img src={item.after_image_url || item.cover_image_url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.category || "Uncategorised"} · {new Date(item.created_at).toLocaleDateString()}</p>
                <p className="text-xs text-muted-foreground">{item.is_published ? "Published" : "Draft"}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => void toggleFeatured(item)} title={item.sort_order < 0 ? "Unfeature" : "Feature"}>
                {item.sort_order < 0 ? <Star className="w-4 h-4 text-amber-500 fill-amber-500" /> : <StarOff className="w-4 h-4" />}
              </Button>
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
