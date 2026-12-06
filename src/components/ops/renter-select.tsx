"use client";

import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Renter } from "@/lib/contract";

function formatRenter(renter: Renter) {
  return `${renter.profileId} — ${renter.fullName} (${renter.phone})`;
}

/**
 * Searchable autosuggest combobox for picking a renter by name, phone,
 * profile ID, or email.
 */
export function RenterSelect({
  id,
  renters,
  value,
  onChange,
  required,
  placeholder = "Search renter by name, phone, or ID…",
}: {
  id?: string;
  renters: Renter[];
  value: string;
  onChange: (renterId: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = useMemo(() => renters.find((r) => r.id === value) ?? null, [renters, value]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return renters;
    return renters.filter((r) => {
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.profileId.toLowerCase().includes(q) ||
        (r.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [renters, query]);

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
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectRenter = (renter: Renter) => {
    onChange(renter.id);
    setQuery("");
    setOpen(false);
  };

  const clearSelection = () => {
    onChange("");
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
    inputRef.current?.focus();
  };

  const displayValue = open ? query : selected ? formatRenter(selected) : query;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search size={15} className="pointer-events-none absolute left-3 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && filtered[activeIndex] ? `${listboxId}-${filtered[activeIndex].id}` : undefined}
          autoComplete="off"
          placeholder={selected ? formatRenter(selected) : placeholder}
          value={displayValue}
          className="min-h-10 w-full rounded-md border border-line bg-panel py-2 pr-9 pl-9 font-sans text-base text-ink placeholder:text-muted/70 sm:text-sm"
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setOpen(true);
            setActiveIndex(0);
            if (next === "" && value) {
              onChange("");
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(0);
              } else if (filtered.length > 0) {
                setActiveIndex((i) => (i + 1) % filtered.length);
              }
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(Math.max(filtered.length - 1, 0));
              } else if (filtered.length > 0) {
                setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
              }
            } else if (e.key === "Enter" && open) {
              if (filtered[activeIndex]) {
                e.preventDefault();
                selectRenter(filtered[activeIndex]);
              }
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              setQuery("");
            }
          }}
        />
        {(value || query) && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label="Clear renter"
            className="absolute right-2 flex size-6 items-center justify-center rounded text-muted hover:bg-paper hover:text-ink"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Hidden input keeps native form `required` validation tied to the selected renterId */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value}
        onChange={() => {}}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
      />

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="absolute right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-md border border-line bg-panel py-1 shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted">No matching renters found.</li>
          ) : (
            filtered.map((r, index) => {
              const isSelected = r.id === value;
              const isActive = index === activeIndex;
              return (
                <li
                  key={r.id}
                  id={`${listboxId}-${r.id}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectRenter(r);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm ${
                    isActive ? "bg-paper text-ink" : "text-ink"
                  } ${isSelected ? "font-medium" : ""}`}
                >
                  <div className="min-w-0">
                    <div className="truncate">
                      <span className="font-mono text-xs text-muted">{r.profileId}</span>
                      <span className="mx-1.5 text-muted">—</span>
                      <span>{r.fullName}</span>
                    </div>
                    <div className="truncate text-xs text-muted">
                      {r.phone}
                      {r.email ? ` · ${r.email}` : ""}
                      {!r.compliance.ok && <span className="text-rose-700"> · missing documents</span>}
                    </div>
                  </div>
                  {isSelected && <Check size={15} className="shrink-0 text-brand" aria-hidden="true" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
