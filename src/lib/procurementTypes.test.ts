import { describe, expect, it } from "vitest";
import { parseProcurementLpos, parseProcurementSuppliers } from "@/lib/procurementTypes";

describe("procurement record parsing", () => {
  it("parses supplier records and normalizes optional contact fields", () => {
    expect(parseProcurementSuppliers([{ id: "s-1", name: "Supplier One", phone: null, email: "sales@example.test" }])).toEqual([
      { id: "s-1", name: "Supplier One", phone: null, email: "sales@example.test", address: null },
    ]);
  });

  it("rejects incomplete supplier records", () => {
    expect(() => parseProcurementSuppliers([{ name: "Missing ID" }])).toThrow("incomplete");
    expect(() => parseProcurementSuppliers(null)).toThrow("invalid response");
  });

  it("parses LPO amounts and supplier relation", () => {
    expect(parseProcurementLpos([{
      id: "lpo-1",
      lpo_number: "LPO-0001",
      total_amount: "12500",
      approval_status: "pending",
      suppliers: { name: "Supplier One" },
    }])).toEqual([{
      id: "lpo-1",
      lpo_number: "LPO-0001",
      total_amount: 12500,
      approval_status: "pending",
      suppliers: { name: "Supplier One" },
    }]);
  });

  it("rejects invalid totals and approval states", () => {
    expect(() => parseProcurementLpos([{ id: "1", lpo_number: "LPO-1", total_amount: "NaN", approval_status: "pending" }])).toThrow("invalid total");
    expect(() => parseProcurementLpos([{ id: "1", lpo_number: "LPO-1", total_amount: 100, approval_status: "unknown" }])).toThrow("unsupported approval");
  });
});
