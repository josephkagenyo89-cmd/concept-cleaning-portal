import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, useState } from "react";
import { ArrowRight, Package, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHead from "@/components/PageHead";
import { useAuth } from "@/hooks/useAuth";
import { fetchERPBundleOffers, type ERPBundle } from "@/lib/erp-service-intake";
import { HelmetProvider } from "react-helmet-async";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CartProvider } from "@/contexts/CartContext";
import { AuthProvider } from "@/hooks/useAuth";
import PublicLayout from "@/components/PublicLayout";
import PortalLayout from "@/components/PortalLayout";
import Index from "./pages/Index";
import About from "./pages/About";
import Services from "./pages/Services";
import ServiceDetail from "./pages/ServiceDetail";
import Pricing from "./pages/Pricing";
import Portfolio from "./pages/Portfolio";
import Commercial from "./pages/Commercial";
import Booking from "./pages/Booking";
import Contact from "./pages/Contact";
import Shop from "./pages/Shop";
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import PortalDashboard from "./pages/portal/PortalDashboard";
import PortalBookings from "./pages/portal/PortalBookings";
import PortalDocuments from "./pages/portal/PortalDocuments";
import PortalRewards from "./pages/portal/PortalRewards";
import PortalRefer from "./pages/portal/PortalRefer";
import PortalProfile from "./pages/portal/PortalProfile";
import PortalProperties from "./pages/portal/PortalProperties";
import PortalAssets from "./pages/portal/PortalAssets";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const PackagesPage = () => {
  const [packages, setPackages] = useState<ERPBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const { isAdmin, session } = useAuth();

  useEffect(() => {
    let cancelled = false;
    fetchERPBundleOffers(isAdmin ? session?.access_token : undefined)
      .then((offers) => {
        if (!cancelled) setPackages([...offers].sort((a, b) => a.display_order - b.display_order));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAdmin, session?.access_token]);

  return (
    <div>
      <PageHead
        title="Cleaning Packages in Nairobi | Concept Cleaning Services"
        description="Explore Concept Cleaning Services' curated home cleaning and pest management packages across Nairobi and surrounding areas."
        keywords="cleaning packages Nairobi, home cleaning packages Kenya, pest control packages"
        canonical="https://concept-cleaning-kenya.lovable.app/packages"
      />
      <section className="section-padding bg-foreground text-background pt-24 sm:pt-32">
        <div className="max-w-7xl mx-auto">
          <p className="text-primary text-xs font-semibold tracking-[0.24em] uppercase mb-4">Concept Cleaning Packages</p>
          <h1 className="text-4xl sm:text-5xl font-extrabold mb-4">Packages <span className="text-primary">designed around you.</span></h1>
          <p className="text-background/70 text-lg max-w-2xl">Thoughtfully combined cleaning and pest-management services, with clear starting prices and convenient booking.</p>
        </div>
      </section>
      <section className="section-padding">
        <div className="max-w-7xl mx-auto">
          {loading ? (
            <div className="py-16 text-center text-muted-foreground">Loading packages...</div>
          ) : packages.length === 0 ? (
            <div className="py-16 text-center">
              <Package className="w-10 h-10 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">Packages are being updated</h2>
              <p className="text-muted-foreground mb-6">Please explore our individual services or contact our team for assistance.</p>
              <Button asChild><Link to="/services">Explore Services</Link></Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {packages.map((bundle) => (
                <article key={bundle.id} className="rounded-2xl bg-card border border-border p-6 shadow-sm flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-accent flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5 text-accent-foreground" />
                    </div>
                    {!bundle.is_active && isAdmin && <span className="text-[10px] uppercase tracking-wider rounded-full bg-amber-100 text-amber-800 px-2 py-1">Draft preview</span>}
                  </div>
                  <h2 className="font-bold text-xl mt-4">{bundle.title}</h2>
                  <p className="text-sm text-muted-foreground mt-2 min-h-10">{bundle.description}</p>
                  <div className="mt-5">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">{bundle.price_mode === "starting_from" ? "Starting from" : "Package price"}</p>
                    <p className="text-2xl font-bold text-primary">{bundle.currency || "KES"} {Number(bundle.price_value).toLocaleString("en-KE")}</p>
                  </div>
                  <div className="border-t border-border mt-5 pt-4 flex-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">What's included</h3>
                    <ul className="space-y-2">
                      {bundle.items.map((item) => (
                        <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                          <span>{item.item_label || item.service_name} × {item.quantity}</span>
                          <span className={item.complimentary ? "text-emerald-700 font-medium text-right" : "text-muted-foreground text-right"}>{item.complimentary ? "Complimentary" : "Included"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {bundle.terms && <p className="text-xs text-muted-foreground mt-4">{bundle.terms}</p>}
                  <Button asChild className="w-full mt-6">
                    <Link to={`/booking?bundle=${encodeURIComponent(bundle.id)}`}>Choose Package <ArrowRight className="w-4 h-4 ml-2" /></Link>
                  </Button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

/** Public website and customer portal routes. ERP owns the outer router and auth session. */
const WebsiteApp = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<Index />} />
                <Route path="/about" element={<About />} />
                <Route path="/services" element={<Services />} />
                <Route path="/packages" element={<PackagesPage />} />
                <Route path="/services/:slug" element={<ServiceDetail />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/portfolio" element={<Portfolio />} />
                <Route path="/commercial" element={<Commercial />} />
                <Route path="/booking" element={<Booking />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:slug" element={<BlogPost />} />
              </Route>
              <Route path="/auth" element={<Navigate to="/signup" replace />} />
              <Route path="/portal" element={<PortalLayout />}>
                <Route index element={<PortalDashboard />} />
                <Route path="bookings" element={<PortalBookings />} />
                <Route path="documents" element={<PortalDocuments />} />
                <Route path="rewards" element={<PortalRewards />} />
                <Route path="refer" element={<PortalRefer />} />
                <Route path="profile" element={<PortalProfile />} />
                <Route path="properties" element={<PortalProperties />} />
                <Route path="assets" element={<PortalAssets />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default WebsiteApp;
