import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Building2, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, Layers3, ShieldCheck, Sparkles, Users2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import PageHead from "@/components/PageHead";

type Engagement = "one_time" | "recurring_contract" | "concierge_management";
type FormState = {
  engagement: Engagement;
  contactName: string;
  companyName: string;
  phone: string;
  email: string;
  location: string;
  propertyType: string;
  buildingSize: string;
  floors: string;
  services: string[];
  preferredDate: string;
  schedule: string;
  frequency: string;
  contractDuration: string;
  currentTeam: string;
  staffProvision: string;
  supervisor: string;
  locationsCount: string;
  challenges: string;
  additionalNotes: string;
  companyWebsite: string;
};

const initialForm: FormState = {
  engagement: "one_time",
  contactName: "", companyName: "", phone: "", email: "", location: "",
  propertyType: "", buildingSize: "", floors: "", services: [],
  preferredDate: "", schedule: "", frequency: "Weekly", contractDuration: "Undecided",
  currentTeam: "Not currently", staffProvision: "Please advise", supervisor: "To be discussed",
  locationsCount: "1", challenges: "", additionalNotes: "", companyWebsite: "",
};

const engagements = [
  { id: "one_time" as const, title: "One-Time Cleaning", subtitle: "A single, professionally managed cleaning assignment.", icon: Sparkles, points: ["Office and building deep cleaning", "Post-construction and special projects", "Carpet, upholstery and specialist cleaning"] },
  { id: "recurring_contract" as const, title: "Recurring Cleaning Contract", subtitle: "A reliable cleaning schedule agreed around your operation.", icon: CalendarDays, points: ["Daily, weekly or monthly schedules", "Defined scope and service frequency", "Regular quality reviews"] },
  { id: "concierge_management" as const, title: "Commercial Concierge Management", subtitle: "Coordinated oversight of your day-to-day cleaning operations.", icon: ClipboardCheck, points: ["Cleaning teams and operational coordination", "Schedules, supervision and inspections", "Service updates and performance reporting"] },
];

const serviceOptions = ["Office and workspace cleaning", "Common areas and building cleaning", "Washroom and hygiene services", "Carpet and upholstery cleaning", "Floor care and hard-surface cleaning", "Post-construction cleaning", "Window and glass cleaning", "Fumigation and pest management", "Other specialist cleaning"];

