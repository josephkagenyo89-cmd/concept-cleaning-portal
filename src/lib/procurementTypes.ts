export type ProcurementSupplier = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
};

export type ProcurementLpoItem = {
  description: string;
  qty: number;
  unit_price: number;
};

export type ProcurementApprovalStatus = "pending" | "approved" | "rejected";

export type ProcurementLpo = {
  id: string;
  lpo_number: string;
  total_amount: number;
  approval_status: ProcurementApprovalStatus;
  suppliers: Pick<ProcurementSupplier, "name"> | null;
};

export type ProcurementLpoForm = {
  supplier_id: string;
  items: ProcurementLpoItem[];
  notes: string;
};

export type ProcurementSupplierForm = {
  name: string;
  phone: string;
  email: string;
  address: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toNullableString = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

export const parseProcurementSuppliers = (value: unknown): ProcurementSupplier[] => {
  if (!Array.isArray(value)) throw new Error("The supplier list returned an invalid response.");
  return value.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.name !== "string") {
      throw new Error("A supplier record is incomplete. Refresh the page or contact an administrator.");
    }
    return {
      id: entry.id,
      name: entry.name,
      phone: toNullableString(entry.phone),
      email: toNullableString(entry.email),
      address: toNullableString(entry.address),
    };
  });
};

export const parseProcurementLpos = (value: unknown): ProcurementLpo[] => {
  if (!Array.isArray(value)) throw new Error("The LPO list returned an invalid response.");
  return value.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.lpo_number !== "string") {
      throw new Error("An LPO record is incomplete. Refresh the page or contact an administrator.");
    }
    const amount = Number(entry.total_amount);
    if (!Number.isFinite(amount)) throw new Error("An LPO contains an invalid total amount.");
    const status = entry.approval_status;
    if (status !== "pending" && status !== "approved" && status !== "rejected") {
      throw new Error("An LPO contains an unsupported approval status.");
    }
    const supplier = isRecord(entry.suppliers) && typeof entry.suppliers.name === "string"
      ? { name: entry.suppliers.name }
      : null;
    return { id: entry.id, lpo_number: entry.lpo_number, total_amount: amount, approval_status: status, suppliers: supplier };
  });
};
