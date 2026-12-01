import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type CustomerProfile = {
  /** CRM client ID; null until the separate CRM integration links a client. */
  id: string | null;
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string;
  address: string;
  county: string;
  avatar_url: string | null;
  membership_tier: string;
  loyalty_points: number;
  lifetime_spend: number;
  total_bookings: number;
  referral_code: string | null;
  notes: string;
};

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  profile: CustomerProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const db = supabase as any;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (authUser: User) => {
    const uid = authUser.id;
    const metadata = (authUser.user_metadata ?? {}) as Record<string, string>;

    let { data: websiteProfile, error: profileError } = await db
      .from("website_customer_profiles")
      .select("user_id,full_name,email,phone,whatsapp_number,address,county,avatar_url,notes")
      .eq("user_id", uid)
      .maybeSingle();

    if (profileError) throw profileError;

    // Existing Auth accounts pre-date the signup trigger. Create their dedicated
    // website profile on first login without touching ERP profiles or user_roles.
    if (!websiteProfile) {
      const { data, error } = await db
        .from("website_customer_profiles")
        .upsert({
          user_id: uid,
          full_name: metadata.full_name || metadata.name || "",
          email: authUser.email ?? null,
          phone: metadata.phone || "",
          whatsapp_number: metadata.whatsapp_number || metadata.phone || "",
          address: metadata.address || metadata.location || "",
          county: metadata.county || "",
          avatar_url: metadata.avatar_url || metadata.picture || null,
        }, { onConflict: "user_id" })
        .select("user_id,full_name,email,phone,whatsapp_number,address,county,avatar_url,notes")
        .single();

      if (error) throw error;
      websiteProfile = data;
    }

    // CRM and loyalty are optional downstream integrations. They never determine
    // whether a customer can authenticate or load their website profile.
    let crmClient: any = null;
    const clientLookup = await db
      .from("clients")
      .select("id,full_name,email,phone,location,notes,total_spend,booking_count,user_id")
      .eq("user_id", uid)
      .maybeSingle();

    if (clientLookup.error) {
      console.info("CRM client details are not available yet", clientLookup.error.message);
    } else {
      crmClient = clientLookup.data;
    }

    const phone = String(websiteProfile.phone || websiteProfile.whatsapp_number || "").trim();
    if (!crmClient && phone && !clientLookup.error) {
      const existingLookup = await db
        .from("clients")
        .select("id,full_name,email,phone,location,notes,total_spend,booking_count,user_id")
        .eq("phone", phone)
        .maybeSingle();

      if (existingLookup.error) {
        console.info("Existing CRM contact could not be checked", existingLookup.error.message);
      } else if (existingLookup.data?.user_id === uid) {
        crmClient = existingLookup.data;
      } else if (existingLookup.data && !existingLookup.data.user_id) {
        const { data: linked, error } = await db
          .from("clients")
          .update({ user_id: uid, email: authUser.email ?? existingLookup.data.email })
          .eq("id", existingLookup.data.id)
          .is("user_id", null)
          .select("id,full_name,email,phone,location,notes,total_spend,booking_count,user_id")
          .maybeSingle();

        if (error) console.info("CRM contact requires staff-assisted linking", error.message);
        else crmClient = linked;
      } else if (!existingLookup.data) {
        const { data: created, error } = await db
          .from("clients")
          .insert({
            full_name: websiteProfile.full_name || authUser.email || "Customer",
            phone,
            whatsapp_number: websiteProfile.whatsapp_number || phone,
            location: websiteProfile.address || "",
            email: websiteProfile.email || authUser.email || null,
            notes: websiteProfile.notes || null,
            status: "new",
            created_by: uid,
            created_by_role: "customer",
            user_id: uid,
          })
          .select("id,full_name,email,phone,location,notes,total_spend,booking_count,user_id")
          .maybeSingle();

        if (error) console.info("CRM contact will need staff-assisted linking", error.message);
        else crmClient = created;
      }
    }

    const { data: loyalty, error: loyaltyError } = await db
      .from("customer_loyalty_accounts")
      .select("membership_tier,points_balance,lifetime_spend,referral_code")
      .eq("user_id", uid)
      .maybeSingle();

    if (loyaltyError) console.info("Customer loyalty details are not available", loyaltyError.message);

    setProfile({
      id: crmClient?.id ?? null,
      user_id: uid,
      full_name: websiteProfile.full_name || crmClient?.full_name || metadata.full_name || metadata.name || "",
      email: websiteProfile.email || crmClient?.email || authUser.email || null,
      phone: websiteProfile.phone || crmClient?.phone || metadata.phone || "",
      address: websiteProfile.address || crmClient?.location || metadata.address || metadata.location || "",
      county: websiteProfile.county || metadata.county || "",
      avatar_url: websiteProfile.avatar_url || metadata.avatar_url || metadata.picture || null,
      membership_tier: loyalty?.membership_tier || "Silver",
      loyalty_points: Number(loyalty?.points_balance ?? 0),
      lifetime_spend: Number(loyalty?.lifetime_spend ?? crmClient?.total_spend ?? 0),
      total_bookings: Number(crmClient?.booking_count ?? 0),
      referral_code: loyalty?.referral_code ?? null,
      notes: websiteProfile.notes || crmClient?.notes || "",
    });
  };

  useEffect(() => {
    let mounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;

      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setProfile(null);

      if (!nextSession?.user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      // Supabase recommends deferring database work until the auth callback exits.
      window.setTimeout(() => {
        if (!mounted) return;
        void loadProfile(nextSession.user)
          .catch((error) => {
            console.error("Unable to load website customer profile", error);
            const metadata = (nextSession.user.user_metadata ?? {}) as Record<string, string>;
            if (mounted) {
              setProfile({
                id: null,
                user_id: nextSession.user.id,
                full_name: metadata.full_name || metadata.name || "",
                email: nextSession.user.email ?? null,
                phone: metadata.phone || "",
                address: metadata.address || metadata.location || "",
                county: metadata.county || "",
                avatar_url: metadata.avatar_url || metadata.picture || null,
                membership_tier: "Silver",
                loyalty_points: 0,
                lifetime_spend: 0,
                total_bookings: 0,
                referral_code: null,
                notes: "",
              });
            }
          })
          .finally(() => {
            if (mounted) setLoading(false);
          });
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    if (user) await loadProfile(user);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
