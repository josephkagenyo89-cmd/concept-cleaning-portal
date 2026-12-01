import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Package as PackageIcon, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHead from "@/components/PageHead";
import { fetchERPBundleOffers, type ERPBundle } from "@/lib/erp-service-intake";

const formatPrice = (bundle: ERPBundle) => {
  const amount = Number(bundle.price_value || 0).toLocaleString();
  const currency = bundle.currency || "KES";
  return bundle.price_mode === "fixed" ? `${currency} ${amount}` : `From ${currency} ${amount}`;
};

const Packages = () => {
  const [offers, setOffers] = useState<ERPBundle[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetchERPBundleOffers().then((rows) => {
      if (!cancelled) setOffers(rows.filter((offer) => offer.is_active !== false)
        .sort((a, b) => Number(a.display_order) - Number(b.display_order)));
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <PageHead title="Cleaning Packages Nairobi | Concept Cleaning Services"
        description="Explore Concept Cleaning Services home and cleaning packages. See what's included and book your preferred package online."
        keywords="cleaning packages Nairobi, home cleaning packages, premium cleaning offers"
        canonical="https://www.conceptcleaningservices.co.ke/packages" />
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-8"><ArrowLeft className="w-4 h-4" /> Back to home</Link>
        <div className="max-w-3xl mb-12">
          <p className="text-gold text-xs font-semibold tracking-[0.24em] uppercase mb-4">Concept Cleaning Packages</p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-foreground leading-tight">A smarter way to care for your space.</h1>
          <p className="text-muted-foreground text-lg leading-relaxed mt-5">Explore our curated packages, see exactly what each includes, and choose the option that suits your home or workspace.</p>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-label="Loading packages">{[1,2,3].map((n) => <div key={n} className="h-80 rounded-3xl bg-muted animate-pulse" />)}</div>
        ) : offers.length === 0 ? (
          <div className="rounded-3xl border border-border bg-card p-10 text-center">
            <PackageIcon className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
            <h2 className="font-display text-2xl font-semibold text-foreground">Packages are being updated</h2>
            <p className="text-muted-foreground mt-2">Please check back shortly, or contact our team for a tailored package.</p>
            <Button asChild className="mt-6"><Link to="/contact">Request a quote</Link></Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {offers.map((bundle) => (
              <article key={bundle.id} className="rounded-3xl bg-card border border-border/60 p-7 flex flex-col hover-lift">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-gold/10 text-gold-dark flex items-center justify-center"><PackageIcon className="w-6 h-6" /></div>
                  {bundle.featured && <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold text-gold-dark bg-gold/10 rounded-full px-3 py-1"><Sparkles className="w-3 h-3" /> Featured</span>}
                </div>
                <h2 className="font-display text-2xl font-semibold text-foreground">{bundle.title}</h2>
                <p className="text-muted-foreground text-sm leading-relaxed mt-3">{bundle.description}</p>
                <p className="font-display text-3xl font-bold text-primary mt-6">{formatPrice(bundle)}</p>
                <p className="text-xs text-muted-foreground mt-1">Package price shown; final quotation is confirmed by our team.</p>
                <div className="border-t border-border mt-6 pt-5 flex-1">
                  <h3 className="text-xs font-semibold tracking-wider uppercase text-muted-foreground mb-4">What's included</h3>
                  {(bundle.items || []).length ? <ul className="space-y-3">
                    {bundle.items.map((item) => <li key={item.id} className="flex items-start gap-3 text-sm text-foreground">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item.item_label || item.service_name} × {item.quantity}{item.size_label ? ` · ${item.size_label}` : ""}{item.complimentary ? " · Complimentary" : ""}</span>
                    </li>)}
                  </ul> : <p className="text-sm text-muted-foreground">Package details will be confirmed with your quotation.</p>}
                </div>
                {bundle.terms && <p className="text-xs text-muted-foreground bg-surface rounded-xl p-4 mt-5">{bundle.terms}</p>}
                <Button asChild size="lg" className="w-full mt-6"><Link to={`/booking?bundle=${encodeURIComponent(bundle.id)}`}>Choose This Package <ArrowRight className="w-4 h-4 ml-2" /></Link></Button>
              </article>
            ))}
          </div>
        )}
        <div className="mt-16 rounded-3xl bg-navy-deep text-white p-8 sm:p-12 text-center">
          <p className="text-gold text-xs font-semibold tracking-[0.2em] uppercase mb-3">Need something different?</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">We can tailor a package around your space.</h2>
          <p className="text-white/70 mt-3 max-w-2xl mx-auto">Tell us what you need cleaned and our team will prepare a suitable quotation.</p>
          <Button asChild variant="gold" size="lg" className="mt-7"><Link to="/contact">Request a tailored quote</Link></Button>
        </div>
      </section>
    </div>
  );
};
export default Packages;
