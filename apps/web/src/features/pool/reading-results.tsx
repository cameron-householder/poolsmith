import type { PoolProfile, ReadingAssessment } from "@poolsmith/chem";
import { StatusChip } from "@/components/ui/status-chip";
import {
  READING_SPECS,
  assessReadings,
  formatBalance,
  formatReading,
  type ReadingKey,
  type Readings,
} from "./readings";

/**
 * How one assessed reading looks: a word and an icon, in a semantic colour. Out of the acceptable
 * range is danger; acceptable but off the ideal band is caution; inside the ideal band is good.
 */
export function ReadingChip({ assessment }: { assessment: ReadingAssessment }) {
  if (assessment.status === "low") {
    return (
      <StatusChip tone="danger" direction="down">
        Low
      </StatusChip>
    );
  }
  if (assessment.status === "high") {
    return (
      <StatusChip tone="danger" direction="up">
        High
      </StatusChip>
    );
  }
  return assessment.ideal ? (
    <StatusChip tone="good">Balanced</StatusChip>
  ) : (
    <StatusChip tone="caution">OK, not ideal</StatusChip>
  );
}

/** The engine's one-line explanation of a reading, in plain words. */
export function ReadingNote({ assessment }: { assessment: ReadingAssessment }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ReadingChip assessment={assessment} />
      <span className="text-small min-w-0 flex-1">{assessment.message}</span>
    </div>
  );
}

/** Every reading in a test with its status, and the water balance when it can be worked out. */
export function ReadingResults({
  profile,
  readings,
  showMessages = false,
}: {
  profile: PoolProfile;
  readings: Readings;
  showMessages?: boolean;
}) {
  const { results, balanceNote } = assessReadings(profile, readings);
  const byKey = new Map<string, ReadingAssessment>(results.map((r) => [r.reading, r]));
  const balance = byKey.get("saturationIndex");

  const rows = READING_SPECS.filter((s) => readings[s.key] !== undefined).map((spec) => ({
    key: spec.key as ReadingKey,
    label: spec.label,
    value: formatReading(spec.key, readings[spec.key]!),
    assessment: byKey.get(spec.key),
  }));

  return (
    <div>
      <ul>
        {rows.map((row) => (
          <li key={row.key} className="border-border border-b py-3 last:border-0">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{row.label}</span>
              <span className="flex items-center gap-3">
                <span data-testid={`reading-${row.key}`}>{row.value}</span>
                {row.assessment && <ReadingChip assessment={row.assessment} />}
              </span>
            </div>
            {showMessages && row.assessment && (
              <p className="text-muted text-small mt-1">{row.assessment.message}</p>
            )}
          </li>
        ))}
        {balance && (
          <li className="border-border border-b py-3 last:border-0">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">Water balance</span>
              <span className="flex items-center gap-3">
                <span data-testid="reading-saturationIndex">{formatBalance(balance.value)}</span>
                <ReadingChip assessment={balance} />
              </span>
            </div>
            {showMessages && <p className="text-muted text-small mt-1">{balance.message}</p>}
          </li>
        )}
      </ul>
      {balanceNote && (
        <p className="text-muted text-small mt-2">
          We couldn&apos;t work out the water balance. {balanceNote}
        </p>
      )}
    </div>
  );
}
