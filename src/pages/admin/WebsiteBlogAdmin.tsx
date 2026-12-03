import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { FileText, Plus, Pencil, RefreshCw, Search, Eye, EyeOff } from "lucide-react";

type BlogPost = {
  id: string; title: string; slug: string; excerpt: string | null; content: string;
  cover_image: string | null; category: string; tags: string[]; author_id: string | null;
  author_name: string; is_published: boolean; published_at: string | null;
  meta_title: string | null; meta_description: string | null; view_count: number;
  created_at: string; updated_at: string;
};
type Draft = Omit<BlogPost, "id" | "created_at" | "updated_at" | "view_count">;
const blank: Draft = {
  title: "", slug: "", excerpt: "", content: "", cover_image: "", category: "Cleaning Tips",
  tags: [], author_id: null, author_name: "Concept Cleaning Team", is_published: false,
  published_at: null, meta_title: "", meta_description: "",
};
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function WebsiteBlogAdmin() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [draft, setDraft] = useState<Draft>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("blog_posts").select("*").order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load website articles", description: error.message, variant: "destructive" });
    setPosts((data ?? []) as BlogPost[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => posts.filter((p) => [p.title, p.category, p.slug].join(" ").toLowerCase().includes(search.toLowerCase())), [posts, search]);
  const reset = () => { setDraft({ ...blank }); setEditingId(null); setEditing(false); };
  const edit = (post: BlogPost) => {
    const { id, created_at, updated_at, view_count, ...rest } = post;
    setDraft({ ...blank, ...rest, tags: rest.tags ?? [] });
    setEditingId(id); setEditing(true);
  };
  const save = async () => {
    if (!draft.title.trim() || !draft.content.trim()) {
      toast({ title: "Title and article content are required", variant: "destructive" }); return;
    }
    setSaving(true);
    const isPublished = draft.is_published;
    const payload = {
      ...draft, title: draft.title.trim(), slug: slugify(draft.slug || draft.title),
      excerpt: draft.excerpt?.trim() || null, cover_image: draft.cover_image?.trim() || null,
      category: draft.category.trim() || "Cleaning Tips",
      tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
      author_id: draft.author_id || user?.id || null,
      author_name: draft.author_name.trim() || "Concept Cleaning Team",
      meta_title: draft.meta_title?.trim() || null,
      meta_description: draft.meta_description?.trim() || null,
      published_at: isPublished ? (draft.published_at || new Date().toISOString()) : null,
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await supabase.from("blog_posts").update(payload).eq("id", editingId)
      : await supabase.from("blog_posts").insert(payload);
    setSaving(false);
    if (result.error) { toast({ title: "Article could not be saved", description: result.error.message, variant: "destructive" }); return; }
    toast({ title: isPublished ? "Article published" : "Draft saved" });
    reset(); await load();
  };
  const togglePublish = async (post: BlogPost) => {
    const next = !post.is_published;
    const { error } = await supabase.from("blog_posts").update({
      is_published: next, published_at: next ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
    }).eq("id", post.id);
    if (error) { toast({ title: "Publication status could not be changed", description: error.message, variant: "destructive" }); return; }
    toast({ title: next ? "Article published" : "Article unpublished" }); await load();
  };
  const remove = async (post: BlogPost) => {
    if (!window.confirm(`Permanently delete “${post.title}”? This cannot be undone.`)) return;
    const { error } = await supabase.from("blog_posts").delete().eq("id", post.id);
    if (error) { toast({ title: "Article could not be deleted", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Article deleted" }); await load();
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold"><FileText className="h-6 w-6" /> Website Blog</h1>
        <p className="text-sm text-muted-foreground">Create, edit, publish and manage public website articles and SEO metadata.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
        <Button onClick={() => { reset(); setEditing(true); }}><Plus className="mr-2 h-4 w-4" />New article</Button></div>
    </div>
    {editing && <Card><CardHeader><CardTitle>{editingId ? "Edit article" : "New article draft"}</CardTitle></CardHeader><CardContent className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2"><Label>Article title *</Label><Input value={draft.title} onChange={e => setDraft(v => ({ ...v, title: e.target.value, slug: v.slug || slugify(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>URL slug *</Label><Input value={draft.slug} onChange={e => setDraft(v => ({ ...v, slug: slugify(e.target.value) }))} /></div>
        <div className="space-y-2"><Label>Category</Label><Input value={draft.category} onChange={e => setDraft(v => ({ ...v, category: e.target.value }))} /></div>
        <div className="space-y-2"><Label>Author display name</Label><Input value={draft.author_name} onChange={e => setDraft(v => ({ ...v, author_name: e.target.value }))} /></div>
      </div>
      <div className="space-y-2"><Label>Short excerpt</Label><Textarea rows={2} value={draft.excerpt ?? ""} onChange={e => setDraft(v => ({ ...v, excerpt: e.target.value }))} /></div>
      <div className="space-y-2"><Label>Article content *</Label><Textarea rows={12} value={draft.content} onChange={e => setDraft(v => ({ ...v, content: e.target.value }))} placeholder="Write the full article. Line breaks are preserved on the public page." /></div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2"><Label>Cover image URL</Label><Input value={draft.cover_image ?? ""} onChange={e => setDraft(v => ({ ...v, cover_image: e.target.value }))} placeholder="https://..." />{draft.cover_image && <img src={draft.cover_image} alt="Cover preview" className="h-32 w-full rounded-lg object-cover" />}</div>
        <div className="space-y-2"><Label>Tags (comma separated)</Label><Input value={draft.tags.join(", ")} onChange={e => setDraft(v => ({ ...v, tags: e.target.value.split(",") }))} />
          <Label>SEO title</Label><Input value={draft.meta_title ?? ""} onChange={e => setDraft(v => ({ ...v, meta_title: e.target.value }))} />
          <Label>SEO description</Label><Textarea rows={2} value={draft.meta_description ?? ""} onChange={e => setDraft(v => ({ ...v, meta_description: e.target.value }))} /></div>
      </div>
      <div className="flex items-center gap-3 rounded-lg border p-3"><Switch checked={draft.is_published} onCheckedChange={value => setDraft(v => ({ ...v, is_published: value }))} /><div><p className="text-sm font-medium">Publish on website</p><p className="text-xs text-muted-foreground">Unpublished articles remain visible only in this ERP.</p></div></div>
      <div className="flex gap-2"><Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save article"}</Button><Button variant="outline" onClick={reset} disabled={saving}>Cancel</Button></div>
    </CardContent></Card>}
    <div className="relative max-w-md"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search articles…" value={search} onChange={e => setSearch(e.target.value)} /></div>
    {loading ? <p className="py-10 text-center text-muted-foreground">Loading articles…</p> : filtered.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No articles found.</CardContent></Card> :
      <div className="grid gap-3">{filtered.map(post => <Card key={post.id}><CardContent className="flex flex-wrap items-center gap-4 p-4">
        {post.cover_image ? <img src={post.cover_image} alt="" className="h-16 w-24 rounded-md object-cover" /> : <div className="flex h-16 w-24 items-center justify-center rounded-md bg-muted"><FileText className="h-6 w-6 text-muted-foreground" /></div>}
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{post.title}</p><Badge variant={post.is_published ? "default" : "secondary"}>{post.is_published ? "Published" : "Draft"}</Badge></div>
          <p className="text-xs text-muted-foreground">/{post.slug} · {post.category} · {post.view_count} views</p></div>
        <Button size="sm" variant="outline" onClick={() => edit(post)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>
        <Button size="sm" variant="outline" onClick={() => void togglePublish(post)}>{post.is_published ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}{post.is_published ? "Unpublish" : "Publish"}</Button>
        <Button size="sm" variant="destructive" onClick={() => void remove(post)}>Delete</Button>
      </CardContent></Card>)}</div>}
  </div>;
}
