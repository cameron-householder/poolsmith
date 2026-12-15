/** Exact conversion factors (US customary units, as used on US pool product labels). */
export const LITERS_PER_GALLON = 3.785411784;
export const GALLONS_PER_CUBIC_FOOT = 7.480519480519481;
export const GRAMS_PER_POUND = 453.59237;
export const GRAMS_PER_OUNCE = 28.349523125;
export const MILLILITERS_PER_FLUID_OUNCE = 29.5735295625;

/** Molar masses (g/mol) used for stoichiometric dosing. */
export const MOLAR_MASS = {
  /** Chlorine as Cl2 — "available chlorine" and FC are expressed as Cl2. */
  Cl2: 70.906,
  /** Calcium carbonate — hardness and alkalinity are expressed "as CaCO3". */
  CaCO3: 100.0869,
  /** Equivalent weight of CaCO3 (half its molar mass): one equivalent of alkalinity. */
  CaCO3Equivalent: 50.04345,
  NaHCO3: 84.00661,
  Na2CO3: 105.9888,
  NaCl: 58.443,
  NaOCl: 74.442,
  CaCl2: 110.984,
  CaCl2Dihydrate: 147.014,
  CyanuricAcid: 129.075,
} as const;

/** A dry product amount, in every unit a homeowner might measure with. */
export interface Mass {
  grams: number;
  ounces: number;
  pounds: number;
}

/** A liquid product amount, in every unit a homeowner might measure with. */
export interface Volume {
  milliliters: number;
  fluidOunces: number;
  gallons: number;
}

export function massFromGrams(grams: number): Mass {
  return {
    grams,
    ounces: grams / GRAMS_PER_OUNCE,
    pounds: grams / GRAMS_PER_POUND,
  };
}

export function volumeFromMilliliters(milliliters: number): Volume {
  return {
    milliliters,
    fluidOunces: milliliters / MILLILITERS_PER_FLUID_OUNCE,
    gallons: milliliters / 1000 / LITERS_PER_GALLON,
  };
}

export function fahrenheitToCelsius(f: number): number {
  return ((f - 32) * 5) / 9;
}
