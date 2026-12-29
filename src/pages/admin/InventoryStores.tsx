import { useCallback, useEffect, useState } from "react";
import { Package, Plus, ArrowDownToLine, ArrowUpFromLine, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

type Item = { id: string; sku: string | null; name: string; category: string; unit: string; reorder_level: number; is_active: boolean };
type Location = { id: string; name: string };
type Balance = { item_id: string; location_id: string; location_name: string; name: string; sku: string | null; category: string; unit: string; reorder_level: number; quantity_on_hand: number };
type Movement = { id: string; movement_type: string; quantity: number; unit_cost: number | null; reference: string | null; notes: string | null; created_at: string; item?: { name: string; unit: string } | null; location?: { name: string } | null; booking?: { booking_code: string | null; client_name: string } | null; employee?: { first_name: string; last_name: string } | null };
type Choice = { id: string; label: string };

const InventoryStores = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [employees, setEmployees] = useState<Choice[]>([]);
  const [bookings, setBookings] = useState<Choice[]>([]);
  const [lpos, setLpos] = useState<Choice[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  const [showItem, setShowItem] = useState(false);
  const [showMovement, setShowMovement] = useState(false);
  const [itemForm, setItemForm] = useState({ sku: "", name: "", category: "Cleaning supplies", unit: "piece", reorder_level: "0", notes: "" });
  const [movementForm, setMovementForm] = useState({ item_id: "", location_id: "", movement_type: "receipt", quantity: "1", unit_cost: "", lpo_id: "", employee_id: "", booking_id: "", reference: "", notes: "" });

  const load = useCallback(async () => {
    setLoading(true);
    const [i, l, b, m, e, bk, po] = await Promise.all([
      supabase.from("inventory_items" as any).select("*").eq("is_active", true).order("name"),
      supabase.from("inventory_locations" as any).select("id,name").eq("is_active", true).order("name"),
      supabase.from("inventory_stock_balances" as any).select("*").order("name"),
      supabase.from("inventory_movements" as any).select("id,movement_type,quantity,unit_cost,reference,notes,created_at,item:inventory_items(name,unit),location:inventory_locations(name),booking:bookings(booking_code,client_name),employee:employees(first_name,last_name)").order("created_at", { ascending: false }).limit(100),
      supabase.from("employees" as any).select("id,first_name,last_name,employee_code").eq("employment_status", "active").order("first_name"),
      supabase.from("bookings" as any).select("id,booking_code,client_name").not("status", "in", "(cancelled)").order("created_at", { ascending: false }).limit(200),
      supabase.from("lpos" as any).select("id,lpo_number").eq("approval_status", "approved").order("created_at", { ascending: false }),
    ]);
    const error = i.error || l.error || b.error || m.error;
    if (error) toast.error(error.message);
    setItems((i.data || []) as Item[]);
    setLocations((l.data || []) as Location[]);
    setBalances((b.data || []) as Balance[]);
    setMovements((m.data || []) as Movement[]);
    setEmployees((e.data || []).map((x: any) => ({ id: x.id, label: [x.first_name, x.last_name, x.employee_code].filter(Boolean).join(" · ") })));
    setBookings((bk.data || []).map((x: any) => ({ id: x.id, label: [x.booking_code || x.id.slice(0, 8), x.client_name].filter(Boolean).join(" · ") })));
    setLpos((po.data || []).map((x: any) => ({ id: x.id, label: x.lpo_number })));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveItem = async () => {
    if (!itemForm.name.trim()) return toast.error("Enter an item name.");
    const { error } = await supabase.from("inventory_items" as any).insert({
      sku: itemForm.sku.trim() || null, name: itemForm.name.trim(), category: itemForm.category.trim() || "General",
      unit: itemForm.unit.trim() || "piece", reorder_level: Number(itemForm.reorder_level) || 0,
      notes: itemForm.notes.trim() || null, created_by: user?.id ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Stock item added.");
    setItemForm({ sku: "", name: "", category: "Cleaning supplies", unit: "piece", reorder_level: "0", notes: "" });
    setShowItem(false); void load();
  };

  const saveMovement = async () => {
    const qty = Number(movementForm.quantity);
    if (!movementForm.item_id || !movementForm.location_id || !Number.isFinite(qty) || qty <= 0) return toast.error("Select an item and store, then enter a quantity greater than zero.");
    if (movementForm.movement_type === "issue" && !movementForm.employee_id && !movementForm.booking_id) return toast.error("For an issue, select the employee receiving stock or the job using it.");
    if (movementForm.movement_type === "receipt" && !movementForm.lpo_id) return toast.error("Link stock receipts to an approved LPO.");
    const { error } = await supabase.from("inventory_movements" as any).insert({
      item_id: movementForm.item_id, location_id: movementForm.location_id, movement_type: movementForm.movement_type,
      quantity: qty, unit_cost: movementForm.unit_cost ? Number(movementForm.unit_cost) : null,
      lpo_id: movementForm.lpo_id || null, employee_id: movementForm.employee_id || null,
      booking_id: movementForm.booking_id || null, reference: movementForm.reference.trim() || null,
      notes: movementForm.notes.trim() || null, created_by: user?.id ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success(movementForm.movement_type === "receipt" ? "Goods received into stock." : "Stock issue recorded.");
    setShowMovement(false);
    setMovementForm({ item_id: "", location_id: locations[0]?.id || "", movement_type: "receipt", quantity: "1", unit_cost: "", lpo_id: "", employee_id: "", booking_id: "", reference: "", notes: "" });
    void load();
  };

  const totalItems = items.length;
  const lowStock = balances.filter((x) => Number(x.quantity_on_hand) <= Number(x.reorder_level));
  const stockValue = movements.reduce((sum, m) => sum + (m.movement_type === "receipt" ? Number(m.quantity) * Number(m.unit_cost || 0) : 0), 0);

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" /><h1 className="text-xl font-bold">Inventory & Stores</h1></div><p className="mt-1 text-sm text-muted-foreground">Track supplies from approved purchase orders through store receiving and job or staff issues.</p></div>
      <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-4 w-4" />Refresh</Button><Button size="sm" onClick={() => setShowItem((v) => !v)}><Plus className="mr-1 h-4 w-4" />Add item</Button><Button size="sm" onClick={() => { setMovementForm((v) => ({ ...v, location_id: locations[0]?.id || "" })); setShowMovement((v) => !v); }}><ArrowDownToLine className="mr-1 h-4 w-4" />Record stock</Button></div>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Active stock items</p><p className="mt-1 text-2xl font-semibold">{totalItems}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="flex items-center gap-1 text-xs text-muted-foreground"><AlertTriangle className="h-3.5 w-3.5" />At / below reorder level</p><p className="mt-1 text-2xl font-semibold">{lowStock.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Recent received value · 100 movements</p><p className="mt-1 text-2xl font-semibold">KES {stockValue.toLocaleString()}</p></div>
    </div>

    {showItem && <section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">Add stock item</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Input placeholder="Item name *" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
      <Input placeholder="SKU / item code" value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} />
      <Input placeholder="Category" value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} />
      <Input placeholder="Unit (litre, bottle, piece)" value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} />
      <Input type="number" min="0" placeholder="Reorder level" value={itemForm.reorder_level} onChange={(e) => setItemForm({ ...itemForm, reorder_level: e.target.value })} />
    </div><Textarea placeholder="Notes (optional)" value={itemForm.notes} onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })} /><div className="flex gap-2"><Button onClick={() => void saveItem()}>Save item</Button><Button variant="outline" onClick={() => setShowItem(false)}>Cancel</Button></div></section>}

    {showMovement && <section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">Record stock movement</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.movement_type} onChange={(e) => setMovementForm({ ...movementForm, movement_type: e.target.value, lpo_id: "", employee_id: "", booking_id: "" })}><option value="receipt">Goods received</option><option value="issue">Issue to staff / job</option><option value="adjustment">Positive stock adjustment</option></select>
      <select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.item_id} onChange={(e) => setMovementForm({ ...movementForm, item_id: e.target.value })}><option value="">Select item *</option>{items.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</select>
      <select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.location_id} onChange={(e) => setMovementForm({ ...movementForm, location_id: e.target.value })}><option value="">Select store *</option>{locations.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <Input type="number" min="0.001" step="0.001" placeholder="Quantity *" value={movementForm.quantity} onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })} />
      {movementForm.movement_type === "receipt" && <><select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.lpo_id} onChange={(e) => setMovementForm({ ...movementForm, lpo_id: e.target.value })}><option value="">Approved LPO *</option>{lpos.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select><Input type="number" min="0" step="0.01" placeholder="Unit cost (KES)" value={movementForm.unit_cost} onChange={(e) => setMovementForm({ ...movementForm, unit_cost: e.target.value })} /></>}
      {movementForm.movement_type === "issue" && <><select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.employee_id} onChange={(e) => setMovementForm({ ...movementForm, employee_id: e.target.value })}><option value="">Employee receiving (optional if job selected)</option>{employees.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select><select className="h-10 rounded-md border bg-background px-3 text-sm" value={movementForm.booking_id} onChange={(e) => setMovementForm({ ...movementForm, booking_id: e.target.value })}><option value="">Job / booking (optional if employee selected)</option>{bookings.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></>}
      <Input placeholder="Reference (delivery note / issue note)" value={movementForm.reference} onChange={(e) => setMovementForm({ ...movementForm, reference: e.target.value })} />
    </div><Textarea placeholder="Notes / reason" value={movementForm.notes} onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })} /><div className="flex gap-2"><Button onClick={() => void saveMovement()}>{movementForm.movement_type === "receipt" ? "Receive goods" : "Save movement"}</Button><Button variant="outline" onClick={() => setShowMovement(false)}>Cancel</Button></div><p className="text-xs text-muted-foreground">Receipts must reference an approved LPO. Issues must identify the employee or booking. Every movement is retained in the stock ledger.</p></section>}

    <div className="flex gap-2 border-b"><Button variant={tab === "stock" ? "default" : "ghost"} size="sm" onClick={() => setTab("stock")}>Stock balances</Button><Button variant={tab === "movements" ? "default" : "ghost"} size="sm" onClick={() => setTab("movements")}>Movement history</Button></div>
    {tab === "stock" ? <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{["Item","Category","Store","On hand","Reorder at","Status"].map((h) => <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead><tbody className="divide-y">{loading ? <tr><td colSpan={6} className="p-5 text-center text-muted-foreground">Loading stock…</td></tr> : balances.length === 0 ? <tr><td colSpan={6} className="p-5 text-center text-muted-foreground">No stock items yet. Add an item, then receive it against an approved LPO.</td></tr> : balances.map((x) => { const low = Number(x.quantity_on_hand) <= Number(x.reorder_level); return <tr key={x.item_id + x.location_id}><td className="p-3 font-medium">{x.name}<span className="block text-xs text-muted-foreground">{x.sku || "No SKU"} · {x.unit}</span></td><td className="p-3">{x.category}</td><td className="p-3">{x.location_name}</td><td className="p-3 font-semibold tabular-nums">{Number(x.quantity_on_hand).toLocaleString()} {x.unit}</td><td className="p-3">{Number(x.reorder_level).toLocaleString()} {x.unit}</td><td className="p-3"><span className={low ? "rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-800" : "rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-800"}>{low ? "Reorder needed" : "In stock"}</span></td></tr>; })}</tbody></table></div> :
    <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{["Date","Item","Movement","Quantity","Job / Staff","Reference"].map((h) => <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead><tbody className="divide-y">{movements.length === 0 ? <tr><td colSpan={6} className="p-5 text-center text-muted-foreground">No stock movements recorded.</td></tr> : movements.map((m) => <tr key={m.id}><td className="p-3 whitespace-nowrap">{new Date(m.created_at).toLocaleString()}</td><td className="p-3">{m.item?.name || "—"}</td><td className="p-3 capitalize">{m.movement_type}</td><td className="p-3 tabular-nums">{Number(m.quantity).toLocaleString()} {m.item?.unit || ""}</td><td className="p-3">{m.booking?.booking_code || (m.employee ? [m.employee.first_name, m.employee.last_name].join(" ") : "—")}</td><td className="p-3">{m.reference || m.notes || "—"}</td></tr>)}</tbody></table></div>}
    <p className="text-xs text-muted-foreground">Stock balances are calculated from the movement ledger. Historical transactions are retained for auditability.</p>
  </div>;
};

export default InventoryStores;
