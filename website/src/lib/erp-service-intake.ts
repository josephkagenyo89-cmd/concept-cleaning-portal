import { supabase } from "@/integrations/supabase/client";


const ERP_SUBMISSION_STORAGE_KEY = "concept-cleaning:website-request-id";

type StoredSubmission = { id: string; fingerprint: string };

/**
 * Reuse an idempotency token only when the submitted request is unchanged.
 * If the customer edits the request after a failed attempt, issue a new token
 * so the ERP cannot mistake the changed request for the earlier submission.
 */
export function getERPSubmissionId(payload: Record<string, unknown>): string {
  const fingerprint = JSON.stringify(payload);
  try {
    const raw = sessionStorage.getItem(ERP_SUBMISSION_STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as Partial<StoredSubmission>;
      if (typeof stored.id === "string" && stored.fingerprint === fingerprint) {
        return stored.id;
      }
    }

    const id = crypto.randomUUID();
    sessionStorage.setItem(ERP_SUBMISSION_STORAGE_KEY, JSON.stringify({ id, fingerprint }));
    return id;
  } catch {
    throw new Error("Your browser could not save this request safely. Please enable session storage and try again.");
  }
}

export function clearERPSubmissionId(): void {
  try {
    sessionStorage.removeItem(ERP_SUBMISSION_STORAGE_KEY);
  } catch {
    // A successful request should not be reported as failed because storage cleanup failed.
  }
}

const ERP_INTAKE_URL = "https://bauvxqckhcymtdbttafv.supabase.co/functions/v1/website-service-intake";
const ERP_PUBLIC_KEY = import.meta.env.VITE_ERP_SUPABASE_ANON_KEY as string | undefined;

export interface ERPService {
  id: string;
  name: string;
  description: string;
  price_value: number;
  price_type: string;
  pricing_unit: string;
  category_id: string | null;
  category_name: string;
  is_active: boolean;
}

function getERPHeaders(): Record<string, string> {
  if (!ERP_PUBLIC_KEY?.trim()) {
    throw new Error("The service catalogue connection is not configured. Please contact Concept Cleaning Services.");
  }
  return {
    apikey: ERP_PUBLIC_KEY,
    Authorization: `Bearer ${ERP_PUBLIC_KEY}`,
    Accept: "application/json",
  };
}

export async function fetchERPServices(): Promise<ERPService[]> {
  const response = await fetch(ERP_INTAKE_URL, {
    method: "GET",
    headers: getERPHeaders(),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Unable to load the service catalogue");
  return Array.isArray(body.services) ? body.services : [];
}

export async function submitERPServiceRequest(payload: Record<string, unknown>): Promise<{ request_reference: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  const isRegistered = payload.customer_type === "registered";
  if (isRegistered && !session?.access_token) {
    throw new Error("Your customer session has expired. Please sign in again before submitting.");
  }
  const headers = getERPHeaders();
  if (isRegistered && session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  const response = await fetch(ERP_INTAKE_URL, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success || !body.request_reference) {
    throw new Error(body.error || "Unable to submit your service request");
  }
  return body;
}


export interface ERPBundleItem {
  id: string; service_id: string; item_label: string; size_label: string | null;
  quantity: number; individual_price: number | null; complimentary: boolean;
  display_order: number; service_name: string; service_description: string;
}
export interface ERPBundle {
  id: string; offer_key: string; title: string; description: string; terms: string;
  price_mode: string; price_value: number; currency: string; featured: boolean;
  is_active: boolean; display_order: number; items: ERPBundleItem[];
}

/** Public visitors receive active offers only; administrators can preview drafts via a JWT-protected endpoint. */
export async function fetchERPBundleOffers(adminAccessToken?: string): Promise<ERPBundle[]> {
  const url = adminAccessToken ? ERP_INTAKE_URL.replace("/website-service-intake", "/admin-bundle-preview") : ERP_INTAKE_URL;
  try {
    const headers = getERPHeaders();
    if (adminAccessToken) headers.Authorization = `Bearer ${adminAccessToken}`;
    const response = await fetch(url, { method: "GET", headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Unable to load bundle offers");
    return Array.isArray(body.bundles) ? body.bundles.map((offer: ERPBundle) => ({ ...offer, is_active: offer.is_active !== false })) : [];
  } catch (error) {
    console.error("Bundle catalogue unavailable; continuing with individual services:", error);
    return [];
  }
}
