import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ArrowRight, CalendarDays, ExternalLink, Eye, Globe, MessageSquare, Monitor,
  MonitorSmartphone, RefreshCw, ShieldCheck, Smartphone, Users,
} from 'lucide-react';

type DateRange = 'today' | '7d' | '30d';
interface WebsiteEvent {
  visitor_id: string; user_id: string | null; page_path: string;
  device_type: string; source: string | null; created_at: string;
}
interface WebsiteRequest {
  id: string; request_reference: string | null; customer_name: string;
  customer_phone: string; service_location: string | null; status: string; created_at: string;
}
interface VisitorSummary {
  visitorId: string; name: string; pagePath: string; deviceType: string;
  source: string | null; lastSeen: string;
}
const formatNumber = (value: number) => value.toLocaleString('en-KE');
const dateTime = (value: string) => new Intl.DateTimeFormat('en-KE', {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
}).format(new Date(value));
const rangeStart = (range: DateRange) => {
  const date = new Date();
  if (range === 'today') date.setHours(0, 0, 0, 0);
  if (range === '7d') date.setDate(date.getDate() - 7);
  if (range === '30d') date.setDate(date.getDate() - 30);
  return date.toISOString();
};
const statusStyle = (status: string) => {
  const value = status.toLowerCase();
  if (['completed', 'paid', 'approved', 'confirmed'].includes(value)) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (['pending', 'new', 'in_progress', 'processing'].includes(value)) return 'border-amber-200 bg-amber-50 text-amber-700';
  if (['cancelled', 'rejected', 'failed'].includes(value)) return 'border-rose-200 bg-rose-50 text-rose-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
};
function MetricCard({ label, value, note, icon: Icon, accent = 'blue' }: {
  label: string; value: string | number; note: string;
  icon: React.ElementType; accent?: 'blue' | 'green' | 'gold' | 'slate';
}) {
  const accents = {
    blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700',
    gold: 'bg-amber-50 text-amber-700', slate: 'bg-slate-100 text-slate-700',
  };
  return <Card className="min-w-0 rounded-xl border-slate-200 bg-white shadow-sm"><CardContent className="p-3.5 sm:p-4">
    <div className="flex items-start justify-between gap-2"><p className="min-w-0 text-xs font-medium leading-5 text-slate-500 sm:text-sm">{label}</p>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accents[accent]}`}><Icon className="h-4 w-4" /></span></div>
    <p className="mt-3 break-words text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
    <p className="mt-1 text-[10px] leading-4 text-slate-500 sm:text-xs">{note}</p>
  </CardContent></Card>;
}
export default function WebsitePerformanceAdmin() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [range, setRange] = useState<DateRange>('7d');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [analyticsAvailable, setAnalyticsAvailable] = useState<boolean | null>(null);
  const [visitors, setVisitors] = useState<VisitorSummary[]>([]);
  const [websiteBookings, setWebsiteBookings] = useState<WebsiteRequest[]>([]);
  const [websiteStats, setWebsiteStats] = useState({ pageViews: 0, uniqueVisitors: 0, bookings: 0, enquiries: 0 });
  const [health, setHealth] = useState<{ status: 'operational' | 'degraded' | 'unavailable' | 'unknown'; httpStatus?: number; latencyMs?: number; checkedAt?: string }>({ status: 'unknown' });
  const [healthLoading, setHealthLoading] = useState(false);
  const startIso = useMemo(() => rangeStart(range), [range]);

  const checkWebsiteHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const response = await fetch('/api/website-health', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Health endpoint returned ${response.status}`);
      setHealth(await response.json());
    } catch {
      setHealth({ status: 'unknown' });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    setLoadError('');
    try {
      const [analyticsResult, webBookingsResult, enquiriesResult] = await Promise.all([
        supabase.from('website_analytics_events' as never)
          .select('visitor_id,user_id,page_path,device_type,source,created_at')
          .gte('created_at', startIso).order('created_at', { ascending: false }).limit(2000) as never,
        supabase.from('website_service_requests')
          .select('id,request_reference,customer_name,customer_phone,service_location,status,created_at', { count: 'exact' })
          .gte('created_at', startIso).order('created_at', { ascending: false }).limit(8),
        supabase.from('commercial_enquiries').select('id', { count: 'exact' }).gte('created_at', startIso),
      ]);
      const rawEvents = (analyticsResult as unknown as { data: WebsiteEvent[] | null; error: { message: string } | null }).data || [];
      const analyticsError = (analyticsResult as unknown as { error: { message: string } | null }).error;
      setAnalyticsAvailable(!analyticsError);
      if (webBookingsResult.error || enquiriesResult.error) setLoadError('Some website figures could not be loaded. Check permissions or connection, then refresh.');
      setWebsiteStats({
        pageViews: rawEvents.length,
        uniqueVisitors: new Set(rawEvents.map((event) => event.visitor_id)).size,
        bookings: webBookingsResult.count ?? (webBookingsResult.data || []).length,
        enquiries: enquiriesResult.count ?? (enquiriesResult.data || []).length,
      });
      setWebsiteBookings((webBookingsResult.data || []) as WebsiteRequest[]);
      const userIds = [...new Set(rawEvents.map((event) => event.user_id).filter((id): id is string => Boolean(id)))];
      let profileMap = new Map<string, { full_name: string | null }>();
      if (userIds.length) {
        const profileResult = await supabase.from('profiles').select('user_id,full_name').in('user_id', userIds);
        if (!profileResult.error) profileMap = new Map((profileResult.data || []).map((item) => [item.user_id, { full_name: item.full_name }]));
      }
      const latest = new Map<string, VisitorSummary>();
      for (const event of rawEvents) {
        if (latest.has(event.visitor_id)) continue;
        latest.set(event.visitor_id, {
          visitorId: event.visitor_id,
          name: event.user_id ? profileMap.get(event.user_id)?.full_name || 'Signed-in visitor' : 'Anonymous visitor',
          pagePath: event.page_path, deviceType: event.device_type || 'unknown',
          source: event.source, lastSeen: event.created_at,
        });
      }
      setVisitors([...latest.values()].slice(0, 8));
      setLastUpdated(new Date());
    } catch {
      setLoadError('Website performance could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [startIso]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void checkWebsiteHealth(); }, [checkWebsiteHealth]);

  const healthLabel = { operational: 'Operational', degraded: 'Degraded', unavailable: 'Unavailable', unknown: 'Not checked' }[health.status];
  const healthTone = health.status === 'operational'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : health.status === 'degraded' || health.status === 'unavailable'
      ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-slate-200 bg-white text-slate-600';

  if (loading) return <div className="space-y-5 pb-8"><div className="h-40 animate-pulse rounded-2xl bg-blue-50" /><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[1,2,3,4].map((item) => <div key={item} className="h-28 animate-pulse rounded-xl bg-slate-100" />)}</div><div className="h-64 animate-pulse rounded-2xl bg-slate-100" /></div>;

  return <div className="min-w-0 space-y-6 pb-8">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Website Management</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Website performance</h1><p className="mt-1 text-sm text-slate-500">Traffic, customer acquisition and public website availability.</p></div>
      <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}` : 'Awaiting update'}</span>
        <Button variant="outline" size="sm" onClick={() => { void load(true); void checkWebsiteHealth(); }} disabled={refreshing || healthLoading}><RefreshCw className={`mr-2 h-4 w-4 ${refreshing || healthLoading ? 'animate-spin' : ''}`} /> Refresh</Button></div>
    </header>
    {loadError && <div role="status" className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"><span>{loadError}</span><Button size="sm" variant="outline" onClick={() => void load(true)} disabled={refreshing} className="border-amber-300 bg-white">Try again</Button></div>}
    <section aria-labelledby="website-performance" className="rounded-2xl border border-blue-100 bg-[#EAF4FF] p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div>
        <div className="flex flex-wrap items-center gap-2"><span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><Globe className="h-5 w-5" /></span><div><h2 id="website-performance" className="text-lg font-semibold text-slate-900 sm:text-xl">Public website health</h2><p className="text-xs text-slate-600">conceptcleaningservices.co.ke · customer acquisition</p></div></div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><Badge variant="outline" className={`gap-1.5 ${healthTone}`}><span className={`h-1.5 w-1.5 rounded-full ${health.status === 'operational' ? 'bg-emerald-500' : health.status === 'unknown' ? 'bg-slate-400' : 'bg-rose-500'}`} />Website {healthLabel}</Badge>
          {health.httpStatus ? <span className="text-xs text-slate-600">HTTP {health.httpStatus}</span> : null}{health.latencyMs ? <span className="text-xs text-slate-600">{health.latencyMs} ms response</span> : null}{health.checkedAt ? <span className="text-xs text-slate-500">Checked {dateTime(health.checkedAt)}</span> : null}
          <button type="button" onClick={() => void checkWebsiteHealth()} disabled={healthLoading} className="text-xs font-semibold text-blue-800 hover:underline">Check now</button></div></div>
        <div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg border border-blue-200 bg-white p-1">{(['today','7d','30d'] as DateRange[]).map((item) => <button key={item} type="button" onClick={() => setRange(item)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${range === item ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-blue-50'}`}>{item === 'today' ? 'Today' : item === '7d' ? '7 days' : '30 days'}</button>)}</div>
          <a href="https://www.conceptcleaningservices.co.ke" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50">Open website <ExternalLink className="h-3.5 w-3.5" /></a></div></div>
      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Unique visitors" value={analyticsAvailable ? formatNumber(websiteStats.uniqueVisitors) : 'Not connected'} note={analyticsAvailable ? 'Distinct consented visitor IDs' : 'Visitor tracking unavailable'} icon={Users} accent="blue" />
        <MetricCard label="New website bookings" value={formatNumber(websiteStats.bookings)} note="Service requests submitted online" icon={CalendarDays} accent="green" />
        <MetricCard label="New enquiries" value={formatNumber(websiteStats.enquiries)} note="Commercial website enquiries" icon={MessageSquare} accent="gold" />
        <MetricCard label="Page views" value={analyticsAvailable ? formatNumber(websiteStats.pageViews) : '—'} note="Consented public-page views" icon={Eye} accent="slate" />
      </div>
      {!analyticsAvailable && <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /><span>Visitor tracking is not available. Website bookings and enquiries remain live; visitor analytics require the analytics migration and consented tracking to be active.</span></div>}
      <div className="mt-5 grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="min-w-0 rounded-xl border-blue-100 shadow-sm"><CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-4 pb-2 pt-4"><div><CardTitle className="text-sm">Recent website visitors</CardTitle><p className="mt-1 text-xs text-slate-500">Known account holders are named; others remain anonymous</p></div><Eye className="h-4 w-4 text-blue-700" /></CardHeader><CardContent className="px-4 pb-3">
          {!analyticsAvailable ? <div className="py-7 text-center text-xs text-slate-500">Visitor analytics will appear here once tracking is connected.</div> : visitors.length === 0 ? <div className="py-7 text-center text-xs text-slate-500">No consented page views in this period yet.</div> : <div className="divide-y divide-slate-100">{visitors.slice(0,6).map((visitor) => <div key={visitor.visitorId} className="flex min-w-0 items-center gap-3 py-3 first:pt-1 last:pb-1"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">{visitor.deviceType === 'mobile' ? <Smartphone className="h-4 w-4" /> : visitor.deviceType === 'tablet' ? <MonitorSmartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{visitor.name}</p><p className="truncate text-xs text-slate-500">{visitor.pagePath} · {visitor.source || 'Direct'}</p></div><span className="shrink-0 text-[10px] text-slate-500">{dateTime(visitor.lastSeen)}</span></div>)}</div>}
        </CardContent></Card>
        <Card className="min-w-0 rounded-xl border-blue-100 shadow-sm"><CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-4 pb-2 pt-4"><div><CardTitle className="text-sm">Recent website bookings</CardTitle><p className="mt-1 text-xs text-slate-500">Requests received directly from the public website</p></div><Button variant="ghost" size="sm" asChild className="h-8 px-2 text-xs text-blue-800"><Link to="/admin/bookings">View all <ArrowRight className="ml-1 h-3 w-3" /></Link></Button></CardHeader><CardContent className="px-4 pb-3">
          {websiteBookings.length === 0 ? <div className="py-7 text-center text-xs text-slate-500">No website bookings received in this period.</div> : <div className="divide-y divide-slate-100">{websiteBookings.slice(0,6).map((booking) => <div key={booking.id} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{booking.customer_name || 'Website customer'}</p><p className="truncate text-xs text-slate-500">{booking.request_reference || booking.customer_phone} · {booking.service_location || 'Location not provided'}</p></div><div className="flex shrink-0 flex-col items-end gap-1"><Badge variant="outline" className={`max-w-[110px] truncate capitalize ${statusStyle(booking.status)}`}>{booking.status.replace(/_/g,' ')}</Badge><span className="text-[10px] text-slate-500">{dateTime(booking.created_at)}</span></div></div>)}</div>}
        </CardContent></Card>
      </div>
      <p className="mt-3 text-[10px] leading-4 text-slate-500">Analytics are collected only after visitors accept optional analytics. Anonymous visitors are not identified by name, and IP addresses are not stored.</p>
    </section>
  </div>;
}
