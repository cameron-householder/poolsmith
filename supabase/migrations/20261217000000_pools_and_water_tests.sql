-- Pools and water tests, with row-level security.
-- Design and reasons: docs/decisions/0004-database-and-sign-in.md.
--
-- Written from scratch for Poolsmith. Rules this file follows:
--   * Every table has row-level security switched on in the same migration that creates it.
--   * A person reaches only their own rows. Anonymous sign-in users are ordinary
--     "authenticated" users with their own id, so one policy covers them and people with an email.
--   * Checks here are the last line of defense against impossible values. The engine and the
--     forms are stricter and say how to fix a bad entry; the database only refuses nonsense.

-- ── Pools ───────────────────────────────────────────────────────────────────

create table public.pools (
  id          uuid primary key default gen_random_uuid(),
  -- Filled in from the signed-in user, so the app never sends it and can't send someone else's.
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),

  -- Outline, in feet. Limits match packages/chem (volume.ts) with a 1 ft minimum.
  shape        text not null check (shape in ('rectangle', 'round', 'oval', 'kidney')),
  length_ft    numeric check (length_ft    between 1 and 200),
  width_ft     numeric check (width_ft     between 1 and 200),
  diameter_ft  numeric check (diameter_ft  between 1 and 200),
  widest_ft    numeric check (widest_ft    between 1 and 200),
  narrowest_ft numeric check (narrowest_ft between 1 and 200),

  -- Depth, in feet: one constant depth, or a shallow end and a deep end.
  depth_kind   text not null check (depth_kind in ('constant', 'sloped')),
  constant_ft  numeric check (constant_ft between 0.5 and 20),
  shallow_ft   numeric check (shallow_ft  between 0.5 and 20),
  deep_ft      numeric check (deep_ft     between 0.5 and 20),

  -- Worked out by the engine from the size and depth when the pool is saved.
  gallons      numeric not null check (gallons > 0 and gallons <= 1000000),

  surface      text not null check (surface in ('plaster', 'vinyl', 'fiberglass')),
  sanitizer    text not null check (sanitizer in ('chlorine', 'salt')),
  zip_code     text check (zip_code ~ '^[0-9]{5}$'),

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Each shape has exactly the measurements it needs, and no others.
  constraint pools_outline_matches_shape check (
    case shape
      when 'rectangle' then length_ft is not null and width_ft is not null
                            and diameter_ft is null and widest_ft is null and narrowest_ft is null
      when 'oval'      then length_ft is not null and width_ft is not null
                            and diameter_ft is null and widest_ft is null and narrowest_ft is null
      when 'round'     then diameter_ft is not null
                            and length_ft is null and width_ft is null
                            and widest_ft is null and narrowest_ft is null
      when 'kidney'    then length_ft is not null and widest_ft is not null
                            and narrowest_ft is not null and narrowest_ft <= widest_ft
                            and width_ft is null and diameter_ft is null
    end
  ),
  constraint pools_depth_matches_kind check (
    case depth_kind
      when 'constant' then constant_ft is not null and shallow_ft is null and deep_ft is null
      when 'sloped'   then shallow_ft is not null and deep_ft is not null
                           and deep_ft >= shallow_ft and constant_ft is null
    end
  )
);

create index pools_owner_id_idx on public.pools (owner_id);

alter table public.pools enable row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy pools_select on public.pools
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy pools_insert on public.pools
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- with check stops an update from handing a pool to someone else.
create policy pools_update on public.pools
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy pools_delete on public.pools
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ── Water tests ─────────────────────────────────────────────────────────────

create table public.water_tests (
  id              uuid primary key default gen_random_uuid(),
  pool_id         uuid not null references public.pools (id) on delete cascade,
  tested_at       timestamptz not null default now(),

  -- Readings. Any reading may be left out. Units: ppm, except pH, °F and the water-balance index.
  free_chlorine     numeric check (free_chlorine     between 0 and 100),
  combined_chlorine numeric check (combined_chlorine between 0 and 100),
  ph                numeric check (ph                between 0 and 14),
  total_alkalinity  numeric check (total_alkalinity  between 0 and 1000),
  calcium_hardness  numeric check (calcium_hardness  between 0 and 5000),
  cyanuric_acid     numeric check (cyanuric_acid     between 0 and 500),
  salt              numeric check (salt              between 0 and 50000),
  temperature_f     numeric check (temperature_f     between 20 and 140),

  entered_by      text not null default 'homeowner' check (entered_by in ('homeowner', 'tech')),

  -- The treatment plan computed for this test, saved as it was shown, with the engine version
  -- that made it. The server recomputes it on save (docs/decisions/0002-stack.md).
  plan            jsonb,
  engine_version  text,

  created_at      timestamptz not null default now(),

  constraint water_tests_has_a_reading check (
    num_nonnulls(free_chlorine, combined_chlorine, ph, total_alkalinity,
                 calcium_hardness, cyanuric_acid, salt, temperature_f) > 0
  ),
  constraint water_tests_plan_has_version check (plan is null or engine_version is not null)
);

create index water_tests_pool_id_tested_at_idx on public.water_tests (pool_id, tested_at desc);

alter table public.water_tests enable row level security;

-- A test belongs to whoever owns its pool. The subquery runs under the pools policy too,
-- so a test is visible only when its pool is.
create policy water_tests_select on public.water_tests
  for select to authenticated
  using (exists (select 1 from public.pools p
                 where p.id = water_tests.pool_id and p.owner_id = (select auth.uid())));

create policy water_tests_insert on public.water_tests
  for insert to authenticated
  with check (exists (select 1 from public.pools p
                      where p.id = water_tests.pool_id and p.owner_id = (select auth.uid())));

create policy water_tests_update on public.water_tests
  for update to authenticated
  using (exists (select 1 from public.pools p
                 where p.id = water_tests.pool_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.pools p
                      where p.id = water_tests.pool_id and p.owner_id = (select auth.uid())));

create policy water_tests_delete on public.water_tests
  for delete to authenticated
  using (exists (select 1 from public.pools p
                 where p.id = water_tests.pool_id and p.owner_id = (select auth.uid())));

-- ── updated_at ──────────────────────────────────────────────────────────────

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger pools_set_updated_at
  before update on public.pools
  for each row execute function public.set_updated_at();

-- ── Privileges ──────────────────────────────────────────────────────────────
-- Supabase grants new tables to its API roles by default. Say exactly what we mean instead:
-- signed-in users get the four operations (row-level security narrows them to their own rows);
-- visitors with no session at all get nothing.

revoke all on public.pools, public.water_tests from anon, authenticated;
grant select, insert, update, delete on public.pools, public.water_tests to authenticated;
