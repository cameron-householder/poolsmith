"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { emptyForm, formFromPool } from "./model";
import { PoolFormScreen } from "./pool-form";
import { PoolSummary } from "./pool-summary";
import { clearPool, parseStored, readRaw, subscribe } from "./storage";

/** The pool profile screen: loading, set up, view, edit, and error. */
export function PoolProfile() {
  // undefined on the server and during hydration, so the first paint is the loading state.
  const raw = useSyncExternalStore(subscribe, readRaw, () => undefined);
  const [editing, setEditing] = useState(false);

  if (raw === undefined) return <Skeleton />;

  const stored = parseStored(raw);

  if (stored.status === "error") {
    return (
      <ErrorState
        title="We couldn't read your saved pool"
        action={<Button onClick={clearPool}>Start over</Button>}
      >
        The saved details are damaged or unreadable. Starting over clears them so you can enter your
        pool again.
      </ErrorState>
    );
  }

  if (stored.status === "empty") {
    return <PoolFormScreen initial={emptyForm} editing={false} onSaved={() => setEditing(false)} />;
  }

  if (editing) {
    return (
      <PoolFormScreen
        initial={formFromPool(stored.pool)}
        editing
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return <PoolSummary pool={stored.pool} onEdit={() => setEditing(true)} />;
}
