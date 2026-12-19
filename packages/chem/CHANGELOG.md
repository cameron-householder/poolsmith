# Changelog

All notable changes to `@poolsmith/chem`. Versions follow semantic versioning;
before 1.0, a minor version may change the API.

## 0.2.1 — 2026-12-19

### Fixed

- **Units in the plan's own words.** Four messages quoted readings without their unit:
  the don't-swim stop ("Free chlorine is 20, above the 16 shock level…"), the retest stop for an
  impossible reading, the shock-level retest line for a green pool, and the notes on readings left
  alone. They now read "20 ppm", "16 ppm", "°F" and so on. Wording only: no dose, step or stop
  changed. Found while building the plan screen, whose rule is that every reading shows its unit.

## 0.2.0 — 2026-12-15

The engine is ready for the app: it can take a pool and one water test and
return an ordered, safe, measurable treatment plan.

### Added

- **Treatment planner:** `planTreatment` returns ordered steps (add, drain,
  aerate, brush, retest) with measurable amounts, waits, reasons and
  warnings, the readings it expects afterwards, notes, and a stop (retest,
  don't swim, call a pro) when the job is more than chemicals. Design:
  `docs/decisions/0001-treatment-planner.md`.
- **Target ranges:** `targetsFor`, `assessTest`, `freeChlorineRange`,
  `shockLevel`. Acceptable and ideal bands by surface and sanitizer; free
  chlorine scales with stabilizer.
- **Raise pH:** `sodaAshToRaisePh`, on the same carbonate model as acid.
- **pH after a change:** `phAfterChange`, `phAfterBakingSoda`.
- **Chlorine at any strength:** `liquidChlorine(percent)`, and
  `householdBleach(percent)` converting bleach's weight-percent label to trade
  percent, with a plain-bleach warning.
- **Salt:** `saltForSalinity`.
- **Partial drain:** `partialDrain`, `afterDrain`, allowing for the fill
  water's own levels.
- **Measurable amounts:** `measureVolume`, `measureMass`, `formatMeasured`.

### Changed (breaking)

- `acidToLowerAlkalinity` returns `{ product, volume?, mass? }` (the new
  `AcidAmount`), like every other dose, instead of a bare `Volume | Mass`.
- `WaterTest` is renamed `SaturationInput`: it is the input to
  `saturationIndex`, and the old name was easy to confuse with
  `WaterReadings`, a test as the planner sees it.
- `AcidRequest` is replaced by `PhChangeRequest`, shared by acid and soda ash.

## 0.1.0 — 2026-12-14

First version.

- Pool volume for rectangle, round, oval and kidney pools.
- Chlorine dosing for liquid, cal-hypo, dichlor and trichlor, with the
  stabilizer or calcium each one adds.
- Baking soda, calcium chloride and stabilizer.
- Water balance (Langelier Saturation Index), corrected for cyanurate
  alkalinity.
- Acid to lower pH and alkalinity, modeling carbonate and cyanurate buffering.
