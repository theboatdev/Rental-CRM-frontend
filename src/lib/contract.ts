/**
 * Types for what the backend's tenant API (/api/v1) returns. The backend owns
 * the rules and validates everything; these types only describe the shapes
 * for the UI. Keep them in step with backend/src/tenant/presenters.js and
 * backend/src/platform/config/schema.js.
 *
 * Fields a caller may not see are optional: profit, margin and revenue figures
 * need financials:view, cost figures costs:read, fuel figures fuel:read.
 */

export type ModuleKey =
  | "dashboard"
  | "vehicles"
  | "renters"
  | "rentals"
  | "calendar"
  | "payments"
  | "costs"
  | "suppliers"
  | "fuelLogs"
  | "whatsappDigest"
  | "guestPortal";

export type ResidentType = "local" | "tourist";

export interface ListItem {
  key: string;
  label: string;
  active: boolean;
}

export interface DocumentTypeItem extends ListItem {
  requiredFor: ResidentType[];
}

/** One vehicle compliance document type configured for this tenant (e.g. insurance, revenue licence). */
export interface VehicleDocumentTypeItem extends ListItem {
  /** Days before expiry to show a document_expiry alert on the dashboard. */
  alertDaysBefore: number;
}

interface Toggle {
  enabled: boolean;
}

export type FieldSection =
  | "vehicles"
  | "renters"
  | "rentals"
  | "payments"
  | "costs";

/** A built-in field's settings. Core fields (rates, dates, amounts…) are always on, required and in lists. */
export interface BuiltInFieldSettings {
  label: string;
  helpText: string;
  active: boolean;
  required: boolean;
  showInList: boolean;
}

interface CustomFieldBase {
  key: string;
  label: string;
  /** Needed when a record is created; a required yes/no field must be ticked. */
  required: boolean;
  /** Inactive fields are hidden; records keep their values. */
  active: boolean;
  /** Also shown as a column in the section's list. */
  showInList: boolean;
  helpText: string;
}

/** An extra field the tenant's config adds to a kind of record (`fields.<section>.custom`). */
export type CustomField = CustomFieldBase &
  (
    | { type: "text"; maxLength: number }
    | { type: "longText"; maxLength: number }
    | { type: "number"; min: number | null; max: number | null }
    | { type: "date" }
    | { type: "boolean" }
    | { type: "select"; options: ListItem[] }
    /** One uploaded file: `images` (stored as JPEGs at most 2000 px) or `documents` (images or PDF). */
    | { type: "file"; accept: "images" | "documents" }
  );

/** A record's custom field values by key: text, YYYY-MM-DD dates and select option keys as strings, files as `FileView`s. */
export type CustomFieldValues = Record<
  string,
  string | number | boolean | FileView
>;

/** Built-in filters of the fleet tab, in their default order. */
export type VehicleFilter = "status" | "transmission" | "fuelType" | "ownership" | "make" | "documentAlerts";
export const VEHICLE_FILTERS: VehicleFilter[] = ["status", "transmission", "fuelType", "ownership", "make", "documentAlerts"];

