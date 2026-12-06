"use client";

import { FileText, Fuel, Settings, Users, Wrench } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CostForm, FuelForm } from "@/components/ops/cost-forms";
import { CustomFieldList, useFields, useHasCustomValues } from "@/components/ops/fields";
import { FilePicker, FileLink, useUploadsInFlight } from "@/components/ops/files";
import { DOCUMENT_ACCEPT } from "@/lib/uploads";
import { FUEL_LABELS, OWNERSHIP_LABELS, RentalStatusBadge, SUPPLIER_COST_BASIS_LABELS, TRANSMISSION_LABELS, VehicleStatusBadge, describeSupplierCost } from "@/components/ops/status";
import { VehicleForm } from "@/components/ops/vehicle-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorNote, Loading, table } from "@/components/ui/page";
import type { UploadedFile, Vehicle, VehicleDocument, VehicleDossier } from "@/lib/contract";
import { useTenantMutation, useVehicle } from "@/lib/queries";
import { useFileUpload } from "@/lib/uploads";
import { documentExpiryStatus } from "@/lib/vehicle-documents";
import { useWorkspace } from "@/lib/workspace";

type Tab = "rentals" | "service" | "fuel" | "documents" | "manage";

/** A vehicle's dossier: key figures, rental history, service costs, fuel, and (with permission) its settings. */
export function VehicleDossierDialog({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  const { data, error, isPending } = useVehicle(vehicleId);
  const { builtIn: f } = useFields("vehicles");
  const year = data && f("year").on && data.year !== null ? ` (${data.year})` : "";
  return (
    <Dialog open onClose={onClose} title={data ? `${data.make} ${data.model}${year}` : "Vehicle"} eyebrow={data ? `Vehicle dossier // ${data.plateNumber}` : "Vehicle dossier"} width="lg">
      {isPending && <Loading />}
      <ErrorNote error={error} />
      {data && <Dossier vehicle={data} onClose={onClose} />}
    </Dialog>
  );
}

function Dossier({ vehicle, onClose }: { vehicle: VehicleDossier; onClose: () => void }) {
  const { can, canSeeBookingPricing, format, config } = useWorkspace();
  const canManage = can("vehicles:update") || can("vehicles:delete");
  // Older published configs may omit vehicleDocumentTypes until republished.
  const vehicleDocTypes = config.lists.vehicleDocumentTypes ?? [];
  const hasDocTypes = vehicleDocTypes.length > 0;
  const tabs: Array<{ key: Tab; label: string; icon: ReactNode; show: boolean }> = [
    { key: "rentals", label: `Rentals (${vehicle.rentals?.length ?? 0})`, icon: <Users size={14} />, show: vehicle.rentals !== null },
    { key: "service", label: `Service (${vehicle.costs?.length ?? 0})`, icon: <Wrench size={14} />, show: vehicle.costs !== null },
    { key: "fuel", label: `Fuel (${vehicle.fuelLogs?.length ?? 0})`, icon: <Fuel size={14} />, show: vehicle.fuelLogs !== null },
    { key: "documents", label: `Documents (${vehicle.documents?.length ?? 0})`, icon: <FileText size={14} />, show: hasDocTypes },
    { key: "manage", label: "Manage", icon: <Settings size={14} />, show: canManage },
  ];
  const visible = tabs.filter((t) => t.show);
  const [tab, setTab] = useState<Tab | undefined>(visible[0]?.key);
  const { builtIn: f } = useFields("vehicles");
  const hasCustomValues = useHasCustomValues("vehicles", vehicle.customFields);
  const secondary =
    canSeeBookingPricing && f("secondaryDailyRate").on && vehicle.secondaryDailyRate != null
      ? format.secondaryMoney(vehicle.secondaryDailyRate)
      : null;
  const thirdPartyVehicles = Boolean(config.modules.vehicles.thirdPartyVehicles);
  const details: Array<[string, string]> = [
    ...(f("transmission").on ? [[f("transmission").label, TRANSMISSION_LABELS[vehicle.transmission]] as [string, string]] : []),
    ...(f("fuelType").on ? [[f("fuelType").label, FUEL_LABELS[vehicle.fuelType]] as [string, string]] : []),
    ...(thirdPartyVehicles ? [["Ownership", OWNERSHIP_LABELS[vehicle.ownership ?? "OWNED"]] as [string, string]] : []),
    ...(thirdPartyVehicles && vehicle.ownership === "THIRD_PARTY" && vehicle.supplierCost
      ? [[`Supplier cost (${SUPPLIER_COST_BASIS_LABELS[vehicle.supplierCost.basis]})`, describeSupplierCost(vehicle.supplierCost, format.money)] as [string, string]]
      : []),
    ...(secondary ? [[f("secondaryDailyRate").label, `${secondary}/day`] as [string, string]] : []),
    ...(f("notes").on && vehicle.notes ? [[f("notes").label, vehicle.notes] as [string, string]] : []),
  ];
  const { stats } = vehicle;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <VehicleStatusBadge status={vehicle.status} />
        {canSeeBookingPricing && vehicle.dailyRate != null && (
          <span className="text-muted">
            {format.money(vehicle.dailyRate)}/day
            {f("depositAmount").on && vehicle.depositAmount != null && ` · ${f("depositAmount").label.toLowerCase()} ${format.money(vehicle.depositAmount)}`}
          </span>
        )}
      </div>

      {(details.length > 0 || hasCustomValues) && (
        <dl className="grid gap-x-6 gap-y-2 border border-line bg-paper p-4 sm:grid-cols-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold tracking-normal text-muted">{label}</dt>
              <dd className="whitespace-pre-line text-ink">{value}</dd>
            </div>
          ))}
          <CustomFieldList section="vehicles" values={vehicle.customFields} />
        </dl>
      )}

      <div className="grid grid-cols-2 gap-3 border border-line bg-[#F8F8F9] p-4 text-center sm:grid-cols-5">
        <Metric label="Renters" value={`${stats.renters}`} note={`${stats.trips} rentals`} />
        <Metric label="Odometer" value={format.distance(vehicle.mileage)} note={`${format.distance(stats.distance)} by renters`} />
        {stats.serviceCosts !== undefined && <Metric label="Service costs" value={format.money(stats.serviceCosts)} tone="rose" />}
        {stats.fuelCosts !== undefined && <Metric label="Fuel" value={`${format.number(stats.fuelLiters ?? 0)} L`} note={format.money(stats.fuelCosts)} tone="amber" />}
        {stats.grossProfit !== undefined && (
          <Metric
            label="Gross profit"
            value={format.money(stats.grossProfit)}
            note={
              stats.supplierCosts === undefined
                ? undefined
                : stats.supplierLeaseCosts
                  ? `${format.money(stats.supplierCosts)} supplier (${format.money(stats.supplierLeaseCosts)} lease)`
                  : `${format.money(stats.supplierCosts)} supplier`
            }
            tone={stats.grossProfit >= 0 ? "green" : "rose"}
          />
        )}
        {stats.profit !== undefined && <Metric label="Net profit" value={format.money(stats.profit)} note={stats.revenue !== undefined ? `on ${format.money(stats.revenue)}` : undefined} tone={stats.profit >= 0 ? "green" : "rose"} />}
      </div>

      <div className="flex flex-wrap border-b border-line text-xs font-semibold tracking-normal">
        {visible.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 transition-colors ${tab === t.key ? "border-brand bg-brand/5 text-brand" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === "rentals" && vehicle.rentals && <RentalHistory vehicle={vehicle} />}
      {tab === "service" && vehicle.costs && <ServiceHistory vehicle={vehicle} />}
      {tab === "fuel" && vehicle.fuelLogs && <FuelHistory vehicle={vehicle} />}
      {tab === "documents" && <VehicleDocuments vehicle={vehicle} />}
      {tab === "manage" && <Manage vehicle={vehicle} onDeleted={onClose} />}
    </div>
  );
}

