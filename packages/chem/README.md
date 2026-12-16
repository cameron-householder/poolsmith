# @poolsmith/chem

Pool water chemistry in TypeScript: how big the pool is, how much product to add, and whether the water is balanced.

Every dose is worked out from the chemistry (ppm is mg/L, scaled by molar masses) rather than copied from a chart, and every formula is tested against a hand calculation or a figure the pool trade publishes. Inputs that can't be right, such as pH 14, a negative depth or a stabilizer reading larger than the alkalinity, throw a `RangeError` instead of returning a confident wrong dose.

## What's in it

| Area | Functions |
|---|---|
| Volume | `poolVolumeGallons`, `surfaceAreaSqFt`, `averageDepthFt`: rectangle, round, oval and kidney pools, constant or sloped floors |
| Chlorine | `chlorineDose` with `CHLORINE_PRODUCTS`: liquid 10% and 12.5%, cal-hypo 65% and 73%, dichlor, trichlor. Also reports the CYA or calcium each one adds. `liquidChlorine(percent)` for a jug of any strength, `householdBleach(percent)` for grocery-store bleach (converted from its weight-percent label, with a plain-bleach warning) |
| Alkalinity, calcium, stabilizer, salt | `bakingSodaForAlkalinity`, `calciumChlorideForHardness`, `stabilizerForCya`, `saltForSalinity` (also reports the TDS it adds) |
| Acid | `acidToLowerPh` and `acidToLowerAlkalinity` (both return the product with a `volume` or `mass`) with `ACID_PRODUCTS`: muriatic 31.45% and 14.5%, dry acid. Lowering pH models the water's carbonate and cyanurate buffering, so the dose depends on alkalinity and stabilizer, not just the pH drop |
| Raise pH | `sodaAshToRaisePh`: same carbonate model as acid, and reports the alkalinity the soda ash adds |
| Partial drain | `partialDrain`, `afterDrain`: how much water to replace to bring stabilizer, calcium, salt or TDS down, allowing for what the fill water already carries, and how many inches that lowers the level |
| Target ranges | `targetsFor(pool, cya?)`: acceptable and ideal bands for every reading, by surface (plaster, vinyl, fiberglass) and sanitizer (chlorine, salt). Free chlorine scales with stabilizer (`freeChlorineRange`, `shockLevel`) |
| Assess a test | `assessTest(pool, test)`: each reading low, OK or high, how far off, whether it's ideal, and a one-line message. Adds water balance when pH, alkalinity, calcium and temperature are all there |
| Treatment plan | `planTreatment({ pool, test, products?, fillWater?, condition? })`: an ordered list of steps (what to add, how much, how to add it, how long to wait), the readings it expects afterwards, notes, and a stop (retest, don't swim, call a pro) when the job is more than chemicals. Design: `docs/decisions/0001-treatment-planner.md` |
| Measurable amounts | `measureVolume`, `measureMass`, `formatMeasured`: whole fl oz under a quart, then quarter quarts and gallons; whole oz under a pound, then tenths of a pound, then whole pounds |
| pH after a change | `phAfterBakingSoda`, `phAfterChange`: the pH a dose leaves behind, from the same carbonate model |
| Water balance | `saturationIndex` (Langelier Saturation Index, corrected for cyanurate alkalinity), `cyanurateAlkalinity` |

## Example

```ts
import { CHLORINE_PRODUCTS, chlorineDose, poolVolumeGallons, saturationIndex } from "@poolsmith/chem";

const gallons = poolVolumeGallons(
  { shape: "rectangle", lengthFt: 32, widthFt: 16 },
  { shallowFt: 3.5, deepFt: 8 },
); // ≈ 22,023

const dose = chlorineDose(gallons, 3, CHLORINE_PRODUCTS.liquid12_5);
dose.volume?.fluidOunces; // ≈ 67.6 fl oz to raise free chlorine by 3 ppm

const balance = saturationIndex({
  pH: 7.6,
  temperatureF: 84,
  calciumHardness: 250,
  totalAlkalinity: 90,
  cyanuricAcid: 40,
});
balance.status; // "balanced" | "corrosive" | "scaling"
```

## Treatment plan example

```ts
import { formatMeasured, planTreatment } from "@poolsmith/chem";

const plan = planTreatment({
  pool: { surface: "plaster", sanitizer: "chlorine", gallons: 15_000 },
  test: { freeChlorine: 1.5, pH: 7.8, totalAlkalinity: 90, calciumHardness: 300, cyanuricAcid: 40, temperatureF: 82 },
});

for (const step of plan.steps) {
  console.log(step.product, step.amount && formatMeasured(step.amount), "-", step.reason);
}
// Muriatic acid 31.45% 14 fl oz - pH is above ideal.
// Liquid chlorine 12.5% 1.5 qt - Free chlorine is low for stabilizer at 40.
```

The order is alkalinity, pH, calcium, stabilizer, salt, then chlorine, with acid and chlorine poured at opposite ends of the pool, at least 5 minutes apart. Each dose is planned against the water the earlier steps leave behind, and limited to what's safe to add at once (0.4 pH of acid, 30 ppm of alkalinity, 50 ppm of calcium). Tests cover the design's worked examples, every safety rule, and 1,000 randomized water tests.

## Reference checks

| Check | Expected | Where it comes from |
|---|---|---|
| 12.5% liquid chlorine, +1 ppm, 10,000 gal | 10.24 fl oz | 37.85 g chlorine ÷ 125 g/L |
| 65% cal-hypo, +1 ppm, 10,000 gal | 2.05 oz | 37.85 g ÷ 0.65 |
| Baking soda, +10 ppm alkalinity, 10,000 gal | 1.40 lb | NaHCO₃ supplies one equivalent of alkalinity |
| Calcium chloride, +10 ppm hardness, 10,000 gal | 0.93 lb (anhydrous), 1.23 lb (dihydrate) | Ca²⁺ as CaCO₃ |
| Stabilizer, +10 ppm CYA, 10,000 gal | 13.35 oz | 378.5 g |
| CYA added per ppm of chlorine | 0.91 (dichlor), 0.61 (trichlor) | one cyanuric acid per 2 or 3 Cl₂ |
| Calcium added per ppm of chlorine | 0.71 (cal-hypo) | one Ca per 2 OCl⁻ |
| LSI at pH 7.5, 77 °F, CH 300, TA 100 | −0.008 | standard pHs formula, worked by hand in the test |
| 31.45% muriatic, pH 7.8 → 7.5, TA 80, 10,000 gal | 6.38 fl oz | closed carbonate system at 25 °C, Davies ionic-strength correction, worked by hand in the test |
| 31.45% muriatic, −12.5 ppm alkalinity, 10,000 gal | 32.1 fl oz (about a quart) | one equivalent of acid per equivalent of alkalinity |
| Soda ash, pH 7.2 → 7.5, TA 80, 10,000 gal | 12.53 oz, alkalinity +8.86 | same carbonate model, soda ash adds one carbon and two equivalents per mole, worked by hand in the test |
| Soda ash, +10 ppm alkalinity, 10,000 gal | 0.88 lb (14 oz) | two equivalents per mole of Na₂CO₃ |
| Bleach strength: 10.79% NaOCl at specific gravity 1.168 | 12.0 trade percent | published sodium hypochlorite reference point |
| 6% and 8.25% bleach vs 12.5% pool chlorine | 2.0× and 1.41× the volume | weight percent × 0.9525 × estimated specific gravity |
| Salt, 0 → 3,200 ppm, 10,000 gal | 267 lb (8.3 lb per 100 ppm) | the salt reading is ppm of NaCl |
| Calcium 600 → 400 with 150 ppm fill water | replace 44.4% | (600 − 400) ÷ (600 − 150) |

How the pH model works: while a product mixes in, the dissolved carbon dioxide stays in the water (it leaves over hours, not minutes). So the starting pH and alkalinity fix how much carbon there is. Acid needed is the alkalinity that same water loses at the target pH; soda ash is solved the same way, allowing for the carbon it adds. Stabilizer adds buffering through cyanurate, which the model includes.

How bleach is converted: pool liquid chlorine is sold by trade percent (grams of chlorine per 100 mL), but bleach labels give percent by weight of sodium hypochlorite. Trade percent = weight percent × 0.9525 × specific gravity. When the label doesn't give the specific gravity it is estimated on a straight line from water to a published reference point, which is accurate to a couple of percent.

## Where the ranges come from

| Reading | Acceptable | Ideal | Source |
|---|---|---|---|
| pH | 7.2–7.8 | 7.4–7.6 | ANSI/APSP/ICC-11 limits, pool-trade ideal |
| Alkalinity | 60–180 | 80–120; 60–80 for salt | ANSI-11 limits; salt cells push pH up and lower alkalinity slows that |
| Calcium | 150–1,000; no floor for vinyl | plaster 250–450, fiberglass 200–400, vinyl 150–300 | ANSI-11 limits; low calcium etches plaster, vinyl has nothing to etch |
| Stabilizer | 20–100; 30–100 for salt | 30–50; 60–80 for salt | ANSI-11 maximum and ideal; salt pools need more sun protection |
| Free chlorine | at least 7.5% of stabilizer, up to 40% (shock) | 7.5–15% of stabilizer | chlorine–cyanurate equilibrium (O'Brien, 1974) as pool-trade guidance applies it; floors of 1, 3 and 10 ppm |
| Salt | the cell's range, default 2,700–3,400 | aim for 3,200 | salt-cell manuals; pass the pool's own cell range when known |
| Water balance | ±0.3 plaster, ±0.5 vinyl and fiberglass | ±0.3 | plaster etches or scales on either side; heaters corrode below about −0.5 |

ANSI-11 is written for public pools; its limits are used as the outer bounds, and the ideal bands come from homeowner guidance. Fiberglass makers' calcium guidance varies, so the app should point owners to their warranty.

## Not yet

- Borates, which add buffering: with borates in the water, `acidToLowerPh` and `sodaAshToRaisePh` under-estimate the dose.
- Borax to raise pH: it adds borates, which the pH model doesn't include yet.
- Temperature effects on the pH model, which uses 25 °C constants.
- The pH drift after soda ash as CO₂ leaves the water over the next day (pH ends a little higher than the target).

## Design notes

The modeling choices, and why they were made. Each is tested; the tests name
the figure they check against.

**Doses are derived, not looked up.** Every amount comes from ppm = mg/L and
molar masses (alkalinity and hardness "as CaCO₃"), so a new product strength
is a number, not a new chart. Published trade figures (10.2 fl oz of 12.5%
chlorine per ppm in 10,000 gal, 1.4 lb of baking soda per 10 ppm, about a
quart of muriatic acid per 12.5 ppm of alkalinity) are tests, not inputs.

**pH changes use a closed carbonate system.** A pH chart that ignores
alkalinity is wrong in both directions. The engine works out the dissolved
carbon from the starting pH and alkalinity, holds it fixed while a product
mixes in (CO₂ leaves over hours, not minutes), and solves for the dose that
reaches the target pH. Acid removes alkalinity; soda ash adds carbon and two
equivalents per mole; baking soda adds one of each, which is why it raises
alkalinity a lot and pH only a little. Constants are corrected for ionic
strength (Davies), so a salt pool's higher dissolved solids are accounted for.

**Stabilizer is part of the chemistry, not a side reading.** Cyanurate
counts toward the alkalinity a test kit reports, so it is subtracted before
the saturation index and modeled as a buffer in every pH dose. And
stabilizer holds most free chlorine in reserve, so the chlorine targets are a
share of the stabilizer reading (minimum 7.5%, shock 40%), not fixed numbers:
3 ppm is fine at stabilizer 30 and too low at 80.

**Bleach is converted, not assumed.** Pool chlorine is sold by trade percent
(g/100 mL); bleach is labeled by weight percent of sodium hypochlorite. The
conversion goes through molar masses and density, anchored to a published
reference point.

**The planner simulates the water.** Each step is planned against the water
the earlier steps leave behind: acid lowers alkalinity, baking soda nudges
pH, dichlor adds stabilizer, a drain dilutes everything. So the chlorine
target is set for the stabilizer the pool will have at the end, and a
conflict like "pH high, alkalinity low" is resolved by order (baking soda
first), not by a special case. The order and limits came from a design
record reviewed against five years of residential pool service.

**Safety is tested, not displayed.** Acid and chlorine are never in the same
step and at least 5 minutes apart at opposite ends; no dose exceeds its
staging limit; every addition has a wait; nothing adds calcium to scaling
water or chlorine above shock level. These are asserted over 1,000 seeded
random water tests as well as hand-picked cases. The random tests found one
real bug: water with almost no carbonate alkalinity crashed the balance
calculation partway through a plan.

**Bad input stops, it doesn't guess.** Impossible readings throw a
`RangeError` naming the field; the planner turns readings that can't all be
right (a stabilizer reading larger than the alkalinity) into "retest", and
after a drain with unknown hose water it leaves alkalinity and calcium alone
rather than dosing from an assumption.

## Development

```bash
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run build       # emits dist/
```

This package is MIT licensed.