export interface TenantConfig {
  schemaVersion: number;
  branding: {
    displayName: string;
    shortName: string;
    tagline: string;
    logoUrl: string | null;
    primaryColor: string;
    supportEmail: string | null;
    supportPhone: string | null;
    whatsappNumber: string | null;
  };
  locale: {
    country: string;
    currency: string;
    secondaryCurrency: string | null;
    timezone: string;
    dateLocale: string;
    distanceUnit: "km" | "mi";
  };
  modules: {
    dashboard: Toggle;
    vehicles: Toggle & {
      serviceIntervalKm: number;
      thirdPartyVehicles: boolean;
      /** Supplier cost bases staff may pick on third-party vehicles. Absent on older configs (= all). */
      supplierCostBases?: SupplierCostBasis[];
      /** Pre-selected basis on new third-party vehicles. */
      supplierCostDefaultBasis?: SupplierCostBasis;
      rateOnVehicle: boolean;
      /** The fleet tab's filters, next to its search bar. Absent on older configs (= every built-in filter). */
      filters?: { builtIn: VehicleFilter[]; customFields: string[] };
    };
    renters: Toggle & {
      /** When on (default): staff can search client profiles. Absent on older configs (= true). */
      search?: boolean;
      /** Which filters are shown on the Renters page. Absent on older configs (= all). */
      filters?: RenterFilter[];
    };
    rentals: Toggle & {
      inspectionPoints: string[];
      requirePickupInspection: boolean;
      requireDropInspection: boolean;
      /** specificVehicle = plate required; vehicleClass = make/model hold; both = staff choose. */
      reservationMode: "specificVehicle" | "vehicleClass" | "both";
      /** When on, roles without financials:view don't see booking/vehicle rates, totals or deposits. */
      hideBookingPricingWithoutFinancials: boolean;
      /** How extensions and late returns are charged. Absent on older configs (= customRate). */
      extraDaysPricing?: "customRate" | "dailyRatePlusLateFee";
      /** dailyRatePlusLateFee: the late fee pre-filled on a late return; 0 = none. */
      defaultLateFee?: number;
    };
    calendar: Toggle;
    payments: Toggle;
    costs: Toggle & { requireBillUpload: boolean };
    suppliers: Toggle;
    fuelLogs: Toggle;
    whatsappDigest: Toggle & { cron: string; recipients: string[] };
    guestPortal: Toggle & {
      residentTypes: ResidentType[];
      requireDocumentUpload: boolean;
    };
  };
  navigation: Array<{ module: ModuleKey; label: string }>;
  lists: {
    documentTypes: DocumentTypeItem[];
    paymentMethods: ListItem[];
    costCategories: ListItem[];
    /** Vehicle compliance document types (insurance, revenue licence, etc.). Absent on older published configs until republished. */
    vehicleDocumentTypes?: VehicleDocumentTypeItem[];
  };
  rules: {
    defaultDepositAmount: number;
    minRentalDays: number;
    touristPermitDocumentKeys: string[];
    codePrefixes: {
      rental: string;
      booking: string;
      receipt: string;
      advance: string;
      renter: string;
      supplier: string;
      /** Absent on configs published before supplier payments (= SPAY). */
      supplierPayment?: string;
    };
  };
  /** Every field of each kind of record: settings for the built-in ones, and the tenant's custom fields. */
  fields: Record<
    FieldSection,
    { builtIn: Record<string, BuiltInFieldSettings>; custom: CustomField[] }
  >;
  /** The PDFs the app issues. The backend decides what's in them; the app only needs to know they're on. */
  documents: { returnReceipt: { enabled: boolean } };
  limits: { maxVehicles: number; maxUsers: number; storageGb: number };
}

/** GET /config */
export interface ConfigResponse {
  version: number;
  config: TenantConfig;
}

/** GET /me */
export interface Me {
  user: { id: string; clerkUserId: string; name: string | null; email: string };
  tenant: { id: string; name: string; slug: string };
  role: { key: string; name: string; system: boolean };
  permissions: string[];
  configVersion: number;
}

export interface Actor {
  id: string;
  name: string;
}

export type VehicleStatus = "AVAILABLE" | "RENTED" | "MAINTENANCE";
export type Transmission = "AUTOMATIC" | "MANUAL";
export type FuelType = "PETROL" | "DIESEL" | "HYBRID" | "ELECTRIC";
/** Owned fleet vs supplier-sourced. Meaningful when modules.vehicles.thirdPartyVehicles is on. */
export type VehicleOwnership = "OWNED" | "THIRD_PARTY";
/**
 * How a third-party vehicle's supplier charges the tenant: DAILY (× billable days per booking),
 * MONTHLY (lease accrued over the contract dates, rented or not), FIXED (flat per booking).
 */