function RentalHistory({ vehicle }: { vehicle: VehicleDossier }) {
  const { format } = useWorkspace();
  const rentals = vehicle.rentals ?? [];
  if (rentals.length === 0) return <EmptyState>No rentals yet for {vehicle.plateNumber}.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Contract</th>
            <th className={table.th}>Renter</th>
            <th className={table.th}>Dates</th>
            <th className={`${table.th} text-right`}>Pickup</th>
            <th className={`${table.th} text-right`}>Return</th>
            <th className={`${table.th} text-right`}>Driven</th>
            <th className={`${table.th} text-center`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => (
            <tr key={r.id} className={table.row}>
              <td className={`${table.td} font-semibold`}>{r.code}</td>
              <td className={table.td}>
                <div className="font-semibold">{r.renter.fullName}</div>
                <div className="text-xs text-brand">
                  {r.renter.profileId} · {r.renter.phone}
                </div>
              </td>
              <td className={table.td}>
                {format.day(r.startDate)} → {format.day(r.endDate)}
              </td>
              <td className={`${table.td} text-right`}>{r.startMileage !== null ? format.distance(r.startMileage) : "—"}</td>
              <td className={`${table.td} text-right`}>{r.endMileage !== null ? format.distance(r.endMileage) : "On the road"}</td>
              <td className={`${table.td} text-right font-semibold text-emerald-700`}>{r.distance !== null ? `+${format.distance(r.distance)}` : "—"}</td>
              <td className={`${table.td} text-center`}>
                <RentalStatusBadge rental={r} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ServiceHistory({ vehicle }: { vehicle: VehicleDossier }) {
  const { can, format, label } = useWorkspace();
  const { builtIn: f } = useFields("costs");
  return (
    <div className="space-y-4">
      {can("costs:create") && (
        <div className="border border-brand/30 bg-brand/5 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-normal text-brand">
            <Wrench size={13} /> Log a service or cost for {vehicle.plateNumber}
          </p>
          <CostForm vehicle={vehicle} />
        </div>
      )}
      {(vehicle.costs ?? []).length === 0 ? (
        <EmptyState>No costs logged yet for {vehicle.plateNumber}.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {vehicle.costs?.map((c) => (
            <li key={c.id} className="flex flex-col justify-between gap-2 border border-line p-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-ink">{c.title}</p>
                <p className="text-xs text-muted">
                  {format.day(c.incurredAt)} · {label("costCategories", c.category)}
                  {f("serviceCenter").on && c.serviceCenter ? ` · ${c.serviceCenter}` : ""}
                  {f("odometer").on && c.odometer !== null ? ` · ${format.distance(c.odometer)}` : ""}
                </p>
                {c.bill && (
                  <div className="mt-1">
                    <FileLink file={c.bill} label="Bill" />
                  </div>
                )}
              </div>
              <p className="text-sm font-semibold text-rose-700">{format.money(c.amount)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FuelHistory({ vehicle }: { vehicle: VehicleDossier }) {
  const { can, format } = useWorkspace();
  const logs = vehicle.fuelLogs ?? [];
  return (
    <div className="space-y-4">
      {can("fuel:create") && (
        <div className="border border-amber-300 bg-amber-50/40 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-normal text-amber-900">
            <Fuel size={13} /> Log a fill-up for {vehicle.plateNumber}
          </p>
          <FuelForm vehicle={vehicle} />
        </div>
      )}
      {logs.length === 0 ? (
        <EmptyState>No fill-ups logged yet for {vehicle.plateNumber}.</EmptyState>
      ) : (
        <div className={`border border-ink/15 ${table.wrap}`}>
          <table className={table.table}>
            <thead className={table.head}>
              <tr>
                <th className={table.th}>Date</th>
                <th className={table.th}>Station</th>
                <th className={`${table.th} text-right`}>Liters</th>
                <th className={`${table.th} text-right`}>Price / L</th>
                <th className={`${table.th} text-right`}>Total</th>
                <th className={`${table.th} text-right`}>Odometer</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((f) => (
                <tr key={f.id} className={table.row}>
                  <td className={`${table.td} font-semibold`}>{format.day(f.filledAt)}</td>
                  <td className={table.td}>{f.station ?? "—"}</td>
                  <td className={`${table.td} text-right font-semibold text-amber-700`}>{format.number(f.liters)} L</td>
                  <td className={`${table.td} text-right`}>{f.pricePerLiter !== null ? format.money(f.pricePerLiter) : "—"}</td>
                  <td className={`${table.td} text-right font-semibold`}>{format.money(f.totalCost)}</td>
                  <td className={`${table.td} text-right`}>{f.odometer !== null ? format.distance(f.odometer) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Manage({ vehicle, onDeleted }: { vehicle: Vehicle; onDeleted: () => void }) {
  const { can } = useWorkspace();
  const setStatus = useTenantMutation((request, status: "AVAILABLE" | "MAINTENANCE") => request<Vehicle>("PATCH", `/vehicles/${vehicle.id}`, { status }));
  const remove = useTenantMutation((request) => request<{ deleted: boolean }>("DELETE", `/vehicles/${vehicle.id}`));

  return (
    <div className="space-y-5">
      {can("vehicles:update") && vehicle.status !== "RENTED" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-line p-4">
          <p>{vehicle.status === "MAINTENANCE" ? "In maintenance: it can't be booked or handed over." : "Available for bookings."}</p>
          <Button
            variant={vehicle.status === "MAINTENANCE" ? "success" : "outline"}
            disabled={setStatus.isPending}
            onClick={() =>
              setStatus.mutate(vehicle.status === "MAINTENANCE" ? "AVAILABLE" : "MAINTENANCE", {
                onSuccess: (saved) => toast.success(`${saved.plateNumber} is ${saved.status === "MAINTENANCE" ? "in maintenance" : "available"}`),
              })
            }
          >
            {vehicle.status === "MAINTENANCE" ? "Back in service" : "Send to maintenance"}
          </Button>
        </div>
      )}
      <ErrorNote error={setStatus.error} />
      {can("vehicles:update") && <VehicleForm vehicle={vehicle} onDone={() => undefined} />}
      {can("vehicles:delete") && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-rose-200 p-4">
          <p className="text-rose-800">Only a vehicle without rentals, costs or fuel logs can be deleted.</p>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => {
              if (!confirm(`Delete ${vehicle.plateNumber}?`)) return;
              remove.mutate(undefined, {
                onSuccess: () => {
                  toast.success(`${vehicle.plateNumber} deleted`);
                  onDeleted();
                },
              });
            }}
          >
            Delete vehicle
          </Button>
        </div>
      )}
      <ErrorNote error={remove.error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vehicle documents (compliance documents: insurance, revenue licence, etc.)
// ---------------------------------------------------------------------------

function VehicleDocuments({ vehicle }: { vehicle: VehicleDossier }) {
  const { can, config, today } = useWorkspace();
  const canEdit = can("vehicles:update");
  const docTypes = (config.lists.vehicleDocumentTypes ?? []).filter((t) => t.active);
  const uploadDoc = useFileUpload("vehicleDocument");
  const { onBusy } = useUploadsInFlight();

  // Find the existing document for a given type key (last one if multiple).
  const existingDoc = (typeKey: string) => [...(vehicle.documents ?? [])].reverse().find((d) => d.type === typeKey) ?? null;

  if (docTypes.length === 0) return <EmptyState>No document types configured for this tenant.</EmptyState>;

  return (
    <div className="space-y-4">
      {docTypes.map((docType) => (
        <DocumentCard
          key={docType.key}
          vehicleId={vehicle.id}
          docType={{ key: docType.key, label: docType.label, alertDaysBefore: docType.alertDaysBefore }}
          document={existingDoc(docType.key)}
          today={today()}
          canEdit={canEdit}
          upload={uploadDoc}
          onBusy={onBusy}
        />
      ))}
    </div>
  );
}

function DocumentCard({
  vehicleId,
  docType,
  document,
  today,
  canEdit,
  upload,
  onBusy,
}: {
  vehicleId: string;
  docType: { key: string; label: string; alertDaysBefore: number };
  document: VehicleDocument | null;
  today: string;
  canEdit: boolean;
  upload: (file: File) => Promise<UploadedFile>;
  onBusy: (busy: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [expiresAt, setExpiresAt] = useState(document?.expiresAt ?? "");

  const addDoc = useTenantMutation((request, body: unknown) =>
    request<Vehicle>("POST", `/vehicles/${vehicleId}/documents`, body),
  );
  const replaceFile = useTenantMutation((request, body: unknown) =>
    request<Vehicle>("PUT", `/vehicles/${vehicleId}/documents/${document?.id}/file`, body),
  );
  const updateDoc = useTenantMutation((request, body: unknown) =>
    request<Vehicle>("PATCH", `/vehicles/${vehicleId}/documents/${document?.id}`, body),
  );

  const status = documentExpiryStatus(document?.expiresAt, today, docType.alertDaysBefore);
  const toneClass = {
    ok: "text-emerald-700",
    warn: "text-amber-700",
    expired: "text-rose-700",
    none: "text-muted",
  }[status.tone];

  const handleReplaceFile = (file: UploadedFile | null) => {
    if (!file) return;
    if (!document) {
      addDoc.mutate(
        { type: docType.key, file },
        { onSuccess: () => toast.success(`${docType.label} file uploaded`) },
      );
    } else {
      replaceFile.mutate(
        { file },
        { onSuccess: () => toast.success(`${docType.label} file replaced`) },
      );
    }
  };

  const handleSaveDetails = () => {
    if (!document) {
      addDoc.mutate(
        { type: docType.key, ...(expiresAt ? { expiresAt } : {}) },
        {
          onSuccess: () => {
            toast.success(`${docType.label} saved`);
            setEditing(false);
          },
        },
      );
    } else {
      updateDoc.mutate(
        { expiresAt: expiresAt || null },
        {
          onSuccess: () => {
            toast.success(`${docType.label} updated`);
            setEditing(false);
          },
        },
      );
    }
  };

  return (
    <div className="rounded-md border border-line p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">{docType.label}</p>
          <p className={`text-xs font-medium ${toneClass}`}>{status.label}</p>
        </div>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={() => { setEditing((e) => !e); setExpiresAt(document?.expiresAt ?? ""); }}>
            {editing ? "Cancel" : document ? "Edit expiry" : "Add expiry"}
          </Button>
        )}
      </div>

      {document?.file && <FileLink file={document.file} label="View document" />}

      {canEdit && (
        <FilePicker
          label={document?.file ? "Replace file" : "Upload file"}
          upload={upload}
          value={null}
          onChange={handleReplaceFile}
          onBusy={onBusy}
          accept={DOCUMENT_ACCEPT}
          hint="PDF, JPG or PNG"
          compact
        />
      )}

      {editing && canEdit && (
        <div className="space-y-2 border-t border-line pt-3">
          <Field label="Expiry date">
            {(id) => (
              <Input id={id} type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            )}
          </Field>
          <ErrorNote error={addDoc.error ?? updateDoc.error} />
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="primary"
              disabled={addDoc.isPending || updateDoc.isPending}
              onClick={handleSaveDetails}
            >
              Save
            </Button>
          </div>
        </div>
      )}
      <ErrorNote error={replaceFile.error} />
    </div>
  );
}

function Metric({ label, value, note, tone = "ink" }: { label: string; value: string; note?: string; tone?: "ink" | "rose" | "amber" | "green" }) {
  const color = { ink: "text-ink", rose: "text-rose-700", amber: "text-amber-700", green: "text-emerald-700" }[tone];
  return (
    <div>
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold ${color}`}>{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}
