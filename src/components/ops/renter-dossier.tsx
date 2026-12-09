"use client";

import { AlertTriangle, CalendarRange, Car, DollarSign, History, ShieldCheck, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CustomFieldList, CustomFieldsEditor, useFields, useHasCustomValues } from "@/components/ops/fields";
import { FileLink } from "@/components/ops/files";
import { AddDocumentForm, AttachScan } from "@/components/ops/renter-forms";
import { RentalStatusBadge } from "@/components/ops/status";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, EmptyState, ErrorNote, Loading, table } from "@/components/ui/page";
import type { Compliance, Rental, Renter, RenterDossier } from "@/lib/contract";
import { useRenter, useTenantMutation } from "@/lib/queries";
import { useWorkspace } from "@/lib/workspace";

type Tab = "documents" | "rentals" | "previousVehicles" | "priceHistory" | "hiredVehicles" | "deposit";

/** What a renter lacks, in words, using the config's document labels. */
export function useComplianceText() {
  const { label } = useWorkspace();
  return (compliance: Compliance) =>
    [...compliance.missingDocuments.map((key) => label("documentTypes", key)), ...(compliance.needsPermit ? ["a driving permit"] : [])].join(", ");
}

/** A renter's profile dossier: contact details, summary stats, and tabbed history/documents. */
export function RenterDossierDialog({ renterId, onClose }: { renterId: string; onClose: () => void }) {
  const { data, error, isPending } = useRenter(renterId);
  return (
    <Dialog open onClose={onClose} title={data?.fullName ?? "Renter"} eyebrow={data ? `Renter profile // ${data.profileId}` : "Renter profile"} width="lg">
      {isPending && <Loading />}
      <ErrorNote error={error} />
      {data && <RenterDetails renter={data} />}
    </Dialog>
  );
}

function vehicleLabel(rental: Rental): string {
  if (rental.vehicle) {
    return `${rental.vehicle.make} ${rental.vehicle.model}`;
  }
  const requested = `${rental.requestedMake ?? ""} ${rental.requestedModel ?? ""}`.trim();
  return requested || "Unassigned";
}