export type SupplierCostBasis = "DAILY" | "MONTHLY" | "FIXED";
export const SUPPLIER_COST_BASES: SupplierCostBasis[] = [
  "DAILY",
  "MONTHLY",
  "FIXED",
];

export type RenterFilter =
  | "nationality"
  | "active"
  | "inactive"
  | "currentlyHired"
  | "repeatClients"
  | "outstandingBalance"
  | "depositHeld";
export const RENTER_FILTERS: RenterFilter[] = [
  "nationality",
  "active",
  "inactive",
  "currentlyHired",
  "repeatClients",
  "outstandingBalance",
  "depositHeld",
];

/** What the tenant pays the supplier for a third-party vehicle (not the renter's rate). */
export interface SupplierCost {
  basis: SupplierCostBasis;
  amount: number;
  /** MONTHLY: YYYY-MM-DD lease start. */
  startDate: string | null;
  /** MONTHLY: YYYY-MM-DD lease end; null = ongoing. */
  endDate: string | null;
}

export interface VehicleRef {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
}

export interface VehicleStats {
  trips: number;
  renters: number;
  distance: number;
  serviceCosts?: number;
  fuelCosts?: number;
  fuelLiters?: number;
  revenue?: number;
  /** supplierHireCosts + supplierLeaseCosts; present when third-party vehicle tracking is on. */
  supplierCosts?: number;
  /** Supplier cost recorded on bookings (DAILY / FIXED terms or typed amounts). */
  supplierHireCosts?: number;
  /** MONTHLY supplier leases accrued over the period. */
  supplierLeaseCosts?: number;
  /** revenue − supplierCosts; present when third-party vehicle tracking is on. */
  grossProfit?: number;
  operatingCosts?: number;
  profit?: number;
}

/** A compliance document attached to a vehicle (insurance, revenue licence, etc.). */
export interface VehicleDocument {
  id: string;
  /** Key from lists.vehicleDocumentTypes. */
  type: string;
  /** YYYY-MM-DD expiry date, or null if not set. */
  expiresAt: string | null;
  file: FileView | null;
  uploadedAt: string | null;
}

export interface Vehicle extends VehicleRef {
  /** Null when the config turns the year off. */
  year: number | null;
  transmission: Transmission;
  fuelType: FuelType;
  /** Absent when booking pricing is hidden from this caller. */
  dailyRate?: number;
  /** Absent when booking pricing is hidden from this caller. */
  secondaryDailyRate?: number | null;
  /** Absent when booking pricing is hidden from this caller. */
  depositAmount?: number;
  mileage: number;
  status: VehicleStatus;
  ownership: VehicleOwnership;
  /** Linked supplier when ownership is THIRD_PARTY and the suppliers module is on. */
  supplierId?: string | null;
  /** Supplier cost terms of a THIRD_PARTY vehicle; null when none. Absent when booking pricing is hidden. */
  supplierCost?: SupplierCost | null;
  thumbnail: string | null;
  notes: string;
  customFields: CustomFieldValues;
  /** Compliance documents (insurance, revenue licence, etc.). Empty/absent when none have been added. */
  documents?: VehicleDocument[];
  createdAt: string;
  updatedAt: string;
}

export type SupplierStatus = "ACTIVE" | "INACTIVE";

/** GET /suppliers list item. */
export interface Supplier {
  id: string;
  profileId: string;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankAccountHolder: string | null;
  status: SupplierStatus;
  notes: string;
  vehicleCount: number;
  createdAt: string;
  updatedAt: string;
}

/** GET /suppliers/:id — profile plus linked vehicles and hire history. */
export interface SupplierDossier extends Supplier {
  vehicles: Vehicle[];
  hireHistory: Rental[] | null;
  /** Booking supplier costs (when history is present) plus MONTHLY leases accrued to date. */
  supplierCostsTotal?: number;
  supplierHireCostsTotal?: number;
  supplierLeaseCostsTotal?: number;
}

