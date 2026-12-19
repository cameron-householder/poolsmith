# Supabase

The database lives in a free Supabase project. The schema is the migration files in
`migrations/`, applied in filename order. Decisions: `docs/decisions/0004-database-and-sign-in.md`.

**Row-level security is tested without Supabase.** `npm test` runs every migration in an
in-process Postgres with two made-up users (`apps/web/src/test/db/rls.test.ts`).

## Setting up the project (once, by hand)

The repo is public, so keys never go in it.

1. Create a free project at supabase.com. Pick the region nearest Oklahoma.
2. **Authentication → Sign In / Providers → turn on "Allow anonymous sign-ins".**
3. Link and apply the migrations from the repo root:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your project ref>
   npx supabase db push --remote
   ```
4. Put the project URL and the **publishable (anon) key** in `apps/web/.env.local`. This file is
   ignored by git. Never use the service-role key in the browser or commit it.
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```

## After the first push: check by hand once

The tests stand in for Supabase's auth service, so check the real thing once. In the SQL editor,
or with two anonymous sessions from the app, confirm that a pool created by one session is not
visible to another, and that a visitor with no session cannot read `pools`.

## Changing the schema

Add a new file in `migrations/` named `YYYYMMDDHHMMSS_what_it_does.sql`. Never edit one that has
been pushed. Every new table enables row-level security and adds policies in the same file; the
test fails the build if one doesn't.
