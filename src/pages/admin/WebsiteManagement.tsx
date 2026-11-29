import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Plus, Pencil, Trash2, Upload, Save, FileText, Images, Package, Truck, Gift, Settings, Wrench } from 'lucide-react';

const db = supabase as any;
const SECTION_NAMES: Record<string, string> = {
  services: 'Services Management', blog: 'Blog Management', portfolio: 'Portfolio Management', products: 'Shop Product Management',
  orders: 'Online Orders Management', settings: 'Website Settings', rewards: 'Customer Rewards Management',
};
const EMPTY: Record<string, any> = {
  blog: { title: '', slug: '', excerpt: '', content: '', cover_image: '', category: 'Cleaning Tips', tags: '', is_published: false, meta_title: '', meta_description: '', keywords: '' },
  portfolio: { title: '', description: '', category: '', location: '', before_image_url: '', after_image_url: '', booking_id: '', client_id: '', featured: false, is_published: true },
  products: { name: '', description: '', price: 0, image_url: '', additional_images: [], category: 'Cleaning', is_active: true, sort_order: 0 },
};
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const image = new Image();
  const source = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image could not be read.'));
      image.src = source;
    });
    let width = Math.min(image.naturalWidth, 1600);
    for (let attempt = 0; attempt < 16; attempt++) {
      const height = Math.max(1, Math.round(image.naturalHeight * width / image.naturalWidth));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image compression is unavailable in this browser.');
      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', Math.max(0.12, 0.82 - attempt * 0.055)));
      if (blob && blob.size <= 10 * 1024) return blob;
      width = Math.max(96, Math.floor(width * 0.78));
    }
    throw new Error('This image cannot be reduced to 10 KB at usable quality. Choose a smaller image.');
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function uploadImage(file: File, bucket: string): Promise<string> {
  const blob = await compressImage(file);
  const path = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8) + '.webp';
  const result = await db.storage.from(bucket).upload(path, blob, { contentType: 'image/webp', upsert: false });
  if (result.error) throw result.error;
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export default function WebsiteManagement() {
  const { section = 'blog' } = useParams();
  const { isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [portfolioLookups, setPortfolioLookups] = useState<{ bookings: any[]; clients: any[] }>({ bookings: [], clients: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({
    business_name: 'Concept Cleaning Services', phone: '+254796563741', currency: 'KES',
    date_format: 'DD/MM/YYYY', discount_percentage: '0', logo_url: '',
    website_url: 'https://www.conceptcleaningservices.co.ke',
  });

  const load = async () => {
    setLoading(true);
    try {
      let result: any;
      if (section === 'services') result = await db.from('services').select('id,name,slug,category,base_price,is_active,image_url,meta_title,meta_description,keywords,price_type,price_value,price_max,sort_order').order('sort_order').order('name');
      else if (section === 'blog') result = await db.from('blog_posts').select('*').order('published_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
      else if (section === 'portfolio') {
        const [posts, bookings, clients] = await Promise.all([
          db.from('portfolio_posts').select('*, clients(full_name), bookings(booking_code)').order('created_at', { ascending: false }),
          db.from('bookings').select('id,booking_code,client_name,service_date').order('created_at', { ascending: false }).limit(200),
          db.from('clients').select('id,full_name,phone').order('full_name').limit(500),
        ]);
        if (posts.error) throw posts.error;
        if (bookings.error) throw bookings.error;
        if (clients.error) throw clients.error;
        setPortfolioLookups({ bookings: bookings.data ?? [], clients: clients.data ?? [] });
        result = posts;
      }
      else if (section === 'products') result = await db.from('products').select('*').order('sort_order').order('created_at', { ascending: false });
      else if (section === 'orders') result = await db.from('orders').select('*, clients(full_name), invoices(invoice_number)').order('created_at', { ascending: false });
      else if (section === 'rewards') result = await db.from('rewards').select('*, clients(full_name,phone), bookings(booking_code)').order('created_at', { ascending: false });
      else if (section === 'settings') {
        result = await db.from('admin_settings').select('key,value');
        if (!result.error) {
          const next = { ...settings };
          for (const row of result.data ?? []) next[row.key] = row.value ?? '';
          setSettings(next);
        }
      } else throw new Error('Unknown website management section.');
      if (result?.error) throw result.error;
      if (section !== 'settings') setRows(result?.data ?? []);
    } catch (error: any) {
      toast({ title: 'Unable to load this section', description: error.message, variant: 'destructive' });
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [section]);

  const beginEdit = (row?: any) => {
    if (section === 'services') setEditing({ ...row });
    if (section === 'blog') setEditing(row ? { ...row, tags: Array.isArray(row.tags) ? row.tags.join(', ') : (row.tags ?? '') } : { ...EMPTY.blog });
    if (section === 'portfolio') setEditing(row ? { ...row } : { ...EMPTY.portfolio });
    if (section === 'products') setEditing(row ? { ...row, additional_images: row.additional_images ?? [] } : { ...EMPTY.products });
  };
  const updateField = (key: string, value: any) => setEditing((current: any) => ({ ...current, [key]: value }));

  const saveRecord = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const table = section === 'services' ? 'services' : section === 'blog' ? 'blog_posts' : section === 'portfolio' ? 'portfolio_posts' : 'products';
      let payload: any = { ...editing };
      delete payload.id; delete payload.created_at; delete payload.updated_at;
      if (section === 'services') {
        payload = {
          meta_title: payload.meta_title || payload.name,
          meta_description: payload.meta_description || null,
          keywords: payload.keywords || null,
          price_type: payload.price_type || 'fixed',
          price_value: Number(payload.price_value ?? payload.base_price ?? 0),
          price_max: payload.price_max === '' || payload.price_max == null ? null : Number(payload.price_max),
          sort_order: Number(payload.sort_order || 0),
          image_url: payload.image_url || null,
        };
      } else if (section === 'blog') {
        payload.slug = payload.slug?.trim() || slugify(payload.title);
        payload.tags = String(payload.tags ?? '').split(',').map((tag: string) => tag.trim()).filter(Boolean);
        payload.author_name = payload.author_name || 'Concept Cleaning Team';
        payload.published_at = payload.is_published ? (payload.published_at || new Date().toISOString()) : null;
        payload.publish_date = payload.published_at ? payload.published_at.slice(0, 10) : (payload.publish_date || new Date().toISOString().slice(0, 10));
        payload.featured_image_url = payload.cover_image || null;
        if (!payload.title?.trim()) throw new Error('Post title is required.');
      } else if (section === 'portfolio') {
        if (!payload.title?.trim() || !payload.category?.trim()) throw new Error('Portfolio title and category are required.');
        if (!payload.booking_id) payload.booking_id = null;
        if (!payload.client_id) payload.client_id = null;
      } else if (section === 'products') {
        payload.price = Number(payload.price);
        payload.sort_order = Number(payload.sort_order || 0);
        payload.additional_images = (payload.additional_images ?? []).filter(Boolean);
        if (!payload.name?.trim() || !Number.isFinite(payload.price) || payload.price < 0) throw new Error('Enter a product name and valid price.');
      }
      const result = editing.id ? await db.from(table).update(payload).eq('id', editing.id) : await db.from(table).insert(payload);
      if (result.error) throw result.error;
      toast({ title: editing.id ? 'Updated successfully' : 'Created successfully' });
      setEditing(null);
      await load();
    } catch (error: any) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const removeRecord = async (table: string, id: string) => {
    if (!confirm('Delete this record? This action cannot be undone.')) return;
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) toast({ title: 'Delete failed', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Record deleted' }); await load(); }
  };

  const sendRewardMessage = (reward: any) => {
    const raw = String(reward.clients?.phone ?? '').replace(/[^0-9]/g, '');
    const phone = raw.startsWith('0') ? '254' + raw.slice(1) : raw.startsWith('254') ? raw : raw;
    if (!phone) { toast({ title: 'Customer phone number is missing', variant: 'destructive' }); return; }
    const items = (reward.items ?? []).map((item: string) => '• ' + item).join('%0A');
    const message = 'Thank you for choosing Concept Cleaning Services! Your ' + reward.tier + ' reward is ready:%0A' + items;
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
  };

  const updateOrderStatus = async (order: any, status: string) => {
    const { error } = await db.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', order.id);
    if (error) toast({ title: 'Order update failed', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Order status updated' }); await load(); }
  };

  const createOrderInvoice = async (order: any) => {
    if (order.invoice_id) { toast({ title: 'Invoice already linked', description: order.invoices?.invoice_number ?? 'Review it in ERP invoices.' }); return; }
    setSaving(true);
    try {
      const auth = await supabase.auth.getUser();
      if (auth.error || !auth.data.user) throw new Error('Your ERP session has expired. Sign in again.');
      let clientId = order.client_id ?? null;
      if (!clientId) {
        const found = await db.from('clients').select('id').eq('phone', order.customer_phone).maybeSingle();
        if (found.error) throw found.error;
        clientId = found.data?.id ?? null;
        if (!clientId) {
          const created = await db.from('clients').insert({
            full_name: order.customer_name, phone: order.customer_phone, location: order.customer_location,
            created_by: auth.data.user.id, created_by_role: 'admin', status: 'new',
          }).select('id').single();
          if (created.error) throw created.error;
          clientId = created.data.id;
        }
      }
      const numberResult = await db.rpc('next_invoice_number');
      if (numberResult.error) throw numberResult.error;
      const invoiceNumber = typeof numberResult.data === 'string' ? numberResult.data : numberResult.data?.invoice_number;
      if (!invoiceNumber) throw new Error('ERP invoice number could not be generated.');
      const invoice = await db.from('invoices').insert({
        invoice_number: invoiceNumber, created_by: auth.data.user.id, client_id: clientId,
        client_name: order.customer_name, client_phone: order.customer_phone,
        service: 'Shop order ' + order.order_number, amount: Number(order.grand_total),
        date: new Date().toISOString().slice(0, 10), due_date: null,
        subtotal: Number(order.grand_total),
        line_items: [
          ...(order.items ?? []).map((item: any) => ({ name: item.name, quantity: Number(item.qty), unitPrice: Number(item.price), total: Number(item.qty) * Number(item.price) })),
          ...(Number(order.delivery_fee) > 0 ? [{ name: 'Delivery', quantity: 1, unitPrice: Number(order.delivery_fee), total: Number(order.delivery_fee) }] : []),
        ],
        payment_status: 'pending_approval',
        notes: 'Delivery fee: KES ' + Number(order.delivery_fee || 0).toLocaleString() + '. Location: ' + order.customer_location,
      }).select('id').single();
      if (invoice.error) throw invoice.error;
      const linked = await db.from('orders').update({ client_id: clientId, invoice_id: invoice.data.id, updated_at: new Date().toISOString() }).eq('id', order.id);
      if (linked.error) throw linked.error;
      toast({ title: 'ERP invoice created', description: invoiceNumber + ' is linked to the shop order and CRM customer.' });
      await load();
    } catch (error: any) {
      toast({ title: 'Could not create invoice', description: error.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const saveSettings = async () => {
    if (!isSuperAdmin) return;
    const discount = Number(settings.discount_percentage);
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      toast({ title: 'Invalid discount', description: 'Global discount must be between 0 and 100 percent.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const values = Object.entries(settings).map(([key, value]) => ({ key, value: String(value), updated_at: new Date().toISOString() }));
      const { error } = await db.from('admin_settings').upsert(values, { onConflict: 'key' });
      if (error) throw error;
      toast({ title: 'Website settings saved' });
    } catch (error: any) {
      toast({ title: 'Settings save failed', description: error.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const uploadForField = async (event: ChangeEvent<HTMLInputElement>, bucket: string, field: string) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      updateField(field, await uploadImage(file, bucket));
      toast({ title: 'Image uploaded', description: 'Compressed WebP image is 10 KB or smaller.' });
    } catch (error: any) {
      toast({ title: 'Image upload failed', description: error.message, variant: 'destructive' });
    } finally { setSaving(false); event.target.value = ''; }
  };

  const title = SECTION_NAMES[section] ?? 'Website Management';
  const SectionIcon = section === 'blog' ? FileText : section === 'portfolio' ? Images : section === 'products' ? Package : section === 'orders' ? Truck : section === 'rewards' ? Gift : Settings;
  const input = (key: string, label: string, type = 'text') => <div className="space-y-1.5"><Label>{label}</Label><Input type={type} value={editing?.[key] ?? ''} onChange={e => updateField(key, e.target.value)} /></div>;
  const textarea = (key: string, label: string, rows = 3) => <div className="space-y-1.5"><Label>{label}</Label><Textarea rows={rows} value={editing?.[key] ?? ''} onChange={e => updateField(key, e.target.value)} /></div>;
  const imageField = (key: string, label: string, bucket: string) => <div className="space-y-1.5"><Label>{label} (compressed to 10 KB max)</Label><div className="flex gap-2"><Input value={editing?.[key] ?? ''} placeholder="Image URL" onChange={e => updateField(key, e.target.value)} /><label className="inline-flex cursor-pointer items-center rounded-md border px-3 text-sm"><Upload className="mr-1 h-4 w-4" />Upload<input className="hidden" type="file" accept="image/*" onChange={e => void uploadForField(e, bucket, key)} /></label></div>{editing?.[key] && <img src={editing[key]} alt="" className="h-20 w-28 rounded border object-cover" />}</div>;

  if (!SECTION_NAMES[section]) return <div><h1 className="text-xl font-semibold">Website section not found</h1><Button asChild variant="outline"><Link to="/admin">Return to ERP</Link></Button></div>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="rounded-lg bg-primary/10 p-2"><SectionIcon className="h-5 w-5" /></div><div><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-muted-foreground">Connected to shared ERP and public website records.</p></div></div>
      {['blog','portfolio','products'].includes(section) && <Button onClick={() => beginEdit()}><Plus className="mr-2 h-4 w-4" />Add {section === 'blog' ? 'Post' : section === 'portfolio' ? 'Portfolio Item' : 'Product'}</Button>}
      {section === 'services' && <Button asChild variant="outline"><Link to="/admin/services">Open Full ERP Service Catalogue</Link></Button>}
    </div>

    {section === 'settings' && <Card><CardHeader><CardTitle>Public Website Configuration</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      {Object.entries({ business_name:'Business name', phone:'Public phone', currency:'Currency', date_format:'Date format', discount_percentage:'Global discount (%)', logo_url:'Logo URL', website_url:'Website URL' }).map(([key,label]) => <div className="space-y-1.5" key={key}><Label>{label}</Label><Input value={settings[key] ?? ''} onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))} /></div>)}
      <div className="md:col-span-2 flex justify-end"><Button onClick={() => void saveSettings()} disabled={saving || !isSuperAdmin}><Save className="mr-2 h-4 w-4" />Save Website Settings</Button></div>
      {!isSuperAdmin && <p className="text-sm text-muted-foreground md:col-span-2">Only Super Admin can change public website settings.</p>}
    </CardContent></Card>}

    {section === 'services' && <div className="grid gap-3 md:grid-cols-2">{rows.map(row=><Card key={row.id}><CardContent className="space-y-2 p-4"><div className="flex items-center justify-between gap-2"><strong>{row.name}</strong><Badge variant={row.is_active ? 'default' : 'secondary'}>{row.is_active ? 'Active' : 'Hidden'}</Badge></div><p className="text-xs text-muted-foreground">{row.category} · {row.slug || 'No URL slug'}</p><p className="text-sm font-semibold">KES {Number(row.price_value ?? row.base_price).toLocaleString()}{row.price_type === 'per_sqm' ? '/sqm' : row.price_type === 'range' && row.price_max ? ' – KES ' + Number(row.price_max).toLocaleString() : ''}</p><Button size="sm" variant="outline" onClick={()=>beginEdit(row)}><Pencil className="mr-2 h-4 w-4" />Website display & SEO</Button></CardContent></Card>)}</div>}
    {section === 'blog' && <div className="space-y-3">{rows.map(row => <Card key={row.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong>{row.title}</strong><Badge variant={row.is_published ? 'default' : 'secondary'}>{row.is_published ? 'Published' : 'Draft'}</Badge></div><p className="text-xs text-muted-foreground">{row.slug} · {row.category ?? 'Uncategorised'}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => beginEdit(row)}><Pencil className="h-4 w-4" /></Button><Button size="sm" variant="destructive" onClick={() => void removeRecord('blog_posts', row.id)}><Trash2 className="h-4 w-4" /></Button></div></CardContent></Card>)}</div>}

    {section === 'portfolio' && <div className="grid gap-3 md:grid-cols-2">{rows.map(row => <Card key={row.id}><CardContent className="space-y-3 p-4"><div className="flex justify-between gap-2"><strong>{row.title}</strong><Badge>{row.featured ? 'Featured' : 'Standard'}</Badge></div><p className="text-xs text-muted-foreground">{row.category} · {row.location ?? 'Location not set'}</p><div className="flex gap-2">{row.before_image_url && <img src={row.before_image_url} alt="Before" className="h-24 flex-1 rounded object-cover" />}{row.after_image_url && <img src={row.after_image_url} alt="After" className="h-24 flex-1 rounded object-cover" />}</div><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => beginEdit(row)}><Pencil className="h-4 w-4" /></Button><Button size="sm" variant="destructive" onClick={() => void removeRecord('portfolio_posts', row.id)}><Trash2 className="h-4 w-4" /></Button></div></CardContent></Card>)}</div>}

    {section === 'products' && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map(row => <Card key={row.id}><CardContent className="space-y-3 p-4">{row.image_url && <img src={row.image_url} alt={row.name} className="h-36 w-full rounded object-cover" />}<div className="flex justify-between gap-2"><strong>{row.name}</strong><Badge variant={row.is_active ? 'default' : 'secondary'}>{row.is_active ? 'Live' : 'Hidden'}</Badge></div><p className="text-sm font-semibold">KES {Number(row.price).toLocaleString()}</p><p className="text-xs text-muted-foreground">{row.category}</p><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => beginEdit(row)}><Pencil className="h-4 w-4" /></Button><Button size="sm" variant="destructive" onClick={() => void removeRecord('products', row.id)}><Trash2 className="h-4 w-4" /></Button></div></CardContent></Card>)}</div>}

    {section === 'orders' && <div className="space-y-3">{rows.map(order => <Card key={order.id}><CardContent className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{order.order_number}</strong><p className="text-xs text-muted-foreground">{order.customer_name} · {order.customer_phone} · {order.customer_location}</p></div><Badge>{order.status}</Badge></div><div className="space-y-1 text-sm">{(order.items ?? []).map((item:any,index:number)=><p key={index} className="text-muted-foreground">{item.name} × {item.qty} — KES {(Number(item.price)*Number(item.qty)).toLocaleString()}</p>)}<p>Products: KES {Number(order.product_total).toLocaleString()} · Delivery: KES {Number(order.delivery_fee).toLocaleString()} · <strong>Total: KES {Number(order.grand_total).toLocaleString()}</strong></p></div><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{order.invoices?.invoice_number ? 'ERP invoice ' + order.invoices.invoice_number : 'Not yet invoiced'}{order.clients?.full_name ? ' · CRM: ' + order.clients.full_name : ''}</span><div className="flex flex-wrap gap-2">{!order.invoice_id && <Button size="sm" variant="outline" disabled={saving} onClick={() => void createOrderInvoice(order)}>Create ERP Invoice</Button>}<Select value={order.status} onValueChange={value => void updateOrderStatus(order,value)}><SelectTrigger className="h-9 w-44"><SelectValue /></SelectTrigger><SelectContent>{['Pending','Confirmed','Out for Delivery','Delivered','Cancelled'].map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></div></div></CardContent></Card>)}</div>}

    {section === 'rewards' && <div className="overflow-x-auto rounded-lg border"><table className="w-full text-sm"><thead className="bg-muted/60"><tr>{['Booking','Customer','Paid Amount','Tier','Reward Items','Status','Action'].map(x=><th key={x} className="p-3 text-left">{x}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t"><td className="p-3">{row.bookings?.booking_code ?? '—'}</td><td className="p-3">{row.clients?.full_name ?? '—'}</td><td className="p-3">KES {Number(row.amount).toLocaleString()}</td><td className="p-3">{row.tier}</td><td className="p-3">{(row.items ?? []).join(', ')}</td><td className="p-3"><Badge variant={row.status === 'Issued' ? 'default' : 'secondary'}>{row.status}</Badge></td><td className="p-3"><div className="flex flex-wrap gap-2"><Select value={row.status} onValueChange={async status=>{const result=await db.from('rewards').update({status}).eq('id',row.id);if(result.error)toast({title:'Reward update failed',description:result.error.message,variant:'destructive'});else await load();}}><SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Pending">Pending</SelectItem><SelectItem value="Issued">Issued</SelectItem></SelectContent></Select><Button size="sm" variant="outline" onClick={()=>sendRewardMessage(row)}>WhatsApp</Button></div></td></tr>)}{!rows.length && !loading && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">No rewards have been earned yet.</td></tr>}</tbody></table></div>}

    {loading && <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>}
    {!loading && ['services','blog','portfolio','products'].includes(section) && rows.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No records yet. Add the first one to get started.</CardContent></Card>}

    <Dialog open={!!editing} onOpenChange={open => !open && setEditing(null)}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing?.id ? 'Edit' : 'Create'} {section === 'services' ? 'Website Service Settings' : section === 'blog' ? 'Blog Post' : section === 'portfolio' ? 'Portfolio Item' : 'Shop Product'}</DialogTitle></DialogHeader>
      {editing && <div className="space-y-4">
        {section === 'services' && <><div className="rounded-md border bg-muted/40 p-3 text-sm">Core service name, price, category and booking configuration remain managed in the ERP service catalogue. This form controls website SEO and presentation fields only.</div>{input('meta_title','SEO title')}{textarea('meta_description','SEO description')}{input('keywords','SEO keywords')}{input('image_url','Website image URL')}{input('price_value','Website display price (KES)','number')}<div className="space-y-1.5"><Label>Website pricing display</Label><Select value={editing.price_type || 'fixed'} onValueChange={value=>updateField('price_type',value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed">Fixed price</SelectItem><SelectItem value="range">Price range</SelectItem><SelectItem value="per_sqm">Per square metre</SelectItem><SelectItem value="custom">Custom quote</SelectItem></SelectContent></Select></div>{input('price_max','Maximum price (for range)','number')}{input('sort_order','Website display order','number')}</>}
        {section === 'blog' && <>{input('title','Title')}{input('slug','URL slug')}{input('category','Category')}{textarea('excerpt','Excerpt')}{textarea('content','Article content',8)}{imageField('cover_image','Featured image','blog')}{input('meta_title','SEO title')}{textarea('meta_description','SEO description')}{input('keywords','Keywords (comma separated)')}<div className="flex items-center justify-between"><Label>Published on website</Label><Switch checked={!!editing.is_published} onCheckedChange={value=>updateField('is_published',value)} /></div></>}
        {section === 'portfolio' && <>{input('title','Project title')}{input('category','Service category')}{input('location','Location')}{textarea('description','Description')}<div className="space-y-1.5"><Label>Related ERP booking (optional)</Label><Select value={editing.booking_id || 'none'} onValueChange={value=>updateField('booking_id',value === 'none' ? '' : value)}><SelectTrigger><SelectValue placeholder="Select booking" /></SelectTrigger><SelectContent><SelectItem value="none">No booking linked</SelectItem>{portfolioLookups.bookings.map(item=><SelectItem key={item.id} value={item.id}>{(item.booking_code || item.id.slice(0,8)) + ' · ' + item.client_name + ' · ' + item.service_date}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label>Related CRM customer (optional)</Label><Select value={editing.client_id || 'none'} onValueChange={value=>updateField('client_id',value === 'none' ? '' : value)}><SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger><SelectContent><SelectItem value="none">No customer linked</SelectItem>{portfolioLookups.clients.map(item=><SelectItem key={item.id} value={item.id}>{item.full_name + ' · ' + item.phone}</SelectItem>)}</SelectContent></Select></div>{imageField('before_image_url','Before image','portfolio')}{imageField('after_image_url','After image','portfolio')}<div className="flex items-center justify-between"><Label>Featured project</Label><Switch checked={!!editing.featured} onCheckedChange={value=>updateField('featured',value)} /></div><div className="flex items-center justify-between"><Label>Visible on public website</Label><Switch checked={!!editing.is_published} onCheckedChange={value=>updateField('is_published',value)} /></div></>}
        {section === 'products' && <>{input('name','Product name')}{textarea('description','Description')}{input('price','Price (KES)','number')}{input('category','Category')}{input('sort_order','Display order','number')}<div className="space-y-1.5"><Label>Additional product image URLs (one per line, up to 3)</Label><Textarea rows={3} value={(editing.additional_images ?? []).join('\n')} onChange={e=>updateField('additional_images',e.target.value.split('\n').map((value:string)=>value.trim()).filter(Boolean).slice(0,3))} /></div>{imageField('image_url','Main product image','products')}<div className="flex items-center justify-between"><Label>Visible in shop</Label><Switch checked={!!editing.is_active} onCheckedChange={value=>updateField('is_active',value)} /></div></>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => void saveRecord()} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? 'Saving…' : 'Save'}</Button></div>
      </div>}
    </DialogContent></Dialog>
  </div>;
}
