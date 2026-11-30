import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ImagePlus, Pencil, Plus, Save, Star, Trash2, X } from "lucide-react";

type PortfolioPost = {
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
  published_at: string | null;
  sort_order: number;
  created_at: string;
};

type PortfolioDraft = {
  title: string;
  slug: string;
  summary: string;
  content: string;
  category: string;
  location_label: string;
  cover_image_url: string;
  before_image_url: string;
  after_image_url: string;
  gallery_image_urls: string;
  is_published: boolean;
  sort_order: string;
};

const emptyDraft: PortfolioDraft = {
  title: "", slug: "", summary: "", content: "", category: "",
  location_label: "", cover_image_url: "", before_image_url: "",
  after_image_url: "", gallery_image_urls: "", is_published: false, sort_order: "0",
};

const slugify = (value: string) => value.toLowerCase().trim()
  .replace(/[^a-z0-9\\s-]/g, "").replace(/\\s+/g, "-").replace(/-+/g, "-")
  .replace(/^-|-$/g, "");

const db = supabase as any;

export default function AdminWebsitePortfolio() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [posts, setPosts] = useState<PortfolioPost[]>([]);
  const [draft, setDraft] = useState<PortfolioDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"all" | "published" | "draft">("all");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db.from("portfolio_posts").select("*")
      .order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load portfolio", description: error.message, variant: "destructive" });
    setPosts((data ?? []) as PortfolioPost[]);
    setLoading(false);
  }, [toast]);

  useEffect(() => { void load(); }, [load]);

  const publishedCount = useMemo(() => posts.filter((post) => post.is_published).length, [posts]);
  const visiblePosts = useMemo(() => posts.filter((post) => filter === "all" ||
    (filter === "published" ? post.is_published : !post.is_published)), [posts, filter]);

  const clearDraft = () => { setDraft(emptyDraft); setEditingId(null); };

  const editPost = (post: PortfolioPost) => {
    setEditingId(post.id);
    setDraft({
      title: post.title,
      slug: post.slug,
      summary: post.summary ?? "",
      content: post.content ?? "",
      category: post.category ?? "",
      location_label: post.location_label ?? "",
      cover_image_url: post.cover_image_url ?? "",
      before_image_url: post.before_image_url ?? "",
      after_image_url: post.after_image_url ?? "",
      gallery_image_urls: (post.gallery_image_urls ?? []).join("\\n"),
      is_published: post.is_published,
      sort_order: String(post.sort_order ?? 0),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    if (!draft.title.trim()) {
      toast({ title: "A project title is required", variant: "destructive" });
      return;
    }
    const slug = slugify(draft.slug || draft.title);
    if (!slug) {
      toast({ title: "Enter a valid URL slug", variant: "destructive" });
      return;
    }
    const gallery = draft.gallery_image_urls.split(/[\\n,]+/).map((url) => url.trim()).filter(Boolean);
    if (gallery.some((url) => !/^https?:\\/\\//i.test(url))) {
      toast({ title: "Gallery images must use valid http or https URLs", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      slug,
      summary: draft.summary.trim() || null,
      content: draft.content.trim() || null,
      category: draft.category.trim() || null,
      location_label: draft.location_label.trim() || null,
      cover_image_url: draft.cover_image_url.trim() || null,
      before_image_url: draft.before_image_url.trim() || null,
      after_image_url: draft.after_image_url.trim() || null,
      gallery_image_urls: gallery,
      is_published: draft.is_published,
      published_at: draft.is_published ? new Date().toISOString() : null,
      sort_order: Number.isFinite(Number(draft.sort_order)) ? Number(draft.sort_order) : 0,
      created_by: user?.id ?? null,
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await db.from("portfolio_posts").update(payload).eq("id", editingId)
      : await db.from("portfolio_posts").insert(payload);
    setSaving(false);
    if (result.error) {
      toast({ title: "Could not save project", description: result.error.message, variant: "destructive" });
      return;
    }
    toast({ title: editingId ? "Portfolio project updated" : "Portfolio project created" });
    clearDraft();
    await load();
  };

  const togglePublished = async (post: PortfolioPost) => {
    const next = !post.is_published;
    const { error } = await db.from("portfolio_posts").update({
      is_published: next,
      published_at: next ? (post.published_at || new Date().toISOString()) : null,
      updated_at: new Date().toISOString(),
    }).eq("id", post.id);
    if (error) {
      toast({ title: "Could not change publication status", description: error.message, variant: "destructive" });
      return;
    }
    await load();
  };

  const remove = async (post: PortfolioPost) => {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    const { error } = await db.from("portfolio_posts").delete().eq("id", post.id);
    if (error) {
      toast({ title: "Could not delete project", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Portfolio project deleted" });
    await load();
  };

  const update = <K extends keyof PortfolioDraft>(key: K, value: PortfolioDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><ImagePlus className="h-6 w-6" /> Website Portfolio</h1>
          <p className="text-sm text-muted-foreground">Publish completed cleaning projects and before-and-after work to the website.</p>
        </div>
        <Button onClick={() => { clearDraft(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <Plus className="mr-2 h-4 w-4" /> New project
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total projects</p><p className="text-2xl font-bold">{posts.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Published</p><p className="text-2xl font-bold">{publishedCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Drafts</p><p className="text-2xl font-bold">{posts.length - publishedCount}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{editingId ? "Edit portfolio project" : "Create portfolio project"}</CardTitle>
          {(editingId || draft.title || draft.summary || draft.content) && <Button variant="ghost" size="sm" onClick={clearDraft}><X className="mr-1 h-4 w-4" /> Clear</Button>}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Project title *" value={draft.title} onChange={(e) => update("title", e.target.value)} />
            <Input placeholder="URL slug" value={draft.slug} onChange={(e) => update("slug", slugify(e.target.value))} />
            <Input placeholder="Service category (e.g. Upholstery)" value={draft.category} onChange={(e) => update("category", e.target.value)} />
            <Input placeholder="Location (e.g. Westlands)" value={draft.location_label} onChange={(e) => update("location_label", e.target.value)} />
          </div>
          <Textarea rows={2} placeholder="Short project summary" value={draft.summary} onChange={(e) => update("summary", e.target.value)} />
          <Textarea rows={7} placeholder="Project details / work completed" value={draft.content} onChange={(e) => update("content", e.target.value)} />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1"><label className="text-sm font-medium">Cover image URL</label><Input placeholder="https://…" value={draft.cover_image_url} onChange={(e) => update("cover_image_url", e.target.value)} /></div>
            <div className="space-y-1"><label className="text-sm font-medium">Before image URL</label><Input placeholder="https://…" value={draft.before_image_url} onChange={(e) => update("before_image_url", e.target.value)} /></div>
            <div className="space-y-1"><label className="text-sm font-medium">After image URL</label><Input placeholder="https://…" value={draft.after_image_url} onChange={(e) => update("after_image_url", e.target.value)} /></div>
            <div className="space-y-1"><label className="text-sm font-medium">Gallery image URLs (one per line)</label><Textarea rows={3} placeholder="https://…" value={draft.gallery_image_urls} onChange={(e) => update("gallery_image_urls", e.target.value)} /></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Input type="number" min="0" placeholder="Display order" value={draft.sort_order} onChange={(e) => update("sort_order", e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_published} onChange={(e) => update("is_published", e.target.checked)} /> Publish this project on the website</label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : <><Save className="mr-2 h-4 w-4" /> {editingId ? "Update project" : "Save project"}</>}</Button>
            <Button variant="outline" onClick={clearDraft} disabled={saving}>Cancel</Button>
          </div>
          <p className="text-xs text-muted-foreground">Images are linked by URL in this first iteration. Upload controls will be added after the production Storage bucket and its access policies are configured.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">Portfolio projects</CardTitle>
          <div className="flex gap-1">
            {(["all", "published", "draft"] as const).map((value) => (
              <Button key={value} size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>
                {value === "all" ? "All" : value === "published" ? "Published" : "Drafts"}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading portfolio…</p>}
          {!loading && visiblePosts.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No projects in this view yet.</p>}
          {visiblePosts.map((post) => (
            <div key={post.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
              {(post.after_image_url || post.cover_image_url) && <img src={post.after_image_url || post.cover_image_url || ""} alt="" className="h-14 w-20 rounded object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{post.title}</p>
                <p className="text-xs text-muted-foreground">/{post.slug}{post.category ? ` · ${post.category}` : ""}{post.location_label ? ` · ${post.location_label}` : ""}</p>
                <p className="text-xs text-muted-foreground">{post.is_published ? "Published" : "Draft"} · {new Date(post.created_at).toLocaleDateString("en-KE")}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" title={post.is_published ? "Unpublish" : "Publish"} onClick={() => void togglePublished(post)}><Star className={`h-4 w-4 ${post.is_published ? "fill-current text-amber-500" : ""}`} /></Button>
                <Button size="icon" variant="ghost" title="Edit" onClick={() => editPost(post)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" title="Delete" onClick={() => void remove(post)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
