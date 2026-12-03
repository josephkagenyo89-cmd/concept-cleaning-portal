// @ts-nocheck
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import PendingProfileEdits from '@/components/admin/PendingProfileEdits';
import { useAuth } from '@/contexts/AuthContext';
import {
  Activity, ArrowRight, ArrowUpRight, Bell, BookOpen, CalendarDays,
  CheckCircle2, ChevronRight, ClipboardList, Clock3, CreditCard,
  FileText, Plus, RefreshCw, ShieldCheck, TrendingUp, UserCheck,
  UserPlus, Users, WalletCards, BriefcaseBusiness, Sparkles,
} from 'lucide-react';

interface Booking {
  id: string;
  booking_code?: string | null;
  price: number | null;
  status: string;
  created_at: string;
}

const money = (value: number) =>
  `KSh ${value.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('en-KE', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));

const todayLabel = () =>
  new Intl.DateTimeFormat('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

const statusStyle = (status: string) => {
  const value = status.toLowerCase();
  if (['completed', 'paid', 'approved'].includes(value)) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (['pending', 'in_progress', 'processing'].includes(value)) return 'border-amber-200 bg-amber-50 text-amber-700';
  if (['cancelled', 'rejected', 'failed'].includes(value)) return 'border-rose-200 bg-rose-50 text-rose-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
};

export default function AdminOverview() {
  const { profile, isSuperAdmin, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [stats, setStats] = useState({
    bookings: 0, completedBookingValue: 0, agents: 0, pendingApprovals: 0,
    pendingPayouts: 0, completedBookings: 0, todayBookings: 0, newQuotations: 0,
  });
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayIso = startOfDay.toISOString();

    try {
      const [bookings, agents, payouts, profiles, quotations] = await Promise.all([
        supabase.from('bookings').select('id, booking_code, price, status, created_at').order('created_at', { ascending: false }),
        supabase.from('user_roles').select('id').eq('role', 'agent'),
        supabase.from('payout_requests').select('id').eq('status', 'pending'),
        supabase.from('profiles').select('id, status'),
        supabase.from('quotations').select('id, created_at').gte('created_at', todayIso),
      ]);

      const failures = [bookings, agents, payouts, profiles, quotations].filter((result) => result.error);
      if (failures.length) {
        setLoadError('Some dashboard figures could not be loaded. Check your connection or data permissions, then refresh.');
      }

      const allBookings = (bookings.data || []) as Booking[];
      const completed = allBookings.filter((booking) => booking.status === 'completed');
      const completedBookingValue = completed.reduce((sum, booking) => sum + Number(booking.price || 0), 0);

      setStats({
        bookings: allBookings.length,
        completedBookingValue,
        agents: (agents.data || []).length,
        pendingApprovals: (profiles.data || []).filter((item) => item.status === 'pending').length,
        pendingPayouts: (payouts.data || []).length,
        completedBookings: completed.length,
        todayBookings: allBookings.filter((booking) => booking.created_at >= todayIso).length,
        newQuotations: (quotations.data || []).length,
      });
      setRecentBookings(allBookings.slice(0, 6));
      setLastUpdated(new Date());
    } catch (error) {
      setLoadError('We could not load the business overview. Please try refreshing.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const roleLabel = isSuperAdmin ? 'Super Admin' : isAdmin ? 'Administrator' : 'Agent';
  const firstName = profile?.full_name?.trim()?.split(/\s+/)[0] || 'there';

  const quickActions = [
    { label: 'Add a lead', description: 'Capture a new prospect', icon: UserPlus, to: '/admin/leads', tone: 'blue' },
    { label: 'Create booking', description: 'Schedule a customer service', icon: CalendarDays, to: '/admin/book-service', tone: 'green' },
    { label: 'Prepare quotation', description: 'Build and send a quote', icon: ClipboardList, to: '/admin/quotations', tone: 'gold' },
    { label: 'Review invoices', description: 'Open billing records', icon: FileText, to: '/admin/erp/invoices', tone: 'slate' },
  ];

  const metrics = [
    { label: "Today's bookings", value: stats.todayBookings, note: 'New requests received today', icon: CalendarDays, tone: 'blue', to: '/admin/bookings' },
    { label: "Today's quotations", value: stats.newQuotations, note: 'Quotes created today', icon: FileText, tone: 'gold', to: '/admin/quotations' },
    { label: 'Completed jobs', value: stats.completedBookings, note: 'All-time completed bookings', icon: CheckCircle2, tone: 'green', to: '/admin/bookings' },
    { label: 'Completed job value', value: money(stats.completedBookingValue), note: 'Booking value, not payment receipts', icon: TrendingUp, tone: 'navy', to: '/admin/erp' },
  ];

  const toneClasses = {
    blue: 'bg-blue-50 text-[#0B3D91] ring-blue-100',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    gold: 'bg-amber-50 text-amber-700 ring-amber-100',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
    navy: 'bg-[#0B3D91]/10 text-[#0B3D91] ring-[#0B3D91]/10',
  };

  if (loading) {
    return (
      <div className="space-y-5 pb-8">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div key={item} className="h-32 animate-pulse rounded-xl bg-slate-100" />)}</div>
        <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5 pb-8 sm:space-y-6">
      <section className="relative isolate overflow-hidden rounded-2xl bg-[#0B2348] px-4 py-5 text-white shadow-sm sm:px-6 sm:py-7 lg:px-8">
        <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border-[32px] border-white/5" />
        <div className="pointer-events-none absolute -bottom-28 right-24 h-56 w-56 rounded-full bg-emerald-400/10 blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-blue-50">
                <Sparkles className="h-3 w-3 text-amber-300" /> Business workspace
              </span>
              <Badge className="border border-white/20 bg-white/10 text-white hover:bg-white/10">{roleLabel}</Badge>
            </div>
            <p className="text-sm font-medium text-blue-100/80">{todayLabel()}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{greeting()}, {firstName}.</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100/75">
              Here is your business at a glance. Review today's activity, follow up on pending work and keep operations moving.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:shrink-0">
            <Button variant="outline" size="sm" onClick={() => void load(true)} disabled={refreshing} className="border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white">
              <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh overview
            </Button>
            <Button size="sm" asChild className="bg-emerald-500 text-white hover:bg-emerald-600">
              <Link to="/admin/book-service"><Plus className="mr-2 h-4 w-4" /> New booking</Link>
            </Button>
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/15 pt-4 text-xs text-blue-100/75">
          <span className="inline-flex items-center gap-1.5"><Activity className="h-3.5 w-3.5 text-emerald-300" /> Live business records</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> {lastUpdated ? `Updated at ${lastUpdated.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}` : 'Awaiting update'}</span>
        </div>
      </section>

      {loadError && (
        <div role="status" className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void load(true)} disabled={refreshing} className="border-amber-300 bg-white">Try again</Button>
        </div>
      )}

      <section aria-label="Business performance">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div><h2 className="text-base font-semibold text-slate-900 sm:text-lg">Business performance</h2><p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">A quick read of your current operating numbers</p></div>
          <Link to="/admin/analytics" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0B3D91] hover:underline sm:text-sm">Reports <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {metrics.map(({ label, value, note, icon: Icon, tone, to }) => (
            <Link key={label} to={to} className="group min-w-0">
              <Card className="h-full rounded-xl border-slate-200/80 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
                <CardContent className="p-3.5 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-xs font-medium leading-5 text-slate-500 sm:text-sm">{label}</p>
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${toneClasses[tone]}`}><Icon className="h-4 w-4" /></span>
                  </div>
                  <p className="mt-3 break-words text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
                  <p className="mt-1 text-[10px] leading-4 text-slate-500 sm:text-xs">{note}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.85fr)]">
        <Card className="min-w-0 rounded-xl border-slate-200/80 shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 px-4 pb-3 pt-4 sm:px-5">
            <div><CardTitle className="text-base">Recent bookings</CardTitle><p className="mt-1 text-xs text-muted-foreground">Latest customer requests entering the system</p></div>
            <Button variant="ghost" size="sm" asChild className="shrink-0 text-[#0B3D91]"><Link to="/admin/bookings">View all <ArrowRight className="ml-1 h-3.5 w-3.5" /></Link></Button>
          </CardHeader>
          <CardContent className="px-0 pb-1">
            {recentBookings.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><BookOpen className="h-5 w-5" /></div>
                <p className="mt-3 text-sm font-medium text-slate-800">No bookings to show yet</p>
                <p className="mt-1 text-xs text-muted-foreground">New customer bookings will appear here.</p>
                <Button size="sm" asChild className="mt-4 bg-[#0B3D91] hover:bg-[#092f70]"><Link to="/admin/book-service"><Plus className="mr-1.5 h-4 w-4" /> Create booking</Link></Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentBookings.map((booking) => (
                  <Link key={booking.id} to={`/admin/bookings/${booking.id}`} className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#0B3D91]"><BookOpen className="h-4 w-4" /></div>
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{booking.booking_code || `Booking #${booking.id.slice(0, 8)}`}</p><p className="mt-0.5 text-xs text-slate-500">{dateLabel(booking.created_at)}</p></div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant="outline" className={`max-w-[120px] truncate capitalize ${statusStyle(booking.status)}`}>{booking.status.replace(/_/g, ' ')}</Badge>
                      <span className="text-xs font-semibold text-slate-700">{money(Number(booking.price || 0))}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200/80 shadow-sm">
          <CardHeader className="px-4 pb-3 pt-4 sm:px-5">
            <CardTitle className="flex items-center gap-2 text-base"><Bell className="h-4 w-4 text-amber-600" /> Needs your attention</CardTitle>
            <p className="text-xs text-muted-foreground">Queues that may need an administrator's action</p>
          </CardHeader>
          <CardContent className="space-y-2 px-4 pb-4 sm:px-5">
            {[
              { label: 'Account approvals', description: 'Profiles awaiting review', value: stats.pendingApprovals, icon: ShieldCheck, to: '/admin/customer-account-verification', color: 'text-amber-700 bg-amber-50' },
              { label: 'Agent payout requests', description: 'Awaiting processing', value: stats.pendingPayouts, icon: WalletCards, to: '/admin/payouts', color: 'text-blue-700 bg-blue-50' },
              { label: 'Active agents', description: 'Registered agent accounts', value: stats.agents, icon: Users, to: '/admin/agents', color: 'text-emerald-700 bg-emerald-50' },
            ].map(({ label, description, value, icon: Icon, to, color }) => (
              <Link key={label} to={to} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-3 transition-colors hover:border-slate-300 hover:bg-slate-50">
                <div className="flex min-w-0 items-center gap-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color}`}><Icon className="h-4 w-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{label}</span><span className="mt-0.5 block text-xs text-slate-500">{description}</span></span></div>
                <span className="flex shrink-0 items-center gap-2"><span className="text-base font-semibold tabular-nums text-slate-900">{value}</span><ChevronRight className="h-4 w-4 text-slate-400" /></span>
              </Link>
            ))}
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <span className="font-semibold text-slate-800">Operational note:</span> Completed job value is based on booking prices. Use Accounting to review actual recorded receipts and payments.
            </div>
          </CardContent>
        </Card>
      </div>

      <section>
        <div className="mb-3"><h2 className="text-base font-semibold text-slate-900 sm:text-lg">Quick actions</h2><p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">Common tasks, one click away</p></div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {quickActions.map(({ label, description, icon: Icon, to, tone }) => (
            <Link key={label} to={to} className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-4">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${toneClasses[tone]}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{label}</span><span className="mt-0.5 block text-[11px] leading-4 text-slate-500 sm:text-xs">{description}</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-[#0B3D91]" />
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link to="/admin/analytics" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#0B3D91]"><TrendingUp className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Business reports</span><span className="block text-xs text-slate-500">Review trends and performance</span></span><ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
        <Link to="/admin/approval-centre" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><BriefcaseBusiness className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Approval centre</span><span className="block text-xs text-slate-500">Review work awaiting authorization</span></span><ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      <PendingProfileEdits />
    </div>
  );
}
