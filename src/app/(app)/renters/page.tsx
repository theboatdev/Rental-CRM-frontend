"use client";

import { AlertTriangle, Eye, Plus, Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useFields, useListColumns } from "@/components/ops/fields";
import { RenterDossierDialog, useComplianceText } from "@/components/ops/renter-dossier";
import { RenterForm } from "@/components/ops/renter-forms";
import { ModuleGate } from "@/components/shell/module-gate";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, EmptyState, ErrorNote, Loading, PageHeader, Panel, table } from "@/components/ui/page";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { RENTER_FILTERS, type Renter, type RenterFilter } from "@/lib/contract";
import { useRenters } from "@/lib/queries";
import { useWorkspace } from "@/lib/workspace";

export default function RentersPage() {
  return (
    <ModuleGate module="renters" permission="renters:read">
      <Suspense fallback={<Loading />}>
        <Renters />
      </Suspense>
    </ModuleGate>
  );
}

const CHIP_FILTERS: Array<{ key: Exclude<RenterFilter, "nationality">; label: string; pricingOnly?: boolean }> = [
  { key: "active", label: "Active" },
  { key: "inactive", label: "Inactive" },
  { key: "currentlyHired", label: "Currently hired" },
  { key: "repeatClients", label: "Repeat clients" },
  { key: "outstandingBalance", label: "Outstanding balance", pricingOnly: true },
  { key: "depositHeld", label: "Deposit held", pricingOnly: true },
];

