"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFields } from "@/components/ops/fields";
import { FUEL_LABELS, OWNERSHIP_LABELS, TRANSMISSION_LABELS, VEHICLE_LABELS } from "@/components/ops/status";
import { Checkbox } from "@/components/ui/field";
import { VEHICLE_FILTERS, type VehicleFilter, type VehicleWithStats } from "@/lib/contract";
import { vehicleDocumentAlert } from "@/lib/vehicle-documents";
import type { FilterOption, FilterSelections, VehicleFilterDef } from "@/lib/vehicle-filters";
import { useWorkspace } from "@/lib/workspace";

const optionsOf = (labels: Record<string, string>): FilterOption[] => Object.entries(labels).map(([value, label]) => ({ value, label }));

const DOCUMENT_ALERT_OPTIONS: FilterOption[] = [
  { value: "expired", label: "Expired" },
  { value: "warn", label: "Expiring soon" },
  { value: "none", label: "No alerts" },
];

/**
 * The filters this tenant's fleet tab offers, in config order
 * (`modules.vehicles.filters`). A filter that can't apply is left out: a
 * built-in field that's off, ownership without third-party tracking, make
 * with a one-make fleet, document alerts without document types, and custom
 * fields that are off or no longer a choice list or yes/no.
 */
export function useVehicleFilters(vehicles: VehicleWithStats[]): VehicleFilterDef[] {
  const { config, today } = useWorkspace();
  const fields = useFields("vehicles");
  const day = today();

  // Cheap to work out, and useFields gives new objects each render, so it isn't memoised.
  const settings = config.modules.vehicles.filters ?? { builtIn: VEHICLE_FILTERS, customFields: [] };
  const label = (key: string, fallback: string) => (config.fields.vehicles.builtIn[key] ? fields.builtIn(key).label : fallback);

  const builtIn = (filter: VehicleFilter): VehicleFilterDef | null => {
    switch (filter) {
      case "status":
        return { key: filter, label: "Availability", options: optionsOf(VEHICLE_LABELS), valuesOf: (v) => [v.status] };
      case "transmission":
        if (!fields.builtIn("transmission").on) return null;
        return { key: filter, label: label("transmission", "Transmission"), options: optionsOf(TRANSMISSION_LABELS), valuesOf: (v) => [v.transmission] };
      case "fuelType":
        if (!fields.builtIn("fuelType").on) return null;
        return { key: filter, label: label("fuelType", "Fuel"), options: optionsOf(FUEL_LABELS), valuesOf: (v) => [v.fuelType] };
      case "ownership":
        if (!config.modules.vehicles.thirdPartyVehicles || !fields.builtIn("ownership").on) return null;
        return { key: filter, label: label("ownership", "Ownership"), options: optionsOf(OWNERSHIP_LABELS), valuesOf: (v) => [v.ownership] };
      case "make": {
        // Makes as typed, grouped case-insensitively; the first spelling seen labels the group.
        const makes = new Map<string, string>();
        for (const v of vehicles) {
          const key = v.make.trim().toLowerCase();
          if (key && !makes.has(key)) makes.set(key, v.make.trim());
        }
        if (makes.size < 2) return null;
        const options = [...makes].map(([value, text]) => ({ value, label: text })).sort((a, b) => a.label.localeCompare(b.label));
        return { key: filter, label: label("make", "Make"), options, valuesOf: (v) => [v.make.trim().toLowerCase()] };
      }
      case "documentAlerts":
        if (!(config.lists.vehicleDocumentTypes ?? []).length) return null;
        return {
          key: filter,
          label: "Document alerts",
          options: DOCUMENT_ALERT_OPTIONS,
          valuesOf: (v) => [vehicleDocumentAlert(v.documents, config, day)?.tone ?? "none"],
        };
    }
  };

  const custom = settings.customFields.flatMap((key): VehicleFilterDef[] => {
    const field = fields.custom.find((f) => f.key === key);
    if (field?.type === "select") {
      const options = field.options.filter((o) => o.active).map((o) => ({ value: o.key, label: o.label }));
      return [{ key: `custom:${key}`, label: field.label, options, valuesOf: (v) => (v.customFields[key] != null ? [String(v.customFields[key])] : []) }];
    }
    if (field?.type === "boolean") {
      const options = [
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ];
      return [{ key: `custom:${key}`, label: field.label, options, valuesOf: (v) => [v.customFields[key] === true ? "yes" : "no"] }];
    }
    return [];
  });

  return [...settings.builtIn.map(builtIn).filter((f): f is VehicleFilterDef => f !== null), ...custom];
}

