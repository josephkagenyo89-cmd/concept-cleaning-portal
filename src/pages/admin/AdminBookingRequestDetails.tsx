import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { format } from "date-fns";
import { ArrowLeft, CalendarDays, MapPin, MessageCircle, Save, UserRound, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const websiteStatuses = [
  ["received", "Received"], ["under_review", "Under review"], ["quoted", "Quotation sent"], ["converted", "Converted to booking"], ["closed", "Closed"],
];
const guestStatuses = [
  ["pending", "Pending"], ["under_review", "Under review"], ["contacted", "Contacted"], ["converted_to_lead", "Converted to lead"], ["rejected", "Rejected"], ["closed", "Closed"],
];
const showDate = (value: string | null) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, "dd MMM yyyy");
};

export default function AdminBookingRequestDetails() {
  const { source, id } = useParams<{ source: string; id: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!id || !["website", "guest", "engine"].includes(source || "")) return;
    setLoading(true);
    const table = source === "website" ? "website_service_requests" : "guest_service_requests";
    const select = source === "website"
      ? "*, website_service_request_items(service_name,quantity)"
      : "*, lead:leads(lead_code)";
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
    if (!record || !id) return;
    if (source === "guest" && status === "converted_to_lead" && !record.lead_id) {
      toast({ title: "Use the CRM conversion action", description: "Convert this request using the dedicated action to ensure the CRM lead is linked correctly.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const table = source === "website" ? "website_service_requests" : "guest_service_requests";
    const updates: any = { status, updated_at: new Date().toISOString() };
    if (source === "guest") updates.internal_notes = notes;
    const { data, error } = await (supabase as any).from(table).update(updates).eq("id", id).select("*").single();
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    setRecord((current: any) => ({ ...current, ...data }));
    toast({ title: "Request updated" });
  };

  const convertGuestToLead = async () => {
    if (!record || source !== "guest") return;
    if (record.lead_id) {
      navigate("/admin/leads/" + record.lead_id);
      return;
    }
    if (["rejected", "closed"].includes(record.status)) {
      toast({ title: "This request cannot be converted", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc("convert_guest_service_request_to_lead", { p_request_id: record.id });
    setSaving(false);
    if (error) {
      toast({ title: "CRM conversion failed", description: error.message, variant: "destructive" });
      return;
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.lead_id) {
      toast({ title: "Conversion did not return a CRM lead", variant: "destructive" });
      return;
    }
    setRecord((current: any) => ({ ...current, status: "converted_to_lead", lead_id: result.lead_id, lead: { lead_code: result.lead_code } }));
    setStatus("converted_to_lead");
    toast({ title: "Guest request linked to CRM", description: result.lead_code || "CRM lead created or reused." });
  };

  const openWhatsApp = () => {
    const phone = String(source === "website" ? record?.customer_phone : record?.customer_phone || "").replace(/\D/g, "");
    if (!phone) return toast({ title: "No customer phone number", variant: "destructive" });
    const normalized = phone.startsWith("0") ? "254" + phone.slice(1) : phone.startsWith("254") ? phone : "254" + phone;
    const name = source === "website" ? record.customer_name : record.customer_name;
    const reference = record.request_reference || "your request";
    const message = encodeURIComponent("Hello " + (name || "there") + ", this is Concept Cleaning Services. We are following up on request " + reference + ". How may we assist you?");
    window.open("https://wa.me/" + normalized + "?text=" + message, "_blank", "noopener,noreferrer");
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading request…</div>;
  if (!record) return <div className="space-y-3 p-6"><p className="text-sm">Request not found or unavailable.</p><Button variant="outline" onClick={() => navigate("/admin/bookings")}><ArrowLeft className="mr-2 h-4 w-4" />Back to Central Bookings</Button></div>;

  const isWebsite = source === "website";
  const name = record.customer_name || "Customer name not provided";
  const phone = record.customer_phone || "Not provided";
  const location = isWebsite ? record.service_location : record.location;
  const date = record.preferred_date;
  const time = record.preferred_time;
  const services = isWebsite
    ? (record.website_service_request_items || []).map((item: any) => item.service_name + (Number(item.quantity) > 1 ? " × " + item.quantity : "")).join(", ")
    : record.service_name;
  const options = isWebsite ? websiteStatuses : guestStatuses;
  const canConvertGuest = !isWebsite && !record.lead_id && !["rejected", "closed"].includes(record.status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" onClick={() => navigate("/admin/bookings")} aria-label="Back to central bookings"><ArrowLeft className="h-4 w-4" /></Button>
          <div><p className="text-xs text-muted-foreground">Central Bookings / Request details</p><h1 className="text-2xl font-bold">{record.request_reference || "Incoming request"}</h1></div>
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
          <div className="flex gap-2"><ClipboardListIcon /><div><p className="text-xs text-muted-foreground">Requested service</p><p className="font-medium">{services || "Service details unavailable"}</p>{isWebsite && <p className="text-sm text-muted-foreground">{record.customer_type === "registered" ? "Registered customer" : "Guest submission"}</p>}\n          {isEngine && <p className="text-sm text-muted-foreground">Multi-service booking engine submission</p>}</div></div>
          <div className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Service location</p><p className="font-medium">{location || "Not supplied"}</p>{isWebsite && <p className="text-sm text-muted-foreground">{[record.property_type, record.property_name].filter(Boolean).join(" · ")}</p>}</div></div>
          <div className="flex gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-muted-foreground" /><div><p className="text-xs text-muted-foreground">Preferred schedule</p><p className="font-medium">{showDate(date)}{time ? " · " + String(time).slice(0, 5) : ""}</p></div></div>
          <div><p className="text-xs text-muted-foreground">Received</p><p className="font-medium">{record.created_at ? format(new Date(record.created_at), "dd MMM yyyy · h:mm a") : "—"}</p></div>
          {!isWebsite && <div><p className="text-xs text-muted-foreground">Estimate</p><p className="font-medium">KES {Number(record.estimated_amount || 0).toLocaleString()}</p></div>}
          {isWebsite && <div><p className="text-xs text-muted-foreground">Payment preference</p><p className="font-medium">{record.payment_preference || "Not specified"}</p></div>}
        </CardContent>
      </Card>

      {isWebsite && (record.instructions || (record.selected_assets || []).length > 0) && <Card><CardHeader><CardTitle className="text-base">Customer instructions and selected assets</CardTitle></CardHeader><CardContent className="space-y-3">{record.instructions && <p className="whitespace-pre-wrap text-sm">{record.instructions}</p>}{(record.selected_assets || []).length > 0 && <div className="flex flex-wrap gap-2">{record.selected_assets.map((asset: any, index: number) => <Badge key={index} variant="outline">{typeof asset === "string" ? asset : asset?.name || asset?.label || "Selected asset"}</Badge>)}</div>}</CardContent></Card>}
      {!isWebsite && record.customer_notes && <Card><CardHeader><CardTitle className="text-base">Customer message</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{record.customer_notes}</p></CardContent></Card>}\n      {isEngine && record.original_customer_request && <Card><CardHeader><CardTitle className="text-base">Original customer request</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{record.original_customer_request}</p></CardContent></Card>}\n      {isEngine && (record.booking_engine_request_items || []).length > 0 && <Card><CardHeader><CardTitle className="text-base">Requested services and scope</CardTitle></CardHeader><CardContent className="space-y-3">{record.booking_engine_request_items.map((item: any, index: number) => <div key={item.id || index} className="rounded-md border p-3"><p className="font-medium">{item.services?.name || "Service"}{item.quantity ? " × " + item.quantity : ""}</p>{item.services?.category && <p className="text-xs text-muted-foreground">{item.services.category}</p>}<pre className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify({ measurements: item.measurements, answers: item.answers, extras: item.selected_extras, pricing: item.pricing_snapshot, scope: item.scope_snapshot }, null, 2)}</pre></div>)}</CardContent></Card>}

      <Card>
        <CardHeader><CardTitle className="text-base">Administrator actions</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2"><label className="text-sm font-medium">Request status</label><Select value={status} onValueChange={setStatus} disabled={record.status === "converted" || record.status === "converted_to_lead"}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
            <Button onClick={save} disabled={saving || status === record.status && (isWebsite || notes === (record.internal_notes || ""))}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save changes"}</Button>
          </div>
          {!isWebsite && <div className="space-y-2"><label className="text-sm font-medium">Internal notes</label><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Add internal follow-up notes…" /></div>}
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button variant="outline" onClick={openWhatsApp} disabled={!record.customer_phone}><MessageCircle className="mr-2 h-4 w-4" />WhatsApp customer</Button>
            {record.lead_id && <Button variant="outline" onClick={() => navigate("/admin/leads/" + record.lead_id)}><ExternalLink className="mr-2 h-4 w-4" />Open linked CRM lead</Button>}
            {canConvertGuest && <Button onClick={convertGuestToLead} disabled={saving}>Convert to CRM lead</Button>}
          </div>
          <p className="text-xs text-muted-foreground">This is an incoming request, not yet an operational booking. Processing it here does not automatically create a booking or invoice.</p>
        </CardContent>
      </Card>
    </div>
  );
}

function ClipboardListIcon() {
  return <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center text-muted-foreground">▤</span>;
}
