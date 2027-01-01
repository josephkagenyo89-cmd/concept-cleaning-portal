import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { ClipboardCheck, History, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { getFinancialYears } from '@/lib/financialYears';

type Row = Record<string, any>;
type SourceType = 'income' | 'expense' | 'invoice' | 'payroll';
type ReconStatus = 'not_reviewed' | 'in_review' | 'verified' | 'disputed' | 'correction_required';
type RecordItem = {
  key: string; source_type: SourceType; source_id: string; date: string; title: string;
  detail: string; amount: number; approval: string; reference: string; linkedInvoice?: string;
};
const db = (table: string) => (supabase as any).from(table);
const money = (v: any) => Number(v || 0);
const kes = (v: any) => 'KES ' + money(v).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = (v?: string) => v ? new Date(v + 'T00:00:00').toLocaleDateString('en-KE') : '—';
const statuses: { value: ReconStatus; label: string }[] = [
  { value: 'not_reviewed', label: 'Not reviewed' },
  { value: 'in_review', label: 'Under review' },
  { value: 'verified', label: 'Verified' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'correction_required', label: 'Correction required' },
];
const statusLabel = (v?: string) => statuses.find(s => s.value === v)?.label || 'Not reviewed';
const statusVariant = (v?: string) => v === 'verified' ? 'default' : v === 'disputed' || v === 'correction_required' ? 'destructive' : 'secondary';

export default function FinancialReconciliation() {
  const { user } = useAuth();
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [items, setItems] = useState<Row[]>([]);
  const [history, setHistory] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [year, setYear] = useState('all');
  const [month, setMonth] = useState('all');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [form, setForm] = useState({ status: 'not_reviewed' as ReconStatus, reconciliation_note: '', external_reference: '' });

  const load = useCallback(async () => {
    setLoading(true);
    const [income, expenses, invoices, payroll, reconciliations] = await Promise.all([
      db('income_records').select('id,date,amount,status,description,service,payment_method,mpesa_code,payment_reference,invoice_id').order('date', { ascending: false }).limit(10000),
      db('expenses').select('id,date,amount,category,description,supplier_name,receipt_reference,payment_method,approval_status,paid_at,payment_reference').order('date', { ascending: false }).limit(10000),
      db('invoices').select('id,invoice_number,client_name,date,amount,payment_status,mpesa_code,payment_reference,payment_method').order('date', { ascending: false }).limit(10000),
      db('payroll_runs').select('id,payroll_code,start_date,end_date,pay_date,status,total_net,total_gross,employee_count,payment_reference,paid_at').order('end_date', { ascending: false }).limit(10000),
      db('accounting_reconciliation_items').select('*').order('updated_at', { ascending: false }),
    ]);
    const error = income.error || expenses.error || invoices.error || payroll.error || reconciliations.error;
    if (error) toast.error(error.message || 'Could not load financial records');
    const mapped: RecordItem[] = [
      ...(income.data || []).filter((r: Row) => !['rejected','cancelled','void'].includes(r.status)).map((r: Row) => ({
        key: 'income:' + r.id, source_type: 'income' as const, source_id: r.id, date: r.date,
        title: r.description || r.service || 'Income receipt',
        detail: [r.service, r.payment_method].filter(Boolean).join(' · '), amount: money(r.amount),
        approval: r.status, reference: r.mpesa_code || r.payment_reference || '', linkedInvoice: r.invoice_id || undefined,
      })),
      ...(expenses.data || []).filter((r: Row) => !['rejected','cancelled','void'].includes(r.approval_status)).map((r: Row) => ({
        key: 'expense:' + r.id, source_type: 'expense' as const, source_id: r.id, date: r.date,
        title: r.description || r.category || 'Expense', detail: [r.category, r.supplier_name, r.payment_method].filter(Boolean).join(' · '),
        amount: money(r.amount), approval: r.approval_status, reference: r.receipt_reference || r.payment_reference || '',
      })),
      ...(invoices.data || []).filter((r: Row) => !['rejected','cancelled','void'].includes(r.payment_status)).map((r: Row) => ({
        key: 'invoice:' + r.id, source_type: 'invoice' as const, source_id: r.id, date: r.date,
        title: r.invoice_number || 'Invoice', detail: r.client_name || 'Customer invoice', amount: money(r.amount),
        approval: r.payment_status, reference: r.mpesa_code || r.payment_reference || '',
      })),
      ...(payroll.data || []).filter((r: Row) => !['rejected','cancelled','void'].includes(r.status)).map((r: Row) => ({
        key: 'payroll:' + r.id, source_type: 'payroll' as const, source_id: r.id, date: r.pay_date || r.end_date,
        title: r.payroll_code || 'Payroll run', detail: String(r.employee_count || 0) + ' employees · Net payroll',
        amount: money(r.total_net), approval: r.status, reference: r.payment_reference || '',
      })),
    ].filter(r => !!r.date);
    setRecords(mapped);
    setItems(reconciliations.data || []);
    setSelectedKey(old => old && mapped.some(r => r.key === old) ? old : (mapped[0]?.key || ''));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const selected = records.find(r => r.key === selectedKey) || null;
  const selectedRecon = selected ? items.find(i => i.source_type === selected.source_type && i.source_id === selected.source_id) : null;
  useEffect(() => {
    if (!selected) { setHistory([]); return; }
    if (!selectedRecon) { setHistory([]); setForm({ status: 'not_reviewed', reconciliation_note: '', external_reference: selected.reference || '' }); return; }
    setForm({
      status: selectedRecon.status || 'not_reviewed',
      reconciliation_note: selectedRecon.reconciliation_note || '',
      external_reference: selectedRecon.external_reference || selected.reference || '',
    });
    db('accounting_reconciliation_audit').select('id,action,old_values,new_values,changed_at,changed_by')
      .eq('reconciliation_item_id', selectedRecon.id).order('changed_at', { ascending: false }).limit(20)
      .then(({ data, error }: any) => { if (error) toast.error(error.message); setHistory(data || []); });
  }, [selectedKey, selectedRecon?.id, selectedRecon?.updated_at]);

  const filtered = useMemo(() => records.filter(r => {
    const item = items.find(i => i.source_type === r.source_type && i.source_id === r.source_id);
    const state = item?.status || 'not_reviewed';
    const date = r.date || '';
    return (year === 'all' || date.slice(0,4) === year)
      && (month === 'all' || date.slice(0,7) === month)
      && (source === 'all' || r.source_type === source)
      && (status === 'all' || state === status)
      && (!search || [r.title,r.detail,r.reference,r.source_id].join(' ').toLowerCase().includes(search.toLowerCase()));
  }), [records, items, year, month, source, status, search]);

  const counts = useMemo(() => {
    const values = records.map(r => ({ record: r, state: items.find(i => i.source_type === r.source_type && i.source_id === r.source_id)?.status || 'not_reviewed' }));
    return {
      total: values.length,
      verified: values.filter(x => x.state === 'verified').length,
      outstanding: values.filter(x => x.state !== 'verified').length,
      needsAttention: values.filter(x => ['disputed','correction_required'].includes(x.state)).length,
    };
  }, [records, items]);

  const save = async () => {
    if (!selected) return;
    if (['disputed','correction_required'].includes(form.status) && !form.reconciliation_note.trim()) {
      toast.error('Add a note explaining the dispute or required correction.'); return;
    }
    setSaving(true);
    const payload = {
      source_type: selected.source_type, source_id: selected.source_id, status: form.status,
      reconciliation_note: form.reconciliation_note.trim() || null,
      external_reference: form.external_reference.trim() || null,
      reviewed_by: form.status === 'verified' ? user?.id || null : null,
      reviewed_at: form.status === 'verified' ? new Date().toISOString() : null,
      created_by: user?.id || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await db('accounting_reconciliation_items').upsert(payload, { onConflict: 'source_type,source_id' });
    setSaving(false);
    if (error) return toast.error(error.message || 'Could not save reconciliation');
    toast.success('Reconciliation saved');
    await load();
  };

  const availableYears = useMemo(() => getFinancialYears(records.map(r => r.date)), [records]);
  const availableMonths = useMemo(() => Array.from(new Set(records.map(r => r.date.slice(0,7)))).sort().reverse(), [records]);
  const monthLabel = (v: string) => new Date(v + '-01T00:00:00').toLocaleDateString('en-KE', { month: 'long', year: 'numeric' });
  const selectedLinkedIncome = selected?.source_type === 'invoice'
    ? records.find(r => r.source_type === 'income' && r.linkedInvoice === selected.source_id)
    : undefined;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Manual financial reconciliation</h2><p className="text-sm text-muted-foreground">Review the historical ERP entries against your own records and supporting information.</p></div>
      <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh records</Button>
    </div>
    <Alert><AlertDescription>Because bank and M-Pesa statements are not available, this is a manual verification register. Mark a record Verified only after checking the information you have. This does not approve the original transaction, mark it paid, or post a journal.</AlertDescription></Alert>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Records in register</p><p className="text-2xl font-bold tabular-nums">{counts.total}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Verified</p><p className="text-2xl font-bold tabular-nums">{counts.verified}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting verification</p><p className="text-2xl font-bold tabular-nums">{counts.outstanding}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Disputed / correction needed</p><p className="text-2xl font-bold tabular-nums">{counts.needsAttention}</p></CardContent></Card>
    </div>
    <Card><CardContent className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
      <div><Label>Financial year</Label><Select value={year} onValueChange={v => { setYear(v); setMonth('all'); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All years</SelectItem>{availableYears.map(y => <SelectItem key={y} value={y}>FY{y}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Month</Label><Select value={month} onValueChange={setMonth}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All months</SelectItem>{availableMonths.filter(m => year === 'all' || m.startsWith(year)).map(m => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Record type</Label><Select value={source} onValueChange={setSource}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem><SelectItem value="income">Income</SelectItem><SelectItem value="expense">Expenses</SelectItem><SelectItem value="invoice">Invoices</SelectItem><SelectItem value="payroll">Payroll</SelectItem></SelectContent></Select></div>
      <div><Label>Reconciliation status</Label><Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Search</Label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={e => setSearch(e.target.value)} placeholder="Reference, client, description…" /></div></div>
    </CardContent></Card>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Card className="min-w-0"><CardHeader><CardTitle className="text-base">Financial records <span className="text-sm font-normal text-muted-foreground">({filtered.length})</span></CardTitle></CardHeader><CardContent className="space-y-2">
        {loading ? <p className="p-6 text-center text-sm text-muted-foreground">Loading records…</p> : filtered.map(r => {
          const item = items.find(i => i.source_type === r.source_type && i.source_id === r.source_id);
          const current = item?.status || 'not_reviewed';
          return <button key={r.key} type="button" onClick={() => setSelectedKey(r.key)} className={'w-full rounded-lg border p-3 text-left transition-colors ' + (selectedKey === r.key ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium">{r.title}</p><p className="text-xs text-muted-foreground">{dateLabel(r.date)} · {r.source_type.toUpperCase()} · {r.detail}</p></div><Badge variant={statusVariant(current)}>{statusLabel(current)}</Badge></div>
            <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{r.approval.replace(/_/g,' ')}{r.reference ? ' · Ref: '+r.reference : ''}</span><span className="font-semibold tabular-nums">{kes(r.amount)}</span></div>
          </button>;
        })}
        {!loading && !filtered.length && <p className="p-8 text-center text-sm text-muted-foreground">No records match these filters.</p>}
      </CardContent></Card>
      <Card className="min-w-0"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ClipboardCheck className="h-4 w-4" />Reconciliation review</CardTitle></CardHeader><CardContent className="space-y-4">
        {!selected ? <p className="py-8 text-center text-sm text-muted-foreground">Select a record to begin.</p> : <>
          <div><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{selected.title}</h3><Badge variant="outline">{selected.source_type.toUpperCase()}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{dateLabel(selected.date)} · {selected.detail}</p><p className="mt-2 text-xl font-bold tabular-nums">{kes(selected.amount)}</p><p className="text-xs text-muted-foreground">Source approval/payment status: {selected.approval.replace(/_/g,' ')}</p>{selected.reference && <p className="text-xs text-muted-foreground">Existing reference: {selected.reference}</p>}</div>
          {selected.linkedInvoice && <Alert><AlertDescription>This income record is linked to an invoice. The invoice and receipt are shown as separate source documents; do not add their amounts together when calculating cash received.</AlertDescription></Alert>}
          {selectedLinkedIncome && <Alert><AlertDescription>Linked income receipt found: {selectedLinkedIncome.title} · {kes(selectedLinkedIncome.amount)}. The invoice value is a supporting document, not additional cash received.</AlertDescription></Alert>}
          <Separator />
          <div className="space-y-2"><Label>Reconciliation status</Label><Select value={form.status} onValueChange={(v: ReconStatus) => setForm(f => ({ ...f, status: v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{statuses.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Manual reference / supporting record</Label><Input value={form.external_reference} onChange={e => setForm(f => ({ ...f, external_reference: e.target.value }))} placeholder="M-Pesa code, cashbook page, receipt number…" /></div>
          <div className="space-y-2"><Label>Reconciliation notes</Label><Textarea rows={4} value={form.reconciliation_note} onChange={e => setForm(f => ({ ...f, reconciliation_note: e.target.value }))} placeholder="What did you check? What evidence supports this status?" /></div>
          <Button className="w-full" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save reconciliation'}</Button>
          <p className="text-xs text-muted-foreground">Verified status records who confirmed the item and when. Other statuses remain open for follow-up.</p>
          <Separator />
          <div className="space-y-2"><h4 className="flex items-center gap-2 text-sm font-semibold"><History className="h-4 w-4" />Change history</h4>{history.length ? history.map(h => <div key={h.id} className="rounded-md bg-muted/40 p-3 text-xs"><div className="flex justify-between gap-2"><span className="font-medium capitalize">{h.action}</span><span className="text-muted-foreground">{new Date(h.changed_at).toLocaleString('en-KE')}</span></div><p className="mt-1">{statusLabel(h.new_values?.status)}</p>{h.new_values?.reconciliation_note && <p className="mt-1 text-muted-foreground">{h.new_values.reconciliation_note}</p>}</div>) : <p className="text-xs text-muted-foreground">No changes recorded yet.</p>}</div>
        </>}
      </CardContent></Card>
    </div>
    <Alert><AlertDescription className="flex items-start gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />Financial returns remain blocked until all relevant approved records are verified here and the existing accounting approval and journal-posting requirements are satisfied. Invoices linked to income are retained for document checks but their values must not be double-counted as cash receipts.</AlertDescription></Alert>
  </div>;
}
