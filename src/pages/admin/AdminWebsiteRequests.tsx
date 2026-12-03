import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ClipboardList, ExternalLink, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

const statusLabels: Record<string, string> = {
  received: "Received",
  under_review: "Under review",
  quoted: "Quotation sent",
  converted: "Converted to booking",
  closed: "Closed",
};

const AdminWebsiteRequests = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await (supabase as any)
      .from("website_service_requests")
      .select("id,request_reference,lead_id,customer_type,customer_name,customer_phone,customer_email,service_location,property_type,property_name,preferred_date,preferred_time,payment_preference,instructions,selected_assets,status,created_at,website_service_request_items(service_name,quantity)")
      .order("created_at", { ascending: false })
      .limit(300);

    if (queryError) {
      setError(queryError.message || "Unable to load website requests.");
      setRows([]);
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus = statusFilter === "all" || row.status === statusFilter;
      const services = (row.website_service_request_items ?? []).map((item: any) => item.service_name).join(" ");
      const haystack = [
        row.request_reference, row.customer_name, row.customer_phone,
        row.customer_email, row.service_location, services, row.instructions,
      ].filter(Boolean).join(" ").toLowerCase();
      return matchesStatus && (!term || haystack.includes(term));
    });
  }, [rows, search, statusFilter]);

  const needsReview = rows.filter((row) => ["received", "under_review"].includes(row.status)).length;
  const quoted = rows.filter((row) => row.status === "quoted").length;

  const statusVariant = (status: string) => {
    if (status === "closed") return "secondary" as const;
    if (status === "quoted" || status === "converted") return "default" as const;
    return "outline" as const;
  };

  const formatDate = (value: string | null, fallback = "Flexible") => {
    if (!value) return fallback;
    const parsed = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
    return Number.isNaN(parsed.getTime()) ? fallback : format(parsed, "dd MMM yyyy");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Website Requests</h1>
          <p className="text-sm text-muted-foreground">New customer requests received from the public website.</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={"mr-2 h-4 w-4 " + (loading ? "animate-spin" : "")} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total requests</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{rows.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Needs attention</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{needsReview}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Quotation sent</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{quoted}</div></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, customer, phone or service..." className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-52"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="received">Received</SelectItem>
            <SelectItem value="under_review">Under review</SelectItem>
            <SelectItem value="quoted">Quotation sent</SelectItem>
            <SelectItem value="converted">Converted to booking</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && <Card><CardContent className="p-4 text-sm text-destructive">{error}</CardContent></Card>}

      <div className="space-y-3">
        {loading && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading website requests…</CardContent></Card>}
        {!loading && !filtered.length && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No website requests match this view.</CardContent></Card>}
        {filtered.map((row) => {
          const items = row.website_service_request_items ?? [];
          const isTest = String(row.instructions || "").toUpperCase().includes("SYSTEM TEST ONLY");
          const serviceSummary = items.map((item: any) => item.service_name + (item.quantity > 1 ? " × " + item.quantity : "")).join(", ") || "Service details unavailable";
          return (
            <Card key={row.id}>
              <CardContent className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{row.request_reference}</span>
                      <Badge variant={statusVariant(row.status)}>{statusLabels[row.status] || row.status}</Badge>
                      <Badge variant="outline">{row.customer_type === "registered" ? "Registered customer" : "Guest"}</Badge>
                      {isTest && <Badge variant="destructive">TEST RECORD — DO NOT CONTACT</Badge>}
                    </div>
                    <div className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                      <div><p className="font-medium">{row.customer_name}</p><p className="text-muted-foreground">{row.customer_phone}{row.customer_email ? " · " + row.customer_email : ""}</p></div>
                      <div><p className="font-medium">{serviceSummary}</p><p className="text-muted-foreground">{row.property_type || "Property"}{row.property_name ? " · " + row.property_name : ""}</p></div>
                      <div><p className="text-muted-foreground">Location</p><p>{row.service_location || "Not supplied"}</p></div>
                      <div><p className="text-muted-foreground">Preferred service date</p><p>{formatDate(row.preferred_date)}{row.preferred_time ? " · " + row.preferred_time : ""}</p></div>
                    </div>
                    {row.instructions && <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">{row.instructions}</p>}
                    <p className="text-xs text-muted-foreground">Received {row.created_at ? format(new Date(row.created_at), "dd MMM yyyy · h:mm a") : "—"} · {(row.selected_assets ?? []).length} selected assets · Payment preference: {row.payment_preference || "Not specified"}</p>
                  </div>
                  <Button size="sm" onClick={() => row.lead_id && navigate("/admin/leads/" + row.lead_id)} disabled={!row.lead_id}>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Open CRM lead
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};

export default AdminWebsiteRequests;
