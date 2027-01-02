import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, Download, FileText, RefreshCw, ShieldCheck } from 'lucide-react';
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
  }, 'Monthly return prepared');

  const generateYear = (year: Row) => run(year.id, async () => {
    const { data, error } = await (supabase as any).rpc('accounting_generate_annual_return', { p_year_id: year.id });
    return { data, error };
  }, 'Annual return prepared');

  const refreshSnapshot = (item: Row, parent: Row, type: 'monthly' | 'annual') => run(item.id, async () => {
    const { data, error } = type === 'monthly'
      ? await (supabase as any).rpc('accounting_generate_period_return', { p_period_id: parent.id })
      : await (supabase as any).rpc('accounting_generate_annual_return', { p_year_id: parent.id });
    return { data, error };
  }, 'Figures refreshed from the accounting ledger');

  const submit = (item: Row) => run(item.id, async () => {
    const { data, error } = await (supabase as any).rpc('accounting_submit_financial_return', { p_return_id: item.id });
    return { data, error };
  }, 'Return submitted for review');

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

  const nextPeriod = useMemo(() => periods
    .filter((p) => p.status === 'open' && p.ends_on <= today)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0], [periods, today]);
  const openYears = useMemo(() => years.filter((y) => y.status === 'open'), [years]);

  const actionButtons = (item: Row | undefined, label: string, parent: Row, type: 'monthly' | 'annual') => {
    if (!item) return <Button size="sm" disabled={busyId === parent.id || parent.ends_on > today || parent.status === 'closed'} onClick={() => type === 'monthly' ? generateMonth(parent) : generateYear(parent)}><FileText className="mr-1 h-3.5 w-3.5" />Prepare return</Button>;
    const isSubmitter = item.submitted_by === user?.id;
    return <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={() => download(item, label)}><Download className="mr-1 h-3.5 w-3.5" />PDF</Button>
      {['draft','rejected'].includes(item.status) && <Button size="sm" variant="outline" disabled={busyId === item.id} onClick={() => refreshSnapshot(item, parent, type)}><RefreshCw className="mr-1 h-3.5 w-3.5" />Refresh figures</Button>}
      {['draft','rejected'].includes(item.status) && <Button size="sm" disabled={busyId === item.id || item.snapshot?.return_ready === false} title={item.snapshot?.return_ready === false ? 'Resolve the listed accounting checks before submitting' : undefined} onClick={() => submit(item)}>Submit for review</Button>}
      {item.status === 'submitted' && <><Button size="sm" variant="outline" disabled={busyId === item.id || isSubmitter} onClick={() => review(item,'rejected')}>Reject</Button><Button size="sm" disabled={busyId === item.id || isSubmitter} onClick={() => review(item,'approved')}><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Approve</Button></>}
      {item.status === 'submitted' && isSubmitter && <span className="self-center text-xs text-muted-foreground">Waiting for another reviewer</span>}
    </div>;
  };

  if (loading) return <div className="flex justify-center p-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" /></div>;

  const nextReturn = nextPeriod ? returnForPeriod(nextPeriod.id) : undefined;
  const nextSnapshot = nextReturn?.snapshot || {};
  const nextChecks = nextReturn?.snapshot?.return_ready === false ? readinessLines(nextSnapshot) : [];
  const nextYear = openYears[0];
  const yearReturn = nextYear ? returnForYear(nextYear.id) : undefined;
  const yearPeriods = nextYear ? periods.filter((p) => p.financial_year_id === nextYear.id) : [];
  const approvedMonths = yearPeriods.filter((p) => returnForPeriod(p.id)?.status === 'approved' || p.status === 'closed').length;
  const closedMonths = yearPeriods.filter((p) => p.status === 'closed').length;
  const allMonthsClosed = yearPeriods.length === 12 && yearPeriods.every((p) => p.status === 'closed');

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Returns & financial year closing</h2><p className="text-sm text-muted-foreground">Follow the next step. The ERP prepares the figures and tells you what needs attention.</p></div>
      <Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
    </div>

    <Alert><AlertDescription>These are internal accounting reports, not statutory tax filings. Figures are prepared from posted general-ledger journals. The ERP will not silently include draft or unposted transactions.</AlertDescription></Alert>

    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">1. Complete the next monthly return</h3><Badge variant="outline">Monthly process</Badge></div>
      {nextPeriod ? <Card>
        <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><CardTitle className="text-base">{nextPeriod.name}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{dateLabel(nextPeriod.starts_on)} – {dateLabel(nextPeriod.ends_on)}</p></div><Status value={nextReturn?.status || 'not prepared'} /></div></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Income</p><p className="font-semibold tabular-nums">{nextReturn ? kes(nextSnapshot.income) : 'Prepare to calculate'}</p></div>
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Expenses</p><p className="font-semibold tabular-nums">{nextReturn ? kes(nextSnapshot.expenses) : 'Prepare to calculate'}</p></div>
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Profit / (Loss)</p><p className="font-semibold tabular-nums">{nextReturn ? kes(nextSnapshot.profit_loss) : 'Prepare to calculate'}</p></div>
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <div className="rounded-md border p-3"><p className="text-xs font-medium">Step 1</p><p className="mt-1 text-sm">Check records</p><p className="mt-1 text-xs text-muted-foreground">Confirm income, expenses and supporting references.</p></div>
            <div className="rounded-md border p-3"><p className="text-xs font-medium">Step 2</p><p className="mt-1 text-sm">Prepare figures</p><p className="mt-1 text-xs text-muted-foreground">Generate or refresh the return from the ledger.</p></div>
            <div className="rounded-md border p-3"><p className="text-xs font-medium">Step 3</p><p className="mt-1 text-sm">Review & approve</p><p className="mt-1 text-xs text-muted-foreground">Submit a complete return for approval.</p></div>
            <div className="rounded-md border p-3"><p className="text-xs font-medium">Step 4</p><p className="mt-1 text-sm">Close month</p><p className="mt-1 text-xs text-muted-foreground">Lock the month after approval.</p></div>
          </div>
          {nextChecks.length > 0 && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription><p className="font-medium">A few items need attention before you can submit:</p><ul className="mt-2 list-disc space-y-1 pl-5">{nextChecks.map(([label,count,amount]: any) => <li key={label}>{label}: {count}{money(amount)>0 ? ' · '+kes(amount) : ''}</li>)}</ul><Button asChild size="sm" variant="outline" className="mt-3"><Link to="/admin/accounting/financial-reconciliation">Open financial reconciliation <ArrowRight className="ml-2 h-3.5 w-3.5" /></Link></Button></AlertDescription></Alert>}
          {nextReturn?.status === 'submitted' && <Alert><AlertDescription>This return has been submitted. It must be approved before the month can be closed.</AlertDescription></Alert>}
          {nextReturn?.status === 'approved' && <Alert><AlertDescription>The return is approved. The final step is to close and lock this month.</AlertDescription></Alert>}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <div className="text-xs text-muted-foreground">{nextReturn?.snapshot?.return_ready === false ? 'Resolve the checks above, then refresh the figures.' : nextReturn?.status === 'approved' ? 'Ready for month-end closing.' : nextReturn?.status === 'submitted' ? 'Waiting for reviewer action.' : 'Start by preparing the monthly return.'}</div>
            <div className="flex flex-wrap gap-2">
              {actionButtons(nextReturn, nextPeriod.name + ' Financial Return', nextPeriod, 'monthly')}
              {nextReturn?.status === 'approved' && <Button size="sm" disabled={busyId === nextPeriod.id} onClick={() => closeMonth(nextPeriod)}>Close month <ShieldCheck className="ml-1 h-3.5 w-3.5" /></Button>}
              {nextPeriod.status === 'closed' && <Badge><CheckCircle2 className="mr-1 h-3 w-3" />Closed</Badge>}
            </div>
          </div>
        </CardContent>
      </Card> : <Card><CardContent className="flex items-center gap-3 p-5"><CheckCircle2 className="h-6 w-6 text-emerald-600" /><div><p className="font-medium">All available monthly periods are closed</p><p className="text-sm text-muted-foreground">There are no past open months waiting for action.</p></div></CardContent></Card>}
      <details className="rounded-lg border bg-card p-3">
        <summary className="cursor-pointer text-sm font-medium">View all monthly returns and past months</summary>
        <div className="mt-3 overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Month</TableHead><TableHead>Return status</TableHead><TableHead className="text-right">Income</TableHead><TableHead className="text-right">Expenses</TableHead><TableHead className="text-right">Profit / (Loss)</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
          {periods.map((p) => {
            const item = returnForPeriod(p.id), s = item?.snapshot || {};
            return <TableRow key={p.id}><TableCell className="font-medium">{p.name}<div className="text-xs text-muted-foreground">{dateLabel(p.starts_on)} – {dateLabel(p.ends_on)}</div></TableCell><TableCell><Status value={item?.status || 'not prepared'} /><div className="text-[11px] text-muted-foreground">Period: {p.status}</div></TableCell><TableCell className="text-right tabular-nums">{item ? kes(s.income) : '—'}</TableCell><TableCell className="text-right tabular-nums">{item ? kes(s.expenses) : '—'}</TableCell><TableCell className="text-right font-semibold tabular-nums">{item ? kes(s.profit_loss) : '—'}</TableCell><TableCell className="min-w-48"><div className="flex flex-wrap justify-end gap-2">{actionButtons(item,p.name+' Financial Return',p,'monthly')}{item?.status === 'approved' && p.status === 'open' && <Button size="sm" variant="outline" disabled={busyId===p.id} onClick={() => closeMonth(p)}>Close month</Button>}</div></TableCell></TableRow>;
          })}
          {!periods.length && <TableRow><TableCell colSpan={6}>No accounting periods have been created.</TableCell></TableRow>}
        </TableBody></Table></div>
      </details>
    </section>

    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">2. Close the financial year</h3><Badge variant="outline">Year-end process</Badge></div>
      {nextYear ? <Card>
        <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><CardTitle className="text-base">{nextYear.name}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{dateLabel(nextYear.starts_on)} – {dateLabel(nextYear.ends_on)}</p></div><Status value={nextYear.status} /></div></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Monthly returns approved</p><p className="text-xl font-semibold tabular-nums">{approvedMonths}/12</p></div>
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Months closed</p><p className="text-xl font-semibold tabular-nums">{closedMonths}/12</p></div>
            <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Year-end return</p><p className="font-semibold capitalize">{yearReturn?.status || 'Not prepared'}</p></div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground"><span>Monthly closing progress</span><span>{closedMonths} of 12 months</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: Math.min(100, closedMonths / 12 * 100) + '%' }} /></div>
          </div>
          {yearReturn?.snapshot?.return_ready === false && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription><p className="font-medium">The year-end review found items to resolve:</p><ul className="mt-2 list-disc space-y-1 pl-5">{readinessLines(yearReturn.snapshot).map(([label,count,amount]: any) => <li key={label}>{label}: {count}{money(amount)>0 ? ' · '+kes(amount) : ''}</li>)}</ul><Button asChild size="sm" variant="outline" className="mt-3"><Link to="/admin/accounting/financial-reconciliation">Open financial reconciliation <ArrowRight className="ml-2 h-3.5 w-3.5" /></Link></Button></AlertDescription></Alert>}
          <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
            {actionButtons(yearReturn,nextYear.name+' Annual Financial Return',nextYear,'annual')}
            {yearReturn?.status === 'approved' && allMonthsClosed && <Button size="sm" onClick={() => closeYear(nextYear)}>Close financial year <ShieldCheck className="ml-1 h-3.5 w-3.5" /></Button>}
            {yearReturn?.status === 'approved' && !allMonthsClosed && <span className="self-center text-xs text-muted-foreground">Close all 12 months first.</span>}
            {nextYear.status === 'closed' && <Badge><CheckCircle2 className="mr-1 h-3 w-3" />Financial year closed</Badge>}
          </div>
        </CardContent>
      </Card> : <Card><CardContent className="p-5 text-sm text-muted-foreground">No open financial year requires closing.</CardContent></Card>}
      <details className="rounded-lg border bg-card p-3">
        <summary className="cursor-pointer text-sm font-medium">View previous financial years</summary>
        <div className="mt-3 space-y-3">{years.map((y) => {
          const item = returnForYear(y.id), s = item?.snapshot || {};
          const months = periods.filter((p) => p.financial_year_id === y.id);
          const approved = months.filter((p) => returnForPeriod(p.id)?.status === 'approved' || p.status === 'closed').length;
          const allClosed = months.length === 12 && months.every((p) => p.status === 'closed');
          return <div key={y.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{y.name}</p><p className="text-xs text-muted-foreground">{approved}/12 monthly returns approved · {months.filter((p)=>p.status==='closed').length}/12 months closed</p></div><Status value={y.status} /></div>{item && <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3"><span>Income: {kes(s.income)}</span><span>Expenses: {kes(s.expenses)}</span><span>Profit / (Loss): {kes(s.profit_loss)}</span></div>}<div className="mt-3 flex flex-wrap justify-end gap-2">{actionButtons(item,y.name+' Annual Financial Return',y,'annual')}{item?.status==='approved' && allClosed && y.status==='open' && <Button size="sm" onClick={()=>closeYear(y)}>Close financial year</Button>}</div></div>;
        })}</div>
      </details>
    </section>
    <Alert><AlertDescription>Closing a month or financial year locks that accounting period. The ERP keeps the underlying records and approval history. Closing the internal financial year is separate from filing statutory tax returns with KRA or another authority.</AlertDescription></Alert>
  </div>;
}
