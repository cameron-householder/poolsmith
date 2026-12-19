"use client";

import Link from "next/link";
import { Droplets } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { LogTestForm } from "./log-test-form";
import { PoolLoadError } from "./pool-load-error";
import { ReadingResults } from "./reading-results";
import type { Readings } from "./readings";
import { getServerSnapshot, getSnapshot, subscribe } from "./store";

/** The log-a-test screen: loading, no pool yet, the form, and the saved result. */
export function LogTestScreen() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [saved, setSaved] = useState<Readings | null>(null);

  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <PoolLoadError recovery={state.recovery} />;

  if (state.status === "empty") {
    return (
      <EmptyState
        icon={Droplets}
        title="Set up your pool first"
        action={
          <Button asChild>
            <Link href="/pool">Set up your pool</Link>
          </Button>
        }
      >
        We compare each reading with what&apos;s right for your pool&apos;s surface and sanitizer.
      </EmptyState>
    );
  }

  if (saved) {
    return (
      <div>
        <PageHeader title="Test saved" subtitle={`Where the water in ${state.pool.name} stands.`} />
        <ReadingResults profile={state.pool} readings={saved} showMessages />
        <div className="flex items-center justify-between gap-3 pt-6">
          <Button variant="text" asChild>
            <Link href="/pool">Back to your pool</Link>
          </Button>
          <Button asChild>
            <Link href="/pool/plan">See your plan</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <LogTestForm pool={state.pool} onSaved={setSaved} />;
}
