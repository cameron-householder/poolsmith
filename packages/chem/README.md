# @poolsmith/chem

Pool water chemistry in TypeScript: how big the pool is, how much product to add, and whether the water is balanced.

Every dose is worked out from the chemistry (ppm is mg/L, scaled by molar masses) rather than copied from a chart, and every formula is tested against a hand calculation or a figure the pool trade publishes. Inputs that can't be right, such as pH 14, a negative depth or a stabilizer reading larger than the alkalinity, throw a `RangeError` instead of returning a confident wrong dose.

## What's in it

| Area | Functions |
|---|---|
| Volume | `poolVolumeGallons`, `surfaceAreaSqFt`, `averageDepthFt`: rectangle, round, oval and kidney pools, constant or sloped floors |
| Chlorine | `chlorineDose` with `CHLORINE_PRODUCTS`: liquid 10% and 12.5%, cal-hypo 65% and 73%, dichlor, trichlor. Also reports the CYA or calcium each one adds |
| Alkalinity, calcium, stabilizer | `bakingSodaForAlkalinity`, `calciumChlorideForHardness`, `stabilizerForCya` |
| Acid | `acidToLowerPh` and `acidToLowerAlkalinity` with `ACID_PRODUCTS`: muriatic 31.45% and 14.5%, dry acid. Lowering pH models the water's carbonate and cyanurate buffering, so the dose depends on alkalinity and stabilizer, not just the pH drop |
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

How the pH model works: while acid mixes in, the dissolved carbon dioxide stays in the water (it leaves over hours, not minutes). So the starting pH and alkalinity fix how much carbon there is, and the acid needed is the alkalinity that same water would lose at the target pH. Stabilizer adds buffering through cyanurate, which the model includes.

## Not yet

- Borates, which add buffering: with borates in the water, `acidToLowerPh` under-estimates the acid needed.
- Temperature effects on the acid model, which uses 25 °C constants.
- Household bleach, which is labeled by weight percent rather than trade percent.
- Salt dosing for salt-chlorine generator pools.

## Development

```bash
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run build       # emits dist/
```

This package is MIT licensed.