/** Something a supplier is owed to date: a completed booking's supplier cost, or a MONTHLY lease accrued to today. */
export interface SupplierOwedItem {
  kind: "RENTAL" | "LEASE";
  label: string;
  vehicle: VehicleRef | null;
  rental: { id: string; code: string } | null;
  startDate: string;
  /** RENTAL: the booking's end; LEASE: today, or the lease's end date if earlier. */
  endDate: string;
  /** LEASE only. */
  monthlyAmount: number | null;
  amount: number;
}

/** A lump-sum payment the tenant made to a supplier. */
export interface SupplierPayment {
  id: string;
  paymentNumber: string;
  supplierId: string;
  amount: number;
  method: string;
  transactionReference: string | null;
  /** YYYY-MM-DD. */
  paidAt: string;
  notes: string;
  recordedBy: Actor | null;
  createdAt: string;
  voided: boolean;
  voidedAt: string | null;
  voidedBy: Actor | null;
  voidReason: string | null;
}

/** GET /suppliers/:id/payments. */
export interface SupplierAccount {
  summary: {
    totalOwed: number;
    totalPaid: number;
    outstanding: number;
    /** Paid beyond what is owed so far. */
    credit: number;
  };
  owed: SupplierOwedItem[];
  /** Newest first, voided ones included. */
  payments: SupplierPayment[];
}

export interface VehicleWithStats extends Vehicle {
  stats: VehicleStats;
}

/** GET /vehicles/:id. A history list is null when the caller can't read it or its module is off. */
export interface VehicleDossier extends VehicleWithStats {
  rentals: Rental[] | null;
  costs: Cost[] | null;
  fuelLogs: FuelLog[] | null;
}

export interface Availability {
  vehicle: VehicleRef;
  ownership: VehicleOwnership;
  /** Third-party vehicles' supplier cost terms, for pre-filling the booking's supplier cost. */
  supplierCost?: SupplierCost | null;
  /** Absent when booking pricing is hidden from this caller. */
  dailyRate?: number;
  /** Absent when booking pricing is hidden from this caller. */
  depositAmount?: number;
  available: boolean;
  reason: string | null;
}

export interface RenterRef {
  id: string;
  profileId: string;
  fullName: string;
  phone: string;
}

/** A stored file (scan, photo, bill). `url` expires after 10 minutes; it's null when the caller can't read the record. */
export interface FileView {
  url: string | null;
  format: string;
  bytes: number;
  uploadedAt: string | null;
}

export type FileKind =
  | "document"
  | "inspection"
  | "bill"
  | "vehiclePhoto"
  | "vehicleDocument";

/** POST /uploads: the fields of a signed upload, posted to Cloudinary together with the file. */
export interface UploadSignature {
  kind: FileKind | "logo" | "customField";
  publicId: string;
  uploadUrl: string;
  fields: Record<string, string | number>;
}

/** Cloudinary's response to an upload, in the shape the API takes it back with a record. */
export interface UploadedFile {
  publicId: string;
  version: number;
  signature: string;
  format: string;
  bytes: number;
  resourceType: "image" | "raw";
}

export interface RenterDocument {
  id: string;
  type: string;
  number: string | null;
  /** The scan, when one was uploaded. */
  file: FileView | null;
  verified: boolean;
  verifiedBy: Actor | null;
  verifiedAt: string | null;
  uploadedAt: string | null;
}

export interface Compliance {
  ok: boolean;
  missingDocuments: string[];
  needsPermit: boolean;
  unverified: string[];
}

