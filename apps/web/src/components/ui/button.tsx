import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * The only place a button's size, radius and colors are decided (docs/DESIGN.md §5).
 * Screens pick a variant; they never pass classes.
 */
const button = cva(
  "relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md px-4 font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        secondary: "border border-border-input bg-surface text-ink hover:bg-sunken",
        text: "text-primary hover:bg-sunken",
        danger: "bg-danger text-bg hover:opacity-90",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> {
  /** Render as the child element (a link, say) with the button's look. */
  asChild?: boolean;
  /** Shows a spinner, keeps the width, and ignores presses. */
  busy?: boolean;
}

export function Button({
  variant,
  asChild = false,
  busy = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot className={button({ variant })} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      type={type}
      className={button({ variant })}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      <span className={cn("inline-flex items-center gap-2", busy && "invisible")}>{children}</span>
      {busy && <LoaderCircle aria-hidden className="absolute size-5 animate-spin" />}
    </button>
  );
}
