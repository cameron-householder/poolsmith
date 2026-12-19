"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { emptyForm, formFromPool } from "./model";
import { PoolFormScreen } from "./pool-form";
import { PoolSummary } from "./pool-summary";
import { getServerSnapshot, getSnapshot, refresh, resetPool, subscribe } from "./store";

/** The pool profile screen: loading, set up, view, edit, and error. */
export function PoolProfile() {
  // The server and the first client paint both see "loading", so nothing mismatches.
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [editing, setEditing] = useState(false);

  if (state.status === "loading") return <Skeleton />;

  if (state.status === "error") {
    return state.recovery === "reset" ? (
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

  if (state.status === "empty") {
    return <PoolFormScreen initial={emptyForm} editing={false} onSaved={() => setEditing(false)} />;
  }

  if (editing) {
    return (
      <PoolFormScreen
        initial={formFromPool(state.pool)}
        editing
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return <PoolSummary pool={state.pool} onEdit={() => setEditing(true)} />;
}
