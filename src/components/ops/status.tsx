import { Badge, type Tone } from "@/components/ui/page";
import type { PaymentType, Rental, SupplierCost, SupplierCostBasis, VehicleStatus } from "@/lib/contract";

const VEHICLE_TONES: Record<VehicleStatus, Tone> = { AVAILABLE: "green", RENTED: "brand", MAINTENANCE: "amber" };
export const VEHICLE_LABELS: Record<VehicleStatus, string> = { AVAILABLE: "Available", RENTED: "Rented", MAINTENANCE: "Maintenance" };

export const VehicleStatusBadge = ({ status }: { status: VehicleStatus }) => <Badge tone={VEHICLE_TONES[status]}>{VEHICLE_LABELS[status]}</Badge>;

export function RentalStatusBadge({ rental }: { rental: Pick<Rental, "status" | "overdue"> }) {
  if (rental.overdue) return <Badge tone="rose">Overdue</Badge>;
  const tones: Record<Rental["status"], Tone> = { RESERVED: "amber", ACTIVE: "brand", COMPLETED: "green", CANCELLED: "muted" };
  return <Badge tone={tones[rental.status]}>{rental.status.toLowerCase()}</Badge>;
}

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  ADVANCE: "Booking advance",
  RENTAL: "Rental payment",
  DEPOSIT: "Security deposit",
  DAMAGE: "Damage charge",
  LATE_FEE: "Late fee",
  REFUND: "Refund",
};

export const TRANSMISSION_LABELS = { AUTOMATIC: "Automatic", MANUAL: "Manual" } as const;
export const FUEL_LABELS = { PETROL: "Petrol", DIESEL: "Diesel", HYBRID: "Hybrid", ELECTRIC: "Electric" } as const;
export const OWNERSHIP_LABELS = { OWNED: "Owned", THIRD_PARTY: "Third-party supplier" } as const;
export const SUPPLIER_COST_BASIS_LABELS: Record<SupplierCostBasis, string> = { DAILY: "Daily", MONTHLY: "Monthly lease", FIXED: "Fixed per booking" };
/** "per day" / "per month" / "per booking" suffix for a supplier cost amount. */
export const SUPPLIER_COST_UNIT: Record<SupplierCostBasis, string> = { DAILY: "per day", MONTHLY: "per month", FIXED: "per booking" };

/** One-line description of supplier cost terms, e.g. "LKR 2,500 per day" or "LKR 30,000 per month from 2026-01-15". */
export function describeSupplierCost(terms: SupplierCost, money: (amount: number) => string) {
  const base = `${money(terms.amount)} ${SUPPLIER_COST_UNIT[terms.basis]}`;
  if (terms.basis !== "MONTHLY" || !terms.startDate) return base;
  return terms.endDate ? `${base}, ${terms.startDate} → ${terms.endDate}` : `${base} from ${terms.startDate}`;
}
