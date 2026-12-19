import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/**
 * A message that stays in the page (docs/DESIGN.md §10): a title, then what to know. The tone
 * picks the colour and icon; the title carries the meaning, so colour is never the only signal.
 */
const TONES = {
  danger: { style: "border-danger", title: "text-danger", icon: TriangleAlert },
  caution: { style: "border-caution", title: "text-caution", icon: CircleAlert },
  info: { style: "border-info", title: "text-info", icon: Info },
} as const;

export function Notice({
  tone,
  title,
  children,
  urgent = false,
}: {
  tone: keyof typeof TONES;
  title: string;
  children: ReactNode;
  /** Read out straight away: for something the person must not miss. */
  urgent?: boolean;
}) {
  const { style, title: titleStyle, icon: Icon } = TONES[tone];
  return (
    <div role={urgent ? "alert" : "note"} className={`bg-surface rounded-md border-2 p-4 ${style}`}>
      <p className={`flex items-center gap-2 font-semibold ${titleStyle}`}>
        <Icon aria-hidden className="size-5 shrink-0" />
        {title}
      </p>
      <div className="mt-2 grid gap-2">{children}</div>
    </div>
  );
}
