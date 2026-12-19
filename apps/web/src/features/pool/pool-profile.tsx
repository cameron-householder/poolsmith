"use client";

import { useState, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/ui/states";
import { emptyForm, formFromPool } from "./model";
import { PoolFormScreen } from "./pool-form";
import { PoolLoadError } from "./pool-load-error";
import { PoolSummary } from "./pool-summary";
import { getServerSnapshot, getSnapshot, subscribe } from "./store";

/** The pool profile screen: loading, set up, view, edit, and error. */
export function PoolProfile() {
  // The server and the first client paint both see "loading", so nothing mismatches.
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [editing, setEditing] = useState(false);

  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <PoolLoadError recovery={state.recovery} />;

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

  return (
    <PoolSummary pool={state.pool} latestTest={state.latestTest} onEdit={() => setEditing(true)} />
  );
}
