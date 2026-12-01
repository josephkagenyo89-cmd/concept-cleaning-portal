import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type CustomerProfile = {
  /** CRM client ID. Null until the customer has a linked CRM record. */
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

type AuthCtx = {
  user: User | null;
  session: Session | null;
  profile: CustomerProfile | null;
  isAdmin: boolean;
  isAgent: boolean;
  isStaff: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | undefined>(undefined);
const db = supabase as any;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAgent, setIsAgent] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadExtras = async (uid: string, authUser?: User) => {
    const [rolesResult, profileResult, clientResult] = await Promise.all([
      db.from("user_roles").select("role").eq("user_id", uid),
      db.from("profiles")
        .select("full_name,email,phone,address,county,avatar_url,membership_tier,loyalty_points,lifetime_spend,total_bookings,notes")
        .eq("user_id", uid)
        .maybeSingle(),
      db.from("clients").select("*").eq("user_id", uid).maybeSingle(),
    ]);

    const roles = rolesResult.data ?? [];
    const roleNames = roles.map((row: any) => String(row.role));
    const admin = roleNames.includes("admin") || roleNames.includes("super_admin");
    const agent = roleNames.includes("agent");
    setIsAdmin(admin);
    setIsAgent(agent);
    setIsStaff(roleNames.length > 0);

    const customerProfile = profileResult.data;
    let crmClient = clientResult.data;

    if (clientResult.error) console.error("Unable to load customer CRM record", clientResult.error);
    if (profileResult.error) console.error("Unable to load customer profile", profileResult.error);

    // Link or create the CRM client record using the same customer-account
    // linkage contract as the ERP. Never overwrite a client linked to another user.
    if (!crmClient && authUser && roleNames.length === 0) {
      const metadata = (authUser.user_metadata ?? {}) as Record<string, string>;
      const phone = String(customerProfile?.phone || metadata.phone || "").trim();

      if (phone) {
        const { data: existingByPhone, error: phoneLookupError } = await db
          .from("clients")
          .select("*")
          .eq("phone", phone)
          .maybeSingle();

        if (phoneLookupError) {
          console.warn("Unable to check for an existing CRM client", phoneLookupError);
        } else if (existingByPhone?.user_id === uid) {
          crmClient = existingByPhone;
        } else if (existingByPhone && !existingByPhone.user_id) {
          const { data: linked, error: linkError } = await db
            .from("clients")
            .update({ user_id: uid, email: authUser.email ?? existingByPhone.email })
            .eq("id", existingByPhone.id)
            .is("user_id", null)
            .select("*")
            .maybeSingle();

          if (linkError) console.warn("CRM client needs staff-assisted account linking", linkError);
          else crmClient = linked ?? existingByPhone;
        } else if (!existingByPhone) {
          const { data: created, error: createError } = await db
            .from("clients")
            .insert({
              full_name: customerProfile?.full_name || metadata.full_name || authUser.email || "Customer",
              phone,
              whatsapp_number: metadata.whatsapp_number || phone,
              location: customerProfile?.address || metadata.location || "",
              email: customerProfile?.email || authUser.email || null,
              notes: customerProfile?.notes || null,
              status: "new",
              created_by: uid,
              created_by_role: "customer",
              user_id: uid,
            })
            .select("*")
            .maybeSingle();

          if (createError) console.warn("Customer CRM record requires staff-assisted linking", createError);
          else crmClient = created;
        }
      }
    }

    const referralCode = (authUser?.user_metadata as Record<string, string> | undefined)?.referral_code;
    if (referralCode && roleNames.length === 0) {
      const { error: referralError } = await db.rpc("register_customer_referral", {
        p_referral_code: referralCode,
      });
      if (referralError) console.info("Referral code was not applied", referralError.message);
    }

    const { data: loyalty, error: loyaltyError } = await db
      .from("customer_loyalty_accounts")
      .select("membership_tier,points_balance,lifetime_spend,referral_code")
      .eq("user_id", uid)
      .maybeSingle();

    if (loyaltyError) console.info("Customer loyalty details are not available", loyaltyError.message);

    const metadata = (authUser?.user_metadata ?? {}) as Record<string, string>;
    setProfile({
      id: crmClient?.id ?? null,
      user_id: uid,
      full_name: customerProfile?.full_name || crmClient?.full_name || metadata.full_name || metadata.name || "",
      email: customerProfile?.email || crmClient?.email || authUser?.email || null,
      phone: customerProfile?.phone || crmClient?.phone || metadata.phone || "",
      address: customerProfile?.address || crmClient?.location || metadata.location || "",
      county: customerProfile?.county || "",
      avatar_url: customerProfile?.avatar_url || null,
      membership_tier: loyalty?.membership_tier || customerProfile?.membership_tier || "Silver",
      loyalty_points: Number(loyalty?.points_balance ?? customerProfile?.loyalty_points ?? 0),
      lifetime_spend: Number(loyalty?.lifetime_spend ?? customerProfile?.lifetime_spend ?? crmClient?.total_spend ?? 0),
      total_bookings: Number(customerProfile?.total_bookings ?? crmClient?.booking_count ?? 0),
      referral_code: loyalty?.referral_code ?? null,
      notes: customerProfile?.notes || crmClient?.notes || "",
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
        setIsAdmin(false);
        setIsAgent(false);
        setIsStaff(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      // Defer Supabase reads until the auth callback has released its internal lock.
      window.setTimeout(() => {
        if (!mounted) return;
        void loadExtras(nextSession.user.id, nextSession.user)
          .catch((error) => {
            console.error("Unable to load customer account", error);
            const metadata = (nextSession.user.user_metadata ?? {}) as Record<string, string>;
            setProfile({
              id: null,
              user_id: nextSession.user.id,
              full_name: metadata.full_name || metadata.name || "",
              email: nextSession.user.email ?? null,
              phone: metadata.phone || "",
              address: metadata.location || "",
              county: "",
              avatar_url: null,
              membership_tier: "Silver",
              loyalty_points: 0,
              lifetime_spend: 0,
              total_bookings: 0,
              referral_code: null,
              notes: "",
            });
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
    if (user) await loadExtras(user.id, user);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsAdmin(false);
    setIsAgent(false);
    setIsStaff(false);
  };

  return (
    <Ctx.Provider value={{
      user, session, profile, isAdmin, isAgent, isStaff, loading, signOut, refreshProfile,
    }}>
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(Ctx);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
