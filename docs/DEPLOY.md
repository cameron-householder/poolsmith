# Deploying Poolsmith

The app is one Next.js project in `apps/web`. It talks to Supabase from the browser, so the host
needs no database and no server secrets: only the project's URL and its **publishable** key.

Hosting is Vercel's free Hobby plan. **Hobby is for non-commercial use only**, so move before the
first company is charged (`docs/decisions/0002-stack.md`, Gate C).

## First deploy

Do this with a personal email, signed in through GitHub, not a work account.

1. Sign up at vercel.com with **Continue with GitHub**. Choose the Hobby plan.
2. **Add New → Project**, import the `poolsmith` repo.
3. Set **Root Directory** to `apps/web`. Leave **Framework Preset** on Next.js. Leave "Include
   source files outside of the Root Directory" **on**: the app builds the engine in `packages/chem`.
   The install and build commands come from `apps/web/vercel.json`; don't override them.
4. Under **Environment Variables**, add these two, for **Production** and **Preview**:

   | Name                                   | Value                                                              |
   | -------------------------------------- | ------------------------------------------------------------------ |
   | `NEXT_PUBLIC_SUPABASE_URL`             | the project URL (Supabase → Project Settings → API)                |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable (anon) key, **not** the secret or service-role key |

5. **Deploy.** The address is `https://<project>.vercel.app`.

A production build **fails on purpose** if either variable is missing. Without them the app would
quietly keep each person's pool in their own browser, and no one would notice until a pool was
missing on another phone. Previews may build without them (they fall back to browser storage).

## Check it on a real phone

Open the live address on a phone, on mobile data rather than your Wi-Fi.

- Save a pool, log a test, open the plan and History.
- In Supabase → Table Editor, the `pools` and `water_tests` rows should be there.
- Open the address in a private window: a new visitor must **not** see your pool.
- Open `/guides/opening`, tick a box, reload: the tick stays.

## What does not need setting up yet

- **Supabase redirect URLs:** anonymous sign-in uses none. They are needed when email sign-in
  links arrive (the "Account when you want one" step).
- **Captcha for anonymous sign-ins:** to be added before launch (`0004-database-and-sign-in.md`).
- **A domain:** buy it just before going live, then add it under Vercel → Settings → Domains.

## Keys

Only the two `NEXT_PUBLIC_` values above ever go in Vercel. The database password and the
service-role key stay in your password manager. They are not needed by the app and must never be
in the repo, in a build log or in this chat.