function RenterDetails({ renter }: { renter: RenterDossier }) {
  const { can, canSeeBookingPricing, format } = useWorkspace();
  const missingText = useComplianceText();
  const { builtIn: f, custom: customFields } = useFields("renters");
  const hasCustomValues = useHasCustomValues("renters", renter.customFields);
  const canEdit = can("renters:update") && (customFields.length > 0 || f("notes").on);
  const [editing, setEditing] = useState(false);

  const rentals = renter.rentals ?? [];
  const hasRentalsAccess = renter.rentals !== null;
  const previousRentals = rentals.filter((r) => r.status === "COMPLETED" && r.vehicle !== null);
  const hiredVehicles = summarizeHiredVehicles(rentals);
  const depositRentals = rentals.filter((r) => r.depositAmount !== undefined);

  const tabs: Array<{ key: Tab; label: string; icon: ReactNode; show: boolean }> = [
    { key: "documents", label: `Documents (${renter.documents.length})`, icon: <ShieldCheck size={14} />, show: true },
    { key: "rentals", label: `Rentals (${rentals.length})`, icon: <CalendarRange size={14} />, show: hasRentalsAccess },
    { key: "previousVehicles", label: `Past Hires (${previousRentals.length})`, icon: <History size={14} />, show: hasRentalsAccess },
    { key: "priceHistory", label: "Price History", icon: <DollarSign size={14} />, show: hasRentalsAccess && canSeeBookingPricing },
    { key: "hiredVehicles", label: `Vehicles (${hiredVehicles.length})`, icon: <Car size={14} />, show: hasRentalsAccess },
    { key: "deposit", label: `Deposits (${depositRentals.length})`, icon: <Wallet size={14} />, show: hasRentalsAccess && canSeeBookingPricing },
  ];
  const visible = tabs.filter((t) => t.show);
  const [tab, setTab] = useState<Tab | undefined>(visible[0]?.key);

  const details: Array<[string, string]> = [
    [f("phone").label, renter.phone],
    ...(f("email").on && renter.email ? [[f("email").label, renter.email] as [string, string]] : []),
    ...(f("address").on && renter.address ? [[f("address").label, renter.address] as [string, string]] : []),
    ...(f("residentType").on ? [[f("residentType").label, renter.residentType === "tourist" ? "Tourist" : "Resident"] as [string, string]] : []),
    ...(f("country").on && renter.country ? [[f("country").label, renter.country] as [string, string]] : []),
    ...(f("emergencyContact").on && renter.emergencyContact
      ? [
          [
            f("emergencyContact").label,
            [renter.emergencyContact.name, renter.emergencyContact.phone, renter.emergencyContact.relation].filter(Boolean).join(" · "),
          ] as [string, string],
        ]
      : []),
    ...(f("notes").on && renter.notes ? [[f("notes").label, renter.notes] as [string, string]] : []),
    ["Registered", `${format.dateTime(renter.createdAt)} · ${renter.source === "ONLINE" ? "guest portal" : "counter"}`],
  ];

  const totalBilled = rentals.reduce((sum, r) => sum + (r.status === "CANCELLED" ? 0 : (r.totalAmount ?? 0)), 0);
  const totalPaid = rentals.reduce((sum, r) => sum + r.paidAmount, 0);
  const heldDeposits = depositRentals.reduce((sum, r) => sum + (!r.depositRefunded && r.status !== "CANCELLED" ? (r.depositAmount ?? 0) : 0), 0);

  return (
    <div className="space-y-5">
      {!renter.compliance.ok && (
        <p className="flex items-center gap-2 border border-rose-300 bg-rose-50 p-3 font-semibold text-rose-800">
          <AlertTriangle size={14} /> Missing {missingText(renter.compliance)}. Check before handing over a vehicle.
        </p>
      )}

      <dl className="grid gap-x-6 gap-y-2 border border-line bg-paper p-4 sm:grid-cols-3">
        {details.map(([labelText, value]) => (
          <div key={labelText}>
            <dt className="text-xs font-semibold tracking-normal text-muted">{labelText}</dt>
            <dd className="whitespace-pre-line text-ink">{value}</dd>
          </div>
        ))}
        <CustomFieldList section="renters" values={renter.customFields} />
      </dl>

      {(hasCustomValues || canEdit) && (
        <div className="space-y-2 border border-line p-3">
          {canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditing((on) => !on)}>
                {editing ? "Close" : "Edit details"}
              </Button>
              {editing && <CustomFieldsEditor section="renters" url={`/renters/${renter.id}`} values={renter.customFields} notes={renter.notes} onDone={() => setEditing(false)} />}
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 border border-line bg-[#F8F8F9] p-4 text-center sm:grid-cols-4">
        <Metric label="Rentals" value={`${renter.rentalsCount}`} note={hasRentalsAccess ? `${rentals.length} total records` : undefined} />
        <Metric label="Vehicles hired" value={`${hiredVehicles.length}`} note={hasRentalsAccess ? `${previousRentals.length} completed` : undefined} />
        {canSeeBookingPricing && <Metric label="Total billed" value={format.money(totalBilled)} note={`${format.money(totalPaid)} paid`} tone="green" />}
        {canSeeBookingPricing && <Metric label="Held deposits" value={format.money(heldDeposits)} note={`${depositRentals.length} deposit records`} tone="amber" />}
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

      {tab === "documents" && <IdentityDocumentsTab renter={renter} />}
      {tab === "rentals" && hasRentalsAccess && <RentalsTab renter={renter} rentals={rentals} />}
      {tab === "previousVehicles" && hasRentalsAccess && <PreviouslyHiredVehiclesTab rentals={previousRentals} />}
      {tab === "priceHistory" && hasRentalsAccess && canSeeBookingPricing && <PriceHistoryTab rentals={rentals} />}
      {tab === "hiredVehicles" && hasRentalsAccess && <HiredVehiclesTab vehicles={hiredVehicles} />}
      {tab === "deposit" && hasRentalsAccess && canSeeBookingPricing && <VehicleDepositTab rentals={depositRentals} />}
    </div>
  );
}

function IdentityDocumentsTab({ renter }: { renter: RenterDossier }) {
  const { can, label } = useWorkspace();
  const verify = useTenantMutation((request, documentId: string) => request<Renter>("POST", `/renters/${renter.id}/documents/${documentId}/verify`));

  return (
    <div className="space-y-4">
      {renter.documents.length === 0 ? (
        <EmptyState>No identity documents recorded.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {renter.documents.map((d) => (
            <li key={d.id} className={`flex items-center justify-between gap-3 border p-3 ${d.verified ? "border-emerald-300 bg-emerald-50/50" : "border-amber-300 bg-amber-50/50"}`}>
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className={d.verified ? "text-emerald-700" : "text-amber-600"} />
                <div>
                  <p className="font-semibold text-ink">{label("documentTypes", d.type)}</p>
                  <p className="text-xs text-muted">
                    {d.number ?? "No number"}
                    {d.verified && d.verifiedBy ? ` · checked by ${d.verifiedBy.name}` : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    {d.file ? <FileLink file={d.file} label="View scan" /> : <span className="text-xs text-muted italic">No scan</span>}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                {d.verified ? (
                  <Badge tone="green">Verified</Badge>
                ) : can("renters:documents:verify") ? (
                  <Button size="sm" variant="success" disabled={verify.isPending} onClick={() => verify.mutate(d.id, { onSuccess: () => toast.success("Document verified") })}>
                    Mark verified
                  </Button>
                ) : (
                  <Badge tone="amber">Not verified</Badge>
                )}
                {can("renters:update") && <AttachScan renter={renter} document={d} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={verify.error} />
      {can("renters:update") && (
        <div className="border border-brand/30 bg-brand/5 p-3">
          <p className="mb-2 text-xs font-semibold tracking-normal text-brand">Add a document</p>
          <AddDocumentForm renter={renter} />
        </div>
      )}
    </div>
  );
}

function RentalsTab({ renter, rentals }: { renter: RenterDossier; rentals: Rental[] }) {
  const { format } = useWorkspace();
  if (rentals.length === 0) return <EmptyState>No rentals yet for {renter.fullName}.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Contract</th>
            <th className={table.th}>Vehicle</th>
            <th className={table.th}>Dates</th>
            <th className={`${table.th} text-right`}>Days</th>
            <th className={`${table.th} text-center`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => (
            <tr key={r.id} className={table.row}>
              <td className={`${table.td} font-semibold`}>{r.code}</td>
              <td className={table.td}>
                <div className="font-semibold text-ink">{vehicleLabel(r)}</div>
                <div className="text-xs text-muted">{r.vehicle?.plateNumber ?? "Pending plate"}</div>
              </td>
              <td className={table.td}>
                {format.day(r.startDate)} → {format.day(r.endDate)}
              </td>
              <td className={`${table.td} text-right`}>{r.totalDays}</td>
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

function PreviouslyHiredVehiclesTab({ rentals }: { rentals: Rental[] }) {
  const { format } = useWorkspace();
  if (rentals.length === 0) return <EmptyState>No previously hired vehicles yet.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Vehicle</th>
            <th className={table.th}>Plate</th>
            <th className={table.th}>Contract</th>
            <th className={table.th}>Hire period</th>
            <th className={table.th}>Returned</th>
            <th className={`${table.th} text-right`}>Driven</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => (
            <tr key={r.id} className={table.row}>
              <td className={`${table.td} font-semibold text-ink`}>{vehicleLabel(r)}</td>
              <td className={`${table.td} font-semibold text-brand`}>{r.vehicle?.plateNumber ?? "—"}</td>
              <td className={table.td}>{r.code}</td>
              <td className={table.td}>
                {format.day(r.startDate)} → {format.day(r.endDate)}
              </td>
              <td className={table.td}>{r.actualReturnDate ? format.dateTime(r.actualReturnDate) : format.day(r.endDate)}</td>
              <td className={`${table.td} text-right font-semibold text-emerald-700`}>{r.distance !== null ? format.distance(r.distance) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PriceHistoryTab({ rentals }: { rentals: Rental[] }) {
  const { format } = useWorkspace();
  if (rentals.length === 0) return <EmptyState>No price history yet.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Contract</th>
            <th className={table.th}>Vehicle</th>
            <th className={table.th}>Dates</th>
            <th className={`${table.th} text-right`}>Daily rate</th>
            <th className={`${table.th} text-right`}>Days</th>
            <th className={`${table.th} text-right`}>Total</th>
            <th className={`${table.th} text-right`}>Paid</th>
            <th className={`${table.th} text-right`}>Balance</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => {
            const days = r.billableDays ?? r.totalDays;
            const balance = r.balance ?? 0;
            return (
              <tr key={r.id} className={table.row}>
                <td className={`${table.td} font-semibold`}>{r.code}</td>
                <td className={table.td}>
                  <div className="font-semibold text-ink">{vehicleLabel(r)}</div>
                  {r.vehicle?.plateNumber && <div className="text-xs text-muted">{r.vehicle.plateNumber}</div>}
                </td>
                <td className={table.td}>
                  {format.day(r.startDate)} → {format.day(r.endDate)}
                </td>
                <td className={`${table.td} text-right`}>{r.dailyRate !== undefined ? format.money(r.dailyRate) : "—"}</td>
                <td className={`${table.td} text-right`}>{days}</td>
                <td className={`${table.td} text-right font-semibold`}>{r.totalAmount !== undefined ? format.money(r.totalAmount) : "—"}</td>
                <td className={`${table.td} text-right text-emerald-700`}>{format.money(r.paidAmount)}</td>
                <td className={`${table.td} text-right font-semibold ${balance > 0 ? "text-rose-700" : "text-muted"}`}>
                  {r.balance !== undefined ? format.money(balance) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface HiredVehicleSummary {
  key: string;
  name: string;
  plateNumber: string | null;
  hireCount: number;
  totalDays: number;
  lastStartDate: string;
  latestRental: Rental;
}

function summarizeHiredVehicles(rentals: Rental[]): HiredVehicleSummary[] {
  const map = new Map<string, HiredVehicleSummary>();
  for (const r of rentals) {
    if (r.status === "CANCELLED") continue;
    const key = r.vehicle ? r.vehicle.id : `class:${r.requestedMake ?? ""}:${r.requestedModel ?? ""}`;
    const existing = map.get(key);
    if (existing) {
      existing.hireCount += 1;
      existing.totalDays += r.totalDays;
      if (r.startDate > existing.lastStartDate) {
        existing.lastStartDate = r.startDate;
        existing.latestRental = r;
      }
    } else {
      map.set(key, {
        key,
        name: vehicleLabel(r),
        plateNumber: r.vehicle?.plateNumber ?? null,
        hireCount: 1,
        totalDays: r.totalDays,
        lastStartDate: r.startDate,
        latestRental: r,
      });
    }
  }
  return Array.from(map.values());
}

function HiredVehiclesTab({ vehicles }: { vehicles: HiredVehicleSummary[] }) {
  const { format } = useWorkspace();
  if (vehicles.length === 0) return <EmptyState>No vehicles hired yet.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Vehicle</th>
            <th className={table.th}>Plate</th>
            <th className={`${table.th} text-right`}>Times hired</th>
            <th className={`${table.th} text-right`}>Total days</th>
            <th className={table.th}>Last hired</th>
            <th className={`${table.th} text-center`}>Latest status</th>
          </tr>
        </thead>
        <tbody>
          {vehicles.map((v) => (
            <tr key={v.key} className={table.row}>
              <td className={`${table.td} font-semibold text-ink`}>{v.name}</td>
              <td className={`${table.td} font-semibold text-brand`}>{v.plateNumber ?? "Unassigned"}</td>
              <td className={`${table.td} text-right font-semibold`}>{v.hireCount}</td>
              <td className={`${table.td} text-right`}>{v.totalDays}</td>
              <td className={table.td}>{format.day(v.lastStartDate)}</td>
              <td className={`${table.td} text-center`}>
                <RentalStatusBadge rental={v.latestRental} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VehicleDepositTab({ rentals }: { rentals: Rental[] }) {
  const { format } = useWorkspace();
  if (rentals.length === 0) return <EmptyState>No vehicle deposits recorded.</EmptyState>;
  return (
    <div className={`border border-ink/15 ${table.wrap}`}>
      <table className={table.table}>
        <thead className={table.head}>
          <tr>
            <th className={table.th}>Contract</th>
            <th className={table.th}>Vehicle</th>
            <th className={table.th}>Dates</th>
            <th className={`${table.th} text-right`}>Deposit amount</th>
            <th className={`${table.th} text-center`}>Deposit status</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => {
            const amount = r.depositAmount ?? 0;
            return (
              <tr key={r.id} className={table.row}>
                <td className={`${table.td} font-semibold`}>{r.code}</td>
                <td className={table.td}>
                  <div className="font-semibold text-ink">{vehicleLabel(r)}</div>
                  {r.vehicle?.plateNumber && <div className="text-xs text-muted">{r.vehicle.plateNumber}</div>}
                </td>
                <td className={table.td}>
                  {format.day(r.startDate)} → {format.day(r.endDate)}
                </td>
                <td className={`${table.td} text-right font-semibold`}>{format.money(amount)}</td>
                <td className={`${table.td} text-center`}>
                  {amount === 0 ? (
                    <Badge tone="neutral">No deposit</Badge>
                  ) : r.depositRefunded ? (
                    <Badge tone="green">Refunded</Badge>
                  ) : r.status === "CANCELLED" ? (
                    <Badge tone="neutral">Cancelled</Badge>
                  ) : (
                    <Badge tone="amber">Held</Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "green" | "rose" | "amber" }) {
  const color = tone === "green" ? "text-emerald-700" : tone === "rose" ? "text-rose-700" : tone === "amber" ? "text-amber-700" : "text-ink";
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 text-base font-semibold tracking-tight ${color}`}>{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}
