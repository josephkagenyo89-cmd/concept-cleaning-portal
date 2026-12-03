import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { RefreshCw, Save, Globe, FileText } from "lucide-react";

type ContentRow = { id: string; content_key: string; content: Record<string, unknown>; is_published: boolean; updated_at: string };
const sections = [
  { key: "homepage", label: "Homepage", description: "Hero, service headings, trust stats, testimonials, and final call to action." },
  { key: "about", label: "About page", description: "Company introduction, mission, vision, and reasons clients choose Concept." },
];

export default function WebsiteContentAdmin() {
  const { user } = useAuth();
  const [rows, setRows] = useState<ContentRow[]>([]);
  const [selected, setSelected] = useState("homepage");
  const [json, setJson] = useState("{}");
  const [published, setPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("website_content").select("*").order("content_key");
    if (error) {
      toast({ title: "Could not load website content", description: error.message, variant: "destructive" });
      setRows([]);
    } else {
      const next = (data ?? []) as ContentRow[];
      setRows(next);
      const row = next.find((item) => item.content_key === selected);
      if (row) {
        setJson(JSON.stringify(row.content ?? {}, null, 2));
        setPublished(row.is_published);
        setUpdatedAt(row.updated_at);
      }
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const row = rows.find((item) => item.content_key === selected);
    if (row) {
      setJson(JSON.stringify(row.content ?? {}, null, 2));
      setPublished(row.is_published);
      setUpdatedAt(row.updated_at);
    }
  }, [selected, rows]);

  const save = async () => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(json);
      if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error("The content must be a JSON object.");
    } catch (error) {
      toast({ title: "Invalid content JSON", description: error instanceof Error ? error.message : "Check the JSON syntax.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.from("website_content").upsert({
      content_key: selected,
      content: parsed,
      is_published: published,
      updated_by: user?.id ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "content_key" }).select("*").single();
    if (error) {
      toast({ title: "Could not save website content", description: error.message, variant: "destructive" });
    } else {
      setRows((current) => [...current.filter((row) => row.content_key !== selected), data as ContentRow]);
      setUpdatedAt(data.updated_at);
      toast({ title: "Website content saved", description: published ? "Changes are now available to website visitors." : "This section is saved as unpublished." });
    }
    setSaving(false);
  };

  const active = sections.find((section) => section.key === selected)!;
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Globe className="h-6 w-6" /> Website Content</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage the public website copy without changing its design or layout.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">Content sections</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {sections.map((section) => (
              <Button key={section.key} variant={selected === section.key ? "default" : "ghost"} className="w-full justify-start" onClick={() => setSelected(section.key)}>
                <FileText className="h-4 w-4 mr-2" /> {section.label}
              </Button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div><CardTitle>{active.label}</CardTitle><p className="text-sm text-muted-foreground mt-1">{active.description}</p></div>
              <Badge variant={published ? "default" : "secondary"}>{published ? "Published" : "Hidden"}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? <p className="text-sm text-muted-foreground">Loading content…</p> : (
              <>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div><Label htmlFor="publish-content">Visible on public website</Label><p className="text-xs text-muted-foreground">Turn off to hide this section's database content and use the page fallback.</p></div>
                  <Switch id="publish-content" checked={published} onCheckedChange={setPublished} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="website-content-json">Content data (JSON)</Label>
                  <Textarea id="website-content-json" value={json} onChange={(event) => setJson(event.target.value)} className="min-h-[480px] font-mono text-xs leading-relaxed" spellCheck={false} />
                  <p className="text-xs text-muted-foreground">Edit the text values and arrays while keeping valid JSON syntax. Existing website styling, images, buttons, and booking links remain unchanged.</p>
                </div>
                {updatedAt && <p className="text-xs text-muted-foreground">Last saved: {new Date(updatedAt).toLocaleString()}</p>}
                <div className="flex justify-end"><Button onClick={() => void save()} disabled={saving}><Save className="h-4 w-4 mr-2" />{saving ? "Saving…" : "Save website content"}</Button></div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
