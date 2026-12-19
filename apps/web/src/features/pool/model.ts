import {
  poolVolumeGallons,
  type PoolDepth,
  type PoolShape,
  type Sanitizer,
  type Surface,
} from "@poolsmith/chem";
import { z } from "zod";

/** A saved pool. Plain data: the same shape goes to the database later. */
export interface PoolRecord {
  name: string;
  outline: PoolShape;
  depth: PoolDepth;
  surface: Surface;
  sanitizer: Sanitizer;
  /** Five digits. Optional now; Phase 2 uses it to find a pool pro who serves the area. */
  zipCode?: string | undefined;
}

const feet = z.number().positive();

/** Checks a pool read back from storage. Stored data is untrusted like any other input. */
export const poolRecordSchema = z.object({
  name: z.string().min(1).max(40),
  outline: z.discriminatedUnion("shape", [
    z.object({ shape: z.literal("rectangle"), lengthFt: feet, widthFt: feet }),
    z.object({ shape: z.literal("round"), diameterFt: feet }),
    z.object({ shape: z.literal("oval"), lengthFt: feet, widthFt: feet }),
    z.object({
      shape: z.literal("kidney"),
      lengthFt: feet,
      widestFt: feet,
      narrowestFt: feet,
    }),
  ]),
  depth: z.union([z.object({ constantFt: feet }), z.object({ shallowFt: feet, deepFt: feet })]),
  surface: z.enum(["plaster", "vinyl", "fiberglass"]),
  sanitizer: z.enum(["chlorine", "salt"]),
  zipCode: z
    .string()
    .regex(/^[0-9]{5}$/)
    .optional(),
});

// ── The form ────────────────────────────────────────────────────────────────

export type ShapeKind = PoolShape["shape"];
export type DepthKind = "constant" | "sloped";

/** What the person has typed. Numbers stay as text until they are checked. */
export interface PoolForm {
  name: string;
  shape: ShapeKind;
  lengthFt: string;
  widthFt: string;
  diameterFt: string;
  widestFt: string;
  narrowestFt: string;
  depthKind: DepthKind;
  constantFt: string;
  shallowFt: string;
  deepFt: string;
  surface: Surface;
  sanitizer: Sanitizer;
  zipCode: string;
}

export type FieldName = keyof PoolForm;
export type FormErrors = Partial<Record<FieldName, string>>;

export const emptyForm: PoolForm = {
  name: "",
  shape: "rectangle",
  lengthFt: "",
  widthFt: "",
  diameterFt: "",
  widestFt: "",
  narrowestFt: "",
  depthKind: "constant",
  constantFt: "",
  shallowFt: "",
  deepFt: "",
  surface: "plaster",
  sanitizer: "chlorine",
  zipCode: "",
};

/** The fields that matter for a shape, in the order they appear. */
export const SHAPE_FIELDS: Record<ShapeKind, FieldName[]> = {
  rectangle: ["lengthFt", "widthFt"],
  round: ["diameterFt"],
  oval: ["lengthFt", "widthFt"],
  kidney: ["lengthFt", "widestFt", "narrowestFt"],
};

export const DEPTH_FIELDS: Record<DepthKind, FieldName[]> = {
  constant: ["constantFt"],
  sloped: ["shallowFt", "deepFt"],
};

export const FIELD_LABELS: Partial<Record<FieldName, string>> = {
  name: "Pool name",
  zipCode: "ZIP code",
  lengthFt: "Length",
  widthFt: "Width",
  diameterFt: "Diameter",
  widestFt: "Widest width",
  narrowestFt: "Narrowest width",
  constantFt: "Average depth",
  shallowFt: "Shallow end",
  deepFt: "Deep end",
};

// Limits match the engine's; the minimums keep out a typo like 0.3 for 30.
const MAX_SIZE_FT = 200;
const MIN_SIZE_FT = 1;
const MAX_DEPTH_FT = 20;
const MIN_DEPTH_FT = 0.5;
export const MAX_NAME_LENGTH = 40;
/** The most water the treatment planner and the database accept (packages/chem, supabase/migrations). */
export const MAX_GALLONS = 1_000_000;

const NUMBER = /^(\d+\.?\d*|\.\d+)$/;

function parseFeet(text: string, label: string, min: number, max: number): number | string {
  const trimmed = text.trim();
  if (trimmed === "") return `Enter the ${label.toLowerCase()} in feet.`;
  if (!NUMBER.test(trimmed)) return `${label} should be a number of feet, like 15 or 7.5.`;
  const value = Number(trimmed);
  if (value < min || value > max) return `${label} should be between ${min} and ${max} ft.`;
  return value;
}

export type FormResult = { ok: true; pool: PoolRecord } | { ok: false; errors: FormErrors };

