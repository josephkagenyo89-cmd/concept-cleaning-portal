import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Package as PackageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchERPBundleOffers, type ERPBundle } from "@/lib/erp-service-intake";

const formatPrice = (bundle: ERPBundle) => {
  const amount = Number(bundle.price_value || 0).toLocaleString();
  const currency = bundle.currency || "KES";
  return bundle.price_mode === "fixed" ? `${currency} ${amount}` : `From ${currency} ${amount}`;
};

const PackagesPreview = () => {
  const [offers, setOffers] = useState<ERPBundle[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchERPBundleOffers().then((rows) => {
      if (!cancelled) setOffers(rows.filter((offer) => offer.is_active !== false)
        .sort((a, b) => Number(a.display_order) - Number(b.display_order)).slice(0, 3));
    });
    return () => { cancelled = true; };
  }, []);
  if (!offers.length) return null;
  return (
    <section className="section-padding bg-surface">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-gold text-xs font-semibold tracking-[0.24em] uppercase mb-4">Curated Packages</p>
            <h2 className="font-display text-4xl sm:text-5xl font-bold text-foreground">More value, beautifully bundled.</h2>
            <p className="text-muted-foreground mt-4">Explore thoughtfully combined cleaning services with clear package details and one simple booking journey.</p>
          </div>
          <Link to="/packages" className="inline-flex items-center gap-2 text-primary font-semibold text-sm hover:text-gold transition-colors">
            View More Packages <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {offers.map((bundle) => (
            <article key={bundle.id} className="rounded-3xl bg-card border border-border/60 p-7 flex flex-col hover-lift">
              <div className="w-12 h-12 rounded-2xl bg-gold/10 text-gold-dark flex items-center justify-center mb-5"><PackageIcon className="w-6 h-6" /></div>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-xl font-semibold text-foreground">{bundle.title}</h3>
                {bundle.featured && <span className="text-[10px] uppercase tracking-wider text-gold-dark bg-gold/10 rounded-full px-3 py-1 whitespace-nowrap">Featured</span>}
              </div>
              <p className="text-muted-foreground text-sm leading-relaxed mt-3">{bundle.description}</p>
              <p className="font-display text-2xl font-bold text-primary mt-5">{formatPrice(bundle)}</p>
              <div className="space-y-2 mt-5 mb-7 flex-1">
                {(bundle.items || []).slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item.item_label || item.service_name} × {item.quantity}{item.complimentary ? " · Complimentary" : ""}</span>
                  </div>
                ))}
                {(bundle.items || []).length > 5 && <p className="text-xs text-muted-foreground">Plus more included services</p>}
              </div>
              <Button asChild className="w-full"><Link to={`/booking?bundle=${encodeURIComponent(bundle.id)}`}>Choose Package <ArrowRight className="w-4 h-4 ml-2" /></Link></Button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
export default PackagesPreview;
