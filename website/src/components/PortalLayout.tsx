import { NavLink, Outlet, useNavigate, Link } from "react-router-dom";
import { useEffect } from "react";
import { Home, Calendar, FileText, Gift, User, LogOut, Sparkles, Users, Building2, Sofa } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

const navItems = [
  { to: "/portal", label: "Dashboard", icon: Home, end: true },
  { to: "/portal/bookings", label: "My Bookings", icon: Calendar },
  { to: "/portal/properties", label: "Properties", icon: Building2 },
  { to: "/portal/assets", label: "Assets", icon: Sofa },
  { to: "/portal/documents", label: "Documents", icon: FileText },
  { to: "/portal/rewards", label: "Rewards", icon: Gift },
  { to: "/portal/refer", label: "Refer & Earn", icon: Users },
  { to: "/portal/profile", label: "Profile", icon: User },
];

const PortalLayout = () => {
  const { user, loading, signOut, profile, customerAccountRequest, refreshProfile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate("/auth", { replace: true });
  }, [loading, user, navigate]);

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading your portal…</div>;
  }

  if (!profile) {
    const rejected = customerAccountRequest?.status === "rejected";
    const approved = customerAccountRequest?.status === "approved";
    return (
      <div className="ccs-public-theme min-h-screen bg-cream flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-7 sm:p-9 shadow-card">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-center font-display text-2xl font-bold text-primary">
            {rejected ? "Account verification needs attention" : approved ? "Account approved" : "Your account is awaiting verification"}
          </h1>
          <p className="mt-3 text-center text-sm leading-6 text-muted-foreground">
            {rejected
              ? "We could not verify your customer account. Please review the note below and contact our team for assistance."
              : approved
                ? "Your account has been approved. We are refreshing the CRM connection so your customer portal can open."
                : "Your customer account has been created. Our team must verify and link it to the correct customer record before the member portal is enabled."}
          </p>
          {customerAccountRequest?.review_notes && (
            <div className="mt-5 rounded-xl border border-border bg-muted/50 p-4 text-sm">
              <p className="mb-1 font-semibold">Review note</p>
              <p className="whitespace-pre-wrap text-muted-foreground">{customerAccountRequest.review_notes}</p>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button className="flex-1 rounded-full" onClick={() => void refreshProfile()}>
              Check verification status
            </Button>
            <Button variant="outline" className="flex-1 rounded-full" onClick={async () => { await signOut(); navigate("/"); }}>
              Sign out
            </Button>
          </div>
          <p className="mt-5 text-center text-xs text-muted-foreground">Your account remains secure while verification is pending. Matching contact details alone do not grant CRM access.</p>
        </div>
      </div>
    );
  }

  const initials = (profile?.full_name ?? user.email ?? "?").slice(0, 2).toUpperCase();

  return (
    <div className="ccs-public-theme min-h-screen bg-cream">
      <header className="bg-primary text-primary-foreground">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-gold/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-gold" />
            </div>
            <div className="leading-none">
              <p className="font-display font-bold text-sm">Concept</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-gold/80">Member Portal</p>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs text-primary-foreground/70">{profile?.membership_tier ?? "Silver"} Member</p>
              <p className="text-sm font-medium">{profile?.full_name ?? user.email}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-gold text-primary flex items-center justify-center text-xs font-bold">
              {initials}
            </div>
            <Button variant="ghost" size="sm" className="text-primary-foreground hover:bg-white/10" onClick={async () => { await signOut(); navigate("/"); }}>
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
        <aside className="lg:sticky lg:top-6 lg:h-fit">
          <nav className="bg-card border border-border rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap ${
                    isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-primary hover:bg-muted"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </aside>
        <main><Outlet /></main>
      </div>
    </div>
  );
};

export default PortalLayout;
