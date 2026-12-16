# 0001 — Treatment planner

**Status:** Accepted, after field review (see *Field review*).
**Date:** 2026-12-15
**Milestone:** M4 in `docs/ENGINE_PLAN.md`. M5 builds it.

## The problem

A homeowner enters one water test. They need an ordered list of what to add,
how much, and how long to wait between steps, safe to follow as written, with
amounts they can actually measure.

The engine can already dose any single product and assess any single reading.
The planner adds what a pool tech does in their head: what to fix, in what
order, what to leave alone, how much to add at once, and when the job is more
than a chemical fix.

## Inputs and output

```ts
planTreatment({
  pool: PoolProfile & { gallons: number; surfaceAreaSqFt?: number },
  test: WaterReadings,
  products: {                      // what the owner has on the shelf
    chlorine: ChlorineProduct;     // liquid 12.5% unless they say otherwise
    acid: AcidProduct;             // muriatic 31.45% unless they say otherwise
  },
  fillWater?: { calciumHardness?: number; totalAlkalinity?: number },
  condition?: "clear" | "cloudy" | "green",   // what the owner sees
}): TreatmentPlan
```

```ts
interface TreatmentPlan {
  /** In order. Empty when the water needs nothing. */
  steps: Step[];
  /** The readings the plan expects once every step is done. */
  projected: WaterReadings;
  /** Present when the plan stops short; the app shows it before any step. */
  stop?: {
    kind: "retest" | "dontSwim" | "callAPro";
    reason: string;
  };
  /** Readings that are OK but not ideal, left alone on purpose. */
  notes: string[];
  /**
   * Present when the plan is doable but a local pro would save the owner days (a green
   * pool, a big drain). The app shows the plan and offers service beside it.
   */
  offerPro?: string;
}

interface Step {
  action: "add" | "drain" | "aerate" | "wait" | "retest";
  fixes: Reading;
  /** For "add": the product and the measured amount. */
  product?: string;
  amount?: { value: number; unit: "fl oz" | "qt" | "gal" | "oz" | "lb" | "cup" };
  /** For "drain": gallons and inches. */
  drain?: { gallons: number; inches?: number };
  /** One line: why this step, in plain words. */
  reason: string;
  /** How to add it: "pour slowly in front of a return", "pre-dissolve in a bucket". */
  how?: string;
  /** Wait before the next step, pump running. */
  waitMinutes: number;
  warning?: string;
  /** When a dose is split: "1 of 2". */
  part?: { n: number; of: number };
}
```

The planner returns data only. Wording beyond the one-line `reason`, `how`
and `warning` belongs to the app.

## Decision 1 — The planner simulates the water

Each step changes more than the reading it targets: acid lowers alkalinity,
baking soda nudges pH up, dichlor adds stabilizer, cal-hypo adds calcium,
salt adds dissolved solids, draining dilutes everything. So the planner keeps
a running copy of the water, applies each step to it, and plans the next step
from the result, not from the original test.

This means the free-chlorine target is set from the stabilizer the pool will
have *after* the plan, and the pH target is chosen knowing what alkalinity
will be by then.

**Engine work this needs (M5):** a forward model for "pH after adding
alkalinity." The engine can solve "how much soda ash or acid reaches pH X,"
but baking soda's effect on pH is a side effect it does not yet report. It
uses the same carbonate model: baking soda adds one carbon and one
equivalent of alkalinity per mole.

## Decision 2 — What gets fixed

| Reading state | What the planner does |
|---|---|
| Outside the acceptable range | Fix it, aiming for the target |
| Acceptable but not ideal: **pH, free chlorine** | Fix it. They drift every day and are cheap to adjust |
| Acceptable but not ideal: **alkalinity, calcium, stabilizer, salt** | Leave it, add a note. Nudging them causes the swings the owner is trying to avoid |
| Ideal | Nothing |

Stabilizer is aimed at the **low end** of its ideal band, not the middle:
the only way to remove it is to drain, so overshooting is expensive.

