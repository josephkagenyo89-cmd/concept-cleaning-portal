import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Activity, ArrowRight, BookOpen, ClipboardList, ExternalLink, Globe,
  MessageSquare, Package, RefreshCw, Settings, ShoppingBag,
} from 'lucide-react';

export default function WebsiteAdminAttention() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requestCount, setRequestCount] = useState<number | null>(null);
  const [enquiryCount, setEnquiryCount] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');

    try {
      const [requests, enquiries] = await Promise.all([
        supabase.from('website_service_requests').select('id', { count: 'exact', head: true }),
        supabase.from('commercial_enquiries').select('id', { count: 'exact', head: true }),
      ]);

      setRequestCount(requests.error ? null : requests.count ?? 0);
      setEnquiryCount(enquiries.error ? null : enquiries.count ?? 0);
      if (requests.error && enquiries.error) {
        setLoadError('Website activity figures could not be loaded. You can still use the management shortcuts below.');
      } else if (requests.error || enquiries.error) {
        setLoadError('Some website figures could not be loaded. The management shortcuts remain available.');
      }
    } catch {
      setLoadError('Website activity could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const shortcuts = [
    { title: 'Bookings', description: 'Review and manage requests submitted through the website.', to: '/admin/website/bookings', icon: BookOpen },
    { title: 'Services & Pricing', description: 'Manage the services and pricing shown to customers.', to: '/admin/website/services', icon: Settings },
    { title: 'Packages & Catalogue', description: 'Manage website packages and catalogue content.', to: '/admin/website/catalogue', icon: ClipboardList },
    { title: 'Products', description: 'Manage products displayed in the website shop.', to: '/admin/website/products', icon: Package },
    { title: 'Shop Orders', description: 'Review customer orders and fulfilment.', to: '/admin/website/orders', icon: ShoppingBag },
    { title: 'Website Performance', description: 'Review traffic, enquiries and public website availability.', to: '/admin/website/performance', icon: Activity },
  ];

  return (
    <div className="min-w-0 space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Website Management</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Manage website activity and the customer-facing services, packages and shop.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load(true)} disabled={refreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button asChild size="sm">
            <a href="https://www.conceptcleaningservices.co.ke" target="_blank" rel="noreferrer">
              Open public website <ExternalLink className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </div>
      </header>

      {loadError && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</div>}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-slate-500">Website service requests</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">{loading ? '—' : requestCount === null ? 'Unavailable' : requestCount.toLocaleString('en-KE')}</p>
              <p className="mt-1 text-xs text-slate-500">Requests received through the public website</p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Globe className="h-5 w-5" /></span>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-slate-200 shadow-sm">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-slate-500">Commercial enquiries</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">{loading ? '—' : enquiryCount === null ? 'Unavailable' : enquiryCount.toLocaleString('en-KE')}</p>
              <p className="mt-1 text-xs text-slate-500">Enquiries submitted by potential business clients</p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><MessageSquare className="h-5 w-5" /></span>
          </CardContent>
        </Card>
      </section>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-semibold text-slate-900">Website management</h2>
          <p className="mt-1 text-sm text-slate-500">Open a workspace to manage that part of the public website.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shortcuts.map(({ title, description, to, icon: Icon }) => (
            <Link key={to} to={to} className="group flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">{title}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
