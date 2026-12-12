"use client";

import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { matchesWords } from "@/lib/search";

/**
 * A searchable dropdown for picking something that may not be free for the
 * chosen dates: a vehicle or a make/model class in the booking form. Each
 * option shows whether it's available, and why not when it isn't. Available
 * options come first; the rest are greyed out and can't be picked, so staff
 * still see the reason. Keyboard: arrows move between pickable options,
 * Enter picks, Escape closes. Works like RenterSelect.
 */
export function AvailabilitySelect<T>({
  id,
  label,
  items,
  keyOf,
  value,
  onChange,
  searchTexts,
  labelOf,
  details,
  isAvailable,
  reasonOf,
  placeholder,
  noun,
  required,
  unavailableMessage,
}: {
  id?: string;
  /** The box's accessible name. */
  label: string;
  items: T[];
  keyOf: (item: T) => string;
  /** The chosen option's key, or "". */
  value: string;
  onChange: (key: string) => void;
  /** What the search box looks in. */
  searchTexts: (item: T) => Array<string | null | undefined>;
  /** One line naming the option: shown in the box once chosen, and as the option's title. */
  labelOf: (item: T) => string;
  /** The option's second line, e.g. the rate. */
  details?: (item: T) => ReactNode;
  isAvailable: (item: T) => boolean;
  reasonOf: (item: T) => string | null;
  placeholder: string;
  /** Plural, for the count line: "vehicles". */
  noun: string;
  required?: boolean;
  /** When set, the box is disabled and says this instead (e.g. "Pick the dates first"). */
  unavailableMessage?: string;
}) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const selected = useMemo(() => items.find((item) => keyOf(item) === value) ?? null, [items, keyOf, value]);
  const availableCount = useMemo(() => items.filter(isAvailable).length, [items, isAvailable]);
  // Available first, otherwise in the order given.
  const shown = useMemo(() => {
    const matching = items.filter((item) => matchesWords(searchTexts(item), query));
    return [...matching.filter(isAvailable), ...matching.filter((item) => !isAvailable(item))];
  }, [items, query, searchTexts, isAvailable]);
  const pickable = (index: number) => index >= 0 && index < shown.length && isAvailable(shown[index]);
  const firstPickable = () => shown.findIndex(isAvailable);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  useEffect(() => {
    if (!open || !listRef.current || activeIndex < 0) return;
    (listRef.current.querySelector(`[data-index="${activeIndex}"]`) as HTMLElement | null)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const openList = () => {
    setOpen(true);
    setActiveIndex(firstPickable());
  };

  const pick = (item: T) => {
    onChange(keyOf(item));
    setQuery("");
    setOpen(false);
  };

  /** Moves to the next pickable option in `step`'s direction, wrapping around. */
  const move = (step: 1 | -1) => {
    if (shown.length === 0) return;
    let index = activeIndex;
    for (let tries = 0; tries < shown.length; tries++) {
      index = (index + step + shown.length) % shown.length;
      if (pickable(index)) {
        setActiveIndex(index);
        return;
      }
    }
  };

  const clear = () => {
    onChange("");
    setQuery("");
    setOpen(true);
    setActiveIndex(firstPickable());
    inputRef.current?.focus();
  };

  const disabled = Boolean(unavailableMessage);
  const displayValue = open ? query : selected ? labelOf(selected) : "";
  const filtering = query.trim() !== "";

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search size={15} className="pointer-events-none absolute left-3 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && pickable(activeIndex) ? `${listboxId}-${activeIndex}` : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={unavailableMessage ?? (selected ? labelOf(selected) : placeholder)}
          value={disabled ? "" : displayValue}
          className="min-h-10 w-full rounded-md border border-line bg-panel py-2 pr-9 pl-9 font-sans text-base text-ink placeholder:text-muted/70 disabled:bg-paper sm:text-sm"
          onFocus={openList}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) openList();
              else move(e.key === "ArrowDown" ? 1 : -1);
            } else if (e.key === "Enter" && open) {
              const index = pickable(activeIndex) ? activeIndex : firstPickable();
              if (index >= 0) {
                e.preventDefault();
                pick(shown[index]);
              }
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              setQuery("");
            }
          }}
        />
        {!disabled && (value || query) && (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear"
            className="absolute right-2 flex size-6 items-center justify-center rounded text-muted hover:bg-paper hover:text-ink"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Keeps the form's native `required` check tied to the chosen key. */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value}
        onChange={() => {}}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
      />

      {open && !disabled && (
        <div className="absolute right-0 left-0 z-30 mt-1 overflow-hidden rounded-md border border-line bg-panel shadow-lg">
          <p className="border-b border-line bg-paper px-3 py-1.5 font-sans text-xs text-muted">
            {filtering ? `${shown.length} matching · ` : ""}
            {availableCount} of {items.length} {noun} available for these dates
          </p>
          <ul ref={listRef} id={listboxId} role="listbox" className="max-h-72 overflow-y-auto py-1">
            {shown.length === 0 ? (
              <li className="px-3 py-2 text-xs text-muted">No {noun} match “{query.trim()}”.</li>
            ) : (
              shown.map((item, index) => {
                const available = isAvailable(item);
                const isSelected = keyOf(item) === value;
                return (
                  <li
                    key={keyOf(item)}
                    id={`${listboxId}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={!available}
                    onMouseEnter={() => available && setActiveIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (available) pick(item);
                    }}
                    className={`flex items-start justify-between gap-3 px-3 py-2 text-sm ${
                      available ? `cursor-pointer text-ink ${index === activeIndex ? "bg-paper" : ""}` : "cursor-not-allowed text-muted opacity-60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`truncate ${isSelected ? "font-semibold" : "font-medium"}`}>{labelOf(item)}</div>
                      {details && <div className="truncate text-xs text-muted">{details(item)}</div>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`max-w-48 truncate rounded px-1.5 py-0.5 text-xs font-semibold ${
                          available ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        }`}
                        title={reasonOf(item) ?? undefined}
                      >
                        {available ? "Available" : (reasonOf(item) ?? "Not available")}
                      </span>
                      {isSelected && <Check size={14} className="text-brand" aria-hidden="true" />}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
