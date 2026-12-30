import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Tier } from '@/lib/commission';

type AppRole = 'agent' | 'admin' | 'super_admin';
type AgentStatus = 'pending' | 'approved' | 'suspended';

interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  town_estate: string;
  mpesa_number: string;
  referral_code: string | null;
  status: AgentStatus;
}

export interface CustomerAccountRequest {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  review_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface CustomerClient {
  id: string;
  full_name: string;
  phone: string;
  whatsapp_number: string | null;
  location: string | null;
  status: string;
  total_spend: number;
  booking_count: number;
  client_code: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  customerClient: CustomerClient | null;
  customerAccountRequest: CustomerAccountRequest | null;
  isCustomer: boolean;
  roles: AppRole[];
  loading: boolean;
  isAgent: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [customerClient, setCustomerClient] = useState<CustomerClient | null>(null);
  const [customerAccountRequest, setCustomerAccountRequest] = useState<CustomerAccountRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const lastFetchedUserId = useRef<string | null>(null);
  const loadUserDataPromise = useRef<Promise<void> | null>(null);

  const fetchProfile = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching profile:', error);
      setProfile(null);
      return;
    }

    setProfile(data as Profile | null);
  };

  const fetchRoles = async (userId: string) => {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId);
    if (error) {
      console.error('Error fetching roles:', error);
    }
    setRoles((data || []).map((r: any) => r.role as AppRole));
  };

  const fetchCustomerClient = async (userId: string) => {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('Error fetching customer client:', error);
    }
    setCustomerClient((data as CustomerClient | null) ?? null);
  };

  const fetchCustomerAccountRequest = async (userId: string) => {
    const { data, error } = await supabase
      .from('customer_account_link_requests')
      .select('id,status,review_notes,reviewed_at,created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error('Error fetching customer account verification:', error);
      setCustomerAccountRequest(null);
      return;
    }
    setCustomerAccountRequest((data as CustomerAccountRequest | null) ?? null);
  };

  const refreshProfile = async () => {
    if (user) {
      await Promise.all([fetchProfile(user.id), fetchRoles(user.id), fetchCustomerClient(user.id), fetchCustomerAccountRequest(user.id)]);
    }
  };

  // Loads profile/roles/client data for a user exactly once per session,
  // regardless of how many auth events fire for that same user.
  const loadUserData = (userId: string): Promise<void> => {
    // If we're already fetching (or have finished fetching) this same user's
    // data, return the SAME promise instead of assuming it's already done —
    // this avoids a race where a second auth event marks loading as finished
    // before the real network fetch has actually completed.
    if (lastFetchedUserId.current === userId && loadUserDataPromise.current) {
      return loadUserDataPromise.current;
    }
    lastFetchedUserId.current = userId;
    loadUserDataPromise.current = Promise.all([
      fetchProfile(userId),
      fetchRoles(userId),
      fetchCustomerClient(userId),
      fetchCustomerAccountRequest(userId),
    ]).then(() => {});
    return loadUserDataPromise.current;
  };

  useEffect(() => {
    let isMounted = true;
    let authEventVersion = 0;
    let scheduledLoad: ReturnType<typeof setTimeout> | null = null;

    // Keep the Supabase auth callback synchronous. Starting profile/role
    // requests inside this callback can contend with the auth client's lock.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!isMounted) return;

        const eventVersion = ++authEventVersion;
        if (scheduledLoad) clearTimeout(scheduledLoad);

        setSession(nextSession);
        setUser(nextSession?.user ?? null);

        if (!nextSession?.user) {
          lastFetchedUserId.current = null;
          loadUserDataPromise.current = null;
          setProfile(null);
          setRoles([]);
          setCustomerClient(null);
          setCustomerAccountRequest(null);
          setLoading(false);
          return;
        }

        const userId = nextSession.user.id;
        if (lastFetchedUserId.current !== userId) setLoading(true);

        // Run data requests after Supabase has finished its auth event work.
        scheduledLoad = setTimeout(() => {
          void loadUserData(userId).then(() => {
            if (isMounted && eventVersion === authEventVersion) {
              setLoading(false);
            }
          }).catch((error) => {
            console.error('Unable to finish loading authenticated user data:', error);
            if (isMounted && eventVersion === authEventVersion) setLoading(false);
          });
        }, 0);
      }
    );

    return () => {
      isMounted = false;
      authEventVersion += 1;
      if (scheduledLoad) clearTimeout(scheduledLoad);
      subscription.unsubscribe();
    };
  }, []);

  const isAgent = roles.includes('agent');
  const isAdmin = roles.includes('admin') || roles.includes('super_admin');
  const isSuperAdmin = roles.includes('super_admin');
  // Marketplace customers have no staff roles at all.
  const isCustomer = !!user && roles.length === 0;

  // Existing CRM records are linked only after staff verification.
  // Never attach a record by phone-number matching alone.
  useEffect(() => {
    if (loading || !user || roles.length > 0 || customerClient) return;
    let cancelled = false;
    (async () => {
      const meta = (user.user_metadata || {}) as Record<string, string>;
      const phone = (meta.phone || meta.whatsapp_number || '').trim();
      if (!phone) return;
      const { data: existing, error: lookupError } = await supabase
        .from('customer_account_link_requests').select('id,status')
        .eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (lookupError) {
        console.error('Unable to check account-link request:', lookupError);
        return;
      }
      if (existing || cancelled) return;
      const { error } = await supabase.from('customer_account_link_requests').insert({
        user_id: user.id, full_name: meta.full_name || user.email || 'Customer',
        phone, email: user.email ?? null,
      });
      if (error && error.code !== '23505') console.error('Unable to submit account-link request:', error);
      if (!error && !cancelled) await fetchCustomerAccountRequest(user.id);
    })();
    return () => { cancelled = true; };
  }, [loading, user, roles.length, customerClient]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setCustomerClient(null);
    setCustomerAccountRequest(null);
    lastFetchedUserId.current = null;
    loadUserDataPromise.current = null;
  };

  return (
    <AuthContext.Provider value={{
      user, session, profile, roles, loading,
      customerClient, customerAccountRequest, isCustomer,
      isAgent, isAdmin, isSuperAdmin,
      signOut, refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
