import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { BookOpen, Eye, EyeOff, Pencil, Plus, Save, Trash2, X } from "lucide-react";

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image: string | null;
  category: string;
  tags: string[];
  author_name: string;
  is_published: boolean;
  published_at: string | null;
  meta_title: string | null;
  meta_description: string | null;
  created_at: string;
  view_count: number;
};

type Draft = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image: string;
  category: string;
  tags: string;
  is_published: boolean;
  published_at: string | null;
  meta_title: string;
  meta_description: string;
};

const emptyDraft: Draft = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  cover_image: "",
  category: "Cleaning Tips",
  tags: "",
  is_published: false,
  published_at: null,
  meta_title: "",
  meta_description: "",
};

const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9\\s-]/g, "").replace(/\\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

export default function AdminWebsiteBlog() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("blog_posts").select("*").order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load blog posts", description: error.message, variant: "destructive" });
    setPosts((data ?? []) as BlogPost[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const publishedCount = useMemo(() => posts.filter((post) => post.is_published).length, [posts]);

  const startNew = () => {
    setEditingId(null);
    setDraft(emptyDraft);
  };

  const startEdit = (post: BlogPost) => {
    setEditingId(post.id);
    setDraft({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt ?? "",
      content: post.content,
      cover_image: post.cover_image ?? "",
      category: post.category ?? "Cleaning Tips",
      tags: (post.tags ?? []).join(", "),
      is_published: post.is_published,
      published_at: post.published_at,
      meta_title: post.meta_title ?? "",
      meta_description: post.meta_description ?? "",
    });
  };

  const save = async () => {
    if (!draft.title.trim() || !draft.content.trim()) {
      toast({ title: "Title and article content are required", variant: "destructive" });
      return;
    }
    const slug = slugify(draft.slug || draft.title);
    if (!slug) {
      toast({ title: "Please provide a valid URL slug", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      slug,
      excerpt: draft.excerpt.trim() || null,
      content: draft.content,
      cover_image: draft.cover_image.trim() || null,
      category: draft.category.trim() || "Cleaning Tips",
      tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      is_published: draft.is_published,
      published_at: draft.is_published ? (draft.published_at || new Date().toISOString()) : null,
      meta_title: draft.meta_title.trim() || null,
      meta_description: draft.meta_description.trim() || null,
      author_id: user?.id ?? null,
      author_name: user?.user_metadata?.full_name || user?.email || "Concept Cleaning Team",
    };
    const result = editingId
      ? await supabase.from("blog_posts").update(payload).eq("id", editingId)
      : await supabase.from("blog_posts").insert(payload);
    setSaving(false);
    if (result.error) {
      toast({ title: "Could not save post", description: result.error.message, variant: "destructive" });
      return;
    }
    toast({ title: editingId ? "Blog post updated" : "Blog post created" });
    setDraft(emptyDraft);
    setEditingId(null);
    await load();
  };

  const togglePublished = async (post: BlogPost) => {
    const next = !post.is_published;
    const { error } = await supabase.from("blog_posts").update({
      is_published: next,
      published_at: next ? (post.published_at || new Date().toISOString()) : null,
    }).eq("id", post.id);
    if (error) {
      toast({ title: "Could not update publication status", description: error.message, variant: "destructive" });
      return;
    }
    await load();
  };

  const remove = async (post: BlogPost) => {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    const { error } = await supabase.from("blog_posts").delete().eq("id", post.id);
    if (error) {
      toast({ title: "Could not delete post", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Blog post deleted" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><BookOpen className="h-6 w-6" /> Website Blog & SEO</h1>
          <p className="text-sm text-muted-foreground">Manage website articles, publication and search metadata.</p>
        </div>
        <Button onClick={startNew}><Plus className="mr-2 h-4 w-4" /> New post</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total articles</p><p className="text-2xl font-bold">{posts.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Published</p><p className="text-2xl font-bold">{publishedCount}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{editingId ? "Edit article" : "Create article"}</CardTitle>
          {(editingId || draft.title || draft.content) && <Button variant="ghost" size="sm" onClick={startNew}><X className="mr-1 h-4 w-4" /> Clear</Button>}
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Article title" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value, slug: d.slug ? d.slug : slugify(e.target.value) }))} />
            <Input placeholder="URL slug" value={draft.slug} onChange={(e) => setDraft((d) => ({ ...d, slug: slugify(e.target.value) }))} />
            <Input placeholder="Category" value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} />
            <Input placeholder="Tags, separated by commas" value={draft.tags} onChange={(e) => setDraft((d) => ({ ...d, tags: e.target.value }))} />
          </div>
          <Textarea rows={2} placeholder="Short excerpt" value={draft.excerpt} onChange={(e) => setDraft((d) => ({ ...d, excerpt: e.target.value }))} />
          <Textarea rows={12} placeholder="Full article content" value={draft.content} onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))} />
          <Input placeholder="Cover image URL (optional)" value={draft.cover_image} onChange={(e) => setDraft((d) => ({ ...d, cover_image: e.target.value }))} />
          {draft.cover_image && <img src={draft.cover_image} alt="Article cover preview" className="max-h-48 max-w-sm rounded-lg object-cover" />}
          <div className="border-t pt-3 space-y-3">
            <p className="text-sm font-semibold">Search engine metadata</p>
            <Input placeholder="SEO title (optional)" value={draft.meta_title} onChange={(e) => setDraft((d) => ({ ...d, meta_title: e.target.value }))} />
            <Textarea rows={2} placeholder="SEO description (optional)" value={draft.meta_description} onChange={(e) => setDraft((d) => ({ ...d, meta_description: e.target.value }))} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_published} onChange={(e) => setDraft((d) => ({ ...d, is_published: e.target.checked }))} /> Publish this article</label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={saving}>{saving ? "Saving..." : <><Save className="mr-2 h-4 w-4" /> {editingId ? "Update article" : "Save article"}</>}</Button>
            <Button variant="outline" onClick={startNew} disabled={saving}>Cancel</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Articles</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {loading && <p className="py-6 text-center text-sm text-muted-foreground">Loading articles…</p>}
          {!loading && posts.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No articles have been created yet.</p>}
          {posts.map((post) => (
            <div key={post.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
              {post.cover_image && <img src={post.cover_image} alt="" className="h-14 w-20 rounded object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{post.title}</p>
                <p className="text-xs text-muted-foreground">/{post.slug} · {post.category} · {post.view_count} views</p>
                <p className="text-xs text-muted-foreground">{post.is_published ? "Published" : "Draft"}{post.published_at ? ` · ${new Date(post.published_at).toLocaleDateString("en-KE")}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" title={post.is_published ? "Unpublish" : "Publish"} onClick={() => void togglePublished(post)}>{post.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                <Button size="icon" variant="ghost" title="Edit" onClick={() => startEdit(post)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" title="Delete" onClick={() => void remove(post)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
