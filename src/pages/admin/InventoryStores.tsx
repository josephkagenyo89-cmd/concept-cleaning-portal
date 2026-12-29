/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Package, Plus, RefreshCw, ClipboardCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

type Item = { id: string; sku: string | null; name: string; category: string; unit: string; reorder_level: number };
type Location = { id: string; name: string };
type Balance = { item_id: string; location_id: string; location_name: string; name: string; sku: string | null; category: string; unit: string; reorder_level: number; quantity_on_hand: number };
type LpoItem = { description: string; qty: number; unit_price: number };
type Lpo = { id: string; lpo_number: string; supplier_id: string; items: LpoItem[]; suppliers?: { name: string } | null; receipt_status: string };
type Grn = { id: string; grn_number: string; lpo_id: string; status: string; received_date: string; delivery_note_number: string | null; goods_received_notes_lines?: { accepted_quantity: number }[]; lpo?: { lpo_number: string } | null };
type GrnLineForm = { lpo_item_index: number; description: string; ordered_quantity: number; delivered_quantity: string; accepted_quantity: string; rejected_quantity: string; unit_cost: number; inventory_item_id: string; unit: string; rejection_reason: string };

const InventoryStores = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [lpos, setLpos] = useState<Lpo[]>([]);
  const [grns, setGrns] = useState<Grn[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGrn, setShowGrn] = useState(false);
  const [selectedLpoId, setSelectedLpoId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<GrnLineForm[]>([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"stock" | "grns">("stock");

  const load = useCallback(async () => {
    setLoading(true);
    const [i, l, b, p, g] = await Promise.all([
      supabase.from("inventory_items" as any).select("id,sku,name,category,unit,reorder_level").eq("is_active", true).order("name"),
      supabase.from("inventory_locations" as any).select("id,name").eq("is_active", true).order("name"),
      supabase.from("inventory_stock_balances" as any).select("*").order("name"),
      supabase.from("lpos" as any).select("id,lpo_number,supplier_id,items,receipt_status,suppliers(name)").eq("approval_status", "approved").neq("receipt_status", "fully_received").order("created_at", { ascending: false }),
      supabase.from("goods_received_notes" as any).select("id,grn_number,lpo_id,status,received_date,delivery_note_number,lpo:lpos(lpo_number)").order("created_at", { ascending: false }).limit(100),
    ]);
    const error = i.error || l.error || b.error || p.error || g.error;
    if (error) toast.error(error.message);
    setItems((i.data || []) as Item[]);
    setLocations((l.data || []) as Location[]);
    setBalances((b.data || []) as Balance[]);
    setLpos((p.data || []) as Lpo[]);
    setGrns((g.data || []) as Grn[]);
    if (!locationId && l.data?.[0]) setLocationId(l.data[0].id);
    setLoading(false);
  }, [locationId]);

  useEffect(() => { void load(); }, [load]);

  const selectedLpo = useMemo(() => lpos.find((l) => l.id === selectedLpoId), [lpos, selectedLpoId]);
  const beginGrn = () => {
    setSelectedLpoId("");
    setLines([]);
    setDeliveryNote("");
    setNotes("");
    setShowGrn(true);
  };

  const chooseLpo = (id: string) => {
    setSelectedLpoId(id);
    const lpo = lpos.find((x) => x.id === id);
    if (!lpo) { setLines([]); return; }
    const source = Array.isArray(lpo.items) ? lpo.items : [];
    setLines(source.map((line, index) => ({
      lpo_item_index: index, description: line.description || "LPO item",
      ordered_quantity: Number(line.qty) || 0, delivered_quantity: "0", accepted_quantity: "0",
      rejected_quantity: "0", unit_cost: Number(line.unit_price) || 0,
      inventory_item_id: items.find((item) => item.name.toLowerCase() === String(line.description || "").toLowerCase())?.id || "",
      unit: "piece", rejection_reason: "",
    })));
  };

  const updateLine = (index: number, patch: Partial<GrnLineForm>) =>
    setLines((current) => current.map((line, i) => i === index ? { ...line, ...patch } : line));

  const saveGrn = async () => {
    if (!selectedLpo || !locationId) return toast.error("Select an approved LPO and receiving store.");
    if (!lines.length || lines.some((line) => !line.inventory_item_id)) return toast.error("Map every LPO line to an inventory item before saving.");
    if (lines.some((line) => {
      const delivered = Number(line.delivered_quantity), accepted = Number(line.accepted_quantity), rejected = Number(line.rejected_quantity);
      return !Number.isFinite(delivered) || !Number.isFinite(accepted) || !Number.isFinite(rejected) ||
        delivered < 0 || accepted < 0 || rejected < 0 || accepted + rejected > delivered || delivered > line.ordered_quantity;
    })) return toast.error("Check quantities: accepted + rejected cannot exceed delivered, and delivery cannot exceed the LPO quantity.");
    if (lines.every((line) => Number(line.delivered_quantity) === 0)) return toast.error("Enter at least one delivered quantity.");
    setSaving(true);
    const { data: header, error: headerError } = await supabase.from("goods_received_notes" as any).insert({
      lpo_id: selectedLpo.id, supplier_id: selectedLpo.supplier_id, location_id: locationId,
      delivery_note_number: deliveryNote.trim() || null, received_date: receivedDate,
      notes: notes.trim() || null, received_by: user?.id ?? null,
    }).select("id,grn_number").single();
    if (headerError || !header) {
      toast.error(headerError?.message || "Could not create GRN.");
      setSaving(false); return;
    }
    const { error: linesError } = await supabase.from("goods_received_note_lines" as any).insert(lines.map((line) => ({
      grn_id: header.id, lpo_item_index: line.lpo_item_index, inventory_item_id: line.inventory_item_id,
      description: line.description, unit: line.unit || items.find((x) => x.id === line.inventory_item_id)?.unit || "piece",
      ordered_quantity: line.ordered_quantity, delivered_quantity: Number(line.delivered_quantity),
      accepted_quantity: Number(line.accepted_quantity), rejected_quantity: Number(line.rejected_quantity),
      unit_cost: line.unit_cost, rejection_reason: line.rejection_reason.trim() || null,
    })));
    if (linesError) {
      toast.error("GRN draft created, but its lines could not be saved: " + linesError.message);
      setSaving(false); void load(); return;
    }
    const { data: posted, error: postError } = await supabase.rpc("post_goods_received_note" as any, { p_grn_id: header.id });
    if (postError) {
      toast.error("GRN " + header.grn_number + " saved as draft; posting failed: " + postError.message);
      setSaving(false); void load(); return;
    }
    toast.success("GRN " + header.grn_number + " posted. Accepted goods added to inventory.");
    setSaving(false); setShowGrn(false); void load();
    if (posted) setTab("grns");
  };

  const lowStock = balances.filter((x) => Number(x.quantity_on_hand) <= Number(x.reorder_level));

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" /><h1 className="text-xl font-bold">Inventory & Stores</h1></div><p className="mt-1 text-sm text-muted-foreground">Receive purchased goods through GRNs linked to approved LPOs. Only accepted quantities enter stock.</p></div>
      <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-4 w-4" />Refresh</Button><Button size="sm" onClick={beginGrn}><Plus className="mr-1 h-4 w-4" />Create GRN</Button></div>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Active stock items</p><p className="mt-1 text-2xl font-semibold">{items.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="flex items-center gap-1 text-xs text-muted-foreground"><AlertTriangle className="h-3.5 w-3.5" />At / below reorder level</p><p className="mt-1 text-2xl font-semibold">{lowStock.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Approved LPOs awaiting delivery</p><p className="mt-1 text-2xl font-semibold">{lpos.length}</p></div>
    </div>

    {showGrn && <section className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between"><h2 className="font-semibold">New Goods Received Note</h2><Button variant="ghost" size="sm" onClick={() => setShowGrn(false)}>Close</Button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm"><span className="text-muted-foreground">Approved LPO *</span><select className="h-10 w-full rounded-md border bg-background px-3" value={selectedLpoId} onChange={(e) => chooseLpo(e.target.value)}><option value="">Select LPO</option>{lpos.map((l) => <option key={l.id} value={l.id}>{l.lpo_number} · {l.suppliers?.name || "Supplier"} · {l.receipt_status || "not received"}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span className="text-muted-foreground">Receiving store *</span><select className="h-10 w-full rounded-md border bg-background px-3" value={locationId} onChange={(e) => setLocationId(e.target.value)}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="space-y-1 text-sm"><span className="text-muted-foreground">Date received</span><Input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} /></label>
        <label className="space-y-1 text-sm"><span className="text-muted-foreground">Supplier delivery note number</span><Input value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} placeholder="Supplier DN / reference" /></label>
      </div>
      {selectedLpo && <div className="space-y-3"><div className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck className="h-4 w-4" />LPO {selectedLpo.lpo_number} · {selectedLpo.suppliers?.name || "Supplier"}</div>
        <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[900px] text-sm"><thead className="bg-muted/50"><tr>{["LPO item","Ordered","Inventory item","Delivered","Accepted","Rejected","Unit cost"].map((h) => <th key={h} className="p-2 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead><tbody className="divide-y">{lines.map((line, index) => <tr key={line.lpo_item_index}>
          <td className="p-2 font-medium">{line.description}</td><td className="p-2">{line.ordered_quantity}</td>
          <td className="p-2"><select className="h-9 w-full rounded-md border bg-background px-2" value={line.inventory_item_id} onChange={(e) => updateLine(index, { inventory_item_id: e.target.value, unit: items.find((x) => x.id === e.target.value)?.unit || "piece" })}><option value="">Map inventory item *</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}</select></td>
          <td className="p-2"><Input className="w-24" type="number" min="0" max={line.ordered_quantity} step="0.001" value={line.delivered_quantity} onChange={(e) => updateLine(index, { delivered_quantity: e.target.value, accepted_quantity: e.target.value, rejected_quantity: "0" })} /></td>
          <td className="p-2"><Input className="w-24" type="number" min="0" step="0.001" value={line.accepted_quantity} onChange={(e) => updateLine(index, { accepted_quantity: e.target.value })} /></td>
          <td className="p-2"><Input className="w-24" type="number" min="0" step="0.001" value={line.rejected_quantity} onChange={(e) => updateLine(index, { rejected_quantity: e.target.value })} /></td>
          <td className="p-2">KES {line.unit_cost.toLocaleString()}</td>
        </tr>)}</tbody></table></div>
        <p className="text-xs text-muted-foreground">Delivered quantities default to accepted. Adjust accepted and rejected quantities after inspection. Rejected goods are recorded but never added to stock. Outstanding quantities remain available for another GRN.</p>
      </div>}
      <Textarea placeholder="Receiving notes / discrepancies" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex gap-2"><Button disabled={saving || !selectedLpo} onClick={() => void saveGrn()}>{saving ? "Posting…" : "Save & post GRN"}</Button><Button variant="outline" disabled={saving} onClick={() => setShowGrn(false)}>Cancel</Button></div>
    </section>}

    <div className="flex gap-2 border-b"><Button size="sm" variant={tab === "stock" ? "default" : "ghost"} onClick={() => setTab("stock")}>Stock balances</Button><Button size="sm" variant={tab === "grns" ? "default" : "ghost"} onClick={() => setTab("grns")}>Goods received notes</Button></div>
    {tab === "stock" ? <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{["Item","Category","Store","On hand","Reorder at","Status"].map((h) => <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead><tbody className="divide-y">{loading ? <tr><td colSpan={6} className="p-5 text-center text-muted-foreground">Loading stock…</td></tr> : balances.length === 0 ? <tr><td colSpan={6} className="p-5 text-center text-muted-foreground">No stock balances yet. Create a GRN against an approved LPO to receive goods.</td></tr> : balances.map((x) => { const low = Number(x.quantity_on_hand) <= Number(x.reorder_level); return <tr key={x.item_id + x.location_id}><td className="p-3 font-medium">{x.name}<span className="block text-xs text-muted-foreground">{x.sku || "No SKU"} · {x.unit}</span></td><td className="p-3">{x.category}</td><td className="p-3">{x.location_name}</td><td className="p-3 font-semibold tabular-nums">{Number(x.quantity_on_hand).toLocaleString()} {x.unit}</td><td className="p-3">{Number(x.reorder_level).toLocaleString()} {x.unit}</td><td className="p-3">{low ? "Reorder needed" : "In stock"}</td></tr>; })}</tbody></table></div> :
    <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{["GRN number","LPO reference","Date received","Delivery note","Status"].map((h) => <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead><tbody className="divide-y">{grns.length === 0 ? <tr><td colSpan={5} className="p-5 text-center text-muted-foreground">No GRNs recorded yet.</td></tr> : grns.map((g) => <tr key={g.id}><td className="p-3 font-semibold">{g.grn_number}</td><td className="p-3">{g.lpo?.lpo_number || "—"}</td><td className="p-3">{g.received_date}</td><td className="p-3">{g.delivery_note_number || "—"}</td><td className="p-3 capitalize">{g.status}</td></tr>)}</tbody></table></div>}
    <p className="text-xs text-muted-foreground">LPOs authorise purchases. GRNs document physical receipt. Only accepted quantities from a posted GRN increase inventory; posted GRNs are retained for audit.</p>
  </div>;
};

export default InventoryStores;
