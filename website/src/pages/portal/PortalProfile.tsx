import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const db = supabase as any;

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
      notes: profile.notes ?? "",
    });
  }, [profile]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (!form.full_name.trim() || !form.phone.trim()) {
      toast.error("Your name and phone number are required.");
      return;
    }

    setSaving(true);
    try {
      const profilePayload = {
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        email: user.email ?? null,
        address: form.address.trim() || null,
        county: form.county.trim() || null,
        notes: form.notes.trim() || null,
      };

      const { data: savedProfile, error: profileError } = await db
        .from("profiles")
        .update(profilePayload)
        .eq("user_id", user.id)
        .select("user_id")
        .maybeSingle();

      if (profileError) throw profileError;
      if (!savedProfile) {
        throw new Error("Your customer profile is not ready yet. Please refresh and try again.");
      }

      const crmFields = {
        full_name: profilePayload.full_name,
        phone: profilePayload.phone,
        whatsapp_number: profilePayload.phone,
        location: profilePayload.address,
        email: profilePayload.email,
        notes: profilePayload.notes,
      };

      const clientQuery = profile?.id
        ? db.from("clients").update(crmFields).eq("id", profile.id)
        : db.from("clients").insert({
            ...crmFields,
            status: "new",
            created_by: user.id,
            created_by_role: "customer",
            user_id: user.id,
          });
      const { error: clientError } = await clientQuery;
      if (clientError) throw clientError;

      await refreshProfile();
      toast.success("Profile updated and linked to your Concept Cleaning account.");
    } catch (error: any) {
      toast.error(error.message || "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-primary">Account Settings</h1>
      <form onSubmit={save} className="bg-card border border-border rounded-2xl p-6 space-y-4">
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Email</label>
          <Input value={user?.email ?? ""} disabled className="mt-1" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Full name</label>
            <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="mt-1" required />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Phone</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" required />
          </div>
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Address</label>
          <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1" />
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">County</label>
          <Input value={form.county} onChange={(e) => setForm({ ...form, county: e.target.value })} className="mt-1" />
        </div>
        <div>
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Notes</label>
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1" rows={3} />
        </div>
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
      </form>
    </div>
  );
};

export default PortalProfile;
