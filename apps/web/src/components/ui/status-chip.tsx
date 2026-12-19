import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/**
 * A status is never colour alone (docs/DESIGN.md §10): every chip carries a word and an icon.
 * The tones are the semantic colours and mean nothing else (docs/decisions/0003-look.md). Text,
 * icon and border share the colour, on the plain surface: a tint behind the text failed AA for
 * `good` in the light theme (4.25:1).
 */
const TONES = {
  good: { style: "border-good text-good", icon: CircleCheck },
  caution: { style: "border-caution text-caution", icon: CircleAlert },
  danger: { style: "border-danger text-danger", icon: TriangleAlert },
  info: { style: "border-info text-info", icon: CircleAlert },
} as const;

export function StatusChip({
  tone,
  direction,
  children,
}: {
  tone: keyof typeof TONES;
  /** For a reading that is too low or too high: an arrow instead of the tone's icon. */
  direction?: "up" | "down";
  children: ReactNode;
}) {
  const { style, icon } = TONES[tone];
  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : icon;
  return (
    <span
      className={`text-small bg-surface inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-semibold whitespace-nowrap ${style}`}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </span>
  );
}
