# @poolsmith/chem

Pool water chemistry in TypeScript: how big the pool is, how much product to add, and whether the water is balanced.

Every dose is worked out from the chemistry (ppm is mg/L, scaled by molar masses) rather than copied from a chart, and every formula is tested against a hand calculation or a figure the pool trade publishes. Inputs that can't be right, such as pH 14, a negative depth or a stabilizer reading larger than the alkalinity, throw a `RangeError` instead of returning a confident wrong dose.

## What's in it

| Area | Functions |
|---|---|
| Volume | `poolVolumeGallons`, `surfaceAreaSqFt`, `averageDepthFt`: rectangle, round, oval and kidney pools, constant or sloped floors |
| Chlorine | `chlorineDose` with `CHLORINE_PRODUCTS`: liquid 10% and 12.5%, cal-hypo 65% and 73%, dichlor, trichlor. Also reports the CYA or calcium each one adds. `liquidChlorine(percent)` for a jug of any strength, `householdBleach(percent)` for grocery-store bleach (converted from its weight-percent label, with a plain-bleach warning) |
| Alkalinity, calcium, stabilizer, salt | `bakingSodaForAlkalinity`, `calciumChlorideForHardness`, `stabilizerForCya`, `saltForSalinity` (also reports the TDS it adds) |
| Acid | `acidToLowerPh` and `acidToLowerAlkalinity` with `ACID_PRODUCTS`: muriatic 31.45% and 14.5%, dry acid. Lowering pH models the water's carbonate and cyanurate buffering, so the dose depends on alkalinity and stabilizer, not just the pH drop |
| Raise pH | `sodaAshToRaisePh`: same carbonate model as acid, and reports the alkalinity the soda ash adds |
| Partial drain | `partialDrain`, `afterDrain`: how much water to replace to bring stabilizer, calcium, salt or TDS down, allowing for what the fill water already carries, and how many inches that lowers the level |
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
| Soda ash, pH 7.2 → 7.5, TA 80, 10,000 gal | 12.53 oz, alkalinity +8.86 | same carbonate model, soda ash adds one carbon and two equivalents per mole, worked by hand in the test |
| Soda ash, +10 ppm alkalinity, 10,000 gal | 0.88 lb (14 oz) | two equivalents per mole of Na₂CO₃ |
| Bleach strength: 10.79% NaOCl at specific gravity 1.168 | 12.0 trade percent | published sodium hypochlorite reference point |
| 6% and 8.25% bleach vs 12.5% pool chlorine | 2.0× and 1.41× the volume | weight percent × 0.9525 × estimated specific gravity |
| Salt, 0 → 3,200 ppm, 10,000 gal | 267 lb (8.3 lb per 100 ppm) | the salt reading is ppm of NaCl |
| Calcium 600 → 400 with 150 ppm fill water | replace 44.4% | (600 − 400) ÷ (600 − 150) |

How the pH model works: while a product mixes in, the dissolved carbon dioxide stays in the water (it leaves over hours, not minutes). So the starting pH and alkalinity fix how much carbon there is. Acid needed is the alkalinity that same water loses at the target pH; soda ash is solved the same way, allowing for the carbon it adds. Stabilizer adds buffering through cyanurate, which the model includes.

How bleach is converted: pool liquid chlorine is sold by trade percent (grams of chlorine per 100 mL), but bleach labels give percent by weight of sodium hypochlorite. Trade percent = weight percent × 0.9525 × specific gravity. When the label doesn't give the specific gravity it is estimated on a straight line from water to a published reference point, which is accurate to a couple of percent.

## Not yet

- Borates, which add buffering: with borates in the water, `acidToLowerPh` and `sodaAshToRaisePh` under-estimate the dose.
- Borax to raise pH: it adds borates, which the pH model doesn't include yet.
- Temperature effects on the pH model, which uses 25 °C constants.
- The pH drift after soda ash as CO₂ leaves the water over the next day (pH ends a little higher than the target).

## Development

```bash
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run build       # emits dist/
```

This package is MIT licensed.
