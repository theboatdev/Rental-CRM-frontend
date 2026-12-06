import { SUPPLIER_COST_UNIT } from "@/components/ops/status";
import type { SupplierCost } from "@/lib/contract";

/**
 * The supplier cost a booking gets from a third-party vehicle's terms, matching the API:
 * DAILY × chargeable days, FIXED as is, MONTHLY 0 (the lease is counted separately). No terms → 0.
 */
export function autoSupplierCost(terms: SupplierCost | null | undefined, chargeDays: number) {
  if (!terms) return 0;
  if (terms.basis === "DAILY") return Math.round(terms.amount * chargeDays * 100) / 100;
  if (terms.basis === "FIXED") return terms.amount;
  return 0;
}

/** Explains where a booking's automatic supplier cost comes from. */
export function supplierCostHint(terms: SupplierCost | null | undefined, chargeDays: number, money: (amount: number) => string) {
  if (!terms) return "Payable to the supplier for this booking. This vehicle has no supplier cost terms yet.";
  if (terms.basis === "MONTHLY") {
    return `Covered by the monthly lease (${money(terms.amount)} ${SUPPLIER_COST_UNIT.MONTHLY}). Enter an amount only for extra charges.`;
  }
  if (terms.basis === "DAILY") return `${money(terms.amount)} ${SUPPLIER_COST_UNIT.DAILY} × ${chargeDays} days. Change it for a one-off deal.`;
  return `${money(terms.amount)} ${SUPPLIER_COST_UNIT.FIXED}. Change it for a one-off deal.`;
}
