# 0002 — Stack for the homeowner app

**Status:** Accepted (Dec 15)
**Date:** 2026-12-15
**Scope:** `apps/web`, the homeowner app (Phase 1b), built to grow into the
pool-company tools (Phase 4) without a rewrite. The look (palette, type,
brand) is a separate record.

## What the app has to do

From the project plan and `docs/DESIGN.md`:

- **Phone first.** Most use is at the pool: enter a test, get a plan, follow
  it. The plan must appear the moment a test is entered, on a weak signal.
- **No sign-up wall.** A visitor sees value before making an account, and
  keeps their pools when they add an email.
- **Search traffic.** Phase 2's city pages ("weekly pool service in Edmond")
  have to be server-rendered and fast for Google.
- **Separate data per user, and later per company.** A homeowner sees only
  their pools; a company only its leads and customers.
- **$0 until it earns money**, on free tiers that hold through the pilot.
- **Built to be shown.** Tested, typed, and explainable in an interview.

## Decisions

| Area | Choice | Version | Why |
|---|---|---|---|
| Language | TypeScript, strict | 6.0 | Same settings as the engine (`tsconfig.base.json`). Not 7.0: ESLint's TypeScript tooling needs the JavaScript compiler API, which 7.0 doesn't have yet (see "Built (Dec 17)") |
| Framework | Next.js, App Router | 16.5 | Server-rendered pages for search traffic; server actions for writes; one deploy for pages and API. Already known, so the time goes into the product |
| UI | React | 19.3 | Comes with Next.js |
| Styling | Tailwind CSS | 4.3 | Tokens defined once in the theme (`docs/DESIGN.md` §2); no hand-written CSS per screen |
| Components | shadcn/ui on Radix primitives | latest | Accessible primitives (focus, keyboard, screen readers) copied into the repo and owned, so every component follows `docs/DESIGN.md` and takes Poolsmith's tokens. Not a package to fight |
| Icons | Lucide | 1.92 | One icon library (`docs/DESIGN.md` §11); pairs with shadcn/ui |
| Charts | Recharts | 3.11 | Reading history charts with a target band (`docs/DESIGN.md` §11) |
| Dates | date-fns | 4.4 | Small, tree-shaken; every displayed date goes through it |
| Validation | Zod | 4.6 | Every server action and form validates its input at the boundary |
| Database and auth | Supabase: Postgres, row-level security, anonymous sign-in | supabase-js 2.120, @supabase/ssr 0.12 | Anonymous sign-in gives every visitor a real user id from the first test, and adding an email later keeps it. Row-level security makes "only your own pools" a database rule, not a code convention |
| Chemistry | `@poolsmith/chem` (this repo) | 0.2 | Runs in the browser, so the plan is instant and works on a weak signal |
| Email | Resend | — | Added in Phase 2 for service requests. Not installed until then |
| Unit and component tests | Vitest + Testing Library | Vitest 5.1, RTL 16.3 | Same runner as the engine |
| End-to-end tests | Playwright | 1.66 | The main flows on a phone-sized screen: create a pool, log a test, follow a plan |
| Hosting | Vercel, Hobby plan | — | Free and built for Next.js. **Hobby is non-commercial**: revisit before charging companies (Gate C, June 1) |
| Lint and format | ESLint (Next.js config) + Prettier | — | The most common pairing; Prettier ends formatting debates, ESLint catches React and Next.js mistakes |
| CI | GitHub Actions | — | Free on a public repo. Adds the app's typecheck, lint, tests and build to the existing workflow |

## How the pieces fit

- **Reads** happen in server components with the signed-in user's session,
  so pages arrive with data already in them.
- **Writes** go through server actions that validate with Zod and write as
  the user. Row-level security is the real gate: even a bug in an action
  can't touch another user's rows.
- **The plan is computed in the browser** from the engine as the test is
  typed, then saved with the test. The server recomputes it on save, so a
  stored plan never depends on code that ran on someone's phone.
- **No client-side data cache library yet** (React Query and the like).
  Server components and server actions cover Phase 1. Add one only when a
  screen needs live updates or offline queuing.
- **The engine is a workspace dependency.** `npm run build` builds
  `packages/*` before `apps/*`, and the app imports the built package the
  same way an outside user would.

## Repository layout after this

```
apps/web/          Next.js app (pages, components, server actions)
packages/chem/     chemistry engine, unchanged
supabase/          migrations, row-level security policies, seed data
docs/decisions/    this record and the ones after it
```

Root `package.json` workspaces become `["packages/*", "apps/*"]`.

## What it costs

Nothing until Gate C. Supabase's free project pauses after a week without
use (one click to wake it); Vercel Hobby, GitHub Actions and Resend's free
tier cover the pilot. The domain (about $15 a year) is bought before Gate B.

## Alternatives considered

- **Vite + React single-page app.** Simpler to host, but city pages would
  render in the browser, which is worse for search. Rejected for Phase 2's
  sake.
- **Remix / React Router 7, SvelteKit, Astro.** Each is a fine choice; each
  means learning a framework instead of building the product during a
  job-search year. Rejected for time, not merit.
- **Firebase.** No relational database or row-level security in Postgres's
  sense; the pool-company side is relational (companies, customers, pools,
  visits). Rejected.
- **A full component kit (MUI, Chakra, Mantine).** Fast, but every app built
  with one looks like it, and restyling one to `docs/DESIGN.md` fights the
  kit. Rejected.
- **Native apps.** Not needed until the web app proves people use it. A
  home-screen web app (installable, full screen) covers the pool-side use.

## Decided in review (Dec 15)

- **Lint and format:** ESLint with Next.js's config, plus Prettier.
- **Framework:** stay on Next.js rather than learn a new framework this
  year. The engine and the product carry the interview story.
- **Installable web app** (manifest, icons): added once the logo symbol
  exists (`0003-look.md`), since the icons are part of the brand.

## Built (Dec 17)

`apps/web` exists: Next.js 16.5, React 19.3, Tailwind 4.3, Geist, the
`0003-look.md` tokens in `src/app/globals.css` (light and dark), and the
engine imported as a workspace dependency. Every dependency in the table above
is installed except Resend (Phase 2). Playwright is installed; its config
and first flow (the pool profile, on a phone and a desktop screen) arrived with that screen. The pool is kept in the browser's local storage until the Supabase step; `features/pool/storage.ts` is the only file that changes then.

One change from the table: **TypeScript is 6.0, workspace-wide, not 7.0.**
TypeScript 7 is the native compiler and has no JavaScript API. `typescript-eslint`
(which `eslint-config-next` requires) loads that API and crashed on startup
(`Cannot read properties of undefined (reading 'Intrinsic')`). Both versions
check the same strict settings; the engine's 172 tests and typecheck pass on
6.0. Move back to 7 once `typescript-eslint` supports it.
