import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Archive, ArchiveRestore, CalendarDays, ExternalLink, Plus, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

type BookingRecord = {
  id: string;
  booking_code: string | null;
  client_name: string | null;
  client_phone: string | null;
  location: string | null;
  service_date: string | null;
  price: number | null;
  amount_paid: number | null;
  status: string;
  created_at: string;
  created_by_role: string | null;
  created_by_name: string | null;
  archived_at: string | null;
  archive_reason?: string | null;
  services?: { name?: string | null; category?: string | null } | null;
};

type QueueItem = {
  id: string;
  reference: string;
  name: string;
  phone: string;
  location: string;
  service: string;
  date: string | null;
  status: string;
  createdAt: string;
  createdByRole: string;
  createdByName: string;
  attention: number;
  attentionLabel: string;
  original: BookingRecord;
};

const priorityFor = (status: string) => {
  if (status === "pending") return { rank: 0, label: "Awaiting confirmation" };
  if (status === "confirmed") return { rank: 1, label: "Scheduled service" };
  if (status === "fully_confirmed") return { rank: 1, label: "Confirmed · service pending" };
  if (status === "completed") return { rank: 2, label: "Completed" };
  return { rank: 3, label: "Closed" };
};

const statusLabel = (status: string) => String(status || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const originLabel = (role: string) => role === "super_admin" ? "Super Admin" : role === "admin" ? "Admin" : role === "agent" ? "Agent" : role === "customer" ? "Customer" : "Other";
const dateLabel = (value: string | null) => {
  if (!value) return "Date not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, "dd MMM yyyy");
};
const matchesOrigin = (role: string | null, filter: string) => {
  if (filter === "all") return true;
  if (filter === "admin") return role === "admin" || role === "super_admin";
  return role === filter;
};

export default function AdminCentralBookings() {
  const navigate = useNavigate();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("active");
  const [originFilter, setOriginFilter] = useState("admin");
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [archivingKey, setArchivingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: bookingError } = await supabase
      .from("bookings")
      .select("id,booking_code,client_name,client_phone,location,service_date,price,amount_paid,status,created_at,created_by_role,created_by_name,archived_at,archive_reason,services(name,category)")
      .neq("status", "draft")
      .order("created_at", { ascending: false })
      .limit(500);

    if (bookingError) setError(bookingError.message);

    const bookings: QueueItem[] = ((data || []) as unknown as BookingRecord[]).map((row) => {
      const priority = priorityFor(row.status);
      return {
        id: row.id,
        reference: row.booking_code || "Booking",
        name: row.client_name || "",
        phone: row.client_phone || "",
        location: row.location || "",
        service: row.services?.name || row.services?.category || "Cleaning service",
        date: row.service_date,
        status: row.status,
        createdAt: row.created_at,
        createdByRole: row.created_by_role || "agent",
        createdByName: row.created_by_name || "",
        attention: priority.rank,
        attentionLabel: priority.label,
        original: row,
      };
    });

    setItems(bookings);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const isArchived = !!item.original.archived_at;
      const total = Number(item.original.price || 0);
      const paid = Number(item.original.amount_paid || 0);
      const paymentCategory = paid >= total && total > 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
      const originMatch = matchesOrigin(item.original.created_by_role, originFilter);
      const viewMatch = view === "active"
        ? !isArchived
        : view === "archived"
          ? isArchived
          : view === "attention"
            ? !isArchived && item.attention === 0
            : view === "completed_paid"
              ? !isArchived && item.status === "completed" && paymentCategory === "paid"
              : view === "completed_partial"
                ? !isArchived && item.status === "completed" && paymentCategory === "partial"
                : view === "completed_unpaid"
                  ? !isArchived && item.status === "completed" && paymentCategory === "unpaid"
                  : !isArchived;
      const searchable = [item.reference, item.name, item.phone, item.location, item.service, item.status, item.createdByName].filter(Boolean).join(" ").toLowerCase();
      return originMatch && viewMatch && (!term || searchable.includes(term));
    });
  }, [items, search, view, originFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const attentionCount = items.filter((item) => matchesOrigin(item.original.created_by_role, originFilter) && !item.original.archived_at && item.attention === 0).length;

  const archiveBooking = async (item: QueueItem) => {
    if (item.original.archived_at) return;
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
    if (!item.original.archived_at) return;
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Central Operational Bookings</h1>
          <p className="text-sm text-muted-foreground">The default view shows administrator-created bookings. Website enquiries and CRM leads stay in Leads until an administrator deliberately creates a booking.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => navigate("/admin/bookings/new")}><Plus className="mr-2 h-4 w-4" />New Booking</Button>
          <Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Bookings in current origin filter</p><p className="mt-1 text-2xl font-bold">{items.filter((item) => matchesOrigin(item.original.created_by_role, originFilter)).length}</p></CardContent></Card>
        <Card className={attentionCount ? "border-amber-300" : ""}><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting confirmation</p><p className="mt-1 text-2xl font-bold">{attentionCount}</p></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search booking number, customer, phone, service or location…" className="pl-9" /></div>
        <Select value={originFilter} onValueChange={(value) => { setOriginFilter(value); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Admin-created (default)</SelectItem>
            <SelectItem value="all">All booking origins</SelectItem>
            <SelectItem value="agent">Agent-created</SelectItem>
            <SelectItem value="customer">Customer-created</SelectItem>
          </SelectContent>
        </Select>
        <Select value={view} onValueChange={(value) => { setView(value); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">All active bookings</SelectItem>
            <SelectItem value="completed_paid">Completed · Paid</SelectItem>
            <SelectItem value="completed_partial">Completed · Partially Paid</SelectItem>
            <SelectItem value="completed_unpaid">Completed · Unpaid</SelectItem>
            <SelectItem value="archived">Archived bookings</SelectItem>
            <SelectItem value="attention">Awaiting confirmation</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {loading ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading operational bookings…</CardContent></Card> :
        filtered.length === 0 ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No operational bookings match this view.</CardContent></Card> :
        <div className="space-y-3">
          {visibleItems.map((item) => (
            <Card key={item.id} className={item.attention === 0 ? "border-amber-200" : ""}>
              <CardContent className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.reference}</span>
                      <Badge variant="outline">Operational booking</Badge>
                      <Badge variant="outline">{originLabel(item.createdByRole)}</Badge>
                      <Badge variant={item.attention === 0 ? "destructive" : "secondary"}>{item.attentionLabel}</Badge>
                      <Badge variant="outline">{statusLabel(item.status)}</Badge>
                    </div>
                    <div className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      <div><p className="font-medium">{item.name || "Customer name not provided"}</p><p className="text-muted-foreground">{item.phone || "No phone supplied"}</p></div>
                      <div><p className="font-medium">{item.service}</p><p className="text-muted-foreground">{item.location || "Location not supplied"}</p></div>
                      <div><p className="flex items-center gap-1 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(item.date)}</p><p className="text-xs text-muted-foreground">Received {item.createdAt ? format(new Date(item.createdAt), "dd MMM yyyy · h:mm a") : "—"}</p></div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button size="sm" onClick={() => navigate("/admin/bookings/" + item.id)}><ExternalLink className="mr-2 h-4 w-4" />View Details</Button>
                    {item.original.archived_at
                      ? <Button size="sm" variant="outline" onClick={() => restoreBooking(item)} disabled={archivingKey === item.id}><ArchiveRestore className="mr-2 h-4 w-4" />{archivingKey === item.id ? "Restoring…" : "Restore"}</Button>
                      : <Button size="sm" variant="outline" onClick={() => archiveBooking(item)} disabled={archivingKey === item.id}><Archive className="mr-2 h-4 w-4" />{archivingKey === item.id ? "Archiving…" : "Archive"}</Button>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      }
      {filtered.length > 0 && <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} bookings · 5 per page</p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1}>Previous</Button>
          <span className="min-w-16 text-center text-sm">Page {currentPage} of {pageCount}</span>
          <Button size="sm" variant="outline" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage >= pageCount}>Next</Button>
        </div>
      </div>}
      <p className="text-xs text-muted-foreground">CRM leads and website enquiries are not operational bookings. They remain in Leads until an administrator deliberately creates a booking.</p>
    </div>
  );
}
