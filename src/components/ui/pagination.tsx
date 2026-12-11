"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

/** Page sizes for tables. Card grids pass their own (multiples of the column count). */
export const PAGE_SIZES: readonly number[] = [10, 25, 50, 100];
/** For a 3-column card grid, so every page fills whole rows. */
export const GRID_PAGE_SIZES: readonly number[] = [12, 24, 48, 96];

export interface Paged<T> {
  /** The rows on the current page. */
  rows: T[];
  /** 1-based, always within 1…pageCount. */
  page: number;
  pageCount: number;
  pageSize: number;
  /** The choices offered in the rows-per-page picker. */
  pageSizes: readonly number[];
  total: number;
  /** 0-based index of the first row shown, and one past the last. */
  from: number;
  to: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

/**
 * Pages through a list that's already loaded (and searched or filtered) in
 * the browser. Changing `resetKey` (e.g. the search text and filters) goes
 * back to the first page, and the page is kept in range when the list shrinks.
 */
export function usePagination<T>(
  items: readonly T[],
  { resetKey = "", pageSizes = PAGE_SIZES, initialPageSize = 25 }: { resetKey?: string; pageSizes?: readonly number[]; initialPageSize?: number } = {},
): Paged<T> {
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  // The page, with the filters it was chosen under: new filters mean page 1, without an effect.
  const [state, setState] = useState({ page: 1, key: resetKey });
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const requested = state.key === resetKey ? state.page : 1;
  const page = Math.min(Math.max(1, requested), pageCount);
  const from = (page - 1) * pageSize;
  const to = Math.min(from + pageSize, total);

  return {
    rows: items.slice(from, to),
    page,
    pageCount,
    pageSize,
    pageSizes,
    total,
    from,
    to,
    setPage: (next) => setState({ page: next, key: resetKey }),
    setPageSize: (size) => {
      setPageSizeState(size);
      // Stay on the page that holds the first row currently shown.
      setState({ page: Math.floor(from / size) + 1, key: resetKey });
    },
  };
}

/** Page numbers to show around the current one, with gaps ("…") between far-apart ones. */
function pageNumbers(page: number, pageCount: number): Array<number | "gap"> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(n - sorted[i - 1] === 2 ? n - 1 : "gap");
    out.push(n);
  });
  return out;
}

const control =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The bar under a paged table: "Showing 26–50 of 132 renters", the page
 * size, and previous / page numbers / next. Hidden when there's nothing to show.
 */
export function Pagination<T>({ paged, noun = "rows", className = "border-t border-line" }: { paged: Paged<T>; noun?: string; className?: string }) {
  const { page, pageCount, pageSize, pageSizes, total, from, to, setPage, setPageSize } = paged;
  if (total === 0) return null;
  const go = (next: number) => setPage(Math.min(Math.max(1, next), pageCount));

  return (
    <nav aria-label="Pagination" className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 font-sans text-xs text-muted ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-live="polite">
          Showing <strong className="text-ink">{from + 1}</strong>–<strong className="text-ink">{to}</strong> of <strong className="text-ink">{total}</strong> {noun}
        </span>
        <label className="flex items-center gap-1.5">
          Rows per page
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="min-h-9 rounded-md border border-ink/15 bg-panel px-2 text-xs font-semibold text-ink focus:border-ink focus:outline-none"
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Previous page" className={`${control} border-ink/15 bg-panel text-ink hover:bg-paper`}>
            <ChevronLeft size={14} />
          </button>
          {pageNumbers(page, pageCount).map((n, i) =>
            n === "gap" ? (
              <span key={`gap-${i}`} className="px-1" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => go(n)}
                aria-current={n === page ? "page" : undefined}
                aria-label={`Page ${n}`}
                className={`${control} ${n === page ? "border-ink bg-ink text-white" : "border-ink/15 bg-panel text-ink hover:bg-paper"}`}
              >
                {n}
              </button>
            ),
          )}
          <button type="button" onClick={() => go(page + 1)} disabled={page === pageCount} aria-label="Next page" className={`${control} border-ink/15 bg-panel text-ink hover:bg-paper`}>
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </nav>
  );
}