export interface Renter extends RenterRef {
  email: string | null;
  residentType: ResidentType;
  country: string | null;
  address: string | null;
  emergencyContact: {
    name: string;
    phone: string | null;
    relation: string | null;
  } | null;
  documents: RenterDocument[];
  compliance: Compliance;
  source: "COUNTER" | "ONLINE";
  notes: string;
  customFields: CustomFieldValues;
  rentalsCount: number;
  activeRentalsCount: number;
  reservedRentalsCount: number;
  /** Absent when booking pricing is hidden from this caller. */
  outstandingBalance?: number;
  /** Absent when booking pricing is hidden from this caller. */
  heldDeposit?: number;
  createdAt: string;
}

export interface RenterDossier extends Renter {
  rentals: Rental[] | null;
}

export type RentalStatus = "RESERVED" | "ACTIVE" | "COMPLETED" | "CANCELLED";

export interface Inspection {
  at: string;
  by: Actor | null;
  odometer: number | null;
  /** The checked inspection points. */
  points: string[];
  /** The points with a photo. */
  photos: Array<{ point: string; file: FileView | null }>;
  notes: string;
}

export type ReservationMode = "specificVehicle" | "vehicleClass" | "both";

export interface VehicleClassAvailability {
  make: string;
  model: string;
  fleetCount: number;
  availableCount: number;
  /** Absent when booking pricing is hidden from this caller. */
  dailyRate?: number;
  /** Absent when booking pricing is hidden from this caller. */
  depositAmount?: number;
  available: boolean;
  reason: string | null;
}

export interface AvailabilityResponse {
  vehicles: Availability[];
  classes: VehicleClassAvailability[];
  reservationMode: ReservationMode;
}

/** Days added after booking: an extension of an active rental, or a late return. Charged at their own rate. */
export interface ExtraPeriod {
  kind: "EXTENSION" | "LATE_RETURN";
  /** First and last extra day, YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  days: number;
  /** Absent when booking pricing is hidden from this caller. */
  dailyRate?: number;
  /** days × dailyRate. Absent when booking pricing is hidden. */
  extraCharge?: number;
  /** One-off fee on a late return (0 = none). Absent when booking pricing is hidden. */
  lateFee?: number;
  at: string | null;
  by: { id: string; name: string } | null;
}

export interface Rental {
  id: string;
  code: string;
  bookingCode: string | null;
  status: RentalStatus;
  overdue: boolean;
  source: "COUNTER" | "ONLINE";
  /** Null while a make/model hold has no plate assigned yet. */
  vehicle: VehicleRef | null;
  requestedMake: string | null;
  requestedModel: string | null;
  needsVehicleAssignment: boolean;
  renter: RenterRef;
  /** Calendar dates, YYYY-MM-DD. The rental holds the vehicle up to, not including, the end date. */
  startDate: string;
  endDate: string;
  actualReturnDate: string | null;
  /** The tenant's calendar day of the return, YYYY-MM-DD. */
  actualReturnDay: string | null;
  /** The booked days. Extensions and late returns are in extraPeriods. */
  totalDays: number;
  /** Σ extraPeriods.days. */
  extraDays: number;
  /** Their charges are part of totalAmount. */
  extraPeriods: ExtraPeriod[];
  /** Null = same as totalDays. When set, totalAmount = billableDays × dailyRate. */
  billableDays: number | null;
  /** Absent when booking pricing is hidden from this caller. */
  dailyRate?: number;
  /** Absent when booking pricing is hidden from this caller. */
  totalAmount?: number;
  /** Absent when booking pricing is hidden from this caller. */
  depositAmount?: number;
  /** Amount payable to a third-party supplier; present when recorded on the booking. */
  supplierRentalCost?: number;
  /** false = worked out from the vehicle's supplier cost terms; true = typed by staff. */
  supplierRentalCostManual?: boolean;
  paidAmount: number;
  /** Absent when booking pricing is hidden from this caller. */
  balance?: number;
  depositRefunded: boolean;
  /** Staff confirmed the renter paid the full amount (usually at pickup). Cleared if a void or refund leaves money owed. */
  fullPayment: { at: string; by: Actor | null } | null;
  startMileage: number | null;
  endMileage: number | null;
  distance: number | null;
  pickupInspection: Inspection | null;
  dropInspection: Inspection | null;
  cancelledAt: string | null;
  createdBy: Actor | null;
  notes: string;
  customFields: CustomFieldValues;
  createdAt: string;
}

