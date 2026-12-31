import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

type Row = Record<string, any>;
const db = (table: string) => (supabase as any).from(table);
const kes = (v: number) => 'KES ' + Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = (v?: string) => v ? new Date(v + (v.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-KE') : '—';

export default function HistoricalPostingReview() {
  const { user } = useAuth();
  const [rows,setRows]=useState<Row[]>([]);
  const [reviews,setReviews]=useState<Row[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [selected,setSelected]=useState<Row|null>(null);
  const [decision,setDecision]=useState('post');
  const [note,setNote]=useState('');
  const [filter,setFilter]=useState('all');

  const load=useCallback(async()=>{
    setLoading(true);
    const [income,invoices,expenses,payroll,journals,reviewRows]=await Promise.all([
      db('income_records').select('id,date,amount,description,service,payment_method,payment_reference,mpesa_code,created_by,status,invoice_id').eq('status','approved').is('invoice_id',null).order('date',{ascending:false}),
      db('invoices').select('id,date,amount,invoice_number,service,created_by,payment_status').in('payment_status',['approved','partial','paid']).order('date',{ascending:false}),
      db('expenses').select('id,date,amount,description,category,created_by,approval_status,payment_reference,receipt_reference').eq('approval_status','approved').order('date',{ascending:false}),
      db('payroll_runs').select('id,payroll_code,pay_date,end_date,total_gross,total_net,created_by,status').eq('status','approved').order('end_date',{ascending:false}),
      db('journal_entries').select('id,source_type,source_id,status,entry_number').in('status',['draft','posted']),
      db('accounting_historical_posting_reviews').select('*')
    ]);
    const error=income.error||invoices.error||expenses.error||payroll.error||journals.error||reviewRows.error;
    if(error) toast.error(error.message);
    const existing=new Set((journals.data||[]).filter((j:Row)=>j.status==='posted').map((j:Row)=>j.source_type+':'+j.source_id));
    const reviewed=new Map((reviewRows.data||[]).map((r:Row)=>[r.source_type+':'+r.source_id,r]));
    const all=[
      ...(income.data||[]).map((r:Row)=>({...r,source_type:'income',source_label:'Standalone income',source_date:r.date,source_amount:r.amount,source_description:r.description||r.service})),
      ...(invoices.data||[]).map((r:Row)=>({...r,source_type:'invoice',source_label:'Invoice revenue',source_date:r.date,source_amount:r.amount,source_description:r.invoice_number+' · '+r.service})),
      ...(expenses.data||[]).map((r:Row)=>({...r,source_type:'expense',source_label:'Expense',source_date:r.date,source_amount:r.amount,source_description:r.description||r.category})),
      ...(payroll.data||[]).map((r:Row)=>({...r,source_type:'payroll_accrual',source_label:'Payroll accrual',source_date:r.pay_date||r.end_date,source_amount:r.total_gross,source_description:r.payroll_code}))
    ].map((r:Row)=>({...r,posted:existing.has(r.source_type+':'+r.id),review:reviewed.get(r.source_type+':'+r.id)||null}));
    setRows(all);setReviews(reviewRows.data||[]);setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);

  const visible=useMemo(()=>rows.filter(r=>filter==='all'||(filter==='unreviewed'&&!r.posted&&!r.review)||(filter==='posted'&&r.posted)||(filter==='excluded'&&r.review?.decision==='excluded')), [rows,filter]);
  const counts=useMemo(()=>({total:rows.length,unreviewed:rows.filter(r=>!r.posted&&!r.review).length,posted:rows.filter(r=>r.posted||r.review?.decision==='posted').length,excluded:rows.filter(r=>r.review?.decision==='excluded').length}),[rows]);

  const submit=async()=>{
    if(!selected||!user)return;
    if(!note.trim())return toast.error('Enter the reason for this historical posting decision.');
    setBusy(true);
    const {error}=await (supabase as any).rpc('accounting_review_historical_posting',{
      p_source_type:selected.source_type,p_source_id:selected.id,p_decision:decision,p_note:note.trim()
    });
    setBusy(false);
    if(error)return toast.error(error.message);
    toast.success(decision==='post'?'Historical journal posted and review recorded':'Source excluded from historical posting; review recorded');
    setSelected(null);setNote('');await load();
  };

  return <div className="space-y-4">
    <Alert><AlertTriangle className="h-4 w-4"/><AlertDescription>Historical posting does not invent an old approver or claim that money was received. The authorised reviewer is recorded as the posting reviewer. Invoice revenue is posted to receivables; invoice payments and expense settlements are not created by this screen. Invoice-linked income is excluded to prevent double counting.</AlertDescription></Alert>
    <div className="grid gap-3 sm:grid-cols-4">
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Eligible source records</p><p className="text-2xl font-bold">{counts.total}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting review</p><p className="text-2xl font-bold">{counts.unreviewed}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Posted / reviewed</p><p className="text-2xl font-bold">{counts.posted}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Excluded</p><p className="text-2xl font-bold">{counts.excluded}</p></CardContent></Card>
    </div>
    <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="text-base">Historical posting register</CardTitle><div className="flex gap-2"><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-40"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All records</SelectItem><SelectItem value="unreviewed">Awaiting review</SelectItem><SelectItem value="posted">Posted</SelectItem><SelectItem value="excluded">Excluded</SelectItem></SelectContent></Select><Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button></div></div></CardHeader>
      <CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Source</TableHead><TableHead>Date</TableHead><TableHead>Description / Ref</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Creator</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>
        {visible.map(r=><TableRow key={r.source_type+':'+r.id}><TableCell>{r.source_label}</TableCell><TableCell>{dateLabel(r.source_date)}</TableCell><TableCell className="min-w-48">{r.source_description||'—'}</TableCell><TableCell className="text-right tabular-nums">{kes(r.source_amount)}</TableCell><TableCell className="font-mono text-xs">{r.created_by?r.created_by.slice(0,8):'Missing'}</TableCell><TableCell>{r.posted||r.review?.decision==='posted'?<Badge>Posted</Badge>:r.review?.decision==='excluded'?<Badge variant="outline">Excluded</Badge>:<Badge variant="secondary">Needs review</Badge>}</TableCell><TableCell className="text-right">{!r.posted&&!r.review?<Button size="sm" variant="outline" onClick={()=>{setSelected(r);setDecision('post');setNote('');}}>Review</Button>:<span className="text-xs text-muted-foreground">{r.review?.reviewed_at?dateLabel(r.review.reviewed_at.slice(0,10)):'Journal exists'}</span>}</TableCell></TableRow>)}
        {!visible.length&&<TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">{loading?'Loading historical records…':'No records in this view.'}</TableCell></TableRow>}
      </TableBody></Table></div></CardContent></Card>
    <Dialog open={!!selected} onOpenChange={open=>{if(!open&&!busy)setSelected(null);}}><DialogContent><DialogHeader><DialogTitle>Review historical posting</DialogTitle></DialogHeader>{selected&&<div className="space-y-3 text-sm">
      <div className="rounded-lg border p-3"><p className="font-medium">{selected.source_label} · {selected.source_description||selected.id}</p><p className="text-muted-foreground">{dateLabel(selected.source_date)} · {kes(selected.source_amount)}</p><p className="mt-1 text-xs text-muted-foreground">Source creator: {selected.created_by||'Not recorded'}</p></div>
      <div><Label>Decision</Label><Select value={decision} onValueChange={setDecision}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="post">Post a journal</SelectItem><SelectItem value="exclude">Exclude from posting</SelectItem></SelectContent></Select></div>
      <div><Label>Review note / justification</Label><Textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Explain the supporting records checked and why this posting decision is appropriate." rows={4}/></div>
      <Alert><ShieldCheck className="h-4 w-4"/><AlertDescription>Posting uses the original transaction date and amount, and records your user account as the historical posting reviewer. You cannot post a record you originally created. Posting is blocked if the original accounting period is closed.</AlertDescription></Alert>
    </div>}<DialogFooter><Button variant="outline" onClick={()=>setSelected(null)} disabled={busy}>Cancel</Button><Button onClick={submit} disabled={busy||!note.trim()}>{busy?'Saving…':'Confirm review'}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