## Decision 3 — Order of steps

1. **Stop checks.** Anything in *Decision 6* ends the plan before step one.
2. **Drain**, when stabilizer, calcium or salt is too high. Draining first
   means nothing added afterwards is wasted.
3. **Alkalinity.** It sets how much pH moves, so it goes before pH.
4. **pH.**
5. **Calcium.**
6. **Stabilizer.**
7. **Salt** (salt pools).
8. **Chlorine last**, dosed to the free-chlorine target for the stabilizer
   the pool will have after step 6. Chlorine works best once pH is in its
   ideal range, so it goes in after pH is fixed, even when it is low. That is
   how it's done on a service route, and the steps are minutes apart, so a
   pool at 0 isn't left unsanitized for long.

## Decision 4 — Conflicts

| Test | Why it conflicts | What the plan does |
|---|---|---|
| pH high, alkalinity low | Acid lowers pH but also takes alkalinity lower | Baking soda first (it barely moves pH), then acid |
| pH low, alkalinity high | Soda ash raises pH but takes alkalinity higher | **Aerate** (fountains, jets pointed up, waterfall). Raises pH with no product. Retest tomorrow |
| pH high, alkalinity high | Both need to come down | Acid to pH 7.2, aerate back to 7.5; repeat over days. Each round lowers alkalinity |
| pH low, alkalinity low | Both need to come up | Baking soda first; it often fixes pH too. Soda ash only for what's left |
| Water balance off after the other fixes | pH, alkalinity and calcium all move it | Choose the pH target inside 7.4–7.6 that brings balance closest to 0. For plaster, if that's not enough, raise calcium |
| Cold water reads corrosive | Balance rises as water warms | Below 70 °F, a low balance gets a note ("recheck when the water warms up"), not a calcium step |

## Decision 5 — Staging and waits

The most to add at once, and the wait before the next step. Bigger doses are
split into equal parts with a retest between them.

| Product | Most at once | Then wait | Why |
|---|---|---|---|
| Acid | enough to lower pH 0.4 | A few minutes before chlorine, poured at the other end of the pool; 30 min before retesting pH for a second dose | Overshooting pH is the common mistake |
| Soda ash | enough to raise pH 0.2 | 1 hour | Too much at once clouds the water |
| Baking soda | +30 ppm alkalinity | 1 hour; retest after 6 hours | Clouding, and pH creeps up with it |
| Calcium chloride | +50 ppm calcium, pre-dissolved in a bucket | 1 hour | It gets hot as it dissolves, and clouds the water if added too fast |
| Stabilizer | the whole dose, in a skimmer sock or bucket | Retest after 3 days, not sooner | Dissolves slowly and reads low until it has |
| Salt | the whole dose; brush it off the floor | Cell off for 24 hours | It has to dissolve before the cell reads it right |
| Chlorine | up to the shock level | — (last step) | |
| Drain | one third of the pool | — | More than a third, on any surface, is a *call a pro* (Decision 6) |

## Decision 6 — Safety rules the planner enforces

These are checked by tests in M5, not just written in the UI:

- **Acid and chlorine are never in the same step or the same spot:** poured
  at opposite ends of the pool, pump running, at least 5 minutes apart.
- **No step adds calcium while water balance is already high.**
- **No step adds stabilizer when the pool is above its stabilizer target.**
- **A dose is never larger than its staging limit.**
- **Every "add" step has a wait after it.**
- **Free chlorine above the shock level → `dontSwim`**: no chlorine is added
  and the plan says to wait until it drops.

### When to stop

| Situation | Stop | Why |
|---|---|---|
| A reading the engine rejects (stabilizer bigger than alkalinity, pH 14) | `retest` | One of the readings is wrong |
| Pool is green, or cloudy with chlorine at 0 | No stop: the full shock plan, with `offerPro` | Clearing algae means holding shock level for days, brushing and retesting. The owner gets every step, and the app offers a local pro beside it. This is where service requests come from |
| Draining more than a third of the pool | `callAPro` | Plaster can crack and liners can shift when a pool is drained low |
| Vinyl pool needing more than 12 inches drained | `callAPro` | A liner can shrink or float out of place |
| Calcium above 1,000, or stabilizer above 100 that one-third can't fix | `callAPro` | Needs a big drain or a refill |
| Free chlorine above the shock level | `dontSwim` | Wait for it to come down; no product fixes it |