/** GET /rentals/:id. `payments` is null without payments:read. */
export interface RentalDetail extends Rental {
  payments: Payment[] | null;
}

/**
 * What happened to the booking invoice email (documents.bookingInvoice.autoEmail),
 * returned by POST /rentals. Null when auto-email is off. "sending" = still
 * going after a few seconds; the tenant's audit log has the final result.
 */
export type InvoiceEmailOutcome =
  | { status: "sent"; to: string }
  | { status: "skipped"; reason: "no_smtp" | "no_email"; message: string }
  | { status: "failed"; to: string | null; message: string }
  | { status: "sending" };

/** POST /rentals: the new booking, with what happened to its invoice email. */
export interface BookedRental extends RentalDetail {
  invoiceEmail: InvoiceEmailOutcome | null;
}

export interface CalendarMonth {
  month: string;
  today: string;
  days: number;
  vehicles: Array<VehicleRef & { status: VehicleStatus }>;
  rentals: Rental[];
}

export type PaymentType =
  | "ADVANCE"
  | "RENTAL"
  | "DEPOSIT"
  | "DAMAGE"
  | "LATE_FEE"
  | "REFUND";

export interface Payment {
  id: string;
  receiptNumber: string;
  type: PaymentType;
  method: string;
  amount: number;
  rental: { id: string; code?: string };
  renter: RenterRef | { id: string };
  paidAt: string;
  receivedBy: Actor | null;
  transactionReference: string | null;
  notes: string;
  customFields: CustomFieldValues;
  voided: boolean;
  voidedAt: string | null;
  voidedBy: Actor | null;
  voidReason: string | null;
}

export interface Cost {
  id: string;
  vehicle: VehicleRef;
  category: string;
  title: string;
  amount: number;
  incurredAt: string;
  serviceCenter: string | null;
  invoiceNumber: string | null;
  /** The scanned bill. */
  bill: FileView | null;
  odometer: number | null;
  createdBy: Actor | null;
  notes: string;
  customFields: CustomFieldValues;
  createdAt: string;
}

export interface FuelLog {
  id: string;
  vehicle: VehicleRef;
  filledAt: string;
  liters: number;
  pricePerLiter: number | null;
  totalCost: number;
  station: string | null;
  odometer: number | null;
  createdBy: Actor | null;
  notes: string;
  createdAt: string;
}

export type DashboardRange = "7d" | "30d" | "90d" | "all";

export interface DashboardAlert {
  kind:
    | "overdue"
    | "compliance"
    | "maintenance"
    | "service_due"
    | "document_expiry";
  title: string;
  detail: string;
  rentalId?: string;
  renterId?: string;
  vehicleId?: string;
}

export interface Dashboard {
  range: DashboardRange;
  from: string | null;
  to: string;
  fleet: {
    total: number;
    available: number;
    rented: number;
    maintenance: number;
    utilization: number;
  };
  rentals: {
    active: number;
    reserved: number;
    overdue: number;
    returnsToday: number;
    pickupsToday: number;
  };
  totals: {
    trips: number;
    serviceCosts?: number;
    fuelCosts?: number;
    fuelLiters?: number;
    revenue?: number;
    /** Present when third-party vehicle tracking is on. */
    supplierCosts?: number;
    supplierHireCosts?: number;
    supplierLeaseCosts?: number;
    /** revenue − supplierCosts; present when third-party vehicle tracking is on. */
    grossProfit?: number;
    operatingCosts?: number;
    profit?: number;
    profitMargin?: number | null;
  };
  vehicles: Array<
    VehicleRef & VehicleStats & { status: VehicleStatus; mileage: number }
  >;
  alerts: DashboardAlert[];
}

