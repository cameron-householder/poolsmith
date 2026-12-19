import { poolRecordSchema, type PoolRecord } from "./model";

/** A row of `public.pools` as the app sends and reads it (supabase/migrations). */
export interface PoolRow {
  name: string;
  shape: "rectangle" | "round" | "oval" | "kidney";
  length_ft: number | null;
  width_ft: number | null;
  diameter_ft: number | null;
  widest_ft: number | null;
  narrowest_ft: number | null;
  depth_kind: "constant" | "sloped";
  constant_ft: number | null;
  shallow_ft: number | null;
  deep_ft: number | null;
  gallons: number;
  surface: "plaster" | "vinyl" | "fiberglass";
  sanitizer: "chlorine" | "salt";
  zip_code: string | null;
}

/**
 * Every measurement column is written on every save, with null for the ones a shape doesn't
 * use. An edit from rectangle to round therefore clears the old width, which the table's
 * checks require.
 */
export function poolToRow(pool: PoolRecord, gallons: number): PoolRow {
  const o = pool.outline;
  const d = pool.depth;
  return {
    name: pool.name,
    shape: o.shape,
    length_ft: "lengthFt" in o ? o.lengthFt : null,
    width_ft: o.shape === "rectangle" || o.shape === "oval" ? o.widthFt : null,
    diameter_ft: o.shape === "round" ? o.diameterFt : null,
    widest_ft: o.shape === "kidney" ? o.widestFt : null,
    narrowest_ft: o.shape === "kidney" ? o.narrowestFt : null,
    depth_kind: "constantFt" in d ? "constant" : "sloped",
    constant_ft: "constantFt" in d ? d.constantFt : null,
    shallow_ft: "shallowFt" in d ? d.shallowFt : null,
    deep_ft: "deepFt" in d ? d.deepFt : null,
    gallons,
    surface: pool.surface,
    sanitizer: pool.sanitizer,
    zip_code: pool.zipCode ?? null,
  };
}

const num = (v: unknown): number | undefined =>
  v === null || v === undefined ? undefined : Number(v);

/** Reads a row back into a pool, checking it like any other input. Null when it doesn't fit. */
export function rowToPool(input: object): PoolRecord | null {
  const row = input as Record<string, unknown>;
  let outline: unknown;
  switch (row.shape) {
    case "rectangle":
    case "oval":
      outline = { shape: row.shape, lengthFt: num(row.length_ft), widthFt: num(row.width_ft) };
      break;
    case "round":
      outline = { shape: "round", diameterFt: num(row.diameter_ft) };
      break;
    case "kidney":
      outline = {
        shape: "kidney",
        lengthFt: num(row.length_ft),
        widestFt: num(row.widest_ft),
        narrowestFt: num(row.narrowest_ft),
      };
      break;
    default:
      return null;
  }
  const depth =
    row.depth_kind === "constant"
      ? { constantFt: num(row.constant_ft) }
      : { shallowFt: num(row.shallow_ft), deepFt: num(row.deep_ft) };

  const parsed = poolRecordSchema.safeParse({
    name: row.name,
    outline,
    depth,
    surface: row.surface,
    sanitizer: row.sanitizer,
    ...(typeof row.zip_code === "string" && { zipCode: row.zip_code }),
  });
  return parsed.success ? parsed.data : null;
}