Every `callAPro` keeps the steps a homeowner *can* do safely, so the app can
show both: "Here's what you can do now. Or have a local pro take care of it."
`offerPro` is the softer version for jobs a homeowner can finish but a pro
would do faster.

## Worked examples

Amounts as the M5 planner produces them, rounded to what you can measure. Products: 12.5%
liquid chlorine and 31.45% muriatic acid.

### 1. Routine weekly check — plaster, chlorine, 15,000 gal, 82 °F

FC 1.5 · pH 7.8 · TA 90 · CH 300 · CYA 40

| # | Step | Amount | Why |
|---|---|---|---|
| 1 | Add muriatic acid | 14 fl oz | pH 7.8 → 7.5 (alkalinity ends near 86) |
| 2 | Wait | 5 min | Then chlorine at the other end of the pool |
| 3 | Add liquid chlorine | 1.5 qt | FC 1.5 is below the minimum of 3 for CYA 40. Raise to 4.5 |

Projected: FC 4.5 · pH 7.5 · TA 86 · balance −0.09.

### 2. Spring opening — vinyl, chlorine, 20,000 gal, 62 °F

FC 0 · pH 7.2 · TA 50 · CH 150 · CYA 10

| # | Step | Amount | Why |
|---|---|---|---|
| 1 | Add baking soda | 7 lb (1 of 2) | TA 50 → 75 |
| 2 | Wait | 1 hour | |
| 3 | Add baking soda | 7 lb (2 of 2) | TA 75 → 100; pH rises to about 7.47 by itself |
| 4 | Add stabilizer | 4.2 lb, in a skimmer sock | CYA 10 → 35, the low end of 30–50 |
| 5 | Add liquid chlorine | 2.5 qt | FC 0 → 4, the target for the stabilizer the plan ends with (35), not today's 10 |
| 6 | Retest | in 3 days | Stabilizer reads low until dissolved |

No soda ash: the baking soda brings pH to about 7.5. Balance reads −0.55,
which is low for vinyl, but the water is 62 °F; at 80 °F the same water reads
about −0.36. Note, no calcium step.

### 3. Salt pool — plaster, salt, 18,000 gal, 85 °F

FC 2 · pH 8.0 · TA 110 · CH 350 · CYA 50 · salt 2,600

| # | Step | Amount | Why |
|---|---|---|---|
| 1 | Add muriatic acid | 21 fl oz (1 of 2) | pH 8.0 → 7.6; the 0.4 staging limit |
| 2 | Wait, retest pH | 30 min | |
| 3 | Add muriatic acid | 8 fl oz (2 of 2) | pH 7.6 → 7.5 |
| 4 | Add pool salt | 90 lb; turn the cell off for 24 h | Salt 2,600 → 3,200 |
| 5 | Add liquid chlorine | 2 qt, at the other end from the acid | FC 2 is below the minimum of 3.8 for CYA 50, and the cell is off for a day. Raise to 5.6 |

Balance goes from +0.61 (scaling) to +0.03. Notes: alkalinity 110 is fine but
high for a salt pool (60–80 ideal), and stabilizer 50 is fine but low for one
(60–80 ideal). Neither is changed this visit.

### 4. Too much stabilizer — plaster, chlorine (trichlor tabs), 16,000 gal, 512 sq ft

FC 4 · pH 7.4 · TA 100 · CH 400 · and two stabilizer readings:

**CYA 120.** Reaching the ideal 50 means replacing 58% of the water, but a
one-third drain (17 inches) already brings it back in range (80), so no pro:

