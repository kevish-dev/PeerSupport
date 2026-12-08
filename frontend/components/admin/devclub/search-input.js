"use client";

// Adapted from DevClub UI Search Input for text entry in staff workflows.
import { useId, useRef } from "react";
import { LoaderCircle, Search, X } from "lucide-react";
import { cn } from "./classNames";

export function SearchInput({
  as: Field = "input",
  label,
  value,
  onChange,
  onSubmit,
  onClear,
  clearLabel = "Clear mentor search",
  busy = false,
  className,
  ...props
}) {
  const id = useId();
  const input = useRef(null);
  const searching = Boolean(onSubmit);
  const SearchIcon = busy ? LoaderCircle : Search;

  return (
    <div
      role={searching ? "search" : undefined}
      className={cn(
        "flex min-h-10 w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1 transition-colors focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 dark:border-zinc-700 dark:bg-zinc-950",
        className,
      )}
    >
      <label htmlFor={id} className="sr-only">{label}</label>
      {searching && (
        <SearchIcon size={16} aria-hidden="true" className={cn("shrink-0 text-zinc-500", busy && "motion-safe:animate-spin")} />
      )}
      <Field
        {...props}
        id={id}
        ref={input}
        type={Field === "input" ? props.type ?? (searching ? "search" : "text") : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={searching ? (event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onSubmit(value);
          }
          if (event.key === "Escape" && value) {
            event.stopPropagation();
            onClear?.();
          }
        } : undefined}
        className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-500 dark:text-zinc-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {searching && value && (
        <button
          type="button"
          aria-label={clearLabel}
          className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-zinc-800"
          onClick={() => { onClear?.(); input.current?.focus(); }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
