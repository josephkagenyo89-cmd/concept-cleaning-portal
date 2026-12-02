import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useAuth as useErpAuth } from "../../../src/contexts/AuthContext";
import { supabase } from "../../../src/integrations/supabase/client";

type CustomerProfile = {
  id: string; user_id: string; full_name: string; email: string | null; phone: string;
  address: string; county: string; avatar_url: string | null; membership_tier: string;
  loyalty_points: number; lifetime_spend: number; total_bookings: number; referral_code: string | null;
};
type WebsiteAuth = {
  user: User | null; session: Session | null; profile: CustomerProfile | null;
  isAdmin: boolean; loading: boolean; customerAccountRequest: { status: string; review_notes: string | null; reviewed_at: string | null } | null; signOut: () => Promise<void>; refreshProfile: () => Promise<void>;
};
const WebsiteAuthContext = createContext<WebsiteAuth | undefined>(undefined);

/** Public site and portal use the existing ERP session and database. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const erp = useErpAuth();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const loadCustomerProfile = async () => {
    if (!erp.user || !erp.isCustomer || !erp.customerClient) { setProfile(null); return; }
    setProfileLoading(true);
    const client = erp.customerClient;
    const { data: loyalty, error } = await supabase.from("customer_loyalty_accounts")
      .select("membership_tier,points_balance,lifetime_spend,referral_code")
      .eq("user_id", erp.user.id).maybeSingle();
    if (error) console.error("Unable to load customer loyalty profile:", error);
    setProfile({
      id: client.id, user_id: erp.user.id, full_name: client.full_name ?? "",
      email: erp.user.email ?? null, phone: client.phone ?? "",
      address: (client.location ?? "").split(",").slice(0, -1).join(",").trim() || client.location || "",
      county: (client.location ?? "").includes(",") ? (client.location ?? "").split(",").at(-1)?.trim() ?? "" : "", avatar_url: null, membership_tier: loyalty?.membership_tier ?? "Silver",
      loyalty_points: Number(loyalty?.points_balance ?? 0),
      lifetime_spend: Number(loyalty?.lifetime_spend ?? client.total_spend ?? 0),
      total_bookings: Number(client.booking_count ?? 0), referral_code: loyalty?.referral_code ?? null,
    });
    setProfileLoading(false);
  };
  useEffect(() => { void loadCustomerProfile(); }, [erp.user?.id, erp.customerClient?.id, erp.isCustomer]);
  const value = useMemo<WebsiteAuth>(() => ({
    user: erp.user, session: erp.session, profile, customerAccountRequest: erp.customerAccountRequest,
    isAdmin: erp.isAdmin || erp.isSuperAdmin, loading: erp.loading || profileLoading,
    signOut: erp.signOut,
    refreshProfile: async () => { await erp.refreshProfile(); await loadCustomerProfile(); },
  }), [erp.user, erp.session, erp.isAdmin, erp.isSuperAdmin, erp.loading, erp.signOut, erp.refreshProfile, erp.customerClient, erp.customerAccountRequest, profile, profileLoading]);
  return <WebsiteAuthContext.Provider value={value}>{children}</WebsiteAuthContext.Provider>;
}
export const useAuth = () => {
  const context = useContext(WebsiteAuthContext);
  if (!context) throw new Error("useAuth must be used within the ERP-backed website AuthProvider");
  return context;
};
