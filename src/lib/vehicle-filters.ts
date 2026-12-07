import type { VehicleWithStats } from "./contract";

/**
 * The fleet tab's search and filters, as plain functions. Which filters a
 * tenant gets, and their options, come from `useVehicleFilters`
 * (components/ops/vehicle-filters.tsx); this file only matches vehicles.
 */

export interface FilterOption {
  value: string;
  label: string;
}

export interface VehicleFilterDef {
  key: string;
  label: string;
  options: FilterOption[];
  /** The option values this vehicle matches. */
  valuesOf: (vehicle: VehicleWithStats) => string[];
}

/** Selected option values, by filter key. A filter with nothing selected doesn't restrict. */
export type FilterSelections = Record<string, string[]>;

/** Lower case, letters and digits only: "NW CBV-0294" and "nw cbv0294" compare equal. */
const compact = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Whether a vehicle matches the search box. Every word typed must appear in
 * the plate (spaces and dashes ignored), the make or the model, so
 * "cbv0294", "CBV 0294" and "toyota yaris" all work.
 */
export function matchesSearch(vehicle: Pick<VehicleWithStats, "plateNumber" | "make" | "model">, query: string): boolean {
  const words = query.trim().split(/\s+/).map(compact).filter(Boolean);
  if (words.length === 0) return true;
  const plate = compact(vehicle.plateNumber);
  const name = `${compact(vehicle.make)} ${compact(vehicle.model)}`;
  return words.every((word) => plate.includes(word) || name.includes(word));
}

/** True when anything narrows the list. */
export const isFiltering = (query: string, selections: FilterSelections) =>
  query.trim() !== "" || Object.values(selections).some((values) => values.length > 0);

/**
 * The vehicles that match the search and every filter. Within a filter any
 * selected option matches; across filters all must match.
 */
export function filterVehicles(
  vehicles: VehicleWithStats[],
  filters: VehicleFilterDef[],
  query: string,
  selections: FilterSelections,
): VehicleWithStats[] {
  const active = filters
    .map((filter) => ({ filter, selected: new Set(selections[filter.key] ?? []) }))
    .filter(({ selected }) => selected.size > 0);
  return vehicles.filter(
    (vehicle) => matchesSearch(vehicle, query) && active.every(({ filter, selected }) => filter.valuesOf(vehicle).some((value) => selected.has(value))),
  );
}
