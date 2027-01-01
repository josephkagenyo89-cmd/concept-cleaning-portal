import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarDays, CheckCircle2, Download, FileText, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { downloadAccountingPdf } from '@/lib/accountingPdf';

type Row = Record<string, any>;
const db = (table: string) => (supabase as any).from(table);
const money = (value: any) => Number(value || 0);
const kes = (value: any) => 'KES ' + money(value).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = (value?: string) => value ? new Date(value + 'T00:00:00').toLocaleDateString('en-KE') : '—';
const localToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function Status({ value }: { value: string }) {
  return <Badge variant={value === 'approved' || value === 'closed' ? 'default' : value === 'rejected' ? 'destructive' : 'secondary'}>{value.replace(/_/g, ' ')}</Badge>;
}

export default function FinancialReturns() {
  const { user } = useAuth();
  const [periods, setPeriods] = useState<Row[]>([]);
  const [years, setYears] = useState<Row[]>([]);
  const [returns, setReturns] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const today = localToday();

  const load = useCallback(async () => {
    setLoading(true);
    const [p, y, r] = await Promise.all([
      db('accounting_periods').select('*').order('starts_on', { ascending: false }),
      db('accounting_financial_years').select('*').order('starts_on', { ascending: false }),
      db('accounting_financial_returns').select('*').order('period_end', { ascending: false }),
    ]);
    const error = p.error || y.error || r.error;
    if (error) toast.error(error.message || 'Could not load financial returns');
    setPeriods(p.data || []); setYears(y.data || []); setReturns(r.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (key: string, action: () => Promise<any>, success: string) => {
    setBusyId(key);
    const result = await action();
    setBusyId('');
    if (result?.error) return toast.error(result.error.message || 'The action could not be completed');
    toast.success(success);
    await load();
  };

  const generateMonth = (period: Row) => run(period.id, async () => {
    const { data, error } = await (supabase as any).rpc('accounting_generate_period_return', { p_period_id: period.id });
    return { data, error };
  }, 'Monthly return generated');

  const generateYear = (year: Row) => run(year.id, async () => {
    const { data, error } = await (supabase as any).rpc('accounting_generate_annual_return', { p_year_id: year.id });
    return { data, error };
  }, 'Annual return generated');

  const refreshSnapshot = (item: Row, parent: Row, type: 'monthly' | 'annual') => run(item.id, async () => {
    const { data, error } = type === 'monthly'
      ? await (supabase as any).rpc('accounting_generate_period_return', { p_period_id: parent.id })
      : await (supabase as any).rpc('accounting_generate_annual_return', { p_year_id: parent.id });
    return { data, error };
  }, 'Return snapshot refreshed from current approvals and ledger');

  const submit = (item: Row) => run(item.id, async () => {
    const { data, error } = await (supabase as any).rpc('accounting_submit_financial_return', { p_return_id: item.id });
    return { data, error };
  }, 'Return submitted for independent review');

  const review = (item: Row, decision: 'approved' | 'rejected') => {
    const note = decision === 'rejected' ? window.prompt('Enter the reason for rejecting this return:') : null;
    if (decision === 'rejected' && !note?.trim()) return;
    return run(item.id, async () => {
      const { data, error } = await (supabase as any).rpc('accounting_review_financial_return', {
        p_return_id: item.id, p_decision: decision, p_note: note,
      });
      return { data, error };
    }, decision === 'approved' ? 'Return approved' : 'Return rejected');
  };

  const closeMonth = (period: Row) => {
    if (!window.confirm('Close ' + period.name + '? This locks the accounting period after its return has been approved.')) return;
    return run(period.id, async () => {
      const { data, error } = await (supabase as any).rpc('accounting_close_period', { p_period_id: period.id });
      return { data, error };
    }, period.name + ' closed');
  };

  const closeYear = (year: Row) => {
    if (!window.confirm('Close ' + year.name + '? This completes the financial year and locks it.')) return;
    return run(year.id, async () => {
      const { data, error } = await (supabase as any).rpc('accounting_close_financial_year', { p_year_id: year.id });
      return { data, error };
    }, year.name + ' closed');
  };

  const download = async (item: Row, label: string) => {
    const snapshot = item.snapshot || {};
    const rows = (snapshot.accounts || []).map((a: Row) => [
      a.code + ' · ' + a.name, a.account_type, kes(a.debit), kes(a.credit), kes(a.balance),
    ]);
    await downloadAccountingPdf({
      title: label,
      period: dateLabel(item.period_start) + ' – ' + dateLabel(item.period_end),
      columns: ['Account', 'Type', 'Debit', 'Credit', 'Net balance'],
      rows,
      totals: [
        'Income: ' + kes(snapshot.income),
        'Expenses: ' + kes(snapshot.expenses),
        'Profit / (Loss): ' + kes(snapshot.profit_loss),
        'Assets: ' + kes(snapshot.assets),
        'Liabilities: ' + kes(snapshot.liabilities),
        'Equity: ' + kes(snapshot.equity),
        'Posted journals: ' + String(snapshot.posted_journal_count || 0),
        'Draft journals: ' + String(snapshot.draft_journal_count || 0),
        'Pending journal approvals: ' + String(snapshot.pending_journal_approval_count || 0),
        'Basis: ' + (snapshot.basis || 'Posted ledger only'),
      ],
      filters: ['Internal ERP return · status: ' + item.status, 'Generated: ' + new Date(item.generated_at).toLocaleString('en-KE')],
    });
  };

  const returnForPeriod = (periodId: string) => returns.find((r) => r.return_type === 'monthly' && r.period_id === periodId);
  const returnForYear = (yearId: string) => returns.find((r) => r.return_type === 'annual' && r.financial_year_id === yearId);
  const exceptionCount = (s: Row) => ['draft_journal_count','pending_journal_approval_count','unposted_approved_income_count','unposted_approved_expense_count','unposted_approved_payroll_count','unposted_approved_invoice_count','pending_income_approval_count','pending_expense_approval_count','pending_invoice_approval_count','pending_payroll_approval_count'].reduce((total, key) => total + money(s[key]), 0) + (s.monthly_periods_count ? Math.max(0, 12 - money(s.approved_monthly_returns_count)) : 0);
  const readinessLines = (s: Row) => [
    ['Unposted approved invoices', s.unposted_approved_invoice_count, s.unposted_approved_invoice_amount],
    ['Unposted approved income', s.unposted_approved_income_count, s.unposted_approved_income_amount],
    ['Unposted approved expenses', s.unposted_approved_expense_count, s.unposted_approved_expense_amount],
    ['Unposted approved payroll', s.unposted_approved_payroll_count, s.unposted_approved_payroll_amount],
    ['Pending income approvals', s.pending_income_approval_count, 0],
    ['Pending expense approvals', s.pending_expense_approval_count, 0],
    ['Pending invoice approvals', s.pending_invoice_approval_count, 0],
    ['Pending payroll approvals', s.pending_payroll_approval_count, 0],
    ['Draft journals', s.draft_journal_count, 0],
    ['Pending journal approvals', s.pending_journal_approval_count, 0],
    ['Monthly returns awaiting approval', s.monthly_periods_count ? Math.max(0, 12 - money(s.approved_monthly_returns_count)) : 0, 0],
  ].filter(([, count]) => money(count) > 0);

  const actionButtons = (item: Row | undefined, label: string, parent: Row, type: 'monthly' | 'annual') => {
    if (!item) return <Button size="sm" variant="outline" disabled={busyId === parent.id || parent.ends_on > today || parent.status === 'closed'} onClick={() => type === 'monthly' ? generateMonth(parent) : generateYear(parent)}><FileText className="mr-1 h-3.5 w-3.5" />Generate return</Button>;
    const isSubmitter = item.submitted_by === user?.id;
    return <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant="outline" onClick={() => download(item, label)}><Download className="mr-1 h-3.5 w-3.5" />PDF</Button>
      {['draft','rejected'].includes(item.status) && <Button size="sm" variant="outline" disabled={busyId === item.id} onClick={() => refreshSnapshot(item, parent, type)}><RefreshCw className="mr-1 h-3.5 w-3.5" />Refresh snapshot</Button>}
      {['draft','rejected'].includes(item.status) && <Button size="sm" disabled={busyId === item.id || item.snapshot?.return_ready === false} title={item.snapshot?.return_ready === false ? 'Resolve the accounting exceptions shown before submitting' : undefined} onClick={() => submit(item)}>Submit for review</Button>}
      {item.status === 'submitted' && <><Button size="sm" variant="outline" disabled={busyId === item.id || isSubmitter} onClick={() => review(item,'rejected')}>Reject</Button><Button size="sm" disabled={busyId === item.id || isSubmitter} onClick={() => review(item,'approved')}><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Approve</Button></>}
      {item.status === 'submitted' && isSubmitter && <span className="self-center text-xs text-muted-foreground">Awaiting a different reviewer</span>}
    </div>;
  };

  if (loading) return <div className="flex justify-center p-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" /></div>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Internal financial returns</h2><p className="text-sm text-muted-foreground">Monthly and annual financial statements, independent review and controlled closing.</p></div>
      <Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
    </div>
    <Alert><AlertDescription>Returns are internal ERP records built from posted general-ledger journals only. Draft and pending journals are shown as exceptions; they are not silently included. No external tax filing is performed. Month-end returns are scheduled for 11:55 PM Nairobi time when database scheduling is available.</AlertDescription></Alert>

    <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4" />Monthly returns</CardTitle></CardHeader><CardContent className="p-0">
      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Month</TableHead><TableHead>Period end</TableHead><TableHead>Return</TableHead><TableHead className="text-right">Income</TableHead><TableHead className="text-right">Expenses</TableHead><TableHead className="text-right">Profit / (Loss)</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
        {periods.map((p) => {
          const item = returnForPeriod(p.id), s = item?.snapshot || {};
          return <TableRow key={p.id}>
            <TableCell className="font-medium">{p.name}</TableCell><TableCell>{dateLabel(p.ends_on)}</TableCell>
            <TableCell><div className="space-y-1"><Status value={item?.status || 'not generated'} /><div className="text-[11px] text-muted-foreground">Period: {p.status}</div>{item?.snapshot?.return_ready === false && <div className="max-w-52 space-y-0.5 text-[11px] text-amber-700">{readinessLines(item.snapshot).slice(0,2).map(([label,count,amount]: any) => <div key={label}>{label}: {count}{money(amount)>0 ? ' · '+kes(amount) : ''}</div>)}{readinessLines(item.snapshot).length>2 && <div>+ {readinessLines(item.snapshot).length-2} more checks</div>}</div>}</div></TableCell>
            <TableCell className="text-right tabular-nums">{item ? kes(s.income) : '—'}</TableCell><TableCell className="text-right tabular-nums">{item ? kes(s.expenses) : '—'}</TableCell><TableCell className="text-right font-semibold tabular-nums">{item ? kes(s.profit_loss) : '—'}</TableCell>
            <TableCell className="min-w-52 text-right"><div className="flex flex-wrap justify-end gap-2">{actionButtons(item, p.name + ' Financial Return', p, 'monthly')}{item?.status === 'approved' && p.status === 'open' && <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => closeMonth(p)}>Close month</Button>}{p.status === 'closed' && <Badge variant="default"><ShieldCheck className="mr-1 h-3 w-3" />Closed</Badge>}</div></TableCell>
          </TableRow>;
        })}
        {!periods.length && <TableRow><TableCell colSpan={7}>No accounting periods have been created.</TableCell></TableRow>}
      </TableBody></Table></div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" />Annual returns & financial-year closing</CardTitle></CardHeader><CardContent className="space-y-4">
      {years.map((y) => {
        const item = returnForYear(y.id), s = item?.snapshot || {};
        const yearPeriods = periods.filter((p) => p.financial_year_id === y.id);
        const allMonthsClosed = yearPeriods.length === 12 && yearPeriods.every((p) => p.status === 'closed');
        const approvedMonths = yearPeriods.filter((p) => returnForPeriod(p.id)?.status === 'approved').length;
        return <div key={y.id} className="rounded-lg border p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{y.name}</h3><p className="text-xs text-muted-foreground">{dateLabel(y.starts_on)} – {dateLabel(y.ends_on)} · {approvedMonths}/12 monthly returns approved</p></div><Status value={y.status} /></div>
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Income</p><p className="font-semibold">{item ? kes(s.income) : '—'}</p></div><div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Expenses</p><p className="font-semibold">{item ? kes(s.expenses) : '—'}</p></div><div className="rounded-md bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Profit / (Loss)</p><p className="font-semibold">{item ? kes(s.profit_loss) : '—'}</p></div></div>
          {item?.snapshot?.return_ready === false && <Alert><AlertDescription><div className="space-y-1"><p>Annual return is not ready for review. Resolve the following before submitting it:</p><ul className="list-disc pl-5">{readinessLines(item.snapshot).map(([label,count,amount]: any) => <li key={label}>{label}: {count}{money(amount)>0 ? ' · '+kes(amount) : ''}</li>)}</ul></div></AlertDescription></Alert>}
          <div className="flex flex-wrap justify-end gap-2">{actionButtons(item, y.name + ' Annual Financial Return', y, 'annual')}{y.status === 'open' && item?.status === 'approved' && allMonthsClosed && <Button size="sm" onClick={() => closeYear(y)}>Close financial year</Button>}{y.status === 'closed' && <Badge variant="default"><ShieldCheck className="mr-1 h-3 w-3" />Financial year closed</Badge>}</div>
        </div>;
      })}
      {!years.length && <p className="text-sm text-muted-foreground">No financial years have been created.</p>}
    </CardContent></Card>
  </div>;
}
