"use client";

import { Ban, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Badge, EmptyState, ErrorNote, table } from "@/components/ui/page";
import type { SupplierAccount, SupplierDossier, SupplierPayment } from "@/lib/contract";
import { useTenantMutation } from "@/lib/queries";
import { useWorkspace } from "@/lib/workspace";

/** Owed to date, paid, and outstanding (or credit), above both payment tabs. */
function AccountSummary({ account }: { account: SupplierAccount }) {
  const { format } = useWorkspace();
  const { summary } = account;
  return (
    <div className="grid grid-cols-3 gap-3 border border-line bg-[#F8F8F9] p-4 text-center">
      <Figure label="Owed to date" value={format.money(summary.totalOwed)} />
      <Figure label="Paid" value={format.money(summary.totalPaid)} tone="green" />
      {summary.credit > 0 ? (
        <Figure label="Credit" value={format.money(summary.credit)} note="Paid ahead of what is owed" tone="green" />
      ) : (
        <Figure label="Outstanding" value={format.money(summary.outstanding)} tone={summary.outstanding > 0 ? "rose" : "ink"} />
      )}
    </div>
  );
}

function Figure({ label, value, note, tone = "ink" }: { label: string; value: string; note?: string; tone?: "ink" | "rose" | "green" }) {
  const color = { ink: "text-ink", rose: "text-rose-700", green: "text-emerald-700" }[tone];
  return (
    <div>
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold ${color}`}>{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

/** What the supplier is owed (completed bookings and leases to date) and what is left to pay. */
export function OutstandingTab({ supplier, account }: { supplier: SupplierDossier; account: SupplierAccount }) {
  const { can, format } = useWorkspace();
  const [paying, setPaying] = useState(false);

  return (
    <div className="space-y-3">
      <AccountSummary account={account} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">Supplier cost of returned bookings, plus monthly leases up to today. Open bookings count once returned.</p>
        {can("suppliers:pay") && (
          <Button size="sm" variant="dark" onClick={() => setPaying(true)}>
            <Wallet size={12} /> Record payment
          </Button>
        )}
      </div>

      {account.owed.length === 0 ? (
        <EmptyState>Nothing owed to this supplier yet.</EmptyState>
      ) : (
        <div className={`border border-ink/15 ${table.wrap}`}>
          <table className={table.table}>
            <thead className={table.head}>
              <tr>
                <th className={table.th}>Owed for</th>
                <th className={table.th}>Vehicle</th>
                <th className={table.th}>Period</th>
                <th className={`${table.th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {account.owed.map((item) => (
                <tr key={item.rental?.id ?? `lease-${item.vehicle?.id}`} className={table.row}>
                  <td className={table.td}>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{item.kind === "RENTAL" ? item.rental?.code : "Monthly lease"}</span>
                      {item.kind === "LEASE" && <Badge tone="violet">{format.money(item.monthlyAmount ?? 0)} / month</Badge>}
                    </div>
                  </td>
                  <td className={table.td}>{item.vehicle?.plateNumber ?? "—"}</td>
                  <td className={`${table.td} whitespace-nowrap`}>
                    {format.day(item.startDate)} → {format.day(item.endDate)}
                  </td>
                  <td className={`${table.td} text-right font-semibold`}>{format.money(item.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paying && <RecordPaymentDialog supplier={supplier} account={account} onClose={() => setPaying(false)} />}
    </div>
  );
}

function RecordPaymentDialog({ supplier, account, onClose }: { supplier: SupplierDossier; account: SupplierAccount; onClose: () => void }) {
  const { format, options, today } = useWorkspace();
  const methods = options("paymentMethods");
  const outstanding = account.summary.outstanding;
  const [amount, setAmount] = useState(outstanding > 0 ? String(outstanding) : "");
  const [method, setMethod] = useState(methods[0]?.key ?? "");
  const [paidAt, setPaidAt] = useState(today());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const record = useTenantMutation((request, body: unknown) => request<SupplierPayment>("POST", `/suppliers/${supplier.id}/payments`, body));
  const issue = (path: string) => record.error?.issueFor(path);
  const value = Number(amount);

  return (
    <Dialog open onClose={onClose} title={`Pay ${supplier.name}`} eyebrow={`Supplier payment // ${supplier.profileId}`} width="sm">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          record.mutate(
            { amount: value, method, paidAt, notes, ...(reference.trim() ? { transactionReference: reference.trim() } : {}) },
            {
              onSuccess: (payment) => {
                toast.success(`${payment.paymentNumber}: ${format.money(payment.amount)} paid to ${supplier.name}`);
                onClose();
              },
            },
          );
        }}
      >
        <p className="text-xs text-muted">Outstanding: {format.money(outstanding)}</p>
        <Field
          label="Amount"
          error={issue("amount")}
          hint={value > outstanding ? `${format.money(value - outstanding)} more than outstanding; it will show as credit.` : undefined}
        >
          {(id) => <Input id={id} type="number" required min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Method" error={issue("method")}>
            {(id) => (
              <Select id={id} required value={method} onChange={(e) => setMethod(e.target.value)}>
                {methods.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Paid on" error={issue("paidAt")}>
            {(id) => <Input id={id} type="date" required max={today()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />}
          </Field>
        </div>
        <Field label="Reference (optional)" hint="Bank transfer or cheque number." error={issue("transactionReference")}>
          {(id) => <Input id={id} maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />}
        </Field>
        <Field label="Notes (optional)" error={issue("notes")}>
          {(id) => <Textarea id={id} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
        <ErrorNote error={record.error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="dark" disabled={record.isPending || !(value > 0) || !method}>
            Record payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Every payment made to the supplier, newest first; voided ones stay, struck through. */
export function PaymentHistoryTab({ supplier, account }: { supplier: SupplierDossier; account: SupplierAccount }) {
  const { can, format, label } = useWorkspace();
  const canVoid = can("suppliers:pay");
  const [voiding, setVoiding] = useState<SupplierPayment | null>(null);

  return (
    <div className="space-y-3">
      <AccountSummary account={account} />
      {account.payments.length === 0 ? (
        <EmptyState>No payments made to this supplier yet.</EmptyState>
      ) : (
        <div className={`border border-ink/15 ${table.wrap}`}>
          <table className={table.table}>
            <thead className={table.head}>
              <tr>
                <th className={table.th}>Payment</th>
                <th className={table.th}>Paid on</th>
                <th className={table.th}>Method</th>
                <th className={`${table.th} text-right`}>Amount</th>
                {canVoid && <th className={table.th} />}
              </tr>
            </thead>
            <tbody>
              {account.payments.map((p) => (
                <tr key={p.id} className={table.row}>
                  <td className={table.td}>
                    <div className="flex items-center gap-2 font-semibold">
                      {p.paymentNumber}
                      {p.voided && <Badge tone="rose">Void</Badge>}
                    </div>
                    {p.recordedBy && <div className="text-xs text-muted">by {p.recordedBy.name}</div>}
                    {p.notes && <div className="mt-1 text-xs text-muted italic">{p.notes}</div>}
                  </td>
                  <td className={`${table.td} whitespace-nowrap`}>{format.day(p.paidAt)}</td>
                  <td className={table.td}>
                    <div>{label("paymentMethods", p.method)}</div>
                    {p.transactionReference && <div className="text-xs text-muted">{p.transactionReference}</div>}
                  </td>
                  <td className={`${table.td} text-right font-semibold ${p.voided ? "text-muted line-through" : "text-ink"}`}>
                    {format.money(p.amount)}
                    {p.voided && p.voidReason && <div className="text-xs font-normal text-muted no-underline">{p.voidReason}</div>}
                  </td>
                  {canVoid && (
                    <td className={`${table.td} text-right`}>
                      {!p.voided && (
                        <Button size="sm" variant="ghost" onClick={() => setVoiding(p)} aria-label={`Void ${p.paymentNumber}`}>
                          <Ban size={12} /> Void
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {voiding && <VoidPaymentDialog supplier={supplier} payment={voiding} onClose={() => setVoiding(null)} />}
    </div>
  );
}

function VoidPaymentDialog({ supplier, payment, onClose }: { supplier: SupplierDossier; payment: SupplierPayment; onClose: () => void }) {
  const { format } = useWorkspace();
  const [reason, setReason] = useState("");
  const voidIt = useTenantMutation((request, body: { reason: string }) =>
    request<SupplierPayment>("POST", `/suppliers/${supplier.id}/payments/${payment.id}/void`, body),
  );
  return (
    <Dialog open onClose={onClose} title={`Void ${payment.paymentNumber}`} eyebrow="Supplier payments" width="sm">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          voidIt.mutate(
            { reason },
            {
              onSuccess: () => {
                toast.success(`${payment.paymentNumber} voided`);
                onClose();
              },
            },
          );
        }}
      >
        <p>The payment of {format.money(payment.amount)} stays in the history, marked void, and no longer counts as paid.</p>
        <Field label="Reason" error={voidIt.error?.issueFor("reason")}>
          {(id) => <Input id={id} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <ErrorNote error={voidIt.error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button type="submit" variant="danger" disabled={voidIt.isPending}>
            Void payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
