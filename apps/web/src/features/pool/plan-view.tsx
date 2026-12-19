import { PLAN_LIMITS, type PoolProfile } from "@poolsmith/chem";
import { Clock, TriangleAlert } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { formatGallons } from "./model";
import {
  ENGINE_VERSION,
  hasChemical,
  formatWait,
  projectedReadings,
  stepAmount,
  stepChange,
  stepTitle,
  type PlanStep,
  type StoredPlan,
} from "./plan";
import { ReadingResults } from "./reading-results";

const STOPS = {
  retest: "Retest before you add anything",
  dontSwim: "Don't swim yet",
  callAPro: "This one needs a pool pro",
} as const;

function Step({ step, number }: { step: PlanStep; number: number }) {
  const amount = stepAmount(step);
  const change = stepChange(step);
  return (
    <li className="border-border flex gap-3 border-b py-5 last:border-0">
      <span
        aria-hidden
        className="bg-sunken text-ink grid size-8 shrink-0 place-items-center rounded-full font-semibold"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">
          <span className="sr-only">Step {number}: </span>
          {stepTitle(step)}
        </h3>
        {amount && (
          <p className="text-section-title mt-1" data-testid="step-amount">
            {amount}
          </p>
        )}
        {change && <p className="text-muted">{change}</p>}
        <p className="mt-2">{step.reason}</p>
        {step.how && <p className="mt-2">{step.how}</p>}
        {step.part && step.part.of > 1 && (
          <p className="mt-2 font-medium">
            Part {step.part.n} of {step.part.of}. This dose is split so the water doesn&apos;t
            overshoot. Add this part, wait, and retest before the next.
          </p>
        )}
        {step.warning && (
          <p className="text-caution mt-2 flex items-start gap-2 font-medium">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {step.warning}
          </p>
        )}
        <p className="text-muted mt-2 flex items-center gap-2">
          <Clock aria-hidden className="size-5 shrink-0" />
          Then wait {formatWait(step.waitMinutes)}, pump running.
        </p>
      </div>
    </li>
  );
}

/** A treatment plan, in the order to do it (docs/DESIGN.md §11). */
export function PlanView({ plan, profile }: { plan: StoredPlan; profile: PoolProfile }) {
  const { steps, stop, notes, offerPro } = plan.plan;
  const { assumptions } = plan;
  const projected = projectedReadings(plan);
  const both = hasChemical(plan, "acid") && hasChemical(plan, "chlorine");

  return (
    <div className="grid gap-6">
      {stop && (
        <Notice tone="danger" title={STOPS[stop.kind]} urgent>
          <p>{stop.reason}</p>
          {steps.length > 0 && <p>Here is what you can safely do in the meantime.</p>}
        </Notice>
      )}

      {steps.length > 0 && (
        <Notice tone="info" title="Follow the product label">
          <p>
            Read the label on every product before you use it, and follow its directions and
            warnings. If the label and this plan disagree, follow the label.
          </p>
        </Notice>
      )}

      {steps.length === 0 && !stop && (
        <Notice tone="info" title="Nothing to add right now">
          <p>Everything you tested is where it should be. Test again in a week.</p>
        </Notice>
      )}

      {steps.length > 0 && (
        <section aria-labelledby="steps-title">
          <h2 id="steps-title" className="text-section-title">
            Do these in order
          </h2>
          {both && (
            <p className="text-muted mt-1">
              Acid and chlorine are separate steps on purpose. Together they give off harmful gas,
              so they go in at opposite ends of the pool, pump running, at least{" "}
              {PLAN_LIMITS.acidChlorineMinutes} minutes apart.
            </p>
          )}
          <ol className="mt-2">
            {steps.map((step, i) => (
              <Step key={i} step={step} number={i + 1} />
            ))}
          </ol>
        </section>
      )}

      {offerPro && (
        <Notice tone="info" title="A pro could save you days">
          <p>{offerPro}</p>
        </Notice>
      )}

      {steps.length > 0 && Object.keys(projected).length > 0 && (
        <section aria-labelledby="after-title" className="border-border border-t pt-6">
          <h2 id="after-title" className="text-section-title">
            Where this should leave your water
          </h2>
          <p className="text-muted mt-1">After every step is done and the water has mixed.</p>
          <div className="mt-2">
            <ReadingResults profile={profile} readings={projected} />
          </div>
        </section>
      )}

      {notes.length > 0 && (
        <section aria-labelledby="notes-title" className="border-border border-t pt-6">
          <h2 id="notes-title" className="text-section-title">
            Left alone on purpose
          </h2>
          <ul className="mt-2 grid gap-2">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="basis-title" className="border-border border-t pt-6">
        <h2 id="basis-title" className="text-section-title">
          How this was worked out
        </h2>
        <p className="mt-2">
          For {formatGallons(assumptions.gallons)}, using {assumptions.chlorineProduct} and{" "}
          {assumptions.acidProduct}. If your products are a different strength, these amounts will
          be wrong: check the strength printed on your label.
        </p>
        <p className="text-muted text-small mt-2">
          Made by Poolsmith&apos;s chemistry engine, version {ENGINE_VERSION}.
        </p>
      </section>
    </div>
  );
}
