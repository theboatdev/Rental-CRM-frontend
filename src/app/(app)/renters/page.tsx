"use client";

import { AlertTriangle, Eye, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useFields, useListColumns } from "@/components/ops/fields";
import { RenterDossierDialog, useComplianceText } from "@/components/ops/renter-dossier";
import { RenterForm } from "@/components/ops/renter-forms";
import { ModuleGate } from "@/components/shell/module-gate";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, EmptyState, ErrorNote, Loading, PageHeader, Panel, table } from "@/components/ui/page";
import type { Renter } from "@/lib/contract";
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

/** Renter profiles. `?open=<id>` opens one (linked from dashboard alerts). */
function Renters() {
  const { can, label } = useWorkspace();
  const renters = useRenters();
  const params = useSearchParams();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const missingText = useComplianceText();
  const { builtIn: f } = useFields("renters");
  // The table shows these built-in fields in its own way; the config decides whether each one shows.
  const { listed, columns } = useListColumns<Renter>("renters", ["fullName", "phone", "email", "residentType", "country", "documents"]);
  const showType = listed("residentType") || listed("country");
  const openId = params.get("open");
  const open = (id: string | null) => router.replace(id ? `/renters?open=${id}` : "/renters", { scroll: false });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Renters · ${renters.data?.length ?? "…"} profiles`}
        title="Renters"
        actions={
          can("renters:create") && (
            <Button variant="dark" onClick={() => setAdding(true)}>
              <Plus size={14} /> Register renter
            </Button>
          )
        }
      />
      <Panel>
        {renters.isPending && <Loading />}
        <ErrorNote error={renters.error} className="m-4" />
        {renters.data?.length === 0 && <EmptyState>No renters yet.</EmptyState>}
        {renters.data && renters.data.length > 0 && (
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
                {renters.data.map((r) => (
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
