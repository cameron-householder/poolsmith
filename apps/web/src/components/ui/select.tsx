import { useId } from "react";

/**
 * Pick one of several short options from a native list, so keyboard, screen readers and the
 * phone's own picker all work. Looks like a Field (docs/DESIGN.md §8).
 */
export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="border-border-input bg-surface text-ink focus-visible:outline-primary mt-1 min-h-11 w-full rounded-sm border px-3 focus-visible:outline-2 focus-visible:outline-offset-1"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
