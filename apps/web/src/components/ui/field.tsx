import type { InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/lib/cn";

/**
 * A labelled text input (docs/DESIGN.md §8). The label is always visible; the error sits under
 * the field and says how to fix it; a unit sits inside the field so the number is never bare.
 */
export function Field({
  label,
  required,
  unit,
  hint,
  note,
  error,
  ...input
}: {
  label: string;
  required?: boolean | undefined;
  /** Shown inside the field's right edge: "ft", "ppm". */
  unit?: string | undefined;
  hint?: ReactNode | undefined;
  /** Live feedback under the input, such as a reading's status. */
  note?: ReactNode | undefined;
  error?: string | undefined;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "required" | "className" | "id">) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const noteId = `${id}-note`;
  const describedBy = [hint ? hintId : null, note ? noteId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
        {required && (
          <span aria-hidden className="text-danger">
            {" *"}
          </span>
        )}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            "bg-surface text-ink focus-visible:outline-primary min-h-11 w-full rounded-sm border px-3 focus-visible:outline-2 focus-visible:outline-offset-1",
            error ? "border-danger" : "border-border-input",
            unit && "pr-12",
          )}
          {...input}
        />
        {unit && (
          <span
            aria-hidden
            className="text-muted pointer-events-none absolute inset-y-0 right-3 flex items-center"
          >
            {unit}
          </span>
        )}
      </div>
      {note && (
        <div id={noteId} className="mt-2">
          {note}
        </div>
      )}
      {hint && (
        <p id={hintId} className="text-muted text-small mt-1">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-danger text-small mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
