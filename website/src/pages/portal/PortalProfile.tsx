import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { whatsappLink } from "@/lib/whatsapp";

const PortalProfile = () => {
  const { profile, user, refreshProfile } = useAuth();
  const [form, setForm] = useState({ full_name: "", phone: "", address: "", county: "", notes: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) setForm({
      full_name: profile.full_name ?? "",
      phone: profile.phone ?? "",
      address: profile.address ?? "",
      county: profile.county ?? "",
      notes: (profile as any).notes ?? "",
    });
  }, [profile]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    const combinedLocation = [form.address.trim(), form.county.trim()].filter(Boolean).join(", ");
    const { data, error } = await supabase.from("clients")
      .update({ full_name: form.full_name, phone: form.phone, location: combinedLocation, whatsapp_number: form.phone, notes: form.notes || null })
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.error("Your customer account is awaiting staff verification. Profile changes are unavailable until it is linked."); return; }
    await refreshProfile();
    toast.success("Profile updated");
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-primary">Account Settings</h1>
      {!profile?.id && (
        <div className="rounded-2xl border border-gold/40 bg-gold/5 p-4 space-y-2">
          <p className="font-semibold text-primary">Your customer account is awaiting verification</p>
          <p className="text-sm text-muted-foreground">Once our team verifies and links your existing CRM record, you can manage your profile details here. You can still submit service requests while you wait.</p>
          <a className="text-sm font-medium text-primary underline" href={whatsappLink("Hello, I need help verifying and linking my customer account.")} target="_blank" rel="noreferrer">Contact our team on WhatsApp</a>
        </div>
      )}
      <form onSubmit={save} className="bg-card border border-border rounded-2xl p-6 space-y-4">
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Email</label>
          <Input value={user?.email ?? ""} disabled className="mt-1" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Full name</label>
            <Input value={form.full_name} disabled={!profile?.id} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="mt-1" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Phone</label>
            <Input value={form.phone} disabled={!profile?.id} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" />
          </div>
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Address</label>
          <Input value={form.address} disabled={!profile?.id} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1" />
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">County</label>
          <Input value={form.county} disabled={!profile?.id} onChange={(e) => setForm({ ...form, county: e.target.value })} className="mt-1" />
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Notes</label>
          <Textarea value={form.notes} disabled={!profile?.id} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1" rows={3} />
        </div>
        <Button type="submit" disabled={saving || !profile?.id}>{saving ? "Saving…" : "Save changes"}</Button>
      </form>
    </div>
  );
};

export default PortalProfile;