| # | Step | Amount | Why |
|---|---|---|---|
| 1 | Drain and refill | 5,333 gal (17 in) | One third: CYA 120 → 80 |
| 2 | Add liquid chlorine | 3.25 qt | FC 2.7 after the drain is below the minimum of 6 for CYA 80. Raise to 9 |

Notes: repeat the drain in a few weeks to reach the ideal; stop using
trichlor tabs (they're what keeps raising stabilizer); retest alkalinity and
calcium after refilling, since the hose water's levels are unknown and the
plan won't guess.

**CYA 150.** Even getting back in range (90) means replacing 40% of the
water, past the one-third limit. The plan does the same one-third drain
(150 → 100), doses chlorine for stabilizer 100 (to 11.3), and stops with
**callAPro**: "Getting stabilizer back in range means replacing 40% of the
water. Draining that much is a job for a pool pro."

### 5. pH high, alkalinity low — fiberglass, chlorine, 12,000 gal, 80 °F

FC 3 · pH 8.0 · TA 50 · CH 200 · CYA 30

| # | Step | Amount | Why |
|---|---|---|---|
| 1 | Add baking soda | 4.2 lb (1 of 2) | TA 50 → 75, first, so the acid doesn't take it lower |
| 2 | Add baking soda | 4.2 lb (2 of 2) | TA 75 → 100; pH drifts up to about 8.08 |
| 3 | Add muriatic acid | 11 fl oz (1 of 2) | pH 8.08 → 7.68, the 0.4 staging limit |
| 4 | Retest pH | 30 min | |
| 5 | Add muriatic acid | 8 fl oz (2 of 2) | pH 7.68 → 7.5; alkalinity ends near 94 |

Acid first would have left alkalinity at 47, lower than it started. FC 3 is in
range for CYA 30, so no chlorine.

## Alternatives considered

- **Fix everything to the middle of its ideal band.** Rejected: it adds steps
  and cost for readings that are fine, and chases numbers that drift anyway.
- **Chlorine first whenever it's below the minimum.** Rejected in field
  review: chlorine works better once pH is right, and the steps are only
  minutes apart.
- **Always "call a pro" for a green pool.** Rejected in field review: give the
  owner the whole plan and offer a pro beside it.
- **Let the app decide order and staging.** Rejected: safety rules belong
  where they can be tested once, not re-implemented in every screen.

## As built (M5)

`src/planner.ts` follows this record, with these differences found while
building and testing it:

- **Steps carry a little more data:** `chemical` (which product type, so
  tests and the app don't parse names), `change` (the reading before and
  after), and a `brush` action for the green-pool plan. Amounts use fl oz,
  qt, gal, oz and lb; cups were dropped because products weigh different
  amounts per cup.
- **The drain rule is "back in range" vs "ideal".** A drain aims for the
  ideal level but is capped at one third. If one third gets the reading back
  in range, the plan does it and says to repeat later; only when one third
  can't get it in range does it stop with *call a pro*.
- **Unknown hose water:** after a drain, alkalinity and calcium are left
  alone and left out of the projection until the owner retests, rather than
  dosed from a guess.
- **Doses too small to measure** (rounding to 0) are left out.
- **Water with almost no carbonate alkalinity** (very low alkalinity, lots
  of stabilizer) has no meaningful balance index, so balance is skipped for
  it. Found by the randomized tests.

## Field review (Dec 15)

Answered by Cameron from four to five years of residential pool service:

1. **Order:** alkalinity, then pH, then chlorine, so the chlorine works with
   pH already in range. No chlorine-first exception.
2. **Acid and chlorine:** a few minutes apart, at opposite ends of the pool,
   pump running.
3. **Staging limits:** kept as drafted. They are conservative defaults for a
   homeowner, not taken from a standard; a product's own label wins where it
   is stricter. Calcium was rarely tested on routes, so the planner only
   plans a calcium step from a calcium reading, and never assumes one.
4. **Green pool:** the full shock plan, with a local pro offered beside it.
5. **Drain limits** (one third, 12 inches for vinyl): kept as drafted.
