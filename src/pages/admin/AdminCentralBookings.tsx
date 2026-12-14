import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Archive, ArchiveRestore, CalendarDays, ExternalLink, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

type QueueSource = "booking" | "website" | "guest" | "engine";
type QueueItemRecord = {
  archived_at?: string | null;
  price?: number | null;
  amount_paid?: number | null;
  commission_created?: boolean | null;
  instructions?: string | null;
  bundle_snapshot?: any;
  lead_id?: string | null;
  converted_booking_id?: string | null;
  quotation_id?: string | null;
};

type QueueItem = {
  id: string;
  source: QueueSource;
  reference: string;
  name: string;
  phone: string;
  location: string;
  service: string;
  date: string | null;
  status: string;
  createdAt: string;
  attention: number;
  attentionLabel: string;
  original: QueueItemRecord;
};

const priorityFor = (source: QueueSource, status: string) => {
  if (source === "booking") {
    if (status === "pending") return { rank: 0, label: "Awaiting confirmation" };
    if (status === "confirmed") return { rank: 1, label: "Scheduled service" };
    if (status === "fully_confirmed") return { rank: 1, label: "Confirmed · service pending" };
    if (status === "completed") return { rank: 2, label: "Completed" };
    return { rank: 3, label: "Closed" };
  }
  if (source === "website") {
    if (status === "received" || status === "under_review") return { rank: 0, label: "Needs administrator review" };
    if (status === "quoted") return { rank: 1, label: "Quotation sent" };
    if (status === "converted") return { rank: 2, label: "Converted to booking" };
    return { rank: 3, label: "Closed" };
  }
  if (source === "guest") {
    if (status === "pending" || status === "under_review" || status === "contacted") return { rank: 0, label: "Needs follow-up" };
    if (status === "converted_to_lead") return { rank: 2, label: "Linked to CRM" };
    return { rank: 3, label: status === "rejected" ? "Rejected" : "Closed" };
  }
  if (["submitted", "under_review", "approved", "quote_required", "ready_for_booking"].includes(status)) return { rank: 0, label: "Booking engine action required" };
  if (["awaiting_customer", "quote_prepared", "customer_accepted"].includes(status)) return { rank: 1, label: "Waiting in booking workflow" };
  if (status === "converted") return { rank: 2, label: "Converted to booking" };
  return { rank: 3, label: "Closed" };
};

