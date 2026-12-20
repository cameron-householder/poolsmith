"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { getServerSnapshot, getSnapshot, subscribe } from "./store";

/**
 * The home page's buttons. Someone who has a pool is taken to it; only someone with none is asked
 * to set one up. While it loads (and with no JavaScript) the link says "Your pool", which is right
 * for anyone returning and still leads a new visitor to the setup form.
 */
export function HomeActions() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hasPool = state.status === "ready";
  const isNew = state.status === "empty";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button asChild>
        <Link href="/pool">{isNew ? "Set up your pool" : "Your pool"}</Link>
      </Button>
      {hasPool && (
        <Button variant="secondary" asChild>
          <Link href="/pool/test">Log a test</Link>
        </Button>
      )}
      <Button variant="secondary" asChild>
        <Link href="/guides">Season guides</Link>
      </Button>
    </div>
  );
}
