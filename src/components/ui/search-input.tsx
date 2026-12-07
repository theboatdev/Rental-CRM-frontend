import { Search } from "lucide-react";

/** A list's search box: a magnifier, a placeholder saying what it searches, and an accessible label. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <label className={`relative block min-w-60 flex-1 sm:max-w-sm ${className}`}>
      <span className="sr-only">{label}</span>
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-10 w-full rounded-md border border-line bg-panel py-2 pr-3 pl-9 font-sans text-base text-ink placeholder:text-muted/70 sm:text-sm"
      />
    </label>
  );
}