const statusLabel = (status: string) => String(status || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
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
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [archivingKey, setArchivingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [bookingResult, websiteResult, guestResult, engineResult] = await Promise.all([
      supabase.from("bookings").select("id,booking_code,client_name,client_phone,location,service_date,price,amount_paid,status,created_at,archived_at,archive_reason,commission_created,services(name,category)").neq("status", "draft").order("created_at", { ascending: false }).limit(500),
      (supabase as any).from("website_service_requests").select("id,request_reference,customer_name,customer_phone,customer_email,service_location,preferred_date,preferred_time,status,created_at,customer_type,instructions,lead_id,bundle_offer_id,bundle_snapshot,website_service_request_items(service_name,quantity)").order("created_at", { ascending: false }).limit(500),
      (supabase as any).from("guest_service_requests").select("id,request_reference,request_type,service_name,customer_name,customer_phone,location,preferred_date,preferred_time,estimated_amount,status,created_at,lead_id").order("created_at", { ascending: false }).limit(500),
      (supabase as any).from("booking_engine_requests").select("id,request_number,status,requested_date,requested_time,service_location,customer_notes,original_customer_request,created_at,submitted_at,converted_booking_id,quotation_id,lead_id,customer:clients(full_name,phone),booking_engine_request_items(quantity,services(name,category))").neq("status", "draft").order("created_at", { ascending: false }).limit(500),
    ]);

    const errors = [bookingResult.error, websiteResult.error, guestResult.error, engineResult.error].filter(Boolean);
    if (errors.length) setError(errors.map((e: any) => e.message).join(" · "));

    const bookings: QueueItem[] = (bookingResult.data || []).map((row: any) => {
      const priority = priorityFor("booking", row.status);
      return { id: row.id, source: "booking", reference: row.booking_code || "Booking", name: row.client_name, phone: row.client_phone, location: row.location, service: row.services?.name || row.services?.category || "Cleaning service", date: row.service_date, status: row.status, createdAt: row.created_at, attention: priority.rank, attentionLabel: priority.label, original: row };
    });
    const website: QueueItem[] = (websiteResult.data || []).map((row: any) => {
      const priority = priorityFor("website", row.status);
      const serviceLines = (row.website_service_request_items || []).map((item: any) => item.service_name + (Number(item.quantity) > 1 ? " × " + item.quantity : "")).join(", ");
      const service = [row.bundle_snapshot?.title ? "Package: " + row.bundle_snapshot.title : null, serviceLines].filter(Boolean).join(" · ") || "Website service request";
      return { id: row.id, source: "website", reference: row.request_reference, name: row.customer_name, phone: row.customer_phone, location: row.service_location, service, date: row.preferred_date, status: row.status, createdAt: row.created_at, attention: priority.rank, attentionLabel: priority.label, original: row };
    });
    const guests: QueueItem[] = (guestResult.data || []).map((row: any) => {
      const priority = priorityFor("guest", row.status);
      return { id: row.id, source: "guest", reference: row.request_reference, name: row.customer_name, phone: row.customer_phone, location: row.location, service: row.service_name, date: row.preferred_date, status: row.status, createdAt: row.created_at, attention: priority.rank, attentionLabel: priority.label, original: row };
    });
    const engine: QueueItem[] = (engineResult.data || []).map((row: any) => {
      const priority = priorityFor("engine", row.status);
      const service = (row.booking_engine_request_items || []).map((item: any) => item.services?.name || "Service").join(", ") || "Booking engine request";
      return { id: row.id, source: "engine", reference: row.request_number, name: row.customer?.full_name || "Customer", phone: row.customer?.phone || "", location: row.service_location || "", service, date: row.requested_date, status: row.status, createdAt: row.created_at, attention: priority.rank, attentionLabel: priority.label, original: row };
    });

    setItems([...bookings, ...website, ...guests, ...engine].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const isArchived = item.source === "booking" && !!item.original.archived_at;
      const total = Number(item.original.price || 0);
      const paid = Number(item.original.amount_paid || 0);
      const paymentCategory = paid >= total && total > 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
      const sourceMatch = view === "all"
        ? !isArchived
        : view === "attention"
          ? !isArchived && item.attention === 0
          : view === "archived"
            ? isArchived
            : view === "completed_paid"
              ? item.source === "booking" && !isArchived && item.status === "completed" && paymentCategory === "paid"
              : view === "completed_partial"
                ? item.source === "booking" && !isArchived && item.status === "completed" && paymentCategory === "partial"
                : view === "completed_unpaid"
                  ? item.source === "booking" && !isArchived && item.status === "completed" && paymentCategory === "unpaid"
                  : item.source === view;
      const searchable = [item.reference, item.name, item.phone, item.location, item.service, item.status].filter(Boolean).join(" ").toLowerCase();
      return sourceMatch && (!term || searchable.includes(term));
    });
  }, [items, search, view]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const attentionCount = items.filter((item) => item.attention === 0).length;
  const openItem = (item: QueueItem) => {
    if (item.source === "booking") navigate("/admin/bookings/" + item.id);
    else navigate("/admin/bookings/request/" + item.source + "/" + item.id);
  };

  const canDelete = (item: QueueItem) => {
    if (item.source === "booking") return ["pending", "cancelled"].includes(item.status) && !item.original.commission_created;
    if (item.source === "website") return ["received", "under_review", "rejected"].includes(item.status) && !item.original.lead_id;
    if (item.source === "guest") return ["pending", "under_review", "contacted", "rejected"].includes(item.status) && !item.original.lead_id;
    return ["submitted", "under_review", "quote_required", "awaiting_customer", "quote_prepared"].includes(item.status) && !item.original.converted_booking_id && !item.original.quotation_id && !item.original.lead_id;
  };

  const archiveBooking = async (item: QueueItem) => {
    if (item.source !== "booking" || item.original.archived_at) return;
    const confirmed = window.confirm("Archive " + item.reference + " for " + (item.name || "this customer") + "? The booking and all linked records will be preserved and can be restored later.");
    if (!confirmed) return;
    setArchivingKey(item.id);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Your admin session could not be verified. Please sign in again.");
      const { data, error: archiveError } = await (supabase as any).from("bookings").update({
        archived_at: new Date().toISOString(),
        archive_reason: "Manually archived by administrator",
        archived_by_user_id: authData.user.id,
      }).eq("id", item.id).is("archived_at", null).select("id").maybeSingle();
      if (archiveError) throw archiveError;
      if (!data) throw new Error("This booking is already archived or has changed. Refresh and try again.");
      await load();
    } catch (err: any) {
      setError("Could not archive " + item.reference + ": " + (err?.message || "Unknown error"));
    } finally {
      setArchivingKey(null);
    }
  };

  const restoreBooking = async (item: QueueItem) => {
    if (item.source !== "booking" || !item.original.archived_at) return;
    const confirmed = window.confirm("Restore " + item.reference + " to active bookings? Its booking ID and linked records will remain unchanged.");
    if (!confirmed) return;
    setArchivingKey(item.id);
    setError("");
    try {
      const { data, error: restoreError } = await (supabase as any).from("bookings").update({
        archived_at: null,
        archive_reason: null,
      }).eq("id", item.id).not("archived_at", "is", null).select("id").maybeSingle();
      if (restoreError) throw restoreError;
      if (!data) throw new Error("This booking is no longer archived. Refresh and try again.");
      await load();
    } catch (err: any) {
      setError("Could not restore " + item.reference + ": " + (err?.message || "Unknown error"));
    } finally {
      setArchivingKey(null);
    }
  };

  const deleteItem = async (item: QueueItem) => {
    if (!canDelete(item)) return;
    const confirmed = window.confirm("Permanently delete " + item.reference + " for " + (item.name || "this customer") + "? This cannot be undone.");
    if (!confirmed) return;
    const key = item.source + ":" + item.id;
    setDeletingKey(key);
    setError("");
    try {
      const table = item.source === "booking" ? "bookings" : item.source === "website" ? "website_service_requests" : item.source === "guest" ? "guest_service_requests" : "booking_engine_requests";
      let query = (supabase as any).from(table).delete().eq("id", item.id);
      if (item.source === "booking") query = query.in("status", ["pending", "cancelled"]).eq("commission_created", false);
      if (item.source === "website") query = query.in("status", ["received", "under_review", "rejected"]).is("lead_id", null);
      if (item.source === "guest") query = query.in("status", ["pending", "under_review", "contacted", "rejected"]).is("lead_id", null);
      if (item.source === "engine") query = query.in("status", ["submitted", "under_review", "quote_required", "awaiting_customer", "quote_prepared"]).is("converted_booking_id", null).is("quotation_id", null).is("lead_id", null);
      const { data, error: deleteError } = await query.select("id").maybeSingle();
      if (deleteError) throw deleteError;
      if (!data) throw new Error("No record was deleted. It may have changed or is protected by a linked workflow.");
      setItems((current) => current.filter((entry) => !(entry.source === item.source && entry.id === item.id)));
    } catch (err: any) {
      setError("Could not delete " + item.reference + ": " + (err?.message || "Unknown error") + ". Database permissions or linked records may prevent deletion.");
    } finally {
      setDeletingKey(null);
    }
  };


  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Central Bookings</h1>
          <p className="text-sm text-muted-foreground">Operational bookings and incoming website, guest and booking-engine requests in one workspace.</p>
        </div>
        <div className="flex gap-2"><Button onClick={() => navigate("/admin/bookings/new")}><Plus className="mr-2 h-4 w-4" />New Booking</Button><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button></div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">All records</p><p className="mt-1 text-2xl font-bold">{items.length}</p></CardContent></Card>
        <Card className={attentionCount ? "border-amber-300" : ""}><CardContent className="p-4"><p className="text-xs text-muted-foreground">Needs attention</p><p className="mt-1 text-2xl font-bold">{attentionCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Website requests</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "website").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Guest requests</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "guest").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Booking engine</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => item.source === "engine").length}</p></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search reference, customer, phone, service or location…" className="pl-9" /></div>
        <Select value={view} onValueChange={(value) => { setView(value); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All active records</SelectItem>
            <SelectItem value="completed_paid">Completed · Paid</SelectItem>
            <SelectItem value="completed_partial">Completed · Partially Paid</SelectItem>
            <SelectItem value="completed_unpaid">Completed · Unpaid</SelectItem>
            <SelectItem value="archived">Archived bookings</SelectItem>
            <SelectItem value="attention">Needs attention first</SelectItem>
            <SelectItem value="booking">Operational bookings</SelectItem>
            <SelectItem value="website">Website requests</SelectItem>
            <SelectItem value="guest">Guest requests</SelectItem>
            <SelectItem value="engine">Booking engine</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {loading ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading central bookings…</CardContent></Card> :
        filtered.length === 0 ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No records match this view.</CardContent></Card> :
        <div className="space-y-3">
          {visibleItems.map((item) => (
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
                      <div>
                        <p className="font-medium">{item.service}</p>
                        {item.source === "website" && (item.original.bundle_snapshot?.items ?? []).some((line: any) => line.complimentary) && (
                          <p className="text-xs font-medium text-emerald-700">
                            Complimentary: {(item.original.bundle_snapshot.items ?? []).filter((line: any) => line.complimentary).map((line: any) => line.label || line.catalogue_name).join(", ")} · KES 0
                          </p>
                        )}
                        {item.source === "website" && Number(item.original.bundle_snapshot?.savings ?? 0) > 0 && <p className="text-xs font-bold text-emerald-700">Customer saves KES {Number(item.original.bundle_snapshot.savings).toLocaleString("en-KE")}</p>}
                        <p className="text-muted-foreground">{item.location || "Location not supplied"}</p>
                      </div>
                      <div><p className="flex items-center gap-1 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(item.date)}</p><p className="text-xs text-muted-foreground">Received {item.createdAt ? format(new Date(item.createdAt), "dd MMM yyyy · h:mm a") : "—"}</p></div>
                    </div>
                    {item.source === "website" && String(item.original.instructions || "").toUpperCase().includes("SYSTEM TEST ONLY") && <Badge variant="destructive">TEST RECORD — DO NOT CONTACT</Badge>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" onClick={() => openItem(item)}><ExternalLink className="mr-2 h-4 w-4" />View Details</Button>{item.source === "booking" && (item.original.archived_at ? <Button size="sm" variant="outline" onClick={() => restoreBooking(item)} disabled={archivingKey === item.id}><ArchiveRestore className="mr-2 h-4 w-4" />{archivingKey === item.id ? "Restoring…" : "Restore"}</Button> : <Button size="sm" variant="outline" onClick={() => archiveBooking(item)} disabled={archivingKey === item.id}><Archive className="mr-2 h-4 w-4" />{archivingKey === item.id ? "Archiving…" : "Archive"}</Button>)}{item.source !== "booking" && canDelete(item) && <Button size="sm" variant="destructive" onClick={() => deleteItem(item)} disabled={deletingKey === item.source + ":" + item.id}><Trash2 className="mr-2 h-4 w-4" />{deletingKey === item.source + ":" + item.id ? "Deleting…" : "Delete"}</Button>}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      }
      {filtered.length > 0 && <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} records · 5 per page</p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1}>Previous</Button>
          <span className="min-w-16 text-center text-sm">Page {currentPage} of {pageCount}</span>
          <Button size="sm" variant="outline" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage >= pageCount}>Next</Button>
        </div>
      </div>}
      <p className="text-xs text-muted-foreground">Incoming requests remain requests until processed. They are not automatically converted into operational bookings.</p>
    </div>
  );
}
