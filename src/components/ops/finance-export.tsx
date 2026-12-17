"use client";

import { FileSpreadsheet, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useApiDownload } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useWorkspace } from "@/lib/workspace";

const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const monthEnd = (date: string) => addDays(`${shiftMonthStart(date, 1)}`, -1);
function shiftMonthStart(date: string, offset: number) {
  const d = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
}

/**
 * "Export to Excel": downloads the finance workbook (GET /finance/export) for
 * a chosen date range. Only for members with financials:view.
 */
export function FinanceExportButton({ variant = "outline" }: { variant?: "outline" | "dark" }) {
  const { can } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!can("financials:view")) return null;
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <FileSpreadsheet size={14} /> Export to Excel
      </Button>
      {open && <FinanceExportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function FinanceExportDialog({ onClose }: { onClose: () => void }) {
  const { today } = useWorkspace();
  const now = today();
  const lastMonth = shiftMonthStart(now, -1);
  const presets: Array<{ label: string; from: string; to: string }> = [
    { label: "This month", from: monthStart(now), to: now },
    { label: "Last month", from: lastMonth, to: monthEnd(lastMonth) },
    { label: "Last 3 months", from: shiftMonthStart(now, -2), to: now },
    { label: "This year", from: `${now.slice(0, 4)}-01-01`, to: now },
    { label: "Last year", from: `${Number(now.slice(0, 4)) - 1}-01-01`, to: `${Number(now.slice(0, 4)) - 1}-12-31` },
  ];
  const [from, setFrom] = useState(monthStart(now));
  const [to, setTo] = useState(now);
  const [pending, setPending] = useState(false);
  const download = useApiDownload();
  const invalid = !from || !to || to < from;

  return (
    <Dialog open onClose={onClose} title="Export finances to Excel" eyebrow="Finance report" width="sm">
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          try {
            await download(`/finance/export?from=${from}&to=${to}`, `finance-${from}-to-${to}.xlsx`);
            toast.success("Finance report downloaded");
            onClose();
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Couldn't export the finance report");
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={from === p.from && to === p.to}
              onClick={() => {
                setFrom(p.from);
                setTo(p.to);
              }}
              className={`min-h-8 rounded-md border px-3 text-xs font-medium ${from === p.from && to === p.to ? "border-ink bg-ink text-white" : "border-line text-muted hover:text-ink"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">{(id) => <Input id={id} type="date" required value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="To" error={to && from && to < from ? "Before the start date" : undefined}>
            {(id) => <Input id={id} type="date" required value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />}
          </Field>
        </div>
        <p className="text-xs text-muted">
          One workbook with a summary (revenue, supplier and operating costs, profit, cash in and out), profit and loss per vehicle, and every booking, payment, cost, fuel
          fill-up, supplier cost and supplier payment in the period.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="dark" disabled={pending || invalid}>
            {pending ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
            {pending ? "Preparing…" : "Download .xlsx"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
