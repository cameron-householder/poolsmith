interface Bounds {
  /** Inclusive lower bound. */
  min?: number;
  /** Inclusive upper bound. */
  max?: number;
  /** When true, the value must be strictly greater than `min`. */
  exclusiveMin?: boolean;
}

/**
 * Throws a RangeError naming the field when a value is not a finite number in range.
 * Every public function validates its inputs, so a bad reading never becomes a confident dose.
 */
export function assertInRange(name: string, value: number, bounds: Bounds = {}): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number, got ${String(value)}`);
  }
  const { min, max, exclusiveMin = false } = bounds;
  if (min !== undefined) {
    if (exclusiveMin ? value <= min : value < min) {
      throw new RangeError(`${name} must be ${exclusiveMin ? "greater than" : "at least"} ${min}, got ${value}`);
    }
  }
  if (max !== undefined && value > max) {
    throw new RangeError(`${name} must be at most ${max}, got ${value}`);
  }
}
