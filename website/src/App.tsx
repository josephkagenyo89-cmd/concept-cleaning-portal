import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navigate, Route, Routes } from "react-router-dom";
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
import Packages from "./pages/Packages";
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
                <Route path="/services/:slug" element={<ServiceDetail />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/packages" element={<Packages />} />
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
