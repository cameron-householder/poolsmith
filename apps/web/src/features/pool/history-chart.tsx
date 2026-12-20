"use client";

import { format } from "date-fns";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { describeSeries, formatChartValue, type Series } from "./history";

/**
 * One reading over time, with its ideal range as a shaded band (docs/DESIGN.md §12). The axes are
 * labelled with the date and the unit; the colours are the theme's. The picture is described in
 * words for screen readers, and every value is also in the list of tests under it.
 */
export function HistoryChart({ series }: { series: Series }) {
  const { points, band, key, unit } = series;
  const values = points.map((p) => p.value);
  // The axis always has room for the band and the readings, plus a margin so nothing sits on an edge.
  const lo = Math.min(...values, ...(band ? [band.min] : []));
  const hi = Math.max(...values, ...(band ? [band.max] : []));
  const pad = (hi - lo || 1) * 0.15;
  const t0 = points[0]!.t;
  const t1 = points.at(-1)!.t;
  // Tests logged within a day of each other (or just one) have almost no span; give the axis a
  // full day so the points sit apart and the date labels are not all the same.
  const day = 86_400_000;
  const room = Math.max(0, day - (t1 - t0)) / 2;
  const domain: [number, number] = [t0 - room, t1 + room];

  return (
    <div role="img" aria-label={describeSeries(series)} data-testid="history-chart">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 16, bottom: 28, left: 8 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={domain}
              tickFormatter={(t: number) => format(new Date(t), "MMM d")}
              stroke="var(--muted)"
              tick={{ fill: "var(--muted)" }}
              tickMargin={8}
              padding={{ left: 8, right: 8 }}
              label={{
                value: "Date tested",
                position: "insideBottom",
                offset: -12,
                fill: "var(--muted)",
              }}
            />
            <YAxis
              domain={[lo - pad, hi + pad]}
              tickFormatter={(v: number) =>
                key === "saturationIndex" ? formatChartValue(key, v) : String(Number(v.toFixed(1)))
              }
              width={52}
              stroke="var(--muted)"
              tick={{ fill: "var(--muted)" }}
              label={{
                value: unit,
                angle: -90,
                position: "insideLeft",
                offset: 4,
                fill: "var(--muted)",
                style: { textAnchor: "middle" },
              }}
            />
            {band && (
              <ReferenceArea
                y1={band.min}
                y2={band.max}
                fill="var(--good)"
                fillOpacity={0.16}
                stroke="var(--good)"
                strokeOpacity={0.5}
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
              />
            )}
            <Line
              type="monotone"
              dataKey="value"
              stroke="var(--accent)"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 1.5 }}
              activeDot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