/** One sending of the digest, on its schedule or by hand. */
export interface DigestRun {
  id: string;
  trigger: "schedule" | "manual";
  slot: string | null;
  status: "sending" | "sent" | "partial" | "failed";
  mode: "text" | "template" | null;
  includesFinancials: boolean;
  results: Array<{ to: string; ok: boolean; error: string | null }>;
  /** Why nothing was sent, e.g. no WhatsApp connection. */
  error: string | null;
  by: Actor | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface WhatsAppDigest {
  message: string;
  recipients: string[];
  cron: string;
  timezone: string;
  includesFinancials: boolean;
  generatedAt: string;
  /** Whether the workspace's WhatsApp is connected (the platform team sets it up), and the latest runs. */
  delivery: {
    connected: boolean;
    mode: "text" | "template" | null;
    runs: DigestRun[];
  } | null;
}

export interface Member {
  id: string;
  clerkUserId: string;
  name: string | null;
  email: string;
  roleKey: string;
  status: "active" | "removed";
  joinedAt: string;
  removedAt: string | null;
}

export interface Invitation {
  id: string;
  email: string;
  roleKey: string | null;
  createdAt: string;
  expiresAt: string | null;
}

export interface Role {
  key: string;
  name: string;
  description: string;
  permissions: string[];
  system: boolean;
  memberCount: number;
}

export interface PermissionInfo {
  key: string;
  group: string;
  label: string;
  module: ModuleKey | null;
  available: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: Actor;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string;
}

export interface ApiIssue {
  path: string;
  message: string;
}

// Guest booking portal: /api/public/:slug, used by /book/<slug> without sign-in.

export interface PortalFieldSetting {
  label: string;
  helpText: string;
  on: boolean;
  required: boolean;
}

/** GET /api/public/:slug: what the booking page needs. */
export interface PortalProfile {
  tenant: { name: string; slug: string };
  branding: TenantConfig["branding"];
  locale: Pick<
    TenantConfig["locale"],
    "country" | "currency" | "timezone" | "dateLocale" | "distanceUnit"
  >;
  /** Today in the tenant's timezone, YYYY-MM-DD. */
  today: string;
  minRentalDays: number;
  residentTypes: ResidentType[];
  requireDocumentUpload: boolean;
  /** Whether scans can be uploaded at all (the platform's file storage is set up). */
  uploads: boolean;
  documentTypes: Array<{
    key: string;
    label: string;
    requiredFor: ResidentType[];
  }>;
  fields: {
    renter: Record<
      "email" | "residentType" | "country" | "address" | "emergencyContact",
      PortalFieldSetting
    >;
    rental: { notes: PortalFieldSetting };
  };
}

export interface GuestVehicle {
  id: string;
  make: string;
  model: string;
  year: number | null;
  transmission: Transmission;
  fuelType: FuelType;
  /** Omitted when the vehicle has no catalog rate (booking-only pricing). */
  dailyRate?: number;
  depositAmount: number;
  /** For the whole stay. Omitted when dailyRate is not set. */
  totalAmount?: number;
  thumbnail: string | null;
}

/** GET /api/public/:slug/vehicles?startDate&endDate */
export interface GuestVehicles {
  startDate: string;
  endDate: string;
  totalDays: number;
  vehicles: GuestVehicle[];
}

/** POST /api/public/:slug/bookings: the voucher. */
export interface GuestVoucher {
  bookingCode: string;
  profileId: string;
  fullName: string;
  vehicle: { make: string; model: string; year: number | null };
  startDate: string;
  endDate: string;
  totalDays: number;
  dailyRate: number;
  totalAmount: number;
  depositAmount: number;
  documents: Array<{ type: string; scanned: boolean }>;
  createdAt: string;
}
