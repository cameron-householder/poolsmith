"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { refresh, resetPool } from "./store";

/** The pool couldn't be loaded: damaged saved data (start over) or a failed request (try again). */
export function PoolLoadError({ recovery }: { recovery: "retry" | "reset" }) {
  return recovery === "reset" ? (
    <ErrorState
      title="We couldn't read your saved pool"
      action={<Button onClick={() => void resetPool()}>Start over</Button>}
    >
      The saved details are damaged or unreadable. Starting over clears them so you can enter your
      pool again.
    </ErrorState>
  ) : (
    <ErrorState
      title="We couldn't load your pool"
      action={<Button onClick={() => void refresh()}>Try again</Button>}
    >
      Check your connection, then try again. Your pool is still saved.
    </ErrorState>
  );
}
