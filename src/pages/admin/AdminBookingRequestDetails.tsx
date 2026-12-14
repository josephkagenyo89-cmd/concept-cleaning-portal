// @ts-nocheck
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { format } from "date-fns";
import { ArrowLeft, CalendarDays, ClipboardList, ExternalLink, MapPin, MessageCircle, Save, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const websiteStatuses = [["received", "Received"], ["under_review", "Under review"], ["quoted", "Quotation sent"], ["converted", "Converted to booking"], ["closed", "Closed"]];
const guestStatuses = [["pending", "Pending"], ["under_review", "Under review"], ["contacted", "Contacted"], ["converted_to_lead", "Converted to lead"], ["rejected", "Rejected"], ["closed", "Closed"]];
const showDate = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, "dd MMM yyyy");
};

export default function AdminBookingRequestDetails() {
  const { source, id } = useParams();
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!id || !["website", "guest", "engine"].includes(source || "")) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const table = source === "website" ? "website_service_requests" : source === "guest" ? "guest_service_requests" : "booking_engine_requests";
    const select = source === "website"
      ? "*, website_service_request_items(service_name,quantity)"
      : source === "guest"
        ? "*, lead:leads(lead_code)"
        : "*, customer:clients(full_name,phone), booking_engine_request_items(id,quantity,measurements,answers,selected_extras,pricing_snapshot,scope_snapshot,services(name,category)), booking_engine_request_photos(id,photo_category,original_filename,storage_path), booking_engine_request_events(id,event_type,message,from_status,to_status,created_at,actor_name,actor_role)";
    const { data, error } = await (supabase as any).from(table).select(select).eq("id", id).maybeSingle();
    if (error) {
      toast({ title: "Unable to load request", description: error.message, variant: "destructive" });
      setRecord(null);
    } else {
      setRecord(data);
      setStatus(data?.status || "");
      setNotes(data?.internal_notes || "");
    }
    setLoading(false);
  }, [id, source]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!record || !id || source === "engine") return;
    if (source === "guest" && status === "converted_to_lead" && !record.lead_id) {
      toast({ title: "Use the CRM conversion action", description: "Convert this request using the dedicated action so the CRM lead is linked correctly.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const table = source === "website" ? "website_service_requests" : "guest_service_requests";
    const updates = { status, updated_at: new Date().toISOString(), ...(source === "guest" ? { internal_notes: notes } : {}) };
    const { data, error } = await (supabase as any).from(table).update(updates).eq("id", id).select("*").single();
    setSaving(false);
    if (error) return toast({ title: "Save failed", description: error.message, variant: "destructive" });
    setRecord((current) => ({ ...current, ...data }));
    toast({ title: "Request updated" });
  };

  const convertGuestToLead = async () => {
    if (!record || source !== "guest") return;
    if (record.lead_id) return navigate("/admin/leads/" + record.lead_id);
    if (["rejected", "closed"].includes(record.status)) return toast({ title: "This request cannot be converted", variant: "destructive" });
    setSaving(true);
    const { data, error } = await supabase.rpc("convert_guest_service_request_to_lead", { p_request_id: record.id });
    setSaving(false);
    if (error) return toast({ title: "CRM conversion failed", description: error.message, variant: "destructive" });
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.lead_id) return toast({ title: "Conversion did not return a CRM lead", variant: "destructive" });
    setRecord((current) => ({ ...current, status: "converted_to_lead", lead_id: result.lead_id, lead: { lead_code: result.lead_code } }));
    setStatus("converted_to_lead");
    toast({ title: "Guest request linked to CRM", description: result.lead_code || "CRM lead created or reused." });
  };

  const openWhatsApp = () => {
    const phoneValue = source === "engine" ? record?.customer?.phone : record?.customer_phone;
    const phone = String(phoneValue || "").replace(/\D/g, "");
    if (!phone) return toast({ title: "No customer phone number", variant: "destructive" });
    const normalized = phone.startsWith("0") ? "254" + phone.slice(1) : phone.startsWith("254") ? phone : "254" + phone;
    const name = source === "engine" ? record?.customer?.full_name : record?.customer_name;
    const reference = record?.request_reference || record?.request_number || "your request";
    const message = encodeURIComponent("Hello " + (name || "there") + ", this is Concept Cleaning Services. We are following up on request " + reference + ". How may we assist you?");
    window.open("https://wa.me/" + normalized + "?text=" + message, "_blank", "noopener,noreferrer");
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading request…</div>;
  if (!record) return <div className="space-y-3 p-6"><p className="text-sm">Request not found or unavailable.</p><Button variant="outline" onClick={() => navigate("/admin/bookings")}><ArrowLeft className="mr-2 h-4 w-4" />Back to Central Bookings</Button></div>;

  const isWebsite = source === "website";
  const isEngine = source === "engine";
  const reference = record.request_reference || record.request_number || "Incoming request";
  const name = (isEngine ? record.customer?.full_name : record.customer_name) || "Customer name not provided";
  const phone = (isEngine ? record.customer?.phone : record.customer_phone) || "Not provided";
  const location = isWebsite || isEngine ? record.service_location : record.location;
  const date = isEngine ? record.requested_date : record.preferred_date;
  const time = isEngine ? record.requested_time : record.preferred_time;
  const services = isWebsite
    ? (record.website_service_request_items || []).map((item) => item.service_name + (Number(item.quantity) > 1 ? " × " + item.quantity : "")).join(", ")
    : isEngine
      ? (record.booking_engine_request_items || []).map((item) => item.services?.name || "Service").join(", ")
      : record.service_name;
  const options = isWebsite ? websiteStatuses : guestStatuses;
  const canConvertGuest = !isWebsite && !isEngine && !record.lead_id && !["rejected", "closed"].includes(record.status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" onClick={() => navigate("/admin/bookings")} aria-label="Back to central bookings"><ArrowLeft className="h-4 w-4" /></Button>
          <div><p className="text-xs text-muted-foreground">Central Bookings / Request details</p><h1 className="text-2xl font-bold">{reference}</h1></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">{isWebsite ? "Website request" : isEngine ? "Booking engine request" : "Guest request"}</Badge>
          <Badge variant="secondary">{String(record.status || "").replace(/_/g, " ")}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Request information</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex gap-2"><UserRound className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Customer</p><p className="font-medium">{name}</p><p className="text-sm text-muted-foreground">{phone}</p>{isWebsite && record.customer_email && <p className="text-sm text-muted-foreground">{record.customer_email}</p>}</div></div>
          <div className="flex gap-2"><ClipboardList className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Requested service</p><p className="font-medium">{services || "Service details unavailable"}</p>{isWebsite && <p className="text-sm text-muted-foreground">{record.customer_type === "registered" ? "Registered customer" : "Guest submission"}</p>}</div></div>
          <div className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Service location</p><p className="font-medium">{location || "Not supplied"}</p>{isWebsite && <p className="text-sm text-muted-foreground">{[record.property_type, record.property_name].filter(Boolean).join(" · ")}</p>}</div></div>
          <div className="flex gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Preferred schedule</p><p className="font-medium">{showDate(date)}{time ? " · " + String(time).slice(0, 5) : ""}</p></div></div>
          <div><p className="text-xs text-muted-foreground">Received</p><p className="font-medium">{(record.submitted_at || record.created_at) ? format(new Date(record.submitted_at || record.created_at), "dd MMM yyyy · h:mm a") : "—"}</p></div>
          {!isWebsite && !isEngine && <div><p className="text-xs text-muted-foreground">Estimate</p><p className="font-medium">KES {Number(record.estimated_amount || 0).toLocaleString()}</p></div>}
          {isWebsite && <div><p className="text-xs text-muted-foreground">Payment preference</p><p className="font-medium">{record.payment_preference || "Not specified"}</p></div>}
        </CardContent>
      </Card>

      {isWebsite && record.bundle_snapshot?.title && <Card>
        <CardHeader><CardTitle className="text-base">Selected package and savings</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="font-semibold">{record.bundle_snapshot.title}</p><p className="text-xs text-muted-foreground">Normal value KES {Number(record.bundle_snapshot.normal_value ?? 0).toLocaleString("en-KE")}</p></div>
            <Badge variant="outline">{record.bundle_snapshot.currency || "KES"} {Number(record.bundle_snapshot.package_price ?? record.bundle_snapshot.starting_price ?? 0).toLocaleString("en-KE")} package price</Badge>
          </div>
          {(record.bundle_snapshot.items ?? []).map((item, index) => (
            <div key={item.id || index} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <div>
                <p className="font-medium">{item.label || item.catalogue_name || "Package service"} × {item.quantity ?? 1}</p>
                {item.size_label && <p className="text-xs text-muted-foreground">{item.size_label}</p>}
              </div>
              {item.complimentary
                ? <div className="text-right"><Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">COMPLIMENTARY · KES 0</Badge><p className="mt-1 text-xs text-emerald-700">Normal value KES {Number(item.normal_value ?? 0).toLocaleString("en-KE")}</p></div>
                : <div className="text-right"><span className="text-muted-foreground">KES {Number(item.line_total ?? 0).toLocaleString("en-KE")}</span><p className="mt-1 text-xs text-muted-foreground">Normal value KES {Number(item.normal_value ?? item.line_total ?? 0).toLocaleString("en-KE")}</p></div>}
            </div>
          ))}
          <div className="rounded-lg bg-emerald-50 p-4 text-emerald-900 space-y-1">
            <div className="flex justify-between text-sm"><span>Normal value</span><strong>KES {Number(record.bundle_snapshot.normal_value ?? 0).toLocaleString("en-KE")}</strong></div>
            <div className="flex justify-between text-sm"><span>Package price</span><strong>KES {Number(record.bundle_snapshot.package_price ?? record.bundle_snapshot.starting_price ?? 0).toLocaleString("en-KE")}</strong></div>
            <div className="flex justify-between border-t border-emerald-200 pt-2"><span className="font-bold">Customer saves</span><strong className="text-lg">KES {Number(record.bundle_snapshot.savings ?? 0).toLocaleString("en-KE")}</strong></div>
          </div>
        </CardContent>
      </Card>}
      {isWebsite && (record.instructions || (record.selected_assets || []).length > 0) && <Card><CardHeader><CardTitle className="text-base">Customer instructions and selected assets</CardTitle></CardHeader><CardContent className="space-y-3">{record.instructions && <p className="whitespace-pre-wrap text-sm">{record.instructions}</p>}{(record.selected_assets || []).length > 0 && <div className="flex flex-wrap gap-2">{record.selected_assets.map((asset, index) => <Badge key={index} variant="outline">{typeof asset === "string" ? asset : asset?.name || asset?.label || "Selected asset"}</Badge>)}</div>}</CardContent></Card>}
      {!isWebsite && record.customer_notes && <Card><CardHeader><CardTitle className="text-base">Customer message</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{record.customer_notes}</p></CardContent></Card>}
      {isEngine && record.original_customer_request && <Card><CardHeader><CardTitle className="text-base">Original customer request</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{record.original_customer_request}</p></CardContent></Card>}
      {isEngine && (record.booking_engine_request_items || []).length > 0 && <Card><CardHeader><CardTitle className="text-base">Requested services and scope</CardTitle></CardHeader><CardContent className="space-y-3">{record.booking_engine_request_items.map((item, index) => <div key={item.id || index} className="rounded-md border p-3"><p className="font-medium">{item.services?.name || "Service"}{item.quantity ? " × " + item.quantity : ""}</p>{item.services?.category && <p className="text-xs text-muted-foreground">{item.services.category}</p>}<pre className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify({ measurements: item.measurements, answers: item.answers, extras: item.selected_extras, pricing: item.pricing_snapshot, scope: item.scope_snapshot }, null, 2)}</pre></div>)}</CardContent></Card>}

      {isEngine ? <Card>
        <CardHeader><CardTitle className="text-base">Booking engine workflow</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">Current stage: <span className="font-semibold">{String(record.status || "").replace(/_/g, " ")}</span></p>
          <p className="text-xs text-muted-foreground">This request follows the existing Booking Engine workflow. Its status transitions and conversion are governed by that workflow; this screen will not bypass those controls.</p>
          <div className="flex flex-wrap gap-2">
            {record.converted_booking_id && <Button onClick={() => navigate("/admin/bookings/" + record.converted_booking_id)}>Open operational booking</Button>}
            {record.quotation_id && <Button variant="outline" onClick={() => navigate("/admin/quotations")}>Open linked quotation</Button>}
            {record.lead_id && <Button variant="outline" onClick={() => navigate("/admin/leads/" + record.lead_id)}>Open CRM lead</Button>}
            <Button variant="outline" onClick={openWhatsApp} disabled={!record.customer?.phone}><MessageCircle className="mr-2 h-4 w-4" />WhatsApp customer</Button>
          </div>
          {(record.booking_engine_request_events || []).length > 0 && <div className="border-t pt-3"><p className="mb-2 text-sm font-medium">Request timeline</p><div className="space-y-2">{record.booking_engine_request_events.map((event) => <div key={event.id} className="text-sm"><p className="font-medium">{String(event.event_type || "").replace(/_/g, " ")}</p><p className="text-xs text-muted-foreground">{event.message || "Status updated"} · {event.created_at ? format(new Date(event.created_at), "dd MMM yyyy · h:mm a") : ""}</p></div>)}</div></div>}
        </CardContent>
      </Card> : <Card>
        <CardHeader><CardTitle className="text-base">Administrator actions</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {isWebsite ? <div className="rounded-md border bg-muted/30 p-3 text-sm"><p className="font-medium">Website request status: {String(record.status || "").replace(/_/g, " ")}</p><p className="mt-1 text-xs text-muted-foreground">This request is read-only here because the production database currently grants administrators view access but not direct status updates. Use the linked CRM record or the existing website conversion workflow where available.</p></div> : <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2"><label className="text-sm font-medium">Request status</label><Select value={status} onValueChange={setStatus} disabled={record.status === "converted" || record.status === "converted_to_lead"}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
            <Button onClick={save} disabled={saving || (status === record.status && notes === (record.internal_notes || ""))}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save changes"}</Button>
          </div>}
          {!isWebsite && <div className="space-y-2"><label className="text-sm font-medium">Internal notes</label><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Add internal follow-up notes…" /></div>}
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button variant="outline" onClick={openWhatsApp} disabled={isWebsite ? !record.customer_phone : !record.customer_phone}><MessageCircle className="mr-2 h-4 w-4" />WhatsApp customer</Button>
            {record.lead_id && <Button variant="outline" onClick={() => navigate("/admin/leads/" + record.lead_id)}><ExternalLink className="mr-2 h-4 w-4" />Open linked CRM lead</Button>}
            {canConvertGuest && <Button onClick={convertGuestToLead} disabled={saving}>Convert to CRM lead</Button>}
          </div>
          <p className="text-xs text-muted-foreground">This is an incoming request, not yet an operational booking. Processing it here does not automatically create a booking or invoice.</p>
        </CardContent>
      </Card>}
    </div>
  );
}