const Commercial = () => {
  const [form, setForm] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const update = <K extends keyof FormState,>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleService = (service: string) => {
    update("services", form.services.includes(service)
      ? form.services.filter((item) => item !== service)
      : [...form.services, service]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.contactName.trim() || !form.companyName.trim() || !form.phone.trim() || !form.location.trim()) {
      toast.error("Please complete the required contact and business details.");
      return;
    }
    if (form.services.length === 0) {
      toast.error("Please select at least one service requirement.");
      return;
    }
    setSubmitting(true);
    const payload = {
      engagement_type: form.engagement,
      contact_name: form.contactName.trim(),
      company_name: form.companyName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      location: form.location.trim(),
      property_type: form.propertyType,
      building_size: form.buildingSize.trim(),
      floors: form.floors.trim(),
      services: form.services,
      preferred_date: form.preferredDate,
      schedule: form.schedule.trim(),
      frequency: form.frequency,
      contract_duration: form.contractDuration,
      current_team: form.currentTeam,
      staff_provision: form.staffProvision,
      supervisor: form.supervisor,
      locations_count: form.locationsCount,
      challenges: form.challenges.trim(),
      additional_notes: form.additionalNotes.trim(),
      company_website: form.companyWebsite,
    };
    const { error } = await supabase.functions.invoke("commercial-enquiry-submit", { body: payload });
    setSubmitting(false);
    if (error) {
      toast.error("We couldn't submit your enquiry. Please try again or contact us on WhatsApp.", { description: error.message });
      return;
    }
    setSubmitted(true);
    setForm(initialForm);
  };

  return (
    <div>
      <PageHead
        title="Commercial Cleaning & Concierge Management | Concept Cleaning"
        description="Commercial cleaning, recurring cleaning contracts and concierge management for offices, commercial buildings and property teams across Nairobi and surrounding areas."
        keywords="commercial cleaning Nairobi, office cleaning contracts, building cleaning, commercial concierge management"
        canonical="https://www.conceptcleaningservices.co.ke/commercial"
      />

      <section className="relative overflow-hidden bg-navy-deep text-white pt-32 pb-20 sm:pt-40 sm:pb-28">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,hsl(var(--gold)/0.2),transparent_55%)]" />
        <div className="absolute -right-24 -bottom-40 h-96 w-96 rounded-full border border-gold/15" />
        <div className="absolute -right-10 -bottom-24 h-64 w-64 rounded-full border border-gold/15" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65 }} className="max-w-3xl">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-gold">Commercial Solutions</p>
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-6xl">A higher standard for the spaces <span className="italic text-gold">where business happens.</span></h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/70">Thoughtful cleaning services and coordinated facility support for offices, commercial buildings, property managers and growing businesses.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="xl" variant="gold"><a href="#commercial-enquiry">Request a Commercial Consultation <ArrowRight className="h-4 w-4" /></a></Button>
              <Button asChild size="xl" variant="outline" className="border-white/25 text-white hover:bg-white hover:text-primary"><Link to="/contact">Speak to our team</Link></Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/65">
              <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-gold" /> Professional service coordination</span>
              <span className="flex items-center gap-2"><Building2 className="h-4 w-4 text-gold" /> Business-focused solutions</span>
              <span className="flex items-center gap-2"><Users2 className="h-4 w-4 text-gold" /> Flexible engagement options</span>
            </div>
          </motion.div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 gold-divider" />
      </section>

      <section className="section-padding bg-background">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-gold">Choose Your Engagement</p>
            <h2 className="font-display text-3xl font-bold text-foreground sm:text-5xl">The right level of support for your operation.</h2>
            <p className="mt-5 text-muted-foreground">Choose a single cleaning assignment, a recurring service contract, or coordinated management of your cleaning operation.</p>
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            {engagements.map((item, index) => (
              <motion.article key={item.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.08 }} className="flex flex-col rounded-3xl border border-border/70 bg-card p-7 shadow-card hover-lift">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/25 bg-gold/10 text-primary"><item.icon className="h-6 w-6" /></div>
                <h3 className="font-display text-2xl font-semibold text-foreground">{item.title}</h3>
                <p className="mt-3 min-h-12 text-sm leading-relaxed text-muted-foreground">{item.subtitle}</p>
                <ul className="my-7 flex-1 space-y-3">
                  {item.points.map((point) => <li key={point} className="flex items-start gap-3 text-sm text-foreground/80"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" />{point}</li>)}
                </ul>
                <Button variant={form.engagement === item.id ? "default" : "outline"} className="w-full" onClick={() => { update("engagement", item.id); document.getElementById("commercial-enquiry")?.scrollIntoView({ behavior: "smooth" }); }}>
                  {form.engagement === item.id ? "Selected" : "Choose this option"} <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </motion.article>
            ))}
          </div>
          <p className="mt-7 text-center text-sm text-muted-foreground">Recurring cleaning contracts provide scheduled cleaning. Concierge management is a separate service for clients seeking broader coordination and oversight.</p>
        </div>
      </section>

      <section className="section-padding bg-surface">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-gold">A considered approach</p>
            <h2 className="font-display text-3xl font-bold text-foreground sm:text-4xl">Professional standards. Clear communication. Consistent care.</h2>
            <p className="mt-5 leading-relaxed text-muted-foreground">Every property and operation is different. Tell us about your space, service expectations and preferred arrangement. Our team will review your requirements and follow up to discuss an appropriate scope and quotation.</p>
            <div className="mt-8 space-y-5">
              <div className="flex gap-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-gold"><Layers3 className="h-5 w-5" /></div><div><h3 className="font-semibold text-foreground">Scope built around your property</h3><p className="mt-1 text-sm text-muted-foreground">Service requirements shaped by your building, usage and priorities.</p></div></div>
              <div className="flex gap-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-gold"><Clock3 className="h-5 w-5" /></div><div><h3 className="font-semibold text-foreground">Flexible scheduling discussions</h3><p className="mt-1 text-sm text-muted-foreground">Discuss preferred service windows and operating requirements.</p></div></div>
              <div className="flex gap-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-gold"><ClipboardCheck className="h-5 w-5" /></div><div><h3 className="font-semibold text-foreground">A clear next step</h3><p className="mt-1 text-sm text-muted-foreground">We assess the enquiry before preparing a suitable proposal.</p></div></div>
            </div>
          </div>

          <div id="commercial-enquiry" className="scroll-mt-28 rounded-3xl border border-border/70 bg-card p-5 shadow-soft sm:p-8">
            {submitted ? (
              <div className="py-12 text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-gold/15 text-primary"><CheckCircle2 className="h-8 w-8" /></div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">Enquiry received</p>
                <h2 className="font-display text-3xl font-bold text-foreground">Thank you for considering Concept.</h2>
                <p className="mx-auto mt-4 max-w-md text-muted-foreground">Your commercial enquiry has been sent to our team for review. We’ll contact you using the details provided.</p>
                <Button className="mt-8" onClick={() => setSubmitted(false)}>Submit another enquiry</Button>
              </div>
            ) : (
              <>
                <div className="mb-8">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">Commercial Enquiry</p>
                  <h2 className="font-display text-3xl font-bold text-foreground">Tell us what your business needs.</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Share a few details and our team will be in touch. No online payment or commitment is required.</p>
                </div>
                <form onSubmit={handleSubmit} className="space-y-7">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><label className="text-sm font-medium">Your name <span className="text-gold-dark">*</span></label><Input value={form.contactName} onChange={(e) => update("contactName", e.target.value)} autoComplete="name" required /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Business / organisation <span className="text-gold-dark">*</span></label><Input value={form.companyName} onChange={(e) => update("companyName", e.target.value)} autoComplete="organization" required /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Phone / WhatsApp <span className="text-gold-dark">*</span></label><Input value={form.phone} onChange={(e) => update("phone", e.target.value)} type="tel" autoComplete="tel" required /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Work email</label><Input value={form.email} onChange={(e) => update("email", e.target.value)} type="email" autoComplete="email" /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Property location / area <span className="text-gold-dark">*</span></label><Input value={form.location} onChange={(e) => update("location", e.target.value)} placeholder="e.g. Westlands, Nairobi" required /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Property type</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.propertyType} onChange={(e) => update("propertyType", e.target.value)}><option value="">Select property type</option>{["Office", "Commercial building", "Retail / showroom", "Hospitality / Airbnb", "Institution", "Residential estate", "Other"].map((v) => <option key={v}>{v}</option>)}</select></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Approximate size</label><Input value={form.buildingSize} onChange={(e) => update("buildingSize", e.target.value)} placeholder="e.g. 1,200 sqm or 8,000 sq ft" /></div>
                    <div className="space-y-2"><label className="text-sm font-medium">Number of floors</label><Input value={form.floors} onChange={(e) => update("floors", e.target.value)} placeholder="e.g. 4" /></div>
                  </div>

                  <div className="border-t border-border pt-6">
                    <h3 className="mb-3 font-display text-xl font-semibold">Services required</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {serviceOptions.map((service) => <label key={service} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-3 text-sm hover:border-gold/60"><input type="checkbox" className="mt-0.5 accent-[hsl(var(--gold-dark))]" checked={form.services.includes(service)} onChange={() => toggleService(service)} /><span>{service}</span></label>)}
                    </div>
                  </div>

                  <div className="border-t border-border pt-6">
                    <h3 className="mb-3 font-display text-xl font-semibold">Engagement details</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {form.engagement === "one_time" && <>
                        <div className="space-y-2"><label className="text-sm font-medium">Preferred service date</label><Input type="date" value={form.preferredDate} onChange={(e) => update("preferredDate", e.target.value)} /></div>
                        <div className="space-y-2"><label className="text-sm font-medium">Preferred time / access window</label><Input value={form.schedule} onChange={(e) => update("schedule", e.target.value)} placeholder="e.g. After business hours" /></div>
                      </>}
                      {form.engagement === "recurring_contract" && <>
                        <div className="space-y-2"><label className="text-sm font-medium">Service frequency</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.frequency} onChange={(e) => update("frequency", e.target.value)}>{["Daily", "Weekly", "Twice weekly", "Three times weekly", "Monthly", "Custom / to discuss"].map((v) => <option key={v}>{v}</option>)}</select></div>
                        <div className="space-y-2"><label className="text-sm font-medium">Expected contract duration</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.contractDuration} onChange={(e) => update("contractDuration", e.target.value)}>{["3 months", "6 months", "12 months", "Custom", "Undecided"].map((v) => <option key={v}>{v}</option>)}</select></div>
                        <div className="space-y-2 sm:col-span-2"><label className="text-sm font-medium">Preferred service hours / schedule</label><Input value={form.schedule} onChange={(e) => update("schedule", e.target.value)} placeholder="e.g. Weekdays before 8am or after 5pm" /></div>
                      </>}
                      {form.engagement === "concierge_management" && <>
                        <div className="space-y-2"><label className="text-sm font-medium">Do you currently have a cleaning team?</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.currentTeam} onChange={(e) => update("currentTeam", e.target.value)}>{["Yes, an in-house team", "Yes, outsourced team", "Not currently", "Not sure"].map((v) => <option key={v}>{v}</option>)}</select></div>
                        <div className="space-y-2"><label className="text-sm font-medium">Staffing preference</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.staffProvision} onChange={(e) => update("staffProvision", e.target.value)}>{["Please advise", "Use our existing team", "Concept to provide staff", "A combination"].map((v) => <option key={v}>{v}</option>)}</select></div>
                        <div className="space-y-2"><label className="text-sm font-medium">Supervisor / inspection support</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.supervisor} onChange={(e) => update("supervisor", e.target.value)}>{["To be discussed", "Yes, required", "No, not required", "Already have a supervisor"].map((v) => <option key={v}>{v}</option>)}</select></div>
                        <div className="space-y-2"><label className="text-sm font-medium">Number of locations</label><Input type="number" min="1" max="500" value={form.locationsCount} onChange={(e) => update("locationsCount", e.target.value)} /></div>
                        <div className="space-y-2 sm:col-span-2"><label className="text-sm font-medium">Current operational challenges</label><Textarea value={form.challenges} onChange={(e) => update("challenges", e.target.value)} rows={3} placeholder="Tell us about the coordination, staffing or quality issues you would like addressed." /></div>
                      </>}
                    </div>
                  </div>

                  <div className="space-y-2"><label className="text-sm font-medium">Anything else we should know?</label><Textarea value={form.additionalNotes} onChange={(e) => update("additionalNotes", e.target.value)} rows={3} placeholder="Access arrangements, special requirements or other context..." /></div>
                  <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true"><label>Leave this field empty<Input tabIndex={-1} autoComplete="off" value={form.companyWebsite} onChange={(e) => update("companyWebsite", e.target.value)} /></label></div>
                  <Button type="submit" size="lg" variant="gold" className="w-full" disabled={submitting}>{submitting ? "Sending enquiry…" : "Submit Commercial Enquiry"} <ArrowRight className="ml-2 h-4 w-4" /></Button>
                  <p className="text-center text-xs text-muted-foreground">Your details will be used by Concept Cleaning to respond to this enquiry.</p>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Commercial;
