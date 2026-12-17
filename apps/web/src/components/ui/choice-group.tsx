import { useId } from "react";

/**
 * Pick one of a few options. Native radios, so keyboard and screen readers work for free;
 * each option is a 44 px tap target with its description inline.
 */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  columns = 1,
}: {
  legend: string;
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; description?: string }[];
  /** Two columns, for short labels. */
  columns?: 1 | 2;
}) {
  const id = useId();
  return (
    <fieldset>
      <legend className="font-medium">{legend}</legend>
      <div className={columns === 2 ? "mt-1 grid grid-cols-2 gap-2" : "mt-1 grid gap-2"}>
        {options.map((option) => {
          const optionId = `${id}-${option.value}`;
          return (
            <label
              key={option.value}
              htmlFor={optionId}
              className="border-border-input bg-surface has-checked:border-primary has-checked:bg-sunken has-focus-visible:outline-primary flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
            >
              <input
                id={optionId}
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                className="accent-primary size-5 shrink-0"
              />
              <span className="min-w-0">
                <span className="block font-medium">{option.label}</span>
                {option.description && (
                  <span className="text-muted text-small block">{option.description}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
