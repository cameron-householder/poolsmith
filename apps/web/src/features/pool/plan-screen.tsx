"use client";

import { format } from "date-fns";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { PlanView } from "./plan-view";
import { makePlan } from "./plan";
import { PoolLoadError } from "./pool-load-error";
import { getServerSnapshot, getSnapshot, subscribe } from "./store";

/** The plan for the latest test: loading, error, no test yet, and the plan itself. */
export function PlanScreen() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (state.status === "loading") return <Skeleton />;
  if (state.status === "error") return <PoolLoadError recovery={state.recovery} />;

  const test = state.status === "ready" ? state.latestTest : null;
  if (state.status !== "ready" || !test) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No plan yet"
        action={
          <Button asChild>
            <Link href={state.status === "ready" ? "/pool/test" : "/pool"}>
              {state.status === "ready" ? "Log a test" : "Set up your pool"}
            </Link>
          </Button>
        }
      >
        {state.status === "ready"
          ? "Log a test and we'll work out what to add, how much, and in what order."
          : "Set up your pool, then log a test to get a plan."}
      </EmptyState>
    );
  }

  // A test saved before plans existed has none stored: make one now, and say so.
  const stored = test.plan;
  const plan = stored ?? makePlan(state.pool, test.readings, "clear");

  return (
    <div>
      <PageHeader
        title="Your plan"
        subtitle={`For your test on ${format(new Date(test.testedAt), "MMM d, yyyy")}.`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/pool">Done</Link>
          </Button>
        }
      />
      {!stored && (
        <div className="pb-6">
          <Notice tone="info" title="Made just now">
            <p>
              This test was saved before plans existed, so this plan was worked out when you opened
              it.
            </p>
          </Notice>
        </div>
      )}
      <PlanView plan={plan} profile={state.pool} />
    </div>
  );
}
