# Chemistry engine plan

The plan for `packages/chem` (`@poolsmith/chem`) from here until it is ready
for the app. The project plan gives the engine one line per phase; this file
breaks that into milestones with a clear "done when" for each. Update it as
milestones land: tick the box, add the commit, move anything that slipped.

**Window:** planned Dec 15, 2026 – Jan 10, 2027, at about 10 hours a week.
**Status:** all milestones done Dec 15, 2026. The engine is at `0.2.0` and ready for the app; one outside check (Pool Math) is still open.
**Finish line:** the app can take a pool profile and one water test, and get
back an ordered, safe, measurable list of what to add.

## What the engine is for

The engine answers three questions for the app, and nothing else:

1. **How big is the pool?** Volume from shape and depth.
2. **Is this water OK?** Each reading compared with a target range for this
   pool, plus the overall water balance.
3. **What do I add, how much, and in what order?** The treatment plan.

It stays a pure library: no network, no storage, no UI text beyond short
messages the app can show or replace. It runs the same in the browser and on
the server, so a plan appears the moment a test is entered.

## Rules every milestone follows

From `CLAUDE.md`, repeated here because they decide what "done" means:

- **Derived, not copied.** Every dose comes from the chemistry (molar masses,
  product strength), never from another calculator's table.
- **A reference test for every formula,** worked out by hand in the test and
  checked against a figure the pool trade publishes.
- **Impossible input is rejected** with a `RangeError` that says which value
  and why. A wrong dose is worse than no dose.
- **Safety is part of the output,** not a UI concern: staged doses, wait
  times, and never acid and chlorine in the same step.
- **No runtime dependencies.**

## Milestones

### M0 — Foundations ✅ (Dec 14)

- [x] Pool volume: rectangle, round, oval, kidney; flat or sloped depth
- [x] Chlorine: liquid 10% and 12.5%, cal-hypo 65% and 73%, dichlor, trichlor,
      with the stabilizer or calcium each one adds
- [x] Raise alkalinity (baking soda), calcium (calcium chloride), stabilizer
- [x] Water balance (LSI), with stabilizer's share of alkalinity removed
- [x] Input validation, CI on Node 22 and 24

### M1 — Acid ✅ (Dec 14)

- [x] Acid to lower pH: muriatic 31.45% and 14.5%, dry acid, using the
      water's actual buffering (alkalinity and stabilizer)
- [x] Acid to lower alkalinity
- [x] Hand-worked reference case, consistency check, published quart figure

**Still open:** compare five cases against Pool Math and record the results in
the package README (see *Outside checks* below).

### M2 — Remaining doses ✅ (Dec 15)

- [x] **Raise pH:** soda ash (sodium carbonate), modeled with the same
      carbonate system as acid, so it reports the alkalinity it adds too.
      The shared model moved to `carbonate.ts`.
- [x] **Liquid chlorine at any strength:** `liquidChlorine(percent)` for a
      pool jug, `householdBleach(percent)` for grocery-store bleach. Bleach
      labels give weight percent of sodium hypochlorite, not trade percent, so
      it is converted through its density, and it carries a warning that
      scented or "splash-less" bleach is not for pools.
- [x] **Salt:** `saltForSalinity`, reporting the TDS it adds. The default
      target (3,200 ppm) belongs with the other targets in M3.
- [x] **Partial drain:** `partialDrain` and `afterDrain`, allowing for what
      the fill water already carries, and inches to lower the water when the
      surface area is known.
- **Moved out: borax.** It raises pH by adding borates, which the pH model
  doesn't include, so modeling it means modeling borates. Listed under
  *Out of scope* with borates.

**Done when:** every new dose has a hand-worked reference test and a published
figure, and the package README's API and reference tables list it. *(Done: 85
tests; README updated.)*

### M3 — Target ranges ✅ (Dec 15)

- [x] `targetsFor(pool, cya?)` returns an acceptable and an ideal band for
      each reading, from the pool's **surface** (plaster, vinyl, fiberglass)
      and **sanitizer** (chlorine, salt):
  - pH, total alkalinity, calcium hardness, stabilizer, salt (the cell's own
    range when given)
  - **free chlorine as a share of stabilizer** (minimum 7.5%, ideal up to
    15%, shock 40%), with floors for a pool with little stabilizer
  - a water-balance band: ±0.3 for plaster, ±0.5 for vinyl and fiberglass
- [x] `assessTest(pool, test)` labels each reading **low, OK or high**, how
      far off, whether it's in the ideal band, and a one-line message.
- [x] Each number cites its source in a comment, and the package README has
      a table of them. ANSI/APSP/ICC-11 is a public-pool standard, so it
      supplies the outer limits; the ideal bands come from homeowner
      guidance.

