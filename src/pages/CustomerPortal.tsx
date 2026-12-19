import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Award, Building2, CalendarDays, FileText, Gift, Home, LogOut, MessageCircle, Package, Settings, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;
type Row = Record<string, any>;
const sections = [
  { id: "dashboard", label: "Overview", icon: Home },
  { id: "bookings", label: "Bookings & Requests", icon: CalendarDays },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "rewards", label: "Rewards", icon: Gift },
  { id: "properties", label: "Properties", icon: Building2 },
  { id: "assets", label: "Home Assets", icon: Package },
  { id: "profile", label: "My Profile", icon: UserRound },
] as const;

const money = (value: unknown) => `KES ${Number(value ?? 0).toLocaleString()}`;
const date = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString() : "—";

export default function CustomerPortal() {
  const { user, loading: authLoading, customerClient, profile, roles, signOut, refreshProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname.split("/")[2] || "dashboard";
  const [data, setData] = useState<{ bookings: Row[]; requests: Row[]; invoices: Row[]; quotations: Row[]; loyalty: Row | null; properties: Row[]; assets: Row[] }>({
    bookings: [], requests: [], invoices: [], quotations: [], loyalty: null, properties: [], assets: [],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ full_name: "", phone: "", address: "", county: "", notes: "" });

  useEffect(() => {
    if (authLoading) return;
    if (!user) { navigate(`/auth?next=${encodeURIComponent(location.pathname)}`, { replace: true }); return; }
    if (roles.length) { navigate(roles.includes("admin") || roles.includes("super_admin") ? "/admin" : "/agent", { replace: true }); }
  }, [authLoading, user, roles, navigate, location.pathname]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [bookingResult, requestResult, invoiceResult, quoteResult, loyaltyResult, propertyResult, assetResult] = await Promise.all([
      customerClient?.id ? db.from("bookings").select("*, services(name)").eq("client_id", customerClient.id).order("service_date", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      db.from("website_service_requests").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
      customerClient?.id ? db.from("invoices").select("*").eq("client_id", customerClient.id).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      customerClient?.id ? db.from("quotations").select("*").eq("client_id", customerClient.id).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      db.from("customer_loyalty_accounts").select("*").eq("user_id", user.id).maybeSingle(),
      db.from("customer_properties").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      db.from("customer_property_assets").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    setData({
      bookings: bookingResult.data ?? [], requests: requestResult.data ?? [],
      invoices: invoiceResult.data ?? [], quotations: quoteResult.data ?? [],
      loyalty: loyaltyResult.data ?? null, properties: propertyResult.data ?? [], assets: assetResult.data ?? [],
    });
    setLoading(false);
  }, [user, customerClient?.id]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    setForm({
      full_name: customerClient?.full_name ?? profile?.full_name ?? user?.user_metadata?.full_name ?? "",
      phone: customerClient?.phone ?? profile?.phone ?? user?.user_metadata?.phone ?? "",
      address: customerClient?.location ?? profile?.town_estate ?? "",
      county: (customerClient as any)?.county ?? "",
      notes: "",
    });
  }, [customerClient, profile, user]);

  const currentTier = data.loyalty?.membership_tier ?? "Silver";
  const points = Number(data.loyalty?.points_balance ?? 0);
  const spend = Number(data.loyalty?.lifetime_spend ?? customerClient?.total_spend ?? 0);
  const title = sections.find((section) => section.id === active)?.label ?? "Overview";

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    if (!form.full_name.trim() || !form.phone.trim()) {
      toast({ title: "Name and phone are required", variant: "destructive" });
      return;
    }
    setSaving(true);
    let result;
    if (customerClient?.id) {
      result = await db.from("clients").update({
        full_name: form.full_name.trim(), phone: form.phone.trim(),
        whatsapp_number: form.phone.trim(), location: form.address.trim(),
        county: form.county.trim(), notes: form.notes.trim() || null,
      }).eq("id", customerClient.id);
    } else {
      const { data: existing } = await db.from("clients").select("id").eq("phone", form.phone.trim()).maybeSingle();
      if (existing?.id) {
        result = await db.from("clients").update({ user_id: user.id, full_name: form.full_name.trim(), whatsapp_number: form.phone.trim(), location: form.address.trim(), county: form.county.trim() }).eq("id", existing.id);
      } else {
        result = await db.from("clients").insert({
          full_name: form.full_name.trim(), phone: form.phone.trim(), whatsapp_number: form.phone.trim(),
          location: form.address.trim(), county: form.county.trim(), notes: form.notes.trim() || null,
          status: "new", created_by: user.id, created_by_role: "customer", user_id: user.id,
        });
      }
    }
    setSaving(false);
    if (result?.error) {
      toast({ title: "Profile could not be saved", description: result.error.message, variant: "destructive" });
      return;
    }
    await refreshProfile();
    await load();
    toast({ title: "Profile updated" });
  };

  const signOutNow = async () => { await signOut(); navigate("/auth", { replace: true }); };
  const stats = useMemo(() => [
    { label: "Bookings", value: data.bookings.length },
    { label: "Service requests", value: data.requests.length },
    { label: "Loyalty points", value: points },
    { label: "Lifetime spend", value: money(spend) },
  ], [data, points, spend]);

  if (authLoading || (loading && !user)) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading your member portal…</div>;
  if (!user || roles.length) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Opening your account…</div>;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/portal" className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><Sparkles className="h-4 w-4 text-amber-300" /></span><span><span className="block text-sm font-semibold">Concept Cleaning</span><span className="block text-[10px] uppercase tracking-[0.18em] text-white/65">Member Portal</span></span></Link>
          <div className="flex items-center gap-3"><span className="hidden text-right sm:block"><span className="block text-xs text-white/65">{currentTier} Member</span><span className="block text-sm font-medium">{customerClient?.full_name ?? user.email}</span></span><Button variant="ghost" size="icon" className="text-white hover:bg-white/10" onClick={signOutNow} aria-label="Sign out"><LogOut className="h-4 w-4" /></Button></div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[230px_1fr]">
        <aside className="h-fit rounded-2xl border bg-card p-2 lg:sticky lg:top-5">
          <nav className="flex gap-1 overflow-x-auto lg:flex-col">
            {sections.map(({ id, label, icon: Icon }) => <Link key={id} to={id === "dashboard" ? "/portal" : `/portal/${id}`} className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition lg:w-full ${active === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><Icon className="h-4 w-4" />{label}</Link>)}
          </nav>
        </aside>
        <main className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Customer account</p><h1 className="mt-1 text-2xl font-bold text-primary">{title}</h1></div><a href="https://wa.me/254796563741?text=Hello%20Concept%20Cleaning%2C%20I%20need%20assistance%20with%20my%20account." target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><MessageCircle className="h-4 w-4" /> Concierge support</a></div>
          {active === "dashboard" && <>
            <section className="rounded-3xl bg-gradient-to-br from-primary to-primary/80 p-6 text-primary-foreground sm:p-8"><p className="text-xs uppercase tracking-[0.2em] text-amber-300">Concept Concierge</p><h2 className="mt-2 text-2xl font-bold sm:text-3xl">Welcome, {(customerClient?.full_name ?? profile?.full_name ?? user.email ?? "Member").split(" ")[0]}</h2><p className="mt-2 max-w-xl text-sm text-white/75">Your service history, requests, documents and home-care details in one place.</p><div className="mt-6 flex flex-wrap gap-3"><Link to="/portal/bookings" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-primary">View bookings</Link><Link to="/portal/profile" className="rounded-lg border border-white/30 px-4 py-2 text-sm">Complete profile</Link></div></section>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat) => <div key={stat.label} className="rounded-2xl border bg-card p-4"><p className="text-xs text-muted-foreground">{stat.label}</p><p className="mt-2 text-2xl font-bold text-primary">{stat.value}</p></div>)}</section>
            <section className="grid gap-4 md:grid-cols-2"><div className="rounded-2xl border bg-card p-5"><h3 className="font-semibold">Recent service requests</h3>{data.requests.slice(0,4).map((item) => <div key={item.id} className="mt-3 flex justify-between gap-3 border-t pt-3 text-sm"><span>{item.request_reference ?? "Service request"}</span><span className="text-muted-foreground">{String(item.status ?? "received").replaceAll("_"," ")}</span></div>)}{!data.requests.length && <p className="mt-3 text-sm text-muted-foreground">Your submitted requests will appear here.</p>}</div><div className="rounded-2xl border bg-card p-5"><h3 className="font-semibold">Membership</h3><p className="mt-2 text-2xl font-bold text-primary">{currentTier}</p><p className="text-sm text-muted-foreground">{points.toLocaleString()} loyalty points</p><p className="mt-3 text-sm text-muted-foreground">Lifetime spend: {money(spend)}</p></div></section>
          </>}
          {active === "bookings" && <section className="space-y-4"><div className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Service requests</h2>{loading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p> : data.requests.length ? data.requests.map((item) => <article key={item.id} className="mt-3 rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{item.request_reference ?? "Service request"}</strong><span className="text-xs capitalize text-muted-foreground">{String(item.status ?? "received").replaceAll("_"," ")}</span></div><p className="mt-1 text-xs text-muted-foreground">{date(item.created_at)} · {item.service_location ?? "Location to be confirmed"}</p></article>) : <p className="mt-3 text-sm text-muted-foreground">No service requests found.</p>}</div><div className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Confirmed bookings</h2>{data.bookings.map((item) => <article key={item.id} className="mt-3 flex flex-wrap justify-between gap-3 border-t pt-3 text-sm"><span>{item.services?.name ?? "Cleaning service"} · {item.booking_code ?? item.id.slice(0,8)}</span><span className="text-muted-foreground">{date(item.service_date)} · {item.status}</span></article>)}{!data.bookings.length && <p className="mt-3 text-sm text-muted-foreground">No bookings recorded yet.</p>}</div></section>}
          {active === "documents" && <section className="space-y-4">{[["Invoices",data.invoices,"invoice_number"],["Quotations",data.quotations,"quotation_number"]].map(([label,items,key]: any) => <div key={label} className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">{label}</h2>{items.length ? items.map((item: Row) => <div key={item.id} className="mt-3 flex flex-wrap justify-between gap-3 border-t pt-3 text-sm"><span>{item[key] ?? label.slice(0,-1)}</span><span className="text-muted-foreground">{money(item.amount ?? item.total_amount)} · {item.status ?? "—"}</span></div>) : <p className="mt-3 text-sm text-muted-foreground">No {label.toLowerCase()} available yet.</p>}</div>)}</section>}
          {active === "rewards" && <section className="rounded-2xl border bg-card p-6"><div className="flex items-center gap-3"><Award className="h-8 w-8 text-amber-500" /><div><p className="text-xs uppercase tracking-widest text-muted-foreground">Membership tier</p><h2 className="text-2xl font-bold text-primary">{currentTier}</h2></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-muted/60 p-4"><p className="text-sm text-muted-foreground">Loyalty points</p><p className="mt-1 text-2xl font-bold">{points.toLocaleString()}</p></div><div className="rounded-xl bg-muted/60 p-4"><p className="text-sm text-muted-foreground">Lifetime spend</p><p className="mt-1 text-2xl font-bold">{money(spend)}</p></div></div><p className="mt-4 text-sm text-muted-foreground">Eligible rewards and membership benefits are confirmed by the Concept Cleaning team.</p></section>}
          {active === "properties" && <section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Saved properties</h2>{data.properties.length ? data.properties.map((item) => <article key={item.id} className="mt-3 border-t pt-3"><p className="font-medium">{item.name}</p><p className="text-sm text-muted-foreground">{item.type ?? "Property"} · {item.county ?? item.estate ?? item.address ?? "No address added"}</p></article>) : <p className="mt-3 text-sm text-muted-foreground">No saved properties yet. Add your property details through your profile or contact the concierge team.</p>}</section>}
          {active === "assets" && <section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Home assets</h2>{data.assets.length ? data.assets.map((item) => <article key={item.id} className="mt-3 border-t pt-3"><p className="font-medium">{item.name}</p><p className="text-sm text-muted-foreground">{item.category ?? item.type ?? "Asset"} · {item.room ?? "Room not specified"}</p></article>) : <p className="mt-3 text-sm text-muted-foreground">No saved assets yet.</p>}</section>}
          {active === "profile" && <form onSubmit={saveProfile} className="max-w-2xl space-y-4 rounded-2xl border bg-card p-5"><div><label className="mb-1 block text-xs font-medium text-muted-foreground">Email</label><Input value={user.email ?? ""} disabled /></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-1 block text-xs font-medium text-muted-foreground">Full name</label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required /></div><div><label className="mb-1 block text-xs font-medium text-muted-foreground">Phone</label><Input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></div></div><div><label className="mb-1 block text-xs font-medium text-muted-foreground">Address / Estate</label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div><div><label className="mb-1 block text-xs font-medium text-muted-foreground">County</label><Input value={form.county} onChange={(e) => setForm({ ...form, county: e.target.value })} /></div><div><label className="mb-1 block text-xs font-medium text-muted-foreground">Notes</label><Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div><Button type="submit" disabled={saving}>{saving ? "Saving…" : customerClient ? "Save profile" : "Create customer profile"}</Button></form>}
          {active !== "dashboard" && !sections.some((section) => section.id === active) && <p className="rounded-xl border p-5 text-sm text-muted-foreground">This portal section is not available.</p>}
          {loading && <p className="text-xs text-muted-foreground">Refreshing your account information…</p>}
        </main>
      </div>
      <footer className="border-t py-5 text-center text-xs text-muted-foreground">Concept Cleaning Services · Secure customer portal</footer>
    </div>
  );
}
