import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/hooks/use-toast';
import { Copy, Edit2, Package, Plus, RefreshCw, Search, Star, Trash2 } from 'lucide-react';

type Offer = {
  id: string; offer_key: string; offer_type: string; title: string; description: string | null;
  terms: string | null; price_mode: string; price_value: number | null; currency: string;
  active: boolean; featured: boolean; starts_at: string | null; ends_at: string | null;
  display_order: number; solution_category: string | null; tier: string | null;
};
type Service = { id: string; name: string; base_price: number; is_active: boolean; category: string };
type PackageItem = {
  id?: string; service_id: string; item_label: string; size_label: string; quantity: string;
  individual_price: string; unit_cost: string; complimentary: boolean; display_order: number; active: boolean;
};
const emptyItem = (): PackageItem => ({ service_id: '', item_label: '', size_label: '', quantity: '1', individual_price: '', unit_cost: '0', complimentary: false, display_order: 0, active: true });
const emptyOffer = () => ({ title: '', offer_key: '', description: '', terms: '', price_mode: 'starting_from', price_value: '', solution_category: '', tier: 'essential', active: false, featured: false, display_order: '0', starts_at: '', ends_at: '' });
const money = (value: number) => new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(value || 0);

export default function AdminPackages() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [packageCosts, setPackageCosts] = useState<Record<string, number>>({});
  const [packageItemCounts, setPackageItemCounts] = useState<Record<string, number>>({});
  const [items, setItems] = useState<PackageItem[]>([]);
  const [form, setForm] = useState(emptyOffer());
  const [editing, setEditing] = useState<Offer | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    const [offerResult, serviceResult, itemResult] = await Promise.all([
      supabase.from('booking_engine_value_offers').select('*').eq('offer_type', 'package').order('display_order').order('title'),
      supabase.from('services').select('id,name,base_price,is_active,category').order('name'),
      supabase.from('booking_engine_package_items').select('id,offer_id,quantity,unit_cost').eq('active', true),
    ]);
    if (offerResult.error) toast({ title: 'Could not load packages', description: offerResult.error.message, variant: 'destructive' });
    else setOffers((offerResult.data || []) as Offer[]);
    if (serviceResult.error) toast({ title: 'Could not load services', description: serviceResult.error.message, variant: 'destructive' });
    else setServices((serviceResult.data || []) as Service[]);
    if (itemResult.error) toast({ title: 'Could not load package cost estimates', description: itemResult.error.message, variant: 'destructive' });
    else {
      setPackageCosts((itemResult.data || []).reduce((totals: Record<string, number>, row: any) => { totals[row.offer_id] = (totals[row.offer_id] || 0) + Number(row.quantity || 0) * Number(row.unit_cost || 0); return totals; }, {}));
      setPackageItemCounts((itemResult.data || []).reduce((counts: Record<string, number>, row: any) => { counts[row.offer_id] = (counts[row.offer_id] || 0) + 1; return counts; }, {}));
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const inferredTier = (offer: Offer) => offer.tier || (offer.offer_key.startsWith('premium_') ? 'premium' : offer.offer_key.startsWith('essential_') ? 'essential' : 'unassigned');
  const hasIncludedServices = (offer: Offer) => (packageItemCounts[offer.id] || 0) > 0;

  const filtered = useMemo(() => offers.filter((offer) => {
    const matchesSearch = [offer.title, offer.offer_key, offer.solution_category || ''].some((value) => value.toLowerCase().includes(search.toLowerCase()));
    const matchesTier = tierFilter === 'all' || inferredTier(offer) === tierFilter;
    const complete = hasIncludedServices(offer);
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? offer.active && complete : !offer.active || !complete);
    return matchesSearch && matchesTier && matchesStatus;
  }), [offers, search, tierFilter, statusFilter, packageItemCounts]);

  const stats = useMemo(() => ({
    total: offers.length, active: offers.filter((offer) => offer.active && hasIncludedServices(offer)).length,
    incomplete: offers.filter((offer) => offer.active && !hasIncludedServices(offer)).length,
    featured: offers.filter((offer) => offer.featured && offer.active && hasIncludedServices(offer)).length,
    categories: new Set(offers.map((offer) => offer.solution_category).filter(Boolean)).size,
  }), [offers]);

  const openCreate = () => {
    setEditing(null); setForm(emptyOffer()); setItems([emptyItem()]); setOpen(true);
  };

  const openEdit = async (offer: Offer) => {
    setEditing(offer);
    setForm({
      title: offer.title, offer_key: offer.offer_key, description: offer.description || '', terms: offer.terms || '',
      price_mode: offer.price_mode, price_value: offer.price_value == null ? '' : String(offer.price_value),
      solution_category: offer.solution_category || '', tier: inferredTier(offer) === 'unassigned' ? 'essential' : inferredTier(offer),
      active: offer.active, featured: offer.featured, display_order: String(offer.display_order ?? 0),
      starts_at: offer.starts_at ? offer.starts_at.slice(0, 16) : '', ends_at: offer.ends_at ? offer.ends_at.slice(0, 16) : '',
    });
    const { data, error } = await supabase.from('booking_engine_package_items').select('*').eq('offer_id', offer.id).order('display_order');
    if (error) { toast({ title: 'Could not load package items', description: error.message, variant: 'destructive' }); return; }
    setItems((data || []).map((row: any) => ({
      id: row.id, service_id: row.service_id, item_label: row.item_label || '', size_label: row.size_label || '',
      quantity: String(row.quantity ?? 1), individual_price: row.individual_price == null ? '' : String(row.individual_price),
      unit_cost: String(row.unit_cost ?? 0), complimentary: Boolean(row.complimentary), display_order: row.display_order ?? 0, active: row.active !== false,
    })));
    if (!(data || []).length) setItems([emptyItem()]);
    setOpen(true);
  };

  const updateItem = (index: number, patch: Partial<PackageItem>) => setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  const selectService = (index: number, serviceId: string) => {
    const service = services.find((entry) => entry.id === serviceId);
    updateItem(index, { service_id: serviceId, item_label: service?.name || '', individual_price: service ? String(service.base_price) : '' });
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Package details required', description: 'Enter a package name.', variant: 'destructive' }); return;
    }
    const validItems = items.filter((item) => item.service_id);
    if (!validItems.length) {
      toast({ title: 'Add at least one service', description: 'A package must contain at least one linked service.', variant: 'destructive' }); return;
    }
    if (validItems.some((item) => Number(item.quantity) <= 0 || Number(item.unit_cost) < 0)) {
      toast({ title: 'Check package quantities and costs', description: 'Quantities must be above zero and costs cannot be negative.', variant: 'destructive' }); return;
    }
    setSaving(true);
    const key = (form.offer_key.trim() || form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).slice(0, 120);
    const payload = {
      offer_key: key, offer_type: 'package', title: form.title.trim(), description: form.description.trim() || null,
      terms: form.terms.trim() || null, price_mode: form.price_mode,
      price_value: form.price_mode === 'quotation' || form.price_value === '' ? null : Number(form.price_value),
      currency: 'KES', solution_category: form.solution_category.trim() || null, tier: form.tier,
      active: form.active, featured: form.featured, display_order: Number(form.display_order) || 0,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null, updated_at: new Date().toISOString(),
    };
    try {
      let offerId = editing?.id;
      if (editing) {
        const { error } = await supabase.from('booking_engine_value_offers').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('booking_engine_value_offers').insert({ ...payload, created_at: new Date().toISOString() }).select('id').single();
        if (error) throw error;
        offerId = data.id;
      }
      const rows = validItems.map((item, index) => ({
        ...(item.id ? { id: item.id } : {}), offer_id: offerId, service_id: item.service_id,
        item_label: item.item_label || services.find((service) => service.id === item.service_id)?.name || null,
        size_label: item.size_label || null, quantity: Number(item.quantity), individual_price: item.individual_price === '' ? null : Number(item.individual_price),
        unit_cost: Number(item.unit_cost) || 0, complimentary: item.complimentary, display_order: index, active: item.active, updated_at: new Date().toISOString(),
      }));
      const { data: savedItems, error: itemError } = await supabase.from('booking_engine_package_items').upsert(rows, { onConflict: 'id' }).select('id');
      if (itemError) throw itemError;
      const retainedIds = (savedItems || []).map((row: { id: string }) => row.id);
      if (editing) {
        let deletion = supabase.from('booking_engine_package_items').delete().eq('offer_id', offerId);
        if (retainedIds.length) deletion = deletion.not('id', 'in', '(' + retainedIds.join(',') + ')');
        const { error: deleteError } = await deletion;
        if (deleteError) throw deleteError;
      }
      toast({ title: editing ? 'Package updated' : 'Package created', description: 'Package and included services have been saved.' });
      setOpen(false); await load();
    } catch (error) {
      toast({ title: 'Package save failed', description: error instanceof Error ? error.message : 'Unexpected database error.', variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const toggleStatus = async (offer: Offer, field: 'active' | 'featured') => {
    if (field === 'active' && !offer.active && !hasIncludedServices(offer)) {
      toast({ title: 'Package cannot be published', description: 'Add at least one active included service before publishing this package.', variant: 'destructive' }); return;
    }
    if (field === 'featured' && !offer.featured && (!offer.active || !hasIncludedServices(offer))) {
      toast({ title: 'Package cannot be featured', description: 'Publish a complete package before featuring it.', variant: 'destructive' }); return;
    }
    const { error } = await supabase.from('booking_engine_value_offers').update({ [field]: !offer[field], updated_at: new Date().toISOString() }).eq('id', offer.id);
    if (error) toast({ title: 'Package update failed', description: error.message, variant: 'destructive' });
    else { toast({ title: field === 'active' ? (offer.active ? 'Package unpublished' : 'Package published') : (offer.featured ? 'Feature removed' : 'Package featured') }); await load(); }
  };

  const duplicate = async (offer: Offer) => {
    const { data: sourceItems, error: itemError } = await supabase.from('booking_engine_package_items').select('*').eq('offer_id', offer.id);
    if (itemError) { toast({ title: 'Could not duplicate package', description: itemError.message, variant: 'destructive' }); return; }
    const { data: copy, error } = await supabase.from('booking_engine_value_offers').insert({
      offer_key: `${offer.offer_key}-copy-${Date.now().toString().slice(-5)}`, offer_type: 'package', title: `${offer.title} (Copy)`,
      description: offer.description, terms: offer.terms, price_mode: offer.price_mode, price_value: offer.price_value, currency: offer.currency,
      active: false, featured: false, display_order: offer.display_order, solution_category: offer.solution_category, tier: offer.tier,
    }).select('id').single();
    if (error) { toast({ title: 'Could not duplicate package', description: error.message, variant: 'destructive' }); return; }
    if (sourceItems?.length) {
      const rows = sourceItems.map(({ id, created_at, updated_at, offer_id, ...item }: any) => ({ ...item, offer_id: copy.id }));
      const { error: copyError } = await supabase.from('booking_engine_package_items').insert(rows);
      if (copyError) {
        await supabase.from('booking_engine_value_offers').delete().eq('id', copy.id);
        toast({ title: 'Could not duplicate package', description: copyError.message, variant: 'destructive' }); return;
      }
    }
    toast({ title: 'Draft copy created', description: 'Review the duplicate before publishing.' }); await load();
  };

  const remove = async (offer: Offer) => {
    if (!window.confirm(`Delete “${offer.title}”? This cannot be undone.`)) return;
    const { error } = await supabase.from('booking_engine_value_offers').delete().eq('id', offer.id);
    if (error) toast({ title: 'Could not delete package', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Package deleted' }); await load(); }
  };

  const estimatedCost = (rows: PackageItem[]) => rows.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_cost) || 0), 0);
  const complimentaryCount = items.filter((item) => item.complimentary && item.service_id).length;
  const price = Number(form.price_value) || 0;
  const cost = estimatedCost(items);
  const grossProfit = price - cost;
  const margin = price > 0 ? (grossProfit / price) * 100 : 0;

  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="flex items-center gap-2"><Package className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold">Package Management</h1></div><p className="text-sm text-muted-foreground mt-1">Build, price and publish the home-care solutions shown on your website.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button><Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Create Package</Button></div>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      {[['Total packages', stats.total], ['Published & complete', stats.active], ['Incomplete active', stats.incomplete], ['Featured', stats.featured], ['Solution categories', stats.categories]].map(([label, value]) => <Card key={String(label)}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold mt-1">{value}</p></CardContent></Card>)}
    </div>
    <Card><CardContent className="p-4 space-y-3">
      <div className="flex flex-col md:flex-row gap-3"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search packages, category or key..." value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <Select value={tierFilter} onValueChange={setTierFilter}><SelectTrigger className="md:w-44"><SelectValue placeholder="All tiers" /></SelectTrigger><SelectContent><SelectItem value="all">All tiers</SelectItem><SelectItem value="essential">Essential</SelectItem><SelectItem value="premium">Premium</SelectItem><SelectItem value="ultimate">Ultimate</SelectItem></SelectContent></Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="md:w-40"><SelectValue placeholder="All statuses" /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Published</SelectItem><SelectItem value="inactive">Draft / hidden</SelectItem></SelectContent></Select>
      </div>
      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Package</TableHead><TableHead>Category / Tier</TableHead><TableHead>Starting price</TableHead><TableHead>Est. cost</TableHead><TableHead>Margin</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>{filtered.map((offer) => <TableRow key={offer.id}><TableCell><div className="font-medium">{offer.title}</div><div className="text-xs text-muted-foreground">{offer.offer_key}</div></TableCell>
          <TableCell><div>{offer.solution_category || <span className="text-muted-foreground">Unassigned</span>}</div><Badge variant="outline" className="capitalize mt-1">{inferredTier(offer)}</Badge></TableCell>
          <TableCell>{offer.price_mode === 'quotation' ? 'Quote required' : money(Number(offer.price_value || 0))}</TableCell>
          <TableCell>{money(packageCosts[offer.id] || 0)}</TableCell><TableCell>{Number(offer.price_value || 0) > 0 ? `${(((Number(offer.price_value || 0) - (packageCosts[offer.id] || 0)) / Number(offer.price_value || 0)) * 100).toFixed(1)}%` : `—`}</TableCell>
          <TableCell>{!hasIncludedServices(offer) ? <Badge variant="destructive">Incomplete</Badge> : <Badge variant={offer.active ? 'default' : 'secondary'}>{offer.active ? 'Published' : 'Draft'}</Badge>}{offer.featured && <Badge variant="outline" className="ml-1">Featured</Badge>}</TableCell>
          <TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" title="Edit package" onClick={() => void openEdit(offer)}><Edit2 className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title="Duplicate package" onClick={() => void duplicate(offer)}><Copy className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title={offer.featured ? 'Remove featured status' : 'Feature package'} onClick={() => void toggleStatus(offer, 'featured')}><Star className={`h-4 w-4 ${offer.featured ? 'fill-current text-amber-500' : ''}`} /></Button><Button variant="ghost" size="icon" title={offer.active ? 'Unpublish' : 'Publish'} onClick={() => void toggleStatus(offer, 'active')}>{offer.active ? '●' : '○'}</Button><Button variant="ghost" size="icon" title="Delete package" onClick={() => void remove(offer)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell>
        </TableRow>)}
        {!filtered.length && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{loading ? 'Loading packages…' : 'No packages match these filters.'}</TableCell></TableRow>}</TableBody>
      </Table></div>
    </CardContent></Card>

    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto"><DialogHeader><DialogTitle>{editing ? 'Edit Package' : 'Create Package'}</DialogTitle></DialogHeader>
      <div className="space-y-6">
        <section className="space-y-3"><h3 className="font-semibold">Package identity</h3><div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Package name *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Signature Living Experience" /></div>
          <div className="space-y-1"><Label>Package key</Label><Input value={form.offer_key} onChange={(e) => setForm({ ...form, offer_key: e.target.value })} placeholder="Auto-generated if blank" /></div>
          <div className="space-y-1"><Label>Solution category (optional)</Label><Input value={form.solution_category} onChange={(e) => setForm({ ...form, solution_category: e.target.value })} placeholder="e.g. Sofa & Mattress Revival" /></div>
          <div className="space-y-1"><Label>Tier</Label><Select value={form.tier} onValueChange={(value) => setForm({ ...form, tier: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="essential">Essential</SelectItem><SelectItem value="premium">Premium</SelectItem><SelectItem value="ultimate">Ultimate</SelectItem></SelectContent></Select></div>
        </div><div className="space-y-1"><Label>Customer-facing description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} /></div><div className="space-y-1"><Label>Terms and eligibility</Label><Textarea value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })} rows={2} placeholder="Quantity limits, property size, service location, exclusions…" /></div></section>
        <section className="space-y-3"><h3 className="font-semibold">Pricing and publishing</h3><div className="grid md:grid-cols-3 gap-3">
          <div className="space-y-1"><Label>Price mode</Label><Select value={form.price_mode} onValueChange={(value) => setForm({ ...form, price_mode: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="starting_from">Starting from</SelectItem><SelectItem value="fixed">Fixed price</SelectItem><SelectItem value="quotation">Quotation required</SelectItem></SelectContent></Select></div>
          <div className="space-y-1"><Label>Price (KSh)</Label><Input type="number" min="0" disabled={form.price_mode === 'quotation'} value={form.price_value} onChange={(e) => setForm({ ...form, price_value: e.target.value })} /></div>
          <div className="space-y-1"><Label>Display order</Label><Input type="number" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} /></div>
        </div><div className="grid md:grid-cols-2 gap-3"><div className="space-y-1"><Label>Publish from</Label><Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></div><div className="space-y-1"><Label>Publish until</Label><Input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></div></div>
          <div className="flex flex-wrap gap-6"><div className="flex items-center gap-2"><Switch checked={form.active} onCheckedChange={(value) => setForm({ ...form, active: value })} /><Label>Published on website</Label></div><div className="flex items-center gap-2"><Switch checked={form.featured} onCheckedChange={(value) => setForm({ ...form, featured: value })} /><Label>Featured package</Label></div></div>
        </section>
        <section className="space-y-3"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Included services and complimentary benefits</h3><p className="text-xs text-muted-foreground">Set exact quantities, size limits and internal unit costs for margin tracking.</p></div><Button variant="outline" size="sm" onClick={() => setItems((current) => [...current, emptyItem()])}><Plus className="h-4 w-4 mr-1" />Add item</Button></div>
          <div className="space-y-3">{items.map((item, index) => <div key={item.id || index} className="rounded-lg border p-3 space-y-3"><div className="flex items-center justify-between"><Badge variant="outline">Item {index + 1}</Badge><Button variant="ghost" size="icon" onClick={() => setItems((current) => current.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>
            <div className="grid md:grid-cols-2 gap-3"><div className="space-y-1"><Label>Service *</Label><Select value={item.service_id} onValueChange={(value) => selectService(index, value)}><SelectTrigger><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{services.filter((service) => service.is_active).map((service) => <SelectItem key={service.id} value={service.id}>{service.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label>Display label (optional)</Label><Input value={item.item_label} onChange={(e) => updateItem(index, { item_label: e.target.value })} /></div></div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3"><div className="space-y-1"><Label>Quantity</Label><Input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(e) => updateItem(index, { quantity: e.target.value })} /></div><div className="space-y-1"><Label>Size / limit</Label><Input value={item.size_label} onChange={(e) => updateItem(index, { size_label: e.target.value })} placeholder="e.g. up to 5 seats" /></div><div className="space-y-1"><Label>Individual value (KSh)</Label><Input type="number" min="0" value={item.individual_price} onChange={(e) => updateItem(index, { individual_price: e.target.value })} /></div><div className="space-y-1"><Label>Internal unit cost (KSh)</Label><Input type="number" min="0" value={item.unit_cost} onChange={(e) => updateItem(index, { unit_cost: e.target.value })} /></div></div>
            <div className="flex items-center gap-2"><Switch checked={item.complimentary} onCheckedChange={(value) => updateItem(index, { complimentary: value })} /><Label>Complimentary add-on</Label></div>
          </div>)}</div>
        </section>
        <section className="rounded-lg bg-muted/50 p-4"><h3 className="font-semibold mb-2">Estimated package economics</h3><div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm"><div><p className="text-muted-foreground">Package price</p><p className="font-semibold">{form.price_mode === 'quotation' ? 'To quote' : money(price)}</p></div><div><p className="text-muted-foreground">Estimated service cost</p><p className="font-semibold">{money(cost)}</p></div><div><p className="text-muted-foreground">Gross profit estimate</p><p className="font-semibold">{form.price_mode === 'quotation' ? '—' : money(grossProfit)}</p></div><div><p className="text-muted-foreground">Gross margin</p><p className="font-semibold">{form.price_mode === 'quotation' || price <= 0 ? '—' : `${margin.toFixed(1)}%`}</p></div></div><p className="text-xs text-muted-foreground mt-2">{complimentaryCount} complimentary item(s). Cost estimate uses quantity × internal unit cost; enter actual delivery costs for meaningful margin figures.</p></section>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create package'}</Button></div>
      </div>
    </DialogContent></Dialog>
  </div>;
}