**Done when:** every combination of surface and sanitizer has a test, and the
free-chlorine target is tested at several stabilizer levels. *(Done: 125
tests.)*

### M4 — Treatment planner design ✅ (Dec 15)

Design before code. Drafted in `docs/decisions/0001-treatment-planner.md`, covering:

- [x] **Order of steps.** Which reading gets fixed first and why (alkalinity
      before pH, because changing one moves the other; chlorine last).
- [x] **Conflicts.** Readings that pull against each other, such as pH high
      with alkalinity low, and how the plan resolves them.
- [x] **Staging.** The most to add at once for each product, and the wait
      before the next step or a retest.
- [x] **Safety rules** the planner enforces, not just displays: acid and
      chlorine never in the same step, a minimum wait between them, no step
      that raises calcium while the LSI is already high.
- [x] **What the plan looks like as data:** steps, each with a product,
      amount, wait, reason and an optional warning.
- [x] **When to stop and say "call a pro"** (green pool, readings too far
      off to fix safely, high stabilizer that needs a big drain). This is where
      the app's service request appears later, so the planner must say why.

**Done when:** the decision record is written and the worked examples in it
(at least five real-looking tests) give the steps you would actually do at a
pool. *(Written with five examples and reviewed against field experience;
see its *Field review* section.)*

### M5 — Treatment planner ✅ (Dec 15)

- [x] **pH after adding alkalinity:** a forward model for baking soda's
      effect on pH, which the planner needs to simulate the water step by
      step (decision record, Decision 1).
- [x] `planTreatment(...)` builds the plan from M4's design.
- [x] **Measurable amounts:** every amount is rounded to something you can
      measure at a pool (a fluid ounce, an ounce, a tenth of a pound) and
      shown in a sensible unit (fl oz under a quart, then quarts and gallons).
- [x] Each M4 worked example becomes a test.
- [x] Tests for every safety rule: a plan can never put acid and chlorine in
      one step, never skip a wait, never exceed a staging limit.
- [x] Property tests across random valid inputs: no plan has a negative
      amount, NaN, or a step that moves a reading the wrong way. (Generated
      with a small seeded generator in the test, to keep zero dependencies.)

**Done when:** the planner passes every worked example and every safety test,
and the package README explains it with one example. *(Done: 171 tests,
including 1,000 randomized water tests. Differences from the design are
listed in the record's *As built* section.)*

### M6 — Ready for the app ✅ (Dec 15)

- [x] Review the public API: names, units in every name or type, nothing
      exported that the app should not use. Changed: `acidToLowerAlkalinity`
      returns the product with its amount like every other dose, and
      `WaterTest` became `SaturationInput` so it can't be confused with
      `WaterReadings`.
- [x] Version `0.2.0`, with `packages/chem/CHANGELOG.md`.
- [x] Decide: publish to npm or keep it inside the repo. **Kept in the
      repo** (see *Open decisions*).
- [x] Package README: a "Design notes" section on the modeling choices
      (closed carbonate system, stabilizer buffering, chlorine scaled by
      stabilizer, the simulated planner) and what was checked against what.

## Outside checks

Reference tests prove the math matches the chemistry. Outside checks prove it
matches what pool people already trust. Record each in the package README:

| Check | Against | Status |
|---|---|---|
| Five acid cases | Pool Math (free app) | **Open:** Cameron to run in the app |
| Chlorine, baking soda, calcium, stabilizer | Product labels | Done (reference tests) |
| Target ranges | ANSI/APSP/ICC-11 limits, pool-trade ideals | Done (cited in the package README) |
| Full plans for five tests | What you'd do at the pool, from experience | Done (field review in the design record) |

A difference is not automatically a bug. Find out why, and write down which
one is right.

## Out of scope (for now)

Kept out so the engine finishes on time. Each is a later milestone if users
ask for it:

- Reading test strips from a photo
- Metals, phosphates, borates (borates make acid and soda ash doses too low;
  noted in the README), and borax, which adds them
- Water temperature in the carbonate constants (the LSI already uses it)
- Metric units (US only)
- Spas and hot tubs
- Choosing products for the user: the engine doses the product given; the app
  remembers what the user has on the shelf

## Open decisions

| Question | When | Leaning |
|---|---|---|
| Publish `@poolsmith/chem` to npm? | Decided Dec 15 | **Kept in the repo** until the app has used it for a season; publishing adds a support promise. Revisit after the 2027 season. |
| Property tests: hand-rolled or a library? | Decided Dec 15 | **Hand-rolled** seeded generator (mulberry32) in the test, keeping zero dependencies. |
| Should the planner know product prices? | After Phase 1 | No. Cost belongs in the app. |