/** Checks the form. Every message says what is wrong and how to fix it. */
export function validateForm(form: PoolForm): FormResult {
  const errors: FormErrors = {};

  const name = form.name.trim();
  if (name === "") errors.name = "Give your pool a name, like “Backyard pool”.";
  else if (name.length > MAX_NAME_LENGTH)
    errors.name = `Keep the name to ${MAX_NAME_LENGTH} characters or fewer.`;

  const read = (field: FieldName, min: number, max: number): number => {
    const result = parseFeet(form[field], FIELD_LABELS[field] ?? field, min, max);
    if (typeof result === "string") {
      errors[field] = result;
      return NaN;
    }
    return result;
  };

  const zipCode = form.zipCode.trim();
  if (zipCode !== "" && !/^[0-9]{5}$/.test(zipCode)) {
    errors.zipCode = "Enter a 5-digit ZIP code, like 73034, or leave it blank.";
  }

  let outline: PoolShape | undefined;
  switch (form.shape) {
    case "rectangle":
    case "oval": {
      const lengthFt = read("lengthFt", MIN_SIZE_FT, MAX_SIZE_FT);
      const widthFt = read("widthFt", MIN_SIZE_FT, MAX_SIZE_FT);
      outline = { shape: form.shape, lengthFt, widthFt };
      break;
    }
    case "round": {
      outline = { shape: "round", diameterFt: read("diameterFt", MIN_SIZE_FT, MAX_SIZE_FT) };
      break;
    }
    case "kidney": {
      const lengthFt = read("lengthFt", MIN_SIZE_FT, MAX_SIZE_FT);
      const widestFt = read("widestFt", MIN_SIZE_FT, MAX_SIZE_FT);
      const narrowestFt = read("narrowestFt", MIN_SIZE_FT, MAX_SIZE_FT);
      if (!errors.widestFt && !errors.narrowestFt && narrowestFt > widestFt) {
        errors.narrowestFt = "The narrowest width can't be more than the widest.";
      }
      outline = { shape: "kidney", lengthFt, widestFt, narrowestFt };
      break;
    }
  }

  let depth: PoolDepth;
  if (form.depthKind === "constant") {
    depth = { constantFt: read("constantFt", MIN_DEPTH_FT, MAX_DEPTH_FT) };
  } else {
    const shallowFt = read("shallowFt", MIN_DEPTH_FT, MAX_DEPTH_FT);
    const deepFt = read("deepFt", MIN_DEPTH_FT, MAX_DEPTH_FT);
    if (!errors.shallowFt && !errors.deepFt && deepFt < shallowFt) {
      errors.deepFt = "The deep end can't be shallower than the shallow end.";
    }
    depth = { shallowFt, deepFt };
  }

  if (Object.keys(errors).length === 0 && outline) {
    // Individually fine, but together too big for the planner and the database to accept.
    if (poolVolumeGallons(outline, depth) > MAX_GALLONS) {
      errors[SHAPE_FIELDS[form.shape][0]!] =
        "That works out to more than 1,000,000 gallons. Check the size and depth.";
    }
  }

  if (Object.keys(errors).length > 0 || !outline) return { ok: false, errors };
  return {
    ok: true,
    pool: {
      name,
      outline,
      depth,
      surface: form.surface,
      sanitizer: form.sanitizer,
      ...(zipCode !== "" && { zipCode }),
    },
  };
}

/** Puts a saved pool back into the form, for editing. */
export function formFromPool(pool: PoolRecord): PoolForm {
  const form: PoolForm = {
    ...emptyForm,
    name: pool.name,
    shape: pool.outline.shape,
    surface: pool.surface,
    sanitizer: pool.sanitizer,
    zipCode: pool.zipCode ?? "",
  };
  const o = pool.outline;
  switch (o.shape) {
    case "rectangle":
    case "oval":
      form.lengthFt = String(o.lengthFt);
      form.widthFt = String(o.widthFt);
      break;
    case "round":
      form.diameterFt = String(o.diameterFt);
      break;
    case "kidney":
      form.lengthFt = String(o.lengthFt);
      form.widestFt = String(o.widestFt);
      form.narrowestFt = String(o.narrowestFt);
      break;
  }
  if ("constantFt" in pool.depth) {
    form.constantFt = String(pool.depth.constantFt);
  } else {
    form.depthKind = "sloped";
    form.shallowFt = String(pool.depth.shallowFt);
    form.deepFt = String(pool.depth.deepFt);
  }
  return form;
}

// ── Showing a pool ──────────────────────────────────────────────────────────

export function volumeOf(pool: PoolRecord): number {
  return poolVolumeGallons(pool.outline, pool.depth);
}

/**
 * Volume as a person would say it: to the nearest 100 gallons, since the sizes were measured
 * by tape and the kidney shape is an approximation. Never shows false precision.
 */
export function formatGallons(gallons: number): string {
  const rounded = Math.round(gallons / 100) * 100;
  return `${rounded.toLocaleString("en-US")} gallons`;
}

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rectangle: "Rectangle",
  round: "Round",
  oval: "Oval",
  kidney: "Kidney",
};

export const SURFACE_LABELS: Record<Surface, string> = {
  plaster: "Plaster",
  vinyl: "Vinyl liner",
  fiberglass: "Fiberglass",
};

export const SANITIZER_LABELS: Record<Sanitizer, string> = {
  chlorine: "Chlorine",
  salt: "Salt system",
};

/** Plain-words size, every number with its unit. */
export function describeSize(pool: PoolRecord): string {
  const o = pool.outline;
  switch (o.shape) {
    case "rectangle":
    case "oval":
      return `${o.lengthFt} × ${o.widthFt} ft`;
    case "round":
      return `${o.diameterFt} ft across`;
    case "kidney":
      return `${o.lengthFt} ft long, ${o.narrowestFt}–${o.widestFt} ft wide`;
  }
}

export function describeDepth(pool: PoolRecord): string {
  return "constantFt" in pool.depth
    ? `${pool.depth.constantFt} ft`
    : `${pool.depth.shallowFt} ft to ${pool.depth.deepFt} ft`;
}
