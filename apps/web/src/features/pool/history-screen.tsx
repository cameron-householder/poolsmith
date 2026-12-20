"use client";

import { format } from "date-fns";
import Link from "next/link";
import { ChartLine } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { HistoryChart } from "./history-chart";
import {
  chartOptions,
  formatChartValue,
  seriesFor,
  type ChartKey,
  type ChartOption,
} from "./history";
import { PoolLoadError } from "./pool-load-error";
import { READING_SPECS, formatReading, type SavedTest } from "./readings";
import { getServerSnapshot, getSnapshot, subscribe } from "./store";
import type { PoolRecord } from "./model";

const PAGE = 10;

/** History: loading, error, no pool, no tests yet, then a chart per reading and the tests. */
export function HistoryScreen() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (state.status === "loading") return <Skeleton rows={5} />;
  if (state.status === "error") return <PoolLoadError recovery={state.recovery} />;

  if (state.status === "empty") {
    return (
      <EmptyState
        icon={ChartLine}
        title="No history yet"
        action={
          <Button asChild>
            <Link href="/pool">Set up your pool</Link>
          </Button>
        }
      >
        Set up your pool, then log a test. Each test adds a point to your charts.
      </EmptyState>
    );
  }

  return (
    <div>
      <PageHeader
        title="History"
        subtitle={state.pool.name}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/pool">Done</Link>
          </Button>
        }
      />
      {state.tests.length === 0 ? (
        <EmptyState
          icon={ChartLine}
          title="No tests yet"
          action={
            <Button asChild>
              <Link href="/pool/test">Log a test</Link>
            </Button>
          }
        >
          Log a test and your readings will be charted here, against the range to aim for.
        </EmptyState>
      ) : (
        <HistoryBody pool={state.pool} tests={state.tests} />
      )}
    </div>
  );
}

function HistoryBody({ pool, tests }: { pool: PoolRecord; tests: SavedTest[] }) {
  const options = useMemo(() => chartOptions(tests, pool), [tests, pool]);
  const [picked, setPicked] = useState<ChartKey>("pH");
  // The pick survives a change in what has been logged; if it has no readings, the first that does.
  const option: ChartOption | undefined = options.find((o) => o.key === picked) ?? options[0];
  const series = useMemo(
    () => (option ? seriesFor(option.key, tests, pool) : null),
    [option, tests, pool],
  );

  return (
    <>
      {option && series && (
        <section aria-labelledby="chart-title" className="border-border border-t py-6">
          <h2 id="chart-title" className="text-section-title">
            {option.label} over time
          </h2>
          <div className="mt-3">
            <Select
              label="Reading"
              value={option.key}
              onChange={setPicked}
              options={options.map((o) => ({ value: o.key, label: o.label }))}
            />
          </div>
          <div className="mt-4">
            <HistoryChart series={series} />
          </div>
          <p className="text-muted text-small mt-2" data-testid="chart-caption">
            {series.band
              ? `Shaded band: the ideal range, ${formatChartValue(series.key, series.band.min)} to ${formatChartValue(series.key, series.band.max)}${series.key === "freeChlorine" ? " for your latest stabilizer reading" : ""}.`
              : "There is no ideal range for this reading."}
            {series.points.length === 1 && " Log another test to see a trend."}
          </p>
        </section>
      )}
      <TestList tests={tests} />
    </>
  );
}

/** Every saved test, newest first, ten at a time, with its count. */
function TestList({ tests }: { tests: SavedTest[] }) {
  const [shown, setShown] = useState(PAGE);
  const visible = tests.slice(0, shown);
  return (
    <section aria-labelledby="tests-title" className="border-border border-t py-6">
      <h2 id="tests-title" className="text-section-title">
        Your tests
      </h2>
      <p className="text-muted mt-1" data-testid="test-count">
        Showing {visible.length} of {tests.length} {tests.length === 1 ? "test" : "tests"}.
      </p>
      <ul className="mt-2">
        {visible.map((test) => (
          <li
            key={test.testedAt}
            className="border-border border-b py-3 last:border-0"
            data-testid="test-row"
          >
            <p className="font-medium">{format(new Date(test.testedAt), "MMM d, yyyy")}</p>
            <ul className="text-small mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {READING_SPECS.filter((s) => test.readings[s.key] !== undefined).map((s) => (
                <li key={s.key}>
                  <span className="text-muted">{s.label} </span>
                  {formatReading(s.key, test.readings[s.key]!)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {tests.length > shown && (
        <div className="pt-3">
          <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, tests.length - shown)} more
          </Button>
        </div>
      )}
    </section>
  );
}
