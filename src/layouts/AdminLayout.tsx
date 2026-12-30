import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard, BookOpen, Users, Wallet, CreditCard, ClipboardCheck, Package,
  Settings, BarChart3, LogOut, Sparkles, Menu, X, Megaphone, MessageSquare,
  Receipt, DollarSign, FileText, PieChart, Landmark, Plus, ClipboardList, FolderOpen, UserCheck,
  Settings2, Star, Bug, ShieldCheck, Newspaper, MapPin, Globe, Briefcase, Building2, IdCard, Activity, Calculator, ChevronDown, Gift, Hash,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import BlockingNoticeModal from '@/components/notices/BlockingNoticeModal';
import { useBlockingNotices } from '@/components/notices/useBlockingNotices';
import { loadAllSettings } from '@/lib/settings';
import { setPdfSettings } from '@/lib/documentPdf';
import { requestBrowserNotificationPermission } from '@/lib/customerNotifications';

const navItems = [
  { to: '/admin', icon: LayoutDashboard, label: 'Overview', end: true },
  { to: '/admin/approval-centre', icon: ClipboardCheck, label: 'Approval Centre' },
  { to: '/admin/numbering', icon: Hash, label: 'Numbering & Lookup' },
  { to: '/admin/services', icon: Settings, label: 'Services' },
  { to: '/admin/feedback', icon: Star, label: 'Feedback' },
  { to: '/admin/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/admin/notices', icon: Megaphone, label: 'Notices' },
  { to: '/admin/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/admin/settings', icon: Settings2, label: 'Settings' },
];