/** Renter profiles. `?open=<id>` opens one (linked from dashboard alerts). */
function Renters() {
  const { can, canSeeBookingPricing, config, label } = useWorkspace();
  const renters = useRenters();
  const params = useSearchParams();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [nationality, setNationality] = useState("");
  const [activeChips, setActiveChips] = useState<Set<Exclude<RenterFilter, "nationality">>>(() => new Set());
  const missingText = useComplianceText();
  const { builtIn: f } = useFields("renters");
  // The table shows these built-in fields in its own way; the config decides whether each one shows.
  const { listed, columns } = useListColumns<Renter>("renters", ["fullName", "phone", "email", "residentType", "country", "documents"]);
  const showType = listed("residentType") || listed("country");
  const openId = params.get("open");
  const open = (id: string | null) => router.replace(id ? `/renters?open=${id}` : "/renters", { scroll: false });

  const enabledFilters = useMemo(() => new Set(config.modules.renters.filters ?? RENTER_FILTERS), [config.modules.renters.filters]);
  const visibleChips = CHIP_FILTERS.filter((c) => enabledFilters.has(c.key) && (!c.pricingOnly || canSeeBookingPricing));
  const showNationality = enabledFilters.has("nationality");
  const showSearch = config.modules.renters.search ?? true;

  const nationalities = useMemo(() => {
    const set = new Set<string>();
    for (const r of renters.data ?? []) {
      const c = r.country?.trim();
      if (c) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [renters.data]);

  const toggleChip = (key: Exclude<RenterFilter, "nationality">) => {
    setActiveChips((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        if (key === "active") next.delete("inactive");
        if (key === "inactive") next.delete("active");
        next.add(key);
      }
      return next;
    });
  };

  const hasFilters = (showSearch && Boolean(search.trim())) || Boolean(nationality) || activeChips.size > 0;
  const clearFilters = () => {
    setSearch("");
    setNationality("");
    setActiveChips(new Set());
  };

  const filtered = useMemo(() => {
    const list = renters.data ?? [];
    const query = showSearch ? search.trim().toLowerCase() : "";
    return list.filter((r) => {
      if (query) {
        const matchesQuery =
          r.profileId.toLowerCase().includes(query) ||
          r.fullName.toLowerCase().includes(query) ||
          r.phone.toLowerCase().includes(query) ||
          (r.email?.toLowerCase().includes(query) ?? false) ||
          (r.country?.toLowerCase().includes(query) ?? false) ||
          r.documents.some((d) => d.number?.toLowerCase().includes(query));
        if (!matchesQuery) return false;
      }
      if (showNationality && nationality && (r.country?.trim() ?? "") !== nationality) return false;
      if (activeChips.has("active") && r.activeRentalsCount === 0 && r.reservedRentalsCount === 0) return false;
      if (activeChips.has("inactive") && (r.activeRentalsCount > 0 || r.reservedRentalsCount > 0)) return false;
      if (activeChips.has("currentlyHired") && r.activeRentalsCount === 0) return false;
      if (activeChips.has("repeatClients") && r.rentalsCount <= 1) return false;
      if (activeChips.has("outstandingBalance") && (r.outstandingBalance ?? 0) <= 0) return false;
      if (activeChips.has("depositHeld") && (r.heldDeposit ?? 0) <= 0) return false;
      return true;
    });
  }, [renters.data, showSearch, search, showNationality, nationality, activeChips]);

  // New filters or search text go back to page 1.
  const paged = usePagination(filtered, {
    resetKey: JSON.stringify([showSearch ? search.trim() : "", nationality, [...activeChips].sort()]),
  });

  const eyebrow = renters.data
    ? hasFilters
      ? `Renters · ${filtered.length} of ${renters.data.length} profiles`
      : `Renters · ${renters.data.length} profiles`
    : "Renters · … profiles";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title="Renters"
        actions={
          can("renters:create") && (
            <Button variant="dark" onClick={() => setAdding(true)}>
              <Plus size={14} /> Register renter
            </Button>
          )
        }
      />
      {(showSearch || showNationality || visibleChips.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-xs font-semibold">
          <div className="flex flex-wrap items-center gap-2">
            {showNationality && (
              <select
                aria-label="Filter by nationality"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="min-h-10 rounded-md border border-ink/15 bg-panel px-3 py-2 text-xs font-semibold text-ink focus:border-ink focus:outline-none"
              >
                <option value="">All nationalities</option>
                {nationalities.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            )}
            {visibleChips.map((chip) => {
              const on = activeChips.has(chip.key);
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => toggleChip(chip.key)}
                  aria-pressed={on}
                  className={`min-h-10 rounded-md border px-3 py-2 transition-colors ${on ? "border-ink bg-ink text-white" : "border-ink/15 bg-panel text-muted hover:text-ink"}`}
                >
                  {chip.label}
                </button>
              );
            })}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex min-h-10 items-center gap-1 rounded-md border border-ink/15 bg-panel px-3 py-2 text-muted hover:text-ink"
              >
                <X size={12} /> Clear
              </button>
            )}
          </div>
          {showSearch && (
            <div className="relative min-w-60 flex-1 sm:ml-auto sm:max-w-xs">
              <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                type="search"
                aria-label="Search renters"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, ID, email…"
                className="min-h-10 w-full rounded-md border border-ink/15 bg-panel py-2 pr-3 pl-9 text-xs font-normal text-ink placeholder:text-muted focus:border-ink focus:outline-none"
              />
            </div>
          )}
        </div>
      )}
      <Panel>
        {renters.isPending && <Loading />}
        <ErrorNote error={renters.error} className="m-4" />
        {renters.data?.length === 0 && <EmptyState>No renters yet.</EmptyState>}
        {renters.data && renters.data.length > 0 && filtered.length === 0 && <EmptyState>No renters match the selected filters.</EmptyState>}
        {filtered.length > 0 && (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead className={table.head}>
                <tr>
                  <th className={table.th}>Profile</th>
                  <th className={table.th}>Name & contact</th>
                  {showType && <th className={table.th}>{listed("residentType") ? f("residentType").label : f("country").label}</th>}
                  <th className={table.th}>{f("documents").label}</th>
                  <th className={`${table.th} text-center`}>Rentals</th>
                  {columns.map((column) => (
                    <th key={column.key} className={table.th}>
                      {column.label}
                    </th>
                  ))}
                  <th className={`${table.th} text-right`} />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((r) => (
                  <tr key={r.id} className={table.row}>
                    <td className={`${table.td} font-semibold text-brand`}>{r.profileId}</td>
                    <td className={table.td}>
                      <div className="text-sm font-semibold text-ink">{r.fullName}</div>
                      <div className="text-xs text-muted">{r.phone}</div>
                      {listed("email") && r.email && <div className="text-xs text-muted">{r.email}</div>}
                    </td>
                    {showType && (
                      <td className={table.td}>
                        {listed("residentType") ? (
                          <Badge tone={r.residentType === "tourist" ? "violet" : "neutral"}>
                            {r.residentType === "tourist" ? `Tourist${listed("country") && r.country ? ` · ${r.country}` : ""}` : "Resident"}
                          </Badge>
                        ) : (
                          (r.country ?? "—")
                        )}
                      </td>
                    )}
                    <td className={table.td}>
                      <div className="flex max-w-md flex-wrap gap-1.5">
                        {r.documents.map((d) => (
                          <span key={d.id} className="inline-flex items-center gap-1 border border-ink/15 bg-panel px-2 py-0.5 text-xs">
                            <span className={`inline-block size-1.5 ${d.verified ? "bg-emerald-600" : "bg-amber-500"}`} />
                            <strong>{label("documentTypes", d.type)}</strong>
                            {d.number && <span className="text-muted">{d.number}</span>}
                          </span>
                        ))}
                      </div>
                      {!r.compliance.ok && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-rose-700">
                          <AlertTriangle size={11} /> Missing {missingText(r.compliance)}
                        </p>
                      )}
                    </td>
                    <td className={`${table.td} text-center text-sm font-semibold`}>{r.rentalsCount}</td>
                    {columns.map((column) => (
                      <td key={column.key} className={table.td}>
                        {column.cell(r)}
                      </td>
                    ))}
                    <td className={`${table.td} text-right`}>
                      <Button variant="outline" size="sm" onClick={() => open(r.id)}>
                        <Eye size={12} /> Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 0 && <Pagination paged={paged} noun="renters" />}
      </Panel>

      {adding && (
        <Dialog open onClose={() => setAdding(false)} title="Register a renter" eyebrow="Renters" width="md">
          <RenterForm
            onDone={(renter) => {
              setAdding(false);
              open(renter.id);
            }}
          />
        </Dialog>
      )}
      {openId && <RenterDossierDialog renterId={openId} onClose={() => open(null)} />}
    </div>
  );
}
