# 0004 — Database and sign-in

**Status:** Accepted (Dec 17), for the schema. The Supabase project itself is
created by hand (see `supabase/README.md`); the app is wired to it in the next step.
**Scope:** the first migration (`supabase/migrations/`), row-level security, and how
sign-in relates to it. The stack is in `0002-stack.md`.

## What it has to do

- A visitor saves a pool and logs a test with no sign-up, and keeps them when an email
  is added later.
- A person reaches only their own pools and tests. This is a database rule, so a bug in
  app code cannot break it.
- The same tables carry on into Phase 2 (requests) and Phase 4 (companies) without a rewrite.

## Decisions

**1. Anonymous sign-in, one policy for everyone.** Supabase gives an anonymous visitor a real
user id with the `authenticated` role. Adding an email later _updates that same user_, so the
id, and every row that points at it, stays. Every policy is therefore the same:
`owner_id = auth.uid()`. There is no second set of rules for "guests". Visitors with no session
at all get no privileges on the tables.

**2. Ownership sits on the pool; tests follow the pool.** `pools.owner_id` is filled from the
signed-in user by a column default, so the app never sends it and cannot send someone else's.
`water_tests` has no owner column: a test is visible when its pool is. One place to get
right, and Phase 4 adds "a linked company may also read" in one policy per table instead of
two columns to keep in step. Cost: each test read checks its pool; the `pool_id` index keeps
that cheap.

**3. Real columns with checks, not a JSON blob, for pools.** The outline and depth are columns
with range checks and a check that each shape has exactly its own measurements. That puts a
last line of defense in the database: a bug cannot store a 3,000 ft pool or a kidney narrower
than it is wide. The engine and forms stay stricter and explain how to fix an entry; the database
only refuses nonsense. The cost is that a new shape needs a migration, which is fine: a new
shape needs engine work anyway.

**4. Gallons is stored, computed by the engine in the app.** The volume formula lives once, in
`packages/chem`. Copying it into SQL would break "derive, don't copy" and risk two answers, so the
app computes gallons with the engine and the table only range-checks it. **Amended Dec 19:** an
earlier draft said a server action would recompute gallons on every save. Only the owner reads
their own gallons today, so a wrong figure can mislead only themselves, and the extra server hop
bought nothing yet. The rule moves to the point where someone else depends on it: **Phase 2's
request action recomputes gallons from the outline before it emails a company.**

**5. A test stores its plan and the engine version.** The plan is saved as it was shown, so history never
changes under the person when the engine improves, and a check ties every plan to the version that made
it. What is stored is `{ assumptions, plan }`: the plan the engine returned, plus what it was worked out
from (the water's look, the products, the gallons), so the screen can say "using Liquid chlorine 12.5%"
even years later. **Amended Dec 19:** like gallons (decision 4), the plan is made in the browser and not
recomputed on a server on save. Only its owner reads it today, so a wrong plan could only mislead the
person who made it. The recompute moves to where someone else depends on a plan: Phase 2's request
action, and Phase 4's company view of a customer's pool.

**6. Not in this migration, on purpose:** the treatments table (what was actually added) waits for
the plan screen, which decides what "added" records; `linked_company_id` waits for Phase 4;
companies and requests wait for Phase 2.

## How it is proven

`apps/web/src/test/db/rls.test.ts` runs the migration files in a real Postgres (PGlite) with
two made-up users and checks that:

- each sees only their own pools and tests, including when asking for the other's by exact id;
- neither can change, delete, create-for, or give away the other's rows, and a test cannot be
  attached to or moved into someone else's pool;
- a visitor with no session gets nothing;
- every table in `public` has row-level security on and a policy for all four operations, so a
  future table that forgets it fails the build;
- impossible values are refused.

Only Supabase's own parts are stood in for (the two roles, `auth.users`, and `auth.uid()`
reading the JWT claim). Limit: it does not exercise Supabase's real auth service, so the first run
against the real project should repeat the two-user check by hand once (`supabase/README.md`).

## Before launch

- **Captcha on anonymous sign-in** (Cloudflare Turnstile, free). Without it a bot can create
  thousands of anonymous users, which bloats the database and counts toward the free plan's monthly
  active users. Needs a widget in the app, so it is built with the sign-in code and switched on in
  the dashboard after. Until then Supabase's per-IP rate limit applies.
- **People are signed in on first save, not on page load**, so visitors who only look create no user.

## Alternatives considered

- **Local Supabase in Docker for the tests.** Closer to production, but needs Docker in
  every contributor's setup and slows CI. Rejected for now; revisit if a policy ever depends on
  something PGlite cannot do.
- **An `owner_id` on every table.** Simple policies, but two columns to keep in sync and a
  second change in Phase 4. Rejected for ownership through the pool.
- **Pool outline as `jsonb`.** Flexible, but no database-level range checks without awkward
  JSON constraints. Rejected for columns.
- **Computing gallons in SQL.** Rejected: two copies of the formula.