const moduleGroups = [
  {
    key: 'sales',
    label: 'Sales',
    icon: DollarSign,
    prefix: '/admin',
    items: [
      { to: '/admin/leads', icon: UserCheck, label: 'Leads' },
      { to: '/admin/crm-tasks', icon: ClipboardList, label: 'CRM Follow-ups' },
      { to: '/admin/clients', icon: Users, label: 'Clients (CRM)' },
      { to: '/admin/customer-account-verification', icon: ShieldCheck, label: 'Client Account Verification' },
      { to: '/admin/bookings', icon: BookOpen, label: 'Bookings' },
      { to: '/admin/book-service', icon: Plus, label: 'Book Service' },
      { to: '/admin/quotations', icon: ClipboardList, label: 'Quotations' },
      { to: '/admin/contracts', icon: Building2, label: 'Commercial Contracts' },
      { to: '/admin/pest', icon: Bug, label: 'Pest Control' },
      { to: '/admin/agents', icon: Users, label: 'Agents' },
      { to: '/admin/commissions', icon: Wallet, label: 'Commissions' },
      { to: '/admin/payouts', icon: CreditCard, label: 'Payouts' },
      { to: '/admin/customer-rewards', icon: Gift, label: 'Customer Rewards' },
      { to: '/admin/discount-approvals', icon: Wallet, label: 'Discount Approvals' },
      { to: '/admin/discount-reports', icon: PieChart, label: 'Discount Report' },
      { to: '/admin/website/shop-orders', icon: ClipboardList, label: 'Shop Orders & Fulfilment' },
    ],
    sections: [
      { key: 'lead-management', label: 'Lead Management', items: [
        { to: '/admin/leads', icon: UserCheck, label: 'Leads' },
      ]},
      { key: 'sales-bookings-one', label: '1. Sales & Bookings', items: [
        { to: '/admin/bookings', icon: BookOpen, label: 'Bookings' },
        { to: '/admin/book-service', icon: Plus, label: 'Book Service' },
        { to: '/admin/quotations', icon: ClipboardList, label: 'Quotations' },
        { to: '/admin/crm-tasks', icon: ClipboardList, label: 'CRM Follow-ups' },
      ]},
      { key: 'customer-management', label: '2. Customer Management', items: [
        { to: '/admin/clients', icon: Users, label: 'Clients (CRM)' },
        { to: '/admin/customer-account-verification', icon: ShieldCheck, label: 'Client Account Verification' },
      ]},
      { key: 'sales-bookings-three', label: '3. Sales & Bookings', items: [
        { to: '/admin/bookings', icon: BookOpen, label: 'Bookings' },
        { to: '/admin/book-service', icon: Plus, label: 'Book Service' },
        { to: '/admin/quotations', icon: ClipboardList, label: 'Quotations' },
      ]},
      { key: 'commercial-specialist-sales', label: '4. Commercial & Specialist Sales', items: [
        { to: '/admin/contracts', icon: Building2, label: 'Commercial Contracts' },
        { to: '/admin/pest', icon: Bug, label: 'Pest Control' },
      ]},
      { key: 'sales-channels-growth', label: '5. Sales Channels & Growth', items: [
        { to: '/admin/agents', icon: Users, label: 'Agents' },
        { to: '/admin/commissions', icon: Wallet, label: 'Commissions' },
        { to: '/admin/payouts', icon: CreditCard, label: 'Payouts' },
        { to: '/admin/customer-rewards', icon: Gift, label: 'Customer Rewards' },
      ]},
      { key: 'pricing-sales-controls', label: 'Pricing & Sales Controls', items: [
        { to: '/admin/discount-approvals', icon: Wallet, label: 'Discount Approvals' },
        { to: '/admin/discount-reports', icon: PieChart, label: 'Discount Report' },
      ]},
      { key: 'shop-sales', label: '7. Shop Sales', items: [
        { to: '/admin/website/shop-orders', icon: ClipboardList, label: 'Shop Orders & Fulfilment' },
      ]},
    ],
  },
  {
    key: 'accounting',
    label: 'Accounting',
    icon: Calculator,
    prefix: '/admin/accounting',
    items: [
      { to: '/admin/accounting/overview', label: 'Financial Overview' },
      { to: '/admin/accounting/general-ledger', label: 'General Ledger' },
      { to: '/admin/accounting/sales-revenue', label: 'Sales & Revenue' },
      { to: '/admin/accounting/expenses-purchases', label: 'Expenses & Purchases' },
      { to: '/admin/accounting/banking-cash', label: 'Banking & Cash' },
      { to: '/admin/accounting/accounts-receivable', label: 'Accounts Receivable' },
      { to: '/admin/accounting/accounts-payable', label: 'Accounts Payable' },
      { to: '/admin/accounting/assets-depreciation', label: 'Assets & Depreciation' },
      { to: '/admin/accounting/budgets-planning', label: 'Budgets & Planning' },
      { to: '/admin/accounting/financial-reports', label: 'Financial Reports' },
      { to: '/admin/accounting/tax-compliance', label: 'Tax & Compliance' },
      { to: '/admin/accounting/accounting-periods', label: 'Accounting Periods' },
      { to: '/admin/accounting/accounting-settings', label: 'Accounting Settings' },
      { to: '/admin/accounting/approvals', label: 'Accounting Approvals' },
    ],
  },
  {
    key: 'procurement',
    label: 'Procurement & Supply Chain',
    icon: Package,
    prefix: '/admin/procurement',
    items: [
      { to: '/admin/procurement', icon: ClipboardList, label: 'Procurement Overview', end: true },
      { to: '/admin/inventory', icon: Package, label: 'Inventory & Stores' },
    ],
  },
  {
    key: 'hr',
    label: 'HR',
    icon: Briefcase,
    prefix: '/admin/hr',
    items: [
      { to: '/admin/hr', icon: Briefcase, label: 'HR Dashboard', end: true },
      { to: '/admin/hr/employees', icon: Users, label: 'Employees' },
      { to: '/admin/hr/departments', icon: Building2, label: 'Departments' },
      { to: '/admin/hr/positions', icon: IdCard, label: 'Positions' },
      { to: '/admin/hr/recruitment', icon: Users, label: 'Recruitment' },
      { to: '/admin/hr/payroll', icon: Wallet, label: 'Payroll' },
    ],
  },
  {
    key: 'operations',
    label: 'Operations',
    icon: ClipboardCheck,
    prefix: '/admin/operations',
    items: [
      { to: '/admin/operations', icon: ClipboardList, label: 'Job Operations', end: true },
      { to: '/admin/bookings', icon: BookOpen, label: 'Central Bookings' },
    ],
  },
  {
    key: 'website',
    label: 'Website Management',
    icon: Globe,
    prefix: '/admin/website',
    // These entries bring the original website-admin workspace into the ERP.
    // Operational screens reuse the ERP's canonical pages and shared records.
    items: [
      { to: '/admin/website/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/admin/website/bookings', icon: BookOpen, label: 'Bookings' },
      { to: '/admin/website/services', icon: Settings, label: 'Services & Pricing' },
      { to: '/admin/website/portfolio', icon: FolderOpen, label: 'Portfolio' },
      { to: '/admin/website/invoices', icon: Receipt, label: 'Invoices' },
      { to: '/admin/website/clients', icon: Users, label: 'Clients' },
      { to: '/admin/website/accounting', icon: Calculator, label: 'Accounting' },
      { to: '/admin/website/hr', icon: Briefcase, label: 'HR / Staff' },
      { to: '/admin/website/rewards', icon: Gift, label: 'Rewards' },
      { to: '/admin/website/products', icon: Package, label: 'Products' },
      { to: '/admin/website/orders', icon: ClipboardList, label: 'Orders' },
      { to: '/admin/website/blog', icon: Newspaper, label: 'Blog' },
      { to: '/admin/website/settings', icon: Settings2, label: 'Settings' },
      // Website-specific tools already present in the ERP are retained.
      { to: '/admin/website/performance', icon: Activity, label: 'Website Performance' },
      { to: '/admin/website/delivery-zones', icon: MapPin, label: 'Delivery Zones' },
      { to: '/admin/website/catalogue', icon: BookOpen, label: 'Website Packages & Catalogue' },
      { to: '/admin/website/package-savings', icon: Gift, label: 'Package Values & Savings' },
    ],
  },
];
export default function AdminLayout() {
  const { signOut, isAdmin, isSuperAdmin } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<'erp' | 'website'>(
    location.pathname.startsWith('/admin/website') ? 'website' : 'erp'
  );
  useEffect(() => {
    setWorkspace(location.pathname.startsWith('/admin/website') ? 'website' : 'erp');
  }, [location.pathname]);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedSalesSections, setExpandedSalesSections] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const activeGroup = moduleGroups.find((group) =>
      group.items.some((item) => location.pathname === item.to || location.pathname.startsWith(item.to + '/'))
    );
    if (activeGroup) setExpandedGroups((current) => ({ ...current, [activeGroup.key]: true }));
    const activeSalesSection = moduleGroups.find((group) => group.key === 'sales')?.sections?.find((section) =>
      section.items.some((item) => location.pathname === item.to || location.pathname.startsWith(item.to + '/'))
    );
    if (activeSalesSection) {
      setExpandedSalesSections((current) => ({ ...current, [activeSalesSection.key]: true }));
    }
  }, [location.pathname]);
  const { blockingNotices, refresh } = useBlockingNotices();

  // Preload system settings into PDF generator + cache on admin entry
  useEffect(() => {
    let active = true;
    loadAllSettings(true).then(async (settings) => {
      let logoUrl = settings.general.logo_url;
      if (!logoUrl) {
        try {
          const response = await fetch('/icon-512.png');
          if (response.ok) {
            const blob = await response.blob();
            logoUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Logo conversion failed'));
              reader.onerror = () => reject(new Error('Logo conversion failed'));
              reader.readAsDataURL(blob);
            });
          }
        } catch { /* keep document generation available without an optional logo */ }
      }
      if (active) setPdfSettings({ ...settings, general: { ...settings.general, logo_url: logoUrl } });
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      requestBrowserNotificationPermission();
    }
  }, [isAdmin]);

  return (
    <div className="min-h-screen flex bg-background">
      <BlockingNoticeModal notices={blockingNotices} onAcknowledged={refresh} />
      {/* Mobile header */}
      <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between border-b bg-sidebar text-sidebar-foreground px-4 py-3 md:hidden">
        <div className="flex items-center gap-2">
          <img src="/icon-192.png" alt="Concept Cleaning Services" className="h-9 w-9 rounded-md object-contain bg-white p-0.5" />
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-wide">CONCEPT</div>
            <div className="text-[10px] uppercase tracking-[0.15em] opacity-80">Cleaning Services</div>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="text-sidebar-foreground hover:bg-sidebar-accent" onClick={() => setSidebarOpen(!sidebarOpen)}>
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Sidebar */}
      <aside className={cn(
        'fixed top-14 bottom-0 left-0 z-40 w-64 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform md:inset-y-0 md:translate-x-0 md:static flex flex-col',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        {/* Brand */}
        <div className="hidden md:flex items-center gap-3 px-5 py-5 border-b border-sidebar-border">
          <img src="/icon-192.png" alt="Concept Cleaning Services" className="h-11 w-11 rounded-lg object-contain bg-white p-0.5 shrink-0" />
          <div className="leading-tight">
            <div className="text-base font-extrabold tracking-wide">CONCEPT</div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/70">Cleaning Services</div>
            <div className="text-[10px] italic text-sidebar-foreground/60 mt-0.5">Professional. Reliable. Sparkling.</div>
          </div>
        </div>

        {/* Workspace switch: ERP operations and website administration share this authenticated ERP session. */}
        <div className="px-3 py-3 border-b border-sidebar-border">
          <p className="px-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-sidebar-foreground/60">Management workspace</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-sidebar-accent/60 p-1">
            <Button
              type="button"
              size="sm"
              variant={workspace === 'erp' ? 'default' : 'ghost'}
              className="h-9 gap-1.5 px-2 text-xs"
              aria-pressed={workspace === 'erp'}
              onClick={() => { setWorkspace('erp'); navigate('/admin'); setSidebarOpen(false); }}
            >
              <Building2 className="h-3.5 w-3.5" /> ERP
            </Button>
            <Button
              type="button"
              size="sm"
              variant={workspace === 'website' ? 'default' : 'ghost'}
              className="h-9 gap-1.5 px-2 text-xs"
              aria-pressed={workspace === 'website'}
              onClick={() => { setWorkspace('website'); navigate('/admin/website/performance'); setSidebarOpen(false); }}
            >
              <Globe className="h-3.5 w-3.5" /> Website
            </Button>
          </div>
        </div>

        <nav className="flex-1 flex flex-col gap-0.5 px-3 py-3 mt-0 overflow-y-auto">
          <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-sidebar-foreground/60 uppercase tracking-[0.15em]">{workspace === 'website' ? 'Website Modules' : 'ERP Modules'}</p>
          {moduleGroups.filter(({ key }) => workspace === 'website' ? key === 'website' : key !== 'website').map(({ key, label, icon: Icon, items }) => {
            const expanded = Boolean(expandedGroups[key]);
            const active = items.some((item) =>
              location.pathname === item.to || location.pathname.startsWith(item.to + '/')
            );
            return (
              <div key={key} className="pt-1">
                <button type="button" onClick={() => setExpandedGroups((current) => ({ ...current, [key]: !current[key] }))}
                  aria-expanded={expanded}
                  className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold transition-colors',
                    active ? 'text-primary' : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left">{label}</span>
                  <ChevronDown className={cn('h-4 w-4 transition-transform', expanded ? 'rotate-180' : '')} />
                </button>
                {expanded && (
                  <div className="ml-3 mt-1 flex flex-col gap-1 border-l border-sidebar-border pl-3">
                    {key === 'sales' ? (
                      moduleGroups.find((group) => group.key === 'sales')?.sections?.map((section) => {
                        const sectionExpanded = Boolean(expandedSalesSections[section.key]);
                        const sectionActive = section.items.some((item) =>
                          location.pathname === item.to || location.pathname.startsWith(item.to + '/')
                        );
                        return (
                          <div key={section.key} className="flex flex-col">
                            <button type="button"
                              onClick={() => setExpandedSalesSections((current) => ({ ...current, [section.key]: !current[section.key] }))}
                              aria-expanded={sectionExpanded}
                              className={cn('flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors',
                                sectionActive ? 'text-primary' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                              <span className="flex-1 text-left">{section.label}</span>
                              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', sectionExpanded ? 'rotate-180' : '')} />
                            </button>
                            {sectionExpanded && (
                              <div className="ml-2 flex flex-col gap-0.5 border-l border-sidebar-border pl-2">
                                {section.items.map(({ to, icon: ItemIcon, label: itemLabel, end }, itemIndex) => (
                                  <NavLink key={section.key + '-' + to + '-' + itemIndex} to={to} end={end} onClick={() => setSidebarOpen(false)}
                                    className={({ isActive }) => cn('flex items-center gap-2 rounded-md px-2.5 py-2 text-xs transition-colors',
                                      isActive ? 'bg-primary text-primary-foreground font-medium shadow-sm' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                                    {ItemIcon && <ItemIcon className="h-3.5 w-3.5 shrink-0" />}
                                    <span className="block truncate">{itemLabel}</span>
                                  </NavLink>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      items.map(({ to, icon: ItemIcon, label: itemLabel, end }) => (
                        <NavLink key={to} to={to} end={end} onClick={() => setSidebarOpen(false)}
                          className={({ isActive }) => cn('flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors',
                            isActive ? 'bg-primary text-primary-foreground font-medium shadow-sm' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                          {ItemIcon && <ItemIcon className="h-3.5 w-3.5 shrink-0" />}
                          <span className="block truncate">{itemLabel}</span>
                        </NavLink>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {workspace === 'erp' && (
            <>
              <p className="px-3 pt-4 pb-1 text-[10px] font-semibold text-sidebar-foreground/60 uppercase tracking-[0.15em]">Other ERP</p>
              {navItems.map(({ to, icon: Icon, label, end }) => (
                <NavLink key={to} to={to} end={end} onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    isActive ? 'bg-primary text-primary-foreground font-medium shadow-sm' : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                  <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span>
                </NavLink>
              ))}
              {isSuperAdmin && (
                <NavLink to="/admin/system-monitoring" onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    isActive ? 'bg-primary text-primary-foreground font-medium shadow-sm' : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground')}>
                  <Activity className="h-4 w-4 shrink-0" /><span className="truncate">System Monitoring</span>
                </NavLink>
              )}
            </>
          )}
        </nav>

        {/* Support card */}
        <div className="px-3 pb-3 mt-auto">
          <div className="rounded-lg bg-sidebar-accent/60 ring-1 ring-sidebar-border p-3 text-center">
            <div className="text-[11px] font-semibold text-sidebar-foreground">Need Support?</div>
            <a href="tel:+254796563741" className="block text-xs text-sidebar-foreground/85 hover:text-sidebar-foreground mt-1">+254 796 563 741</a>
            <a href="mailto:support@conceptcs.co.ke" className="block text-[11px] text-sidebar-foreground/70 hover:text-sidebar-foreground truncate">support@conceptcs.co.ke</a>
          </div>
          <button
            onClick={signOut}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground border border-sidebar-border"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main content */}
      <main className="flex-1 overflow-auto mt-14 md:mt-0">
        <div className="p-4 md:p-6 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