/** The fleet tab's search box and filter menus, with the match count and a way to clear them. */
export function VehicleFilterBar({
  filters,
  query,
  onQueryChange,
  selections,
  onSelectionsChange,
  vehicles,
  shown,
  onClear,
  filtering,
}: {
  filters: VehicleFilterDef[];
  query: string;
  onQueryChange: (query: string) => void;
  selections: FilterSelections;
  onSelectionsChange: (selections: FilterSelections) => void;
  /** The whole fleet, for each option's count. */
  vehicles: VehicleWithStats[];
  shown: number;
  onClear: () => void;
  filtering: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-60 flex-1 sm:max-w-sm">
          <span className="sr-only">Search vehicles</span>
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search by plate, make or model"
            className="min-h-10 w-full rounded-md border border-line bg-panel py-2 pr-3 pl-9 font-sans text-base text-ink placeholder:text-muted/70 sm:text-sm"
          />
        </label>
        {filters.map((filter) => (
          <FilterMenu
            key={filter.key}
            filter={filter}
            vehicles={vehicles}
            selected={selections[filter.key] ?? []}
            onChange={(values) => onSelectionsChange({ ...selections, [filter.key]: values })}
          />
        ))}
      </div>
      {filtering && (
        <div className="flex items-center gap-3 font-sans text-xs text-muted">
          <span>
            Showing {shown} of {vehicles.length} vehicles
          </span>
          <button type="button" onClick={onClear} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
            <X size={12} aria-hidden /> Clear all
          </button>
        </div>
      )}
    </div>
  );
}

/** One filter as a button that opens a list of checkboxes. Closes on a click outside or Escape. */
function FilterMenu({
  filter,
  vehicles,
  selected,
  onChange,
}: {
  filter: VehicleFilterDef;
  vehicles: VehicleWithStats[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const vehicle of vehicles) for (const value of filter.valuesOf(vehicle)) result.set(value, (result.get(value) ?? 0) + 1);
    return result;
  }, [vehicles, filter]);

  const active = selected.length > 0;
  const toggle = (value: string, on: boolean) => onChange(on ? [...selected, value] : selected.filter((v) => v !== value));

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 py-2 font-sans text-xs font-semibold ${
          active ? "border-ink bg-ink text-white" : "border-ink/15 bg-panel text-muted hover:text-ink"
        }`}
      >
        {filter.label}
        {active && <span className="rounded-full bg-white/20 px-1.5 text-[11px]">{selected.length}</span>}
        <ChevronDown size={13} aria-hidden />
      </button>
      {open && (
        <div className="absolute left-0 z-20 mt-1 min-w-52 space-y-2 rounded-md border border-line bg-panel p-3 shadow-lg">
          {filter.options.length === 0 && <p className="text-xs text-muted">No options</p>}
          {filter.options.map((option) => (
            <Checkbox
              key={option.value}
              checked={selected.includes(option.value)}
              onChange={(on) => toggle(option.value, on)}
              label={
                <span className="flex w-full justify-between gap-3">
                  <span>{option.label}</span>
                  <span className="text-muted">{counts.get(option.value) ?? 0}</span>
                </span>
              }
            />
          ))}
          {active && (
            <button type="button" onClick={() => onChange([])} className="pt-1 text-xs font-semibold text-brand hover:underline">
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
