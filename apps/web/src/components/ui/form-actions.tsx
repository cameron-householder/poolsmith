import type { ReactNode } from "react";

/**
 * The foot of a form (docs/DESIGN.md §5): Cancel on the left, the one main action on the right,
 * on one line at every width. On a phone the main action takes the remaining width, within reach
 * of a thumb; on a desktop both size to their content.
 */
export function FormActions({ cancel, main }: { cancel: ReactNode; main: ReactNode }) {
  return (
    <div className="border-border bg-bg sticky bottom-0 -mx-4 flex items-center gap-3 border-t px-4 py-3 sm:static sm:mx-0 sm:justify-between sm:border-0 sm:px-0 [&>:last-child]:flex-1 sm:[&>:last-child]:flex-none">
      {cancel}
      {main}
    </div>
  );
}
