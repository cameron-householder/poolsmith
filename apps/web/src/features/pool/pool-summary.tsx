import { format } from "date-fns";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { targetsFor, type Range, type Reading } from "@poolsmith/chem";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ReadingResults } from "./reading-results";
import type { SavedTest } from "./readings";
import {
  SANITIZER_LABELS,
  SHAPE_LABELS,
  SURFACE_LABELS,
  describeDepth,
  describeSize,
  formatGallons,
  volumeOf,
  type PoolRecord,
} from "./model";

/** What each reading is for, in plain English first (docs/DESIGN.md §11). */
const READINGS: { key: Reading; label: string; why: string }[] = [
  {
    key: "freeChlorine",
    label: "Free chlorine",
    why: "Kills germs and algae. Needs more when stabilizer is higher.",
  },
  {
    key: "pH",
    label: "pH",
    why: "How acidic the water is. Keeps swimmers comfortable and chlorine working.",
  },
  { key: "totalAlkalinity", label: "Alkalinity", why: "Holds pH steady so it doesn't swing." },
  {
    key: "calciumHardness",
    label: "Calcium",
    why: "Too little eats at the surface; too much leaves scale.",
  },
  { key: "cyanuricAcid", label: "Stabilizer", why: "Shields chlorine from the sun." },
  { key: "salt", label: "Salt", why: "Fuel for your salt cell. Check your cell's manual." },
  {
    key: "saturationIndex",
    label: "Water balance",
    why: "Whether the water will etch or scale. Near zero is balanced.",
  },
];

function idealText(range: Range): string {
  const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const span =
    range.idealMin < 0
      ? `${n(range.idealMin).replace("-", "−")} to ${n(range.idealMax)}`
      : `${n(range.idealMin)}–${n(range.idealMax)}`;
  return range.unit === "ppm" ? `${span} ppm` : range.unit === "pH" ? `${span} pH` : span;
}

export function PoolSummary({
  pool,
  latestTest,
  onEdit,
}: {
  pool: PoolRecord;
  latestTest: SavedTest | null;
  onEdit: () => void;
}) {
  const targets = targetsFor({ surface: pool.surface, sanitizer: pool.sanitizer });
  const rows: [string, string][] = [
    ["Shape", SHAPE_LABELS[pool.outline.shape]],
    ["Size", describeSize(pool)],
    ["Depth", describeDepth(pool)],
    ["Surface", SURFACE_LABELS[pool.surface]],
    ["Sanitizer", SANITIZER_LABELS[pool.sanitizer]],
    ...(pool.zipCode ? ([["ZIP code", pool.zipCode]] as [string, string][]) : []),
  ];

  return (
    <div>
      <PageHeader
        title={pool.name}
        subtitle={`${SURFACE_LABELS[pool.surface]} · ${SANITIZER_LABELS[pool.sanitizer]}`}
        actions={
          <Button variant="secondary" onClick={onEdit}>
            <Pencil aria-hidden className="size-4" />
            Edit
          </Button>
        }
      />

      <section aria-labelledby="latest" className="border-border border-t py-6">
        <h2 id="latest" className="text-section-title">
          Latest test
        </h2>
        {latestTest ? (
          <>
            <p className="text-muted mt-1">
              {format(new Date(latestTest.testedAt), "MMM d, yyyy")}
            </p>
            <div className="mt-2">
              <ReadingResults profile={pool} readings={latestTest.readings} />
            </div>
          </>
        ) : (
          <p className="text-muted mt-1">No tests yet. Log one to see where your water stands.</p>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-4">
          <Button asChild>
            <Link href="/pool/test">Log a test</Link>
          </Button>
          {latestTest && (
            <Button variant="secondary" asChild>
              <Link href="/pool/plan">See your plan</Link>
            </Button>
          )}
          {latestTest && (
            <Button variant="text" asChild>
              <Link href="/pool/history">History</Link>
            </Button>
          )}
        </div>
      </section>

      <section aria-labelledby="volume" className="border-border border-t py-6">
        <h2 id="volume" className="text-section-title">
          Water volume
        </h2>
        <p className="text-reading mt-2" data-testid="volume">
          {formatGallons(volumeOf(pool))}
        </p>
        <p className="text-muted mt-2">
          Worked out from your measurements, to the nearest 100 gallons. Every dose depends on it,
          so measure again if it looks off.
        </p>
      </section>

      <section aria-labelledby="details" className="border-border border-t py-6">
        <h2 id="details" className="text-section-title">
          Your pool
        </h2>
        <dl className="mt-2">
          {rows.map(([term, detail]) => (
            <div
              key={term}
              className="border-border flex items-baseline justify-between gap-4 border-b py-3 last:border-0"
            >
              <dt className="text-muted">{term}</dt>
              <dd className="truncate text-right font-medium">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="aim" className="border-border border-t py-6">
        <h2 id="aim" className="text-section-title">
          Where to aim
        </h2>
        <p className="text-muted mt-1">
          Ideal ranges for a {SURFACE_LABELS[pool.surface].toLowerCase()} pool with{" "}
          {pool.sanitizer === "salt" ? "a salt system" : "chlorine"}.
        </p>
        <ul className="mt-2">
          {READINGS.map(({ key, label, why }) => {
            const range = targets[key];
            if (!range) return null;
            return (
              <li key={key} className="border-border border-b py-3 last:border-0">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{label}</span>
                  <span className="text-right whitespace-nowrap" data-testid={`aim-${key}`}>
                    {idealText(range)}
                  </span>
                </div>
                <p className="text-muted text-small mt-1">{why}</p>
              </li>
            );
          })}
        </ul>
        <p className="text-muted text-small mt-2">
          Free chlorine here assumes the usual stabilizer level. We adjust it once you log a test.
        </p>
      </section>
    </div>
  );
}
