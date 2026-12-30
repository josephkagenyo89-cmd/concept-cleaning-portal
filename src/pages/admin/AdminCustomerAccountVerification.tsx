import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, RefreshCw, Search, ShieldCheck, UserRoundCheck, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

type AccountRequest = {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  client_id: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
};

type CrmClient = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  client_code: string | null;
  location: string | null;
};

type LinkedClient = { id: string; user_id: string; full_name: string };

const normalise = (value: string | null | undefined) => (value || "").replace(/\\D/g, "").replace(/^0/, "254");

function likelyMatch(request: AccountRequest, client: CrmClient) {
  const requestPhone = normalise(request.phone);
  const clientPhone = normalise(client.phone);
  const nameMatch = request.full_name.trim().toLowerCase() === client.full_name.trim().toLowerCase();
  const phoneMatch = requestPhone.length >= 9 && requestPhone === clientPhone;
  const emailMatch = !!request.email && !!client.email && request.email.trim().toLowerCase() === client.email.trim().toLowerCase();
  return phoneMatch || (nameMatch && emailMatch);
}

export default function AdminCustomerAccountVerification() {
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [clients, setClients] = useState<CrmClient[]>([]);
  const [linkedClients, setLinkedClients] = useState<LinkedClient[]>([]);
  const [selectedClients, setSelectedClients] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<AccountRequest | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    const [{ data: requestRows, error: requestError }, { data: clientRows, error: clientError }, { data: linkedRows, error: linkedError }] = await Promise.all([
      supabase.from("customer_account_link_requests")
        .select("id,user_id,full_name,phone,email,client_id,status,reviewed_by,reviewed_at,review_notes,created_at")
        .order("created_at", { ascending: false }).limit(500),
      supabase.from("clients")
        .select("id,full_name,phone,email,client_code,location")
        .is("user_id", null).order("full_name", { ascending: true }).limit(1000),
      supabase.from("clients").select("id,user_id,full_name").not("user_id", "is", null).limit(1000),
    ]);
    if (requestError || clientError || linkedError) {
      setError(requestError?.message || clientError?.message || linkedError?.message || "Unable to load account verification records.");
    } else {
      setRequests((requestRows || []) as AccountRequest[]);
      setClients((clientRows || []) as CrmClient[]);
      setLinkedClients((linkedRows || []) as LinkedClient[]);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((request) => {
      const statusMatches = statusFilter === "all" || request.status === statusFilter;
      const text = [request.full_name, request.phone, request.email, request.user_id]
        .filter(Boolean).join(" ").toLowerCase();
      return statusMatches && (!term || text.includes(term));
    });
  }, [requests, search, statusFilter]);

  const pendingCount = requests.filter((item) => item.status === "pending").length;
  const approvedCount = requests.filter((item) => item.status === "approved").length;
  const rejectedCount = requests.filter((item) => item.status === "rejected").length;

  const approve = async (request: AccountRequest) => {
    const clientId = selectedClients[request.id];
    if (!clientId) {
      setError("Select the correct CRM client before approving this account.");
      return;
    }
    setSavingId(request.id);
    setError("");
    setNotice("");
    const { error: approvalError } = await (supabase as any).rpc("approve_customer_account_link", {
      p_request_id: request.id,
      p_client_id: clientId,
    });
    if (approvalError) {
      setError(approvalError.message || "The account could not be approved.");
    } else {
      setNotice(`Approved ${request.full_name} and linked the selected CRM client.`);
      await load(true);
    }
    setSavingId("");
  };

  const reject = async (request: AccountRequest) => {
    const notes = (reviewNotes[request.id] || "").trim();
    if (!notes) {
      setError("Enter a reason before rejecting this account request.");
      return;
    }
    setSavingId(request.id);
    setError("");
    setNotice("");
    const { error: rejectionError } = await (supabase as any).rpc("reject_customer_account_link", {
      p_request_id: request.id,
      p_review_notes: notes,
    });
    if (rejectionError) {
      setError(rejectionError.message || "The account request could not be rejected.");
    } else {
      setNotice(`Rejected the account verification request for ${request.full_name}.`);
      await load(true);
    }
    setSavingId("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6" />
            <h1 className="text-2xl font-bold tracking-tight">Client Account Verification</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Review website customer accounts and manually link each approved login to the correct CRM client.</p>
        </div>
        <Button variant="outline" onClick={() => void load(true)} disabled={loading || refreshing}>
          <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Pending review</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{pendingCount}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Approved</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{approvedCount}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Rejected</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{rejectedCount}</div></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer name, phone, email or user ID..." className="pl-9" />
        </div>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:w-48" aria-label="Filter account verification status">
          <option value="pending">Pending</option>
          <option value="all">All requests</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      {loading ? (
        <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading account verification requests…</CardContent></Card>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="p-10 text-center"><UserRoundCheck className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-3 font-semibold">No account requests found</p><p className="mt-1 text-sm text-muted-foreground">New customer verification requests will appear here.</p></CardContent></Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((request) => {
            const matches = clients.filter((client) => likelyMatch(request, client));
            const existingLink = linkedClients.find((client) => client.user_id === request.user_id);
            const statusTone = request.status === "approved" ? "default" : request.status === "rejected" ? "destructive" : "secondary";
            return (
              <Card key={request.id}>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold">{request.full_name}</h2>
                        <Badge variant={statusTone}>{request.status.replaceAll("_", " ")}</Badge>
                        {request.status === "pending" && matches.length > 0 && <Badge variant="outline">{matches.length} possible CRM match{matches.length === 1 ? "" : "es"} — verify manually</Badge>}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{request.email || "No email"} · {request.phone}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">Account ID: {request.user_id} · Submitted {new Date(request.created_at).toLocaleString()}</p>
                      <Button size="sm" variant="outline" className="mt-2" onClick={() => setSelectedRequest(request)}>View full request</Button>
                    </div>
                    {request.reviewed_at && <p className="text-xs text-muted-foreground">Reviewed {new Date(request.reviewed_at).toLocaleString()}</p>}
                  </div>

                  {request.status === "pending" && existingLink ? (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      This login is already linked to CRM client <strong>{existingLink.full_name}</strong> ({existingLink.id}). This request is stale and cannot be approved again. Verify the existing link before taking any further action.
                    </div>
                  ) : request.status === "pending" ? (
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]">
                      <div className="space-y-2">
                        <label className="text-sm font-medium" htmlFor={`client-${request.id}`}>Select the matching CRM client</label>
                        <select id={`client-${request.id}`} value={selectedClients[request.id] || ""} onChange={(event) => setSelectedClients((current) => ({ ...current, [request.id]: event.target.value }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                          <option value="">Choose a CRM client — no automatic linking</option>
                          {clients.map((client) => (
                            <option key={client.id} value={client.id}>{client.full_name} · {client.phone}{client.client_code ? ` · ${client.client_code}` : ""}</option>
                          ))}
                        </select>
                        {matches.length > 0 && <p className="text-xs text-muted-foreground">Possible matches are based on contact details only. Staff must confirm identity and select the correct record.</p>}
                        {clients.length === 0 && <p className="text-xs text-amber-700">No unlinked CRM clients are currently available. Create or identify the CRM client before approving.</p>}
                        <Button onClick={() => void approve(request)} disabled={savingId === request.id || !selectedClients[request.id] || clients.length === 0}>
                          <CheckCircle2 className="mr-2 h-4 w-4" /> {savingId === request.id ? "Processing…" : "Approve and link CRM client"}
                        </Button>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium" htmlFor={`reason-${request.id}`}>Rejection reason (required to reject)</label>
                        <Textarea id={`reason-${request.id}`} value={reviewNotes[request.id] || ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="Explain why this account could not be verified…" rows={3} />
                        <Button variant="destructive" onClick={() => void reject(request)} disabled={savingId === request.id || !(reviewNotes[request.id] || "").trim()}>
                          <XCircle className="mr-2 h-4 w-4" /> {savingId === request.id ? "Processing…" : "Reject request"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md bg-muted/50 p-3 text-sm">
                      {request.client_id && <p>Linked CRM client ID: <span className="font-mono text-xs">{request.client_id}</span></p>}
                      {request.review_notes && <p className="mt-1">Review note: {request.review_notes}</p>}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <Dialog open={!!selectedRequest} onOpenChange={(open) => !open && setSelectedRequest(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>Customer account verification document</DialogTitle></DialogHeader>
          {selectedRequest && <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p><strong>Customer name:</strong> {selectedRequest.full_name}</p><p><strong>Phone:</strong> {selectedRequest.phone}</p>
            <p><strong>Email:</strong> {selectedRequest.email || "Not supplied"}</p><p><strong>Request status:</strong> {selectedRequest.status}</p>
            <p><strong>Submitted:</strong> {new Date(selectedRequest.created_at).toLocaleString()}</p><p><strong>Reviewed:</strong> {selectedRequest.reviewed_at ? new Date(selectedRequest.reviewed_at).toLocaleString() : "Not reviewed"}</p>
            <p className="sm:col-span-2 break-all"><strong>Customer account ID:</strong> <span className="font-mono text-xs">{selectedRequest.user_id}</span></p>
            <p className="sm:col-span-2 break-all"><strong>Linked CRM client ID:</strong> <span className="font-mono text-xs">{selectedRequest.client_id || "Not linked"}</span></p>
            <p><strong>Reviewer ID:</strong> {selectedRequest.reviewed_by || "Not reviewed"}</p><p><strong>Review notes:</strong> {selectedRequest.review_notes || "None"}</p>
          </div>}
        </DialogContent>
      </Dialog>
      <p className="text-xs text-muted-foreground">Approval links the selected CRM record only after staff review. A matching phone number or email is never sufficient to approve an account automatically.</p>
    </div>
  );
}
