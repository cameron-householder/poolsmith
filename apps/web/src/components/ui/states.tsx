import { TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Grey shapes where content will be, at least three rows (docs/DESIGN.md §9). */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-3">
      {Array.from({ length: Math.max(3, rows) }, (_, i) => (
        <div key={i} className="bg-sunken h-11 animate-pulse rounded-md" />
      ))}
    </div>
  );
}

/** What went wrong, in plain words, and a way to try again. */
export function ErrorState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div role="alert" className="border-border bg-surface grid gap-3 rounded-lg border p-4">
      <p className="text-danger flex items-center gap-2 font-semibold">
        <TriangleAlert aria-hidden className="size-5 shrink-0" />
        {title}
      </p>
      <p>{children}</p>
      <div>{action}</div>
    </div>
  );
}

/** A non-blocking message that stays in the page (docs/DESIGN.md §10). */
export function Banner({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="border-danger text-danger flex items-start gap-2 rounded-md border px-3 py-2"
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Nothing here yet: an icon, one sentence, and the next step as a button (docs/DESIGN.md §9). */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="border-border grid justify-items-start gap-3 rounded-lg border p-4">
      <Icon aria-hidden className="text-muted size-8" />
      <p className="text-section-title">{title}</p>
      <p className="text-muted">{children}</p>
      <div>{action}</div>
    </div>
  );
}
