import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Gift, CheckCircle2, PackageCheck, XCircle } from "lucide-react";
import { toast } from "sonner";

type Redemption = {
  id: string;
  reward_name: string;
  qualifying_spend: number;
  status: "pending" | "approved" | "issued" | "cancelled" | "rejected";
  notes: string | null;
  created_at: string;
  client_id: string | null;
  user_id: string | null;
  clients?: { full_name: string; phone: string } | null;
};

const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function AdminCustomerRewards() {
  const { user } = useAuth();
  const [items, setItems] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("customer_reward_redemptions" as any)
      .select("*, clients(full_name, phone)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      toast.error(`Could not load reward redemptions: ${error.message}`);
      setItems([]);
    } else {
      setItems((data ?? []) as Redemption[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updateStatus = async (item: Redemption, status: Redemption["status"]) => {
    setUpdating(item.id);
    const now = new Date().toISOString();
    const update: Record<string, unknown> = { status, updated_at: now };
    if (status === "approved") {
      update.approved_by = user?.id ?? null;
      update.approved_at = now;
    }
    if (status === "issued") {
      update.issued_by = user?.id ?? null;
      update.issued_at = now;
      update.approved_by = item.status === "approved" ? undefined : user?.id ?? null;
      update.approved_at = item.status === "approved" ? undefined : now;
    }
    if (status === "rejected" || status === "cancelled") {
      update.approved_by = null;
      update.approved_at = null;
      update.issued_by = null;
      update.issued_at = null;
    }
    const { error } = await supabase
      .from("customer_reward_redemptions" as any)
      .update(update)
      .eq("id", item.id);
    setUpdating(null);
    if (error) {
      toast.error(`Could not update redemption: ${error.message}`);
      return;
    }
    toast.success(`Reward redemption marked ${statusLabel(status)}`);
    await load();
  };

  const pending = items.filter((item) => item.status === "pending").length;
  const approved = items.filter((item) => item.status === "approved").length;
  const issued = items.filter((item) => item.status === "issued").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Gift className="h-6 w-6" /> Customer Rewards</h1>
          <p className="text-sm text-muted-foreground">Review and fulfil customer reward redemption requests.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Pending</p><p className="text-2xl font-bold">{pending}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Approved</p><p className="text-2xl font-bold">{approved}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Issued</p><p className="text-2xl font-bold">{issued}</p></CardContent></Card>
      </div>

      {loading ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">Loading reward requests…</CardContent></Card>
      ) : items.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">No reward redemption requests yet.</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const client = item.clients;
            return (
              <Card key={item.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">{item.reward_name}</CardTitle>
                    <Badge variant={item.status === "issued" ? "default" : item.status === "rejected" || item.status === "cancelled" ? "destructive" : "secondary"}>{statusLabel(item.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-1 text-sm sm:grid-cols-2">
                    <p><strong>Customer:</strong> {client?.full_name ?? "Portal customer"}</p>
                    <p><strong>Phone:</strong> {client?.phone ?? "—"}</p>
                    <p><strong>Qualifying spend:</strong> KES {Number(item.qualifying_spend).toLocaleString()}</p>
                    <p><strong>Requested:</strong> {new Date(item.created_at).toLocaleString()}</p>
                  </div>
                  {item.notes && <p className="text-sm text-muted-foreground">{item.notes}</p>}
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    {item.status === "pending" && <>
                      <Button size="sm" disabled={updating === item.id} onClick={() => void updateStatus(item, "approved")}><CheckCircle2 className="mr-1 h-4 w-4" /> Approve</Button>
                      <Button size="sm" variant="outline" disabled={updating === item.id} onClick={() => void updateStatus(item, "rejected")}><XCircle className="mr-1 h-4 w-4" /> Reject</Button>
                    </>}
                    {item.status === "approved" && <Button size="sm" disabled={updating === item.id} onClick={() => void updateStatus(item, "issued")}><PackageCheck className="mr-1 h-4 w-4" /> Mark as issued</Button>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
