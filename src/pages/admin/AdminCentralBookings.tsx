import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { CalendarDays, ClipboardList, RefreshCw, Search, ExternalLink, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

type QueueItem = {
  id: string;
  source: "booking" | "website" | "guest" | "engine";
  reference: string;
  name: string;
  phone: string;
  location: string;
  service: string;
  date: string | null;
  amount: number | null;
  status: string;
  createdAt: string;
  attention: number;
  attentionLabel: string;
  original: any;
};

const priorityFor = (source: QueueItem["source"], status: string) => {
  if (source === "booking") {
    if (status === "pending") return { rank: 0, label: "Awaiting confirmation" };
    if (status === "confirmed") return { rank: 1, label: "Scheduled service" };
    if (status === "completed" || status === "fully_confirmed") return { rank: 2, label: "Completed" };
    return { rank: 3, label: "Closed" };
  }
  if (source === "engine") {\n    if (["submitted", "under_review", "approved", "quote_required", "ready_for_booking"].includes(status)) return { rank: 0, label: "Booking engine action required" };\n    if (["awaiting_customer", "quote_prepared", "customer_accepted"].includes(status)) return { rank: 1, label: "Waiting in booking workflow" };\n    if (status === "converted") return { rank: 2, label: "Converted to booking" };\n    return { rank: 3, label: "Closed" };\n  }\n  if (source === "website") {
    if (status === "received") return { rank: 0, label: "New website request" };
    if (status === "under_review") return { rank: 0, label: "Review required" };
    if (status === "quoted") return { rank: 1, label: "Quotation sent" };
    if (status === "converted") return { rank: 2, label: "Converted to booking" };
    return { rank: 3, label: "Closed" };
  }
  if (status === "pending") return { rank: 0, label: "New guest request" };
  if (status === "under_review" || status === "contacted") return { rank: 1, label: "Follow-up in progress" };
  if (status === "converted_to_lead") return { rank: 2, label: "Linked to CRM" };
  return { rank: 3, label: status === "rejected" ? "Rejected" : "Closed" };
};

const statusLabel = (status: string) => status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const dateLabel = (value: string | null) => {
  if (!value) return "Date not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, "dd MMM yyyy");
};

export default function AdminCentralBookings() {
  const navigate = useNavigate();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [bookingResult, websiteResult, guestResult, engineResult] = await Promise.all([
      supabase.from("bookings").select("id,booking_code,client_name,client_phone,location,service_date,price,status,created_at,services(name,category)").neq("status", "draft").order("created_at", { ascending: false }).limit(500),
      (supabase as any).from("website_service_requests").select("id,request_reference,customer_name,customer_phone,customer_email,service_location,preferred_date,preferred_time,status,created_at,customer_type,instructions,lead_id,website_service_request_items(service_name,quantity)").order("created_at", { ascending: false }).limit(500),
      (supabase as any).from("guest_service_requests").select("id,request_reference,request_type,service_name,customer_name,customer_phone,location,preferred_date,preferred_time,estimated_amount,status,created_at,lead_id").order("created_at", { ascending: false }).limit(500),
    ]);

    const errors = [bookingResult.error, websiteResult.error, guestResult.error, engineResult.error].filter(Boolean);
    if (errors.length) setError(errors.map((e: any) => e.message).join(" · "));

    const bookings: QueueItem[] = (bookingResult.data || []).map((row: any) => {
      const p = priorityFor("booking", row.status);
      return { id: row.id, source: "booking", reference: row.booking_code || "Booking", name: row.client_name, phone: row.client_phone, location: row.location, service: row.services?.name || row.services?.category || "Cleaning service", date: row.service_date, amount: Number(row.price || 0), status: row.status, createdAt: row.created_at, attention: p.rank, attentionLabel: p.label, original: row };
    });
    const website: QueueItem[] = (websiteResult.data || []).map((row: any) => {
      const p = priorityFor("website", row.status);
      const service = (row.website_service_request_items || []).map((item: any) => item.service_name + (Number(item.quantity) > 1 ? " × " + item.quantity : "")).join(", ") || "Website service request";
      return { id: row.id, source: "website", reference: row.request_reference, name: row.customer_name, phone: row.customer_phone, location: row.service_location, service, date: row.preferred_date, amount: null, status: row.status, createdAt: row.created_at, attention: p.rank, attentionLabel: p.label, original: row };
    });
    const guests: QueueItem[] = (guestResult.data || []).map((row: any) => {
      const p = priorityFor("guest", row.status);
      return { id: row.id, source: "guest", reference: row.request_reference, name: row.customer_name, phone: row.customer_phone, location: row.location, service: row.service_name, date: row.preferred_date, amount: Number(row.estimated_amount || 0), status: row.status, createdAt: row.created_at, attention: p.rank, attentionLabel: p.label, original: row };
    });
    const engine: QueueItem[] = (engineResult.data || []).map((row: any) => {\n      const p = priorityFor("engine", row.status);\n      const service = (row.booking_engine_request_items || []).map((item: any) => item.services?.name || "Service").join(", ") || "Booking engine request";\n      return { id: row.id, source: "engine", reference: row.request_number, name: row.customer?.full_name || "Customer", phone: row.customer?.phone || "", location: row.service_location || "", service, date: row.requested_date, amount: null, status: row.status, createdAt: row.submitted_at || row.created_at, attention: p.rank, attentionLabel: p.label, original: row };\n    });\n    setItems([...bookings, ...website, ...guests, ...engine].sort((a, b) => a.attention - b.attention || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const sourceMatch = view === "all" || (view === "attention" ? item.attention === 0 : item.source === view);
      const text = [item.reference, item.name, item.phone, item.location, item.service, item.status].filter(Boolean).join(" ").toLowerCase();
      return sourceMatch && (!term || text.includes(term));
    });
  }, [items, search, view]);

  const attentionCount = items.filter((item) => item.attention === 0).length;
  const openItem = (item: QueueItem) => {
    if (item.source === "booking") navigate("/admin/bookings/" + item.id);
    else navigate("/admin/bookings/request/" + item.source + "/" + item.id);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Central Bookings</h1>
          <p className="text-sm text-muted-foreground">Operational bookings and incoming website and guest requests in one workspace.</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">All records</p><p className="mt-1 text-2xl font-bold">{items.length}</p></CardContent></Card>
        <Card className={attentionCount ? "border-amber-300" : ""}><CardContent className="p-4"><p className="text-xs text-muted-foreground">Needs attention</p><p className="mt-1 text-2xl font-bold">{attentionCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Website requests</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "website").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Guest requests</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "guest").length}</p></CardContent></Card>\n        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Booking engine requests</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "engine").length}</p></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search booking, reference, customer, phone or location..." className="pl-9" />
        </div>
        <Select value={view} onValueChange={setView}>
          <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All records</SelectItem>
            <SelectItem value="attention">Needs attention first</SelectItem>
            <SelectItem value="booking">Operational bookings</SelectItem>
            <SelectItem value="website">Website requests</SelectItem>
            <SelectItem value="guest">Guest requests</SelectItem>\n            <SelectItem value="engine">Booking engine</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {loading ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading central bookings…</CardContent></Card> :
        filtered.length === 0 ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No records match this view.</CardContent></Card> :
        <div className="space-y-3">
          {filtered.map((item) => (
            <Card key={item.source + ":" + item.id} className={item.attention === 0 ? "border-amber-200" : ""}>
              <CardContent className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.reference}</span>
                      <Badge variant="outline">{item.source === "booking" ? "Operational booking" : item.source === "website" ? "Website request" : item.source === "guest" ? "Guest request" : "Booking engine request"}</Badge>
                      <Badge variant={item.attention === 0 ? "destructive" : "secondary"}>{item.attentionLabel}</Badge>
                      <Badge variant="outline">{statusLabel(item.status)}</Badge>
                    </div>
                    <div className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      <div><p className="font-medium">{item.name || "Customer name not provided"}</p><p className="text-muted-foreground">{item.phone || "No phone supplied"}</p></div>
                      <div><p className="font-medium">{item.service}</p><p className="text-muted-foreground">{item.location || "Location not supplied"}</p></div>
                      <div><p className="flex items-center gap-1 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(item.date)}</p><p className="text-xs text-muted-foreground">Received {item.createdAt ? format(new Date(item.createdAt), "dd MMM yyyy · h:mm a") : "—"}</p></div>
                    </div>
                    {item.source === "website" && String(item.original.instructions || "").toUpperCase().includes("SYSTEM TEST ONLY") && <Badge variant="destructive">TEST RECORD — DO NOT CONTACT</Badge>}
                  </div>
                  <Button size="sm" onClick={() => openItem(item)} className="shrink-0">
                    <ExternalLink className="mr-2 h-4 w-4" /> View Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      }
      <p className="text-xs text-muted-foreground">Requests remain requests until processed. They are not automatically converted into operational bookings.</p>
    </div>
  );
}
