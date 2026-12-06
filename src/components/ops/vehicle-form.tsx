"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CustomFieldInputs, customFieldsPayload, draftOf, useFields, withoutOff } from "@/components/ops/fields";
import { FilePicker, useUploadsInFlight } from "@/components/ops/files";
import { FUEL_LABELS, OWNERSHIP_LABELS, SUPPLIER_COST_BASIS_LABELS, SUPPLIER_COST_UNIT, TRANSMISSION_LABELS } from "@/components/ops/status";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, numberOrUndefined } from "@/components/ui/field";
import { ErrorNote } from "@/components/ui/page";
import { SUPPLIER_COST_BASES, type FuelType, type SupplierCostBasis, type Transmission, type UploadedFile, type Vehicle, type VehicleOwnership } from "@/lib/contract";
import { useSuppliers, useTenantMutation } from "@/lib/queries";
import { DOCUMENT_ACCEPT, PHOTO_ACCEPT, useFileUpload } from "@/lib/uploads";
import { useWorkspace } from "@/lib/workspace";

/**
 * The vehicle's photo: the saved one, which can be removed, and a picker
 * that uploads a new one. `value` is undefined to keep the saved photo, null
 * to remove it, or the new upload.
 */
function PhotoInput({
  label,
  required,
  hint,
  error,
  saved,
  value,
  onChange,
  onBusy,
}: {
  label: string;
  required: boolean;
  hint?: string;
  error?: string;
  saved: string | null;
  value: UploadedFile | null | undefined;
  onChange: (value: UploadedFile | null | undefined) => void;
  onBusy: (busy: boolean) => void;
}) {
  const upload = useFileUpload("vehiclePhoto");
  const showSaved = Boolean(saved) && value === undefined;
  return (
    <div>
      <p className="mb-1.5 block text-xs font-medium text-ink">
        {label}
        {required && <span className="text-rose-700"> *</span>}
      </p>
      {showSaved && (
        <div className="mb-2 flex items-center gap-3">
          {/* A Cloudinary link, or an https URL typed in before photo uploads, so it isn't routed through next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={saved!} alt="" className="h-16 w-24 shrink-0 rounded border border-line object-cover" />
          <button type="button" onClick={() => onChange(null)} className="flex items-center gap-0.5 text-xs font-semibold text-muted hover:text-ink">
            <X size={12} /> Remove photo
          </button>
        </div>
      )}
      {saved && value === null && (
        <p className="mb-2 text-xs text-muted">
          The photo is removed when you save.{" "}
          <button type="button" onClick={() => onChange(undefined)} className="font-semibold text-ink underline">
            Keep it
          </button>
        </p>
      )}
      <FilePicker
        compact
        photo
        camera={false}
        label={showSaved ? "Replace photo" : "Choose a photo"}
        upload={upload}
        value={value ?? null}
        // Removing a new upload goes back to the saved photo.
        onChange={(file) => onChange(file ?? undefined)}
        onBusy={onBusy}
        accept={PHOTO_ACCEPT}
        hint={hint ?? "Shown in the fleet list and on the booking page."}
        error={error}
      />
    </div>
  );
}

/**
 * Adds a vehicle (POST /vehicles) or edits one (PATCH /vehicles/:id). Status
 * changes live in the dossier. Labels, help text and which fields show come
 * from the config's `fields.vehicles`.
 */
/** Draft state for one vehicle compliance document on the create form. */
type DocDraft = { type: string; file: UploadedFile | null; expiresAt: string };

export function VehicleForm({ vehicle, onDone }: { vehicle?: Vehicle; onDone: (saved: Vehicle) => void }) {
  const { config, canSeeBookingPricing, moduleOn } = useWorkspace();
  const { currency, secondaryCurrency, distanceUnit } = config.locale;
  const { builtIn: f, custom: customFields } = useFields("vehicles");
  const thirdPartyVehicles = Boolean(config.modules.vehicles.thirdPartyVehicles);
  const suppliersOn = thirdPartyVehicles && moduleOn("suppliers");
  const suppliers = useSuppliers(suppliersOn);
  const activeSuppliers = (suppliers.data ?? []).filter((s) => s.status === "ACTIVE" || s.id === vehicle?.supplierId);
  // Bases the workspace allows (admin config), plus the vehicle's current one so older terms stay editable.
  const allowedBases = config.modules.vehicles.supplierCostBases ?? SUPPLIER_COST_BASES;
  const savedTerms = vehicle?.supplierCost ?? null;
  const basisOptions = SUPPLIER_COST_BASES.filter((b) => allowedBases.includes(b) || b === savedTerms?.basis);
  const defaultBasis: SupplierCostBasis =
    config.modules.vehicles.supplierCostDefaultBasis && allowedBases.includes(config.modules.vehicles.supplierCostDefaultBasis)
      ? config.modules.vehicles.supplierCostDefaultBasis
      : basisOptions[0];
  const [form, setForm] = useState({
    plateNumber: vehicle?.plateNumber ?? "",
    make: vehicle?.make ?? "",
    model: vehicle?.model ?? "",
    year: vehicle ? (vehicle.year !== null ? String(vehicle.year) : "") : String(new Date().getFullYear()),
    transmission: vehicle?.transmission ?? ("AUTOMATIC" as Transmission),
    fuelType: vehicle?.fuelType ?? ("PETROL" as FuelType),
    dailyRate: vehicle?.dailyRate != null ? String(vehicle.dailyRate) : "",
    secondaryDailyRate: vehicle?.secondaryDailyRate != null ? String(vehicle.secondaryDailyRate) : "",
    depositAmount: vehicle?.depositAmount != null ? String(vehicle.depositAmount) : "",
    mileage: vehicle ? String(vehicle.mileage) : "",
    ownership: (vehicle?.ownership ?? "OWNED") as VehicleOwnership,
    supplierId: vehicle?.supplierId ?? "",
    supplierCostBasis: savedTerms?.basis ?? defaultBasis,
    supplierCostAmount: savedTerms ? String(savedTerms.amount) : "",
    supplierCostStart: savedTerms?.startDate ?? "",
    supplierCostEnd: savedTerms?.endDate ?? "",
    notes: vehicle?.notes ?? "",
  });
  const [savedPhoto, setSavedPhoto] = useState(vehicle?.thumbnail ?? null);
  const [photo, setPhoto] = useState<UploadedFile | null | undefined>(undefined);
  const { uploading, onBusy } = useUploadsInFlight();
  const [initialCustom, setInitialCustom] = useState(() => draftOf(customFields, vehicle?.customFields));
  const [custom, setCustom] = useState(initialCustom);

  // Document drafts are only used on create (the dossier Documents tab handles edits).
  // Older published configs may omit vehicleDocumentTypes until republished.
  const activeDocTypes = !vehicle ? (config.lists.vehicleDocumentTypes ?? []).filter((t) => t.active) : [];
  const [docDrafts, setDocDrafts] = useState<DocDraft[]>(() =>
    activeDocTypes.map((t) => ({ type: t.key, file: null, expiresAt: "" })),
  );
  const updateDoc = (index: number, patch: Partial<DocDraft>) =>
    setDocDrafts((current) => current.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  const uploadVehicleDoc = useFileUpload("vehicleDocument");

  const save = useTenantMutation((request, body: unknown) =>
    vehicle ? request<Vehicle>("PATCH", `/vehicles/${vehicle.id}`, body) : request<Vehicle>("POST", "/vehicles", body),
  );
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const issue = (path: string) => save.error?.issueFor(path);
  const showSecondary = canSeeBookingPricing && Boolean(secondaryCurrency) && f("secondaryDailyRate").on;
  const showSupplierCost = thirdPartyVehicles && canSeeBookingPricing && form.ownership === "THIRD_PARTY";
  const monthly = form.supplierCostBasis === "MONTHLY";
  // Omitted when no amount was entered: the API asks for one on new third-party vehicles and
  // leaves older vehicles without terms untouched.
  const supplierCostPayload =
    showSupplierCost && form.supplierCostAmount !== ""
      ? {
          supplierCost: {
            basis: form.supplierCostBasis,
            amount: numberOrUndefined(form.supplierCostAmount) ?? 0,
            ...(monthly ? { startDate: form.supplierCostStart || null, endDate: form.supplierCostEnd || null } : {}),
          },
        }
      : {};

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        // Build the documents array only for create (not update).
        const documents = !vehicle
          ? docDrafts
              .filter((d) => d.file || d.expiresAt)
              .map((d) => ({
                type: d.type,
                ...(d.expiresAt ? { expiresAt: d.expiresAt } : {}),
                ...(d.file ? { file: d.file } : {}),
              }))
          : undefined;
        save.mutate(
          {
            ...withoutOff(f, {
              plateNumber: form.plateNumber,
              make: form.make,
              model: form.model,
              year: numberOrUndefined(form.year),
              transmission: form.transmission,
              fuelType: form.fuelType,
              ...(canSeeBookingPricing && f("dailyRate").on ? { dailyRate: numberOrUndefined(form.dailyRate) } : {}),
              ...(canSeeBookingPricing && form.depositAmount !== "" ? { depositAmount: numberOrUndefined(form.depositAmount) } : {}),
              ...(form.mileage !== "" ? { mileage: numberOrUndefined(form.mileage) } : {}),
              ...(photo !== undefined ? { thumbnail: photo } : {}),
              notes: form.notes,
            }),
            ...(showSecondary ? { secondaryDailyRate: numberOrUndefined(form.secondaryDailyRate) ?? null } : {}),
            ...(thirdPartyVehicles
              ? {
                  ownership: form.ownership,
                  ...(suppliersOn
                    ? { supplierId: form.ownership === "THIRD_PARTY" && form.supplierId ? form.supplierId : null }
                    : {}),
                  ...supplierCostPayload,
                }
              : {}),
            customFields: customFieldsPayload(customFields, custom, vehicle ? initialCustom : undefined),
            ...(documents !== undefined ? { documents } : {}),
          },
          {
            onSuccess: (saved) => {
              toast.success(vehicle ? `${saved.plateNumber} updated` : `${saved.plateNumber} added to the fleet`);
              // The form stays open in the dossier, so later edits compare against what was saved.
              const savedCustom = draftOf(customFields, saved.customFields);
              setInitialCustom(savedCustom);
              setCustom(savedCustom);
              setSavedPhoto(saved.thumbnail);
              setPhoto(undefined);
              onDone(saved);
            },
          },
        );
      }}
    >
      <Field label={f("plateNumber").label} hint={f("plateNumber").help} error={issue("plateNumber")}>
        {(id) => <Input id={id} required placeholder="WP CBA-7821" value={form.plateNumber} onChange={(e) => set({ plateNumber: e.target.value.toUpperCase() })} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f("make").label} hint={f("make").help} error={issue("make")}>
          {(id) => <Input id={id} required placeholder="Toyota" value={form.make} onChange={(e) => set({ make: e.target.value })} />}
        </Field>
        <Field label={f("model").label} hint={f("model").help} error={issue("model")}>
          {(id) => <Input id={id} required placeholder="Raize" value={form.model} onChange={(e) => set({ model: e.target.value })} />}
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {f("year").on && (
          <Field label={f("year").label} hint={f("year").help} error={issue("year")}>
            {(id) => <Input id={id} type="number" required={f("year").required} min="1950" max="2100" value={form.year} onChange={(e) => set({ year: e.target.value })} />}
          </Field>
        )}
        {f("transmission").on && (
          <Field label={f("transmission").label} hint={f("transmission").help} error={issue("transmission")}>
            {(id) => (
              <Select id={id} value={form.transmission} onChange={(e) => set({ transmission: e.target.value as Transmission })}>
                {Object.entries(TRANSMISSION_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {f("fuelType").on && (
          <Field label={f("fuelType").label} hint={f("fuelType").help} error={issue("fuelType")}>
            {(id) => (
              <Select id={id} value={form.fuelType} onChange={(e) => set({ fuelType: e.target.value as FuelType })}>
                {Object.entries(FUEL_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {canSeeBookingPricing && f("dailyRate").on && (
          <Field label={`${f("dailyRate").label} (${currency})`} hint={f("dailyRate").help} error={issue("dailyRate")}>
            {(id) => (
              <Input
                id={id}
                type="number"
                required={f("dailyRate").required}
                min="1"
                step="any"
                value={form.dailyRate}
                onChange={(e) => set({ dailyRate: e.target.value })}
              />
            )}
          </Field>
        )}
        {showSecondary && (
          <Field label={`${f("secondaryDailyRate").label} (${secondaryCurrency})`} hint={f("secondaryDailyRate").help ?? "Quoted to tourists"} error={issue("secondaryDailyRate")}>
            {(id) => (
              <Input id={id} type="number" required={f("secondaryDailyRate").required} min="1" step="any" value={form.secondaryDailyRate} onChange={(e) => set({ secondaryDailyRate: e.target.value })} />
            )}
          </Field>
        )}
        {canSeeBookingPricing && f("depositAmount").on && (
          <Field
            label={`${f("depositAmount").label} (${currency})`}
            hint={f("depositAmount").help ?? (vehicle ? undefined : `Defaults to ${config.rules.defaultDepositAmount}`)}
            error={issue("depositAmount")}
          >
            {(id) => <Input id={id} type="number" required={f("depositAmount").required} min="0" step="any" value={form.depositAmount} onChange={(e) => set({ depositAmount: e.target.value })} />}
          </Field>
        )}
        {f("mileage").on && (
          <Field label={`${f("mileage").label} (${distanceUnit})`} hint={f("mileage").help} error={issue("mileage")}>
            {(id) => <Input id={id} type="number" required={f("mileage").required} min="0" value={form.mileage} onChange={(e) => set({ mileage: e.target.value })} />}
          </Field>
        )}
      </div>
      {thirdPartyVehicles && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label={f("ownership").on ? f("ownership").label : "Ownership"}
            hint={f("ownership").help}
            error={issue("ownership")}
          >
            {(id) => (
              <Select
                id={id}
                value={form.ownership}
                onChange={(e) => {
                  const ownership = e.target.value as VehicleOwnership;
                  set({ ownership, ...(ownership === "OWNED" ? { supplierId: "" } : {}) });
                }}
              >
                {Object.entries(OWNERSHIP_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {suppliersOn && form.ownership === "THIRD_PARTY" && (
            <Field label="Supplier" hint="Who supplies this vehicle" error={issue("supplierId")}>
              {(id) => (
                <Select id={id} required value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
                  <option value="">Select supplier…</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.status === "INACTIVE" ? " (inactive)" : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {showSupplierCost && (
            <>
              <Field label="Supplier cost basis" hint="How the supplier charges you for this vehicle" error={issue("supplierCost.basis")}>
                {(id) => (
                  <Select
                    id={id}
                    value={form.supplierCostBasis}
                    onChange={(e) => set({ supplierCostBasis: e.target.value as SupplierCostBasis })}
                  >
                    {basisOptions.map((basis) => (
                      <option key={basis} value={basis}>
                        {SUPPLIER_COST_BASIS_LABELS[basis]}
                        {!allowedBases.includes(basis) ? " (no longer offered)" : ""}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field
                label={`Supplier cost (${currency} ${SUPPLIER_COST_UNIT[form.supplierCostBasis]})`}
                hint={
                  monthly
                    ? "Counted in supplier costs for every day of the lease, rented or not"
                    : form.supplierCostBasis === "DAILY"
                      ? "Pre-fills each booking: amount × billable days"
                      : "Pre-fills each booking with this amount"
                }
                error={issue("supplierCost") ?? issue("supplierCost.amount")}
              >
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    required={!savedTerms}
                    min="0"
                    step="any"
                    value={form.supplierCostAmount}
                    onChange={(e) => set({ supplierCostAmount: e.target.value })}
                  />
                )}
              </Field>
              {monthly && (
                <>
                  <Field label="Lease start" error={issue("supplierCost.startDate")}>
                    {(id) => <Input id={id} type="date" required value={form.supplierCostStart} onChange={(e) => set({ supplierCostStart: e.target.value })} />}
                  </Field>
                  <Field label="Lease end" hint="Leave empty while the lease is ongoing" error={issue("supplierCost.endDate")}>
                    {(id) => <Input id={id} type="date" min={form.supplierCostStart || undefined} value={form.supplierCostEnd} onChange={(e) => set({ supplierCostEnd: e.target.value })} />}
                  </Field>
                </>
              )}
            </>
          )}
        </div>
      )}
      {f("thumbnail").on && (
        <PhotoInput
          label={f("thumbnail").label}
          required={f("thumbnail").required}
          hint={f("thumbnail").help}
          error={issue("thumbnail")}
          saved={savedPhoto}
          value={photo}
          onChange={setPhoto}
          onBusy={onBusy}
        />
      )}
      {f("notes").on && (
        <Field label={f("notes").label} hint={f("notes").help} error={issue("notes")}>
          {(id) => <Textarea id={id} required={f("notes").required} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />}
        </Field>
      )}
      {customFields.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <CustomFieldInputs section="vehicles" fields={customFields} draft={custom} onChange={setCustom} onBusy={onBusy} issue={issue} />
        </div>
      )}
      {/* Document upload section — only shown when creating a new vehicle */}
      {!vehicle && activeDocTypes.length > 0 && (
        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-xs font-semibold tracking-normal text-ink">Compliance Documents</p>
          {docDrafts.map((draft, index) => {
            const docType = activeDocTypes[index];
            if (!docType) return null;
            return (
              <div key={draft.type} className="rounded-md border border-line p-3 space-y-2">
                <p className="text-xs font-semibold text-ink">{docType.label}</p>
                <FilePicker
                  label="Upload document"
                  upload={uploadVehicleDoc}
                  value={draft.file}
                  onChange={(file) => updateDoc(index, { file })}
                  onBusy={onBusy}
                  accept={DOCUMENT_ACCEPT}
                  hint="PDF, JPG or PNG"
                  compact
                />
                <Field label="Expiry date" error={issue(`documents[${index}].expiresAt`)}>
                  {(id) => (
                    <Input
                      id={id}
                      type="date"
                      value={draft.expiresAt}
                      onChange={(e) => updateDoc(index, { expiresAt: e.target.value })}
                    />
                  )}
                </Field>
              </div>
            );
          })}
        </div>
      )}
      <ErrorNote error={save.error} />
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="submit" variant="primary" disabled={save.isPending || uploading}>
          {uploading ? "Uploading…" : vehicle ? "Save changes" : "Add vehicle"}
        </Button>
      </div>
    </form>
  );
}
