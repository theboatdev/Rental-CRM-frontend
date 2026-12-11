"use client";

import { AlertTriangle, ArrowUpRight, Building2, Car, Fuel, Plus, Users, Wrench } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useListColumns } from "@/components/ops/fields";
import { VehicleDossierDialog } from "@/components/ops/vehicle-dossier";
import { VehicleForm } from "@/components/ops/vehicle-form";
import { FUEL_LABELS, TRANSMISSION_LABELS, VehicleStatusBadge } from "@/components/ops/status";
import { useVehicleFilters, VehicleFilterBar } from "@/components/ops/vehicle-filters";
import { ModuleGate } from "@/components/shell/module-gate";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState, ErrorNote, Loading, PageHeader } from "@/components/ui/page";
import { GRID_PAGE_SIZES, Pagination, usePagination } from "@/components/ui/pagination";
import type { VehicleWithStats } from "@/lib/contract";
import { useVehicles } from "@/lib/queries";
import { vehicleDocumentAlert } from "@/lib/vehicle-documents";
import { filterVehicles, isFiltering, type FilterSelections } from "@/lib/vehicle-filters";
import { useWorkspace } from "@/lib/workspace";

export default function VehiclesPage() {
  return (
    <ModuleGate module="vehicles" permission="vehicles:read">
      <Suspense fallback={<Loading />}>
        <Vehicles />
      </Suspense>
    </ModuleGate>
  );
}

const NO_VEHICLES: VehicleWithStats[] = [];

/**
 * The fleet, with a search box and the filters the config turns on. `?open=<id>`
 * opens a vehicle's dossier (linked from the dashboard); search and filters
 * live in state, so opening a dossier keeps them.
 */
