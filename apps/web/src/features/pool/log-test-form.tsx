"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { FormActions } from "@/components/ui/form-actions";
import { PageHeader } from "@/components/ui/page-header";
import { Banner } from "@/components/ui/states";
import type { PoolRecord } from "./model";
import { ReadingNote } from "./reading-results";
import {
  assessReadings,
  emptyTestForm,
  formatBalance,
  readingsSoFar,
  specsFor,
  validateTestForm,
  type ReadingKey,
  type Readings,
  type TestForm,
} from "./readings";
import { CONDITIONS, type Condition } from "./plan";
import { saveTest } from "./store";
import { ReadingChip } from "./reading-results";

/** One form for every reading. Each shows low, OK or high against this pool's targets as typed. */
export function LogTestForm({
  pool,
  onSaved,
}: {
  pool: PoolRecord;
  onSaved: (readings: Readings) => void;
}) {
  const isSalt = pool.sanitizer === "salt";
  const specs = specsFor(isSalt);
  const [form, setForm] = useState<TestForm>(emptyTestForm);
  const [touched, setTouched] = useState<Set<ReadingKey>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [condition, setCondition] = useState<Condition>("clear");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const moreId = useId();

  const result = validateTestForm(form, isSalt);
  const errors = result.ok ? {} : result.errors;
  const shown = (key: ReadingKey) => (submitted || touched.has(key) ? errors[key] : undefined);

  const live = assessReadings(pool, readingsSoFar(form, isSalt));
  const balance = live.results.find((r) => r.reading === "saturationIndex");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!result.ok) {
      // Open "More readings" if that's where the problem is, then go to the first thing to fix.
      if (specs.some((s) => s.more && errors[s.key])) setMoreOpen(true);
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    if (saving) return;
    setSaving(true);
    const saved = await saveTest(result.readings, condition);
    if (saved.ok) {
      onSaved(result.readings);
    } else {
      setSaving(false);
      setSaveError(saved.message);
    }
  }

  const field = (key: ReadingKey) => {
    const spec = specs.find((s) => s.key === key)!;
    const assessment = live.results.find((r) => r.reading === key);
    return (
      <Field
        key={key}
        label={spec.label}
        unit={spec.unit}
        inputMode={spec.whole ? "numeric" : "decimal"}
        autoComplete="off"
        hint={spec.hint}
        value={form[key]}
        error={shown(key)}
        note={assessment && !errors[key] ? <ReadingNote assessment={assessment} /> : undefined}
        onChange={(e) => {
          setForm((f) => ({ ...f, [key]: e.target.value }));
          setSaveError(null);
        }}
        onBlur={() => setTouched((t) => new Set(t).add(key))}
      />
    );
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-6">
      <PageHeader
        title="Log a test"
        subtitle={`Readings for ${pool.name}. Enter whichever you have.`}
      />

      {submitted && errors.form && <Banner>{errors.form}</Banner>}

      {specs.filter((s) => !s.more).map((s) => field(s.key))}

      <div className="border-border border-t pt-4">
        <Button
          variant="text"
          aria-expanded={moreOpen}
          aria-controls={moreId}
          onClick={() => setMoreOpen((open) => !open)}
        >
          {moreOpen ? (
            <ChevronUp aria-hidden className="size-5" />
          ) : (
            <ChevronDown aria-hidden className="size-5" />
          )}
          {moreOpen ? "Fewer readings" : "More readings"}
        </Button>
        <div id={moreId} hidden={!moreOpen} className="mt-4 grid gap-6">
          {specs.filter((s) => s.more).map((s) => field(s.key))}
        </div>
      </div>

      <ChoiceGroup
        legend="How does the water look?"
        name="condition"
        value={condition}
        onChange={setCondition}
        options={CONDITIONS}
      />

      <section aria-labelledby="balance-title" className="border-border border-t pt-4">
        <h2 id="balance-title" className="font-medium">
          Water balance
        </h2>
        {balance ? (
          <div className="mt-2 flex flex-wrap items-start gap-2">
            <span data-testid="balance-live">{formatBalance(balance.value)}</span>
            <ReadingChip assessment={balance} />
            <span className="text-small min-w-0 flex-1">{balance.message}</span>
          </div>
        ) : (
          <p className="text-muted text-small mt-1">
            {live.balanceNote
              ? `We couldn't work it out. ${live.balanceNote}`
              : "Shown once you enter pH, alkalinity, calcium and water temperature."}
          </p>
        )}
      </section>

      {saveError && <Banner>{saveError}</Banner>}

      <FormActions
        cancel={
          <Button variant="text" asChild>
            <Link href="/pool">Cancel</Link>
          </Button>
        }
        main={
          <Button type="submit" busy={saving}>
            Save test
          </Button>
        }
      />
    </form>
  );
}
