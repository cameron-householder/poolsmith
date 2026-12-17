# Poolsmith — working rules

Poolsmith is pool care for homeowners, and a direct line to local pool pros. It starts in Oklahoma.
The plan, phases and dates live in the project plan; this file is the rules for working in the repo.

## Ground rules

- **This is a public repo.** No secrets, API keys or `.env` files. No real people's data, in code or in tests: use made-up pools, names and addresses.
- **Written from scratch.** No code, schemas, docs or styles from any employer's project.
- **$0 until it earns money.** Prefer free tiers; flag anything that would cost money before adding it.
- **Commit identity:** `cameron-householder <275408736+cameron-householder@users.noreply.github.com>`.

## Repository

npm workspaces monorepo, TypeScript only (no `.js` source files).

| Path | What |
|---|---|
| `packages/chem` | `@poolsmith/chem`: pool volume, chemical dosing, water balance. MIT. |
| `apps/web` | `@poolsmith/web`: homeowner app (Next.js, Tailwind, Geist). Tokens live in `src/app/globals.css`; `src/test/contrast.test.ts` fails if any color pairing drops below WCAG AA. Imports the engine's built output, so build `packages/chem` first. |
| `docs/decisions/` | One short record per real decision: the options, the choice, why. |

```bash
npm ci
npm test          # vitest, every workspace
npm run build      # builds packages/chem first; the app imports its dist
npm run typecheck
npm run lint       # apps/web
```

CI (`.github/workflows/ci.yml`) runs build, typecheck, lint, format check and tests on Node 22 and 24. Get it green locally before pushing.

## The chemistry engine

The engine tells people what to pour into water their children swim in. Treat it that way.

- **Derive, don't copy.** Every dose comes from the chemistry: ppm is mg/L, scaled by molar masses. No numbers copied from charts.
- **Every formula has a reference test**: a hand calculation written out in the test, or a figure the pool trade publishes, with a stated tolerance. Add the check to the README's reference table.
- **Reject impossible input.** Every public function range-checks its inputs and throws a `RangeError` naming the field. A bad reading must never become a confident dose.
- **Safety in recommendations.** Large doses are split into stages. Acid and chlorine are never recommended together or into the same spot. Every plan tells the user to follow the product label.
- Pure functions, no I/O, no dependencies. US units at the edges (gallons, °F, fl oz, oz, lb); grams and liters inside.

## Testing

- Unit tests (Vitest) for logic, next to the package they test.
- End-to-end browser tests (Playwright) for the main app flows once the app exists: create a pool, log a test, get a plan, request service.
- A bug fix starts with a failing test.

## Design rules (for the app)

**Read `docs/DESIGN.md` before building or changing any screen.** It is the full standard; the short version:

- Phone first. Components own their look: no size, radius or color overrides at the call site, no hex values.
- Buttons size to content on a desktop; on a phone, the one main action may span the width. Cancel left, main action right.
- One popup shell: a bottom sheet on a phone, a centered dialog on a desktop, the same header everywhere, no field focused on open.
- One page-header component for every page title.
- Loading, empty and error states on every list, chart and table.
- Every reading and amount shows its unit; every chemical instruction says to follow the label.

When the same rule is broken twice, turn it into a lint rule or a test instead of adding a reminder.