function Vehicles() {
  const { can, config } = useWorkspace();
  const vehicles = useVehicles();
  const params = useSearchParams();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const openId = params.get("open");
  const open = (id: string | null) => router.replace(id ? `/vehicles?open=${id}` : "/vehicles", { scroll: false });
  const count = vehicles.data?.length ?? 0;
  const all = vehicles.data ?? NO_VEHICLES;
  const [query, setQuery] = useState("");
  const [selections, setSelections] = useState<FilterSelections>({});
  const filters = useVehicleFilters(all);
  const filtering = isFiltering(query, selections);
  const shown = filtering ? filterVehicles(all, filters, query, selections) : all;
  // Whole rows of 3 cards a page; new search text or filters go back to page 1.
  const paged = usePagination(shown, { resetKey: JSON.stringify([query.trim(), selections]), pageSizes: GRID_PAGE_SIZES, initialPageSize: 24 });
  const clear = () => {
    setQuery("");
    setSelections({});
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Fleet · ${count} of ${config.limits.maxVehicles} vehicles`}
        title="Vehicles"
        actions={
          can("vehicles:create") && (
            <Button variant="dark" onClick={() => setAdding(true)} disabled={count >= config.limits.maxVehicles} title={count >= config.limits.maxVehicles ? "Your plan's vehicle limit is reached" : undefined}>
              <Plus size={14} /> Add vehicle
            </Button>
          )
        }
      />
      {vehicles.isPending && <Loading />}
      <ErrorNote error={vehicles.error} />
      {vehicles.data?.length === 0 && <EmptyState>No vehicles yet. Add the first one to start taking bookings.</EmptyState>}
      {count > 0 && (
        <VehicleFilterBar
          filters={filters}
          query={query}
          onQueryChange={setQuery}
          selections={selections}
          onSelectionsChange={setSelections}
          vehicles={all}
          shown={shown.length}
          onClear={clear}
          filtering={filtering}
        />
      )}
      {count > 0 && shown.length === 0 && (
        <EmptyState>
          No vehicles match these filters.{" "}
          <button type="button" onClick={clear} className="font-semibold text-brand underline">
            Clear them
          </button>
        </EmptyState>
      )}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {paged.rows.map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} onOpen={() => open(vehicle.id)} />)}
      </div>
      {shown.length > 0 && <Pagination paged={paged} noun="vehicles" className="rounded-lg border border-line bg-panel" />}

      {adding && (
        <Dialog open onClose={() => setAdding(false)} title="Add a vehicle to the fleet" eyebrow="Fleet" width="sm">
          <VehicleForm
            onDone={(saved) => {
              setAdding(false);
              open(saved.id);
            }}
          />
        </Dialog>
      )}
      {openId && <VehicleDossierDialog vehicleId={openId} onClose={() => open(null)} />}
    </div>
  );
}

const NATIVE_FIELDS = ["plateNumber", "make", "model", "year", "transmission", "fuelType", "dailyRate", "secondaryDailyRate", "depositAmount", "mileage", "thumbnail"];

function VehicleCard({ vehicle, onOpen }: { vehicle: VehicleWithStats; onOpen: () => void }) {
  const { format, config, today, canSeeBookingPricing } = useWorkspace();
  // The card shows these built-in fields in its own way; the config decides whether each one shows.
  const { listed, columns } = useListColumns<VehicleWithStats>("vehicles", NATIVE_FIELDS);
  const { stats } = vehicle;
  const docAlert = vehicleDocumentAlert(vehicle.documents, config, today());
  const isThirdParty = Boolean(config.modules.vehicles.thirdPartyVehicles) && vehicle.ownership === "THIRD_PARTY";
  const secondary =
    canSeeBookingPricing && listed("secondaryDailyRate") && vehicle.secondaryDailyRate != null
      ? format.secondaryMoney(vehicle.secondaryDailyRate)
      : null;
  const specs = [listed("transmission") && TRANSMISSION_LABELS[vehicle.transmission], listed("fuelType") && FUEL_LABELS[vehicle.fuelType]].filter(Boolean);
  const figures = [
    listed("mileage") && format.distance(vehicle.mileage),
    canSeeBookingPricing && listed("depositAmount") && vehicle.depositAmount != null && `deposit ${format.money(vehicle.depositAmount)}`,
    secondary && `${secondary}/day`,
  ].filter(Boolean);
  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-lg border border-line bg-panel">
      <div>
        <div className="relative h-44 overflow-hidden border-b border-line bg-paper">
          {listed("thumbnail") && vehicle.thumbnail ? (
            // Vehicle photos are Cloudinary links, or https URLs typed in before photo uploads, so they aren't routed through next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vehicle.thumbnail} alt={`${vehicle.make} ${vehicle.model}`} className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center text-muted/40">
              <Car size={48} />
            </div>
          )}
          <span className="absolute top-3 left-3 rounded bg-panel/95 px-2 py-1 font-mono text-xs font-semibold tracking-normal text-ink">{vehicle.plateNumber}</span>
          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            {docAlert && (
              <span
                title={docAlert.title}
                className={`inline-flex size-7 items-center justify-center rounded-full shadow-sm ${
                  docAlert.tone === "expired" ? "bg-rose-600 text-white" : "bg-amber-500 text-white"
                }`}
              >
                <AlertTriangle size={14} strokeWidth={2.5} aria-hidden />
                <span className="sr-only">{docAlert.title}</span>
              </span>
            )}
            <VehicleStatusBadge status={vehicle.status} />
          </div>
          {isThirdParty && (
            <span
              title="Third-party supplier vehicle"
              className="absolute bottom-2 left-3 inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-1 text-xs font-semibold text-white shadow-sm"
            >
              <Building2 size={12} aria-hidden />
              Third-party
            </span>
          )}
          {specs.length > 0 && <span className="absolute right-3 bottom-2 bg-black/75 px-1.5 py-0.5 font-sans text-xs text-white/90">{specs.join(" · ")}</span>}
        </div>
        <div className="space-y-3 p-5">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-base font-semibold tracking-tight text-ink">
                {vehicle.make} {vehicle.model}
                {listed("year") && vehicle.year !== null ? ` (${vehicle.year})` : ""}
              </h3>
              {canSeeBookingPricing && vehicle.dailyRate != null && (
                <span className="text-sm font-semibold whitespace-nowrap text-ink">{format.money(vehicle.dailyRate)}/day</span>
              )}
            </div>
            {figures.length > 0 && <p className="mt-0.5 font-sans text-xs text-muted">{figures.join(" · ")}</p>}
            {columns.length > 0 && (
              <p className="mt-0.5 font-sans text-xs text-muted">{columns.map((column) => `${column.label}: ${column.cell(vehicle)}`).join(" · ")}</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-xs">
            <Figure label="Renters" icon={<Users size={12} className="text-muted" />}>
              {stats.renters} ({stats.trips} trips)
            </Figure>
            {stats.serviceCosts !== undefined && (
              <Figure label="Service costs" icon={<Wrench size={12} className="text-muted" />}>
                {format.money(stats.serviceCosts)}
              </Figure>
            )}
            {stats.fuelLiters !== undefined && (
              <Figure label="Fuel" icon={<Fuel size={12} className="text-muted" />}>
                {format.number(stats.fuelLiters)} L
              </Figure>
            )}
            {stats.profit !== undefined && (
              <Figure label="Net profit">
                <span className={stats.profit >= 0 ? "text-emerald-700" : "text-rose-700"}>{format.money(stats.profit)}</span>
              </Figure>
            )}
          </dl>
        </div>
      </div>
      <div className="p-5 pt-0">
        <Button variant="outline" className="w-full py-2.5" onClick={onOpen}>
          View vehicle <ArrowUpRight size={13} />
        </Button>
      </div>
    </article>
  );
}

function Figure({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex items-center gap-1 font-semibold text-ink">
        {icon}
        {children}
      </dd>
    </div>
  );
}
