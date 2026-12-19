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
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   ```

## After the first push: check the real thing once

The in-process tests stand in for Supabase's auth service, so run the same two-user check against
the real project. With the keys in `apps/web/.env.local`:

```bash
npm run test:remote -w @poolsmith/web
```

It signs in two anonymous users, creates one pool, tries to reach it from the other session and from
a visitor with no session, and deletes the pool. It leaves two anonymous users behind (harmless;
they count as monthly active users). It never runs in CI or `npm test`. If it says anonymous
sign-ins are disabled, turn on **Authentication → Sign In / Providers → Allow anonymous sign-ins**
and **save**.

## Without keys

With no keys the app stores the pool in the browser instead (no account, nothing leaves the
device). Tests run this way, so they never touch the real project.

## Changing the schema

Add a new file in `migrations/` named `YYYYMMDDHHMMSS_what_it_does.sql`. Never edit one that has
been pushed. Every new table enables row-level security and adds policies in the same file; the
test fails the build if one doesn't.
