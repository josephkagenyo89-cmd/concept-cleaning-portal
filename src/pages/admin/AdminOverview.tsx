import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import PendingProfileEdits from '@/components/admin/PendingProfileEdits';
import { useAuth } from '@/contexts/AuthContext';
import {
  ArrowRight, ArrowUpRight, Bell, CalendarDays, ChevronRight,
  ClipboardList, CreditCard, FileText, RefreshCw, ShieldCheck,
  TrendingUp, UserCheck, UserPlus, Users, WalletCards, BriefcaseBusiness,
} from 'lucide-react';

const formatNumber = (value: number) => value.toLocaleString('en-KE');

function MetricCard({ label, value, note, icon: Icon, accent = 'blue' }: {
  label: string; value: string | number; note: string; icon: React.ElementType;
  accent?: 'blue' | 'green' | 'gold' | 'slate' | 'purple';
}) {
  const accents = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    gold: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
    purple: 'bg-violet-50 text-violet-700',
  };
  return (
    <Card className="min-w-0 rounded-xl border-slate-200 bg-white shadow-sm">
      <CardContent className="p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-xs font-medium leading-5 text-slate-500 sm:text-sm">{label}</p>
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accents[accent]}`}><Icon className="h-4 w-4" /></span>
        </div>
        <p className="mt-3 break-words text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
        <p className="mt-1 text-[10px] leading-4 text-slate-500 sm:text-xs">{note}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminOverview() {
  const { profile, isSuperAdmin, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [erpStats, setErpStats] = useState({
    todayBookings: 0, activeJobs: 0, leadsToFollowUp: 0, pendingApprovals: 0,
    pendingPayouts: 0, outstandingInvoices: 0, completedJobsThisMonth: 0, completedValueThisMonth: 0,
  });

  const greetingName = profile?.full_name?.trim()?.split(/\s+/)[0] || 'there';
  const roleLabel = isSuperAdmin ? 'Super Admin' : isAdmin ? 'Administrator' : 'Team member';

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const monthStart = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const nextMonthStart = dateKey(new Date(today.getFullYear(), today.getMonth() + 1, 1));
    try {
      const [bookingsResult, activeJobsResult, completedMonthResult, leadsResult, profilesResult, payoutsResult, invoicesResult] = await Promise.all([
        supabase.from('bookings').select('id,status,created_at').gte('created_at', today.toISOString()),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).in('status', ['confirmed', 'fully_confirmed']),
        supabase.from('bookings').select('id,price').eq('status', 'completed').gte('service_date', monthStart).lt('service_date', nextMonthStart),
        supabase.from('leads').select('id,status').not('status', 'in', '(won,lost)'),
        supabase.from('profiles').select('id,status').eq('status', 'pending'),
        supabase.from('payout_requests').select('id').eq('status', 'pending'),
        supabase.from('invoices').select('id,payment_status').neq('payment_status', 'paid'),
      ]);
      const results = [bookingsResult, activeJobsResult, completedMonthResult, leadsResult, profilesResult, payoutsResult, invoicesResult];
      if (results.some((result) => result.error)) {
        setLoadError('Some ERP figures could not be loaded. Check permissions or connection, then refresh.');
      }
      const bookings = bookingsResult.data || [];
      const leads = leadsResult.data || [];
      const completedThisMonth = completedMonthResult.data || [];
      setErpStats({
        todayBookings: bookings.length,
        activeJobs: activeJobsResult.count || 0,
        leadsToFollowUp: leads.length,
        pendingApprovals: (profilesResult.data || []).length,
        pendingPayouts: (payoutsResult.data || []).length,
        outstandingInvoices: (invoicesResult.data || []).length,
        completedJobsThisMonth: completedThisMonth.length,
        completedValueThisMonth: completedThisMonth.reduce((sum, item) => sum + Number(item.price || 0), 0),
      });
      setLastUpdated(new Date());
    } catch {
      setLoadError('The ERP overview could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return (
      <div className="space-y-5 pb-8">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7, 8].map((item) => <div key={item} className="h-28 animate-pulse rounded-xl bg-slate-100" />)}</div>
        <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6 pb-8 sm:space-y-7">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Business command centre · {roleLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Good day, {greetingName}</h1>
          <p className="mt-1 text-sm text-slate-500">ERP operations at a glance. Manage today's workload and outstanding actions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}` : 'Awaiting update'}</span>
          <Button variant="outline" size="sm" onClick={() => void load(true)} disabled={refreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </header>

      {loadError && (
        <div role="status" className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void load(true)} disabled={refreshing} className="border-amber-300 bg-white">Try again</Button>
        </div>
      )}

      <section aria-labelledby="erp-operations">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Internal workspace</p><h2 id="erp-operations" className="mt-1 text-lg font-semibold text-slate-900 sm:text-xl">ERP operations</h2><p className="mt-0.5 text-xs text-slate-500 sm:text-sm">Live workload and items requiring team action</p></div>
          <Link to="/admin/analytics" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline">Business reports <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard label="Today's ERP bookings" value={formatNumber(erpStats.todayBookings)} note="All booking channels" icon={CalendarDays} accent="blue" />
          <MetricCard label="Active jobs" value={formatNumber(erpStats.activeJobs)} note="All currently confirmed jobs" icon={BriefcaseBusiness} accent="green" />
          <MetricCard label="Completed jobs this month" value={formatNumber(erpStats.completedJobsThisMonth)} note="Jobs marked completed this month" icon={ClipboardList} accent="purple" />
          <MetricCard label="Completed job value" value={`KES ${formatNumber(erpStats.completedValueThisMonth)}`} note="Value of completed jobs, not cash collected" icon={TrendingUp} accent="blue" />
          <MetricCard label="Leads to follow up" value={formatNumber(erpStats.leadsToFollowUp)} note="Open CRM leads" icon={Users} accent="gold" />
          <MetricCard label="Pending profile approvals" value={formatNumber(erpStats.pendingApprovals)} note="User profiles awaiting review" icon={UserCheck} accent="blue" />
          <MetricCard label="Payout requests" value={formatNumber(erpStats.pendingPayouts)} note="Awaiting processing" icon={WalletCards} accent="slate" />
          <MetricCard label="Outstanding invoices" value={formatNumber(erpStats.outstandingInvoices)} note="Invoices not marked paid" icon={CreditCard} accent="gold" />
        </div>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="px-4 pb-2 pt-4 sm:px-5"><CardTitle className="flex items-center gap-2 text-base"><Bell className="h-4 w-4 text-amber-600" /> Operational attention</CardTitle><p className="text-xs text-slate-500">Open the relevant queue to move work forward</p></CardHeader>
          <CardContent className="space-y-2 px-4 pb-4 sm:px-5">
            {[
              { label: 'Leads requiring follow-up', description: 'Contact prospects and update their CRM stage', value: erpStats.leadsToFollowUp, to: '/admin/leads', icon: UserCheck },
              { label: 'Pending agent payout requests', description: 'Review and process agent payouts', value: erpStats.pendingPayouts, to: '/admin/payouts', icon: WalletCards },
              { label: 'Outstanding invoices', description: 'Follow up on unpaid customer invoices', value: erpStats.outstandingInvoices, to: '/admin/erp/invoices', icon: FileText },
            ].map(({ label, description, value, to, icon: Icon }) => (
              <Link key={label} to={to} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3 transition-colors hover:border-slate-300 hover:bg-slate-50">
                <span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Icon className="h-4 w-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{label}</span><span className="mt-0.5 block text-xs text-slate-500">{description}</span></span></span>
                <span className="flex shrink-0 items-center gap-2 text-base font-semibold tabular-nums text-slate-900">{value}<ChevronRight className="h-4 w-4 text-slate-400" /></span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardHeader className="px-4 pb-2 pt-4 sm:px-5"><CardTitle className="text-base">Quick actions</CardTitle><p className="text-xs text-slate-500">Common tasks, one click away</p></CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 px-4 pb-4 sm:px-5">
            {[
              { label: 'Add a lead', description: 'Capture a new prospect', icon: UserPlus, to: '/admin/leads' },
              { label: 'Create booking', description: 'Schedule a customer service', icon: CalendarDays, to: '/admin/book-service' },
              { label: 'Prepare quotation', description: 'Build and send a quote', icon: ClipboardList, to: '/admin/quotations' },
              { label: 'Review invoices', description: 'Open billing records', icon: FileText, to: '/admin/erp/invoices' },
            ].map(({ label, description, icon: Icon, to }) => (
              <Link key={label} to={to} className="group flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/50">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-800"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{label}</span><span className="block text-xs text-slate-500">{description}</span></span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-700" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link to="/admin/analytics" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-800"><TrendingUp className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Business reports</span><span className="block text-xs text-slate-500">Review trends and operating performance</span></span><ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
        <Link to="/admin/approval-centre" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><ShieldCheck className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Approval centre</span><span className="block text-xs text-slate-500">Review work awaiting authorisation</span></span><ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      <PendingProfileEdits />
    </div>
  );
}
