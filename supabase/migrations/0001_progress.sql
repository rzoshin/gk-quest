-- GK Quest: per-learner progress (profiles, card_state, review_log), synced from the web app.
-- Every row belongs to one signed-in user, and row-level security lets a user see and change
-- only their own rows. Writes go through sync_push(), which applies a whole sync in one
-- transaction and refuses it if another device wrote in between. Safe to run more than once.

-- An early draft of this file (never used with real data) had different keys; replace it.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profiles')
     and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'version') then
    drop table if exists public.review_log, public.card_state, public.profiles;
  end if;
end;
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  goal text not null default 'bcs' check (goal in ('bcs', 'general')),
  exam_date date,
  daily_minutes integer not null default 15 check (daily_minutes between 1 and 240),
  onboarded boolean not null default false,
  profile_updated_at timestamptz,
  -- Identifies the current run of progress; reset and import start a new one.
  epoch text not null default 'initial',
  lessons_done text[] not null default '{}',
  active_days text[] not null default '{}',
  confusions jsonb not null default '[]',
  exams jsonb not null default '[]',
  -- Bumped by every sync_push; a push names the version it read, so concurrent pushes cannot overwrite each other.
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.card_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  fact_id text not null,
  -- The memory engine's full card state (FSRS memory, mastery, lapses, formats passed).
  state jsonb not null,
  mastery text not null,
  reps integer not null default 0,
  due_at timestamptz,
  last_review_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, fact_id)
);
create index if not exists card_state_due on public.card_state (user_id, due_at);

-- Every answer, kept as the full history (the app downloads only the most recent 2000).
create table if not exists public.review_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Made by the app for each answer, so retried or repeated syncs never double an answer.
  id text not null,
  fact_id text not null,
  at timestamptz not null,
  correct boolean not null,
  confidence text not null check (confidence in ('sure', 'unsure', 'guessed')),
  context text not null,
  question_type text not null,
  -- FSRS grade, or null when the answer did not move the schedule (e.g. a right exam answer).
  grade smallint,
  primary key (user_id, id)
);
create index if not exists review_log_recent on public.review_log (user_id, at desc);

-- Row-level security: own rows only.
alter table public.profiles enable row level security;
alter table public.card_state enable row level security;
alter table public.review_log enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own cards" on public.card_state;
create policy "own cards" on public.card_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own log" on public.review_log;
create policy "own log" on public.review_log for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Signed-in users reach their own rows (row-level security above); visitors reach nothing.
-- The app reads with plain selects and writes through sync_push() below.
revoke all on public.profiles, public.card_state, public.review_log from anon, authenticated;
grant select, insert, update, delete on public.profiles, public.card_state, public.review_log to authenticated;

-- Applies one sync atomically for the signed-in user. Runs with the caller's rights, so row-level
-- security still applies. Raises 40001 ("version conflict") when the profile changed since the
-- caller read it; the app then reads again, merges and retries.
create or replace function public.sync_push(payload jsonb) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  expected bigint := (payload ->> 'expected_version')::bigint;
  current_version bigint;
  p jsonb := payload -> 'profile';
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select version into current_version from public.profiles where user_id = uid for update;
  if current_version is null then
    if expected <> 0 then
      raise exception 'version conflict' using errcode = '40001';
    end if;
    insert into public.profiles (user_id) values (uid) on conflict do nothing;
    if not found then
      raise exception 'version conflict' using errcode = '40001';
    end if;
    current_version := 0;
  elsif current_version <> expected then
    raise exception 'version conflict' using errcode = '40001';
  end if;

  if (payload ->> 'wipe')::boolean then
    delete from public.card_state where user_id = uid;
    delete from public.review_log where user_id = uid;
  end if;

  update public.profiles set
    goal = p ->> 'goal',
    exam_date = (p ->> 'exam_date')::date,
    daily_minutes = (p ->> 'daily_minutes')::integer,
    onboarded = (p ->> 'onboarded')::boolean,
    profile_updated_at = (p ->> 'profile_updated_at')::timestamptz,
    epoch = p ->> 'epoch',
    lessons_done = array(select jsonb_array_elements_text(p -> 'lessons_done')),
    active_days = array(select jsonb_array_elements_text(p -> 'active_days')),
    confusions = p -> 'confusions',
    exams = p -> 'exams',
    version = current_version + 1,
    updated_at = now()
  where user_id = uid;

  insert into public.card_state (user_id, fact_id, state, mastery, reps, due_at, last_review_at, updated_at)
  select uid, c.fact_id, c.state, c.mastery, c.reps, c.due_at, c.last_review_at, now()
  from jsonb_to_recordset(coalesce(payload -> 'cards', '[]'))
    as c(fact_id text, state jsonb, mastery text, reps integer, due_at timestamptz, last_review_at timestamptz)
  on conflict (user_id, fact_id) do update set
    state = excluded.state, mastery = excluded.mastery, reps = excluded.reps,
    due_at = excluded.due_at, last_review_at = excluded.last_review_at, updated_at = now();

  insert into public.review_log (user_id, id, fact_id, at, correct, confidence, context, question_type, grade)
  select uid, l.id, l.fact_id, l.at, l.correct, l.confidence, l.context, l.question_type, l.grade
  from jsonb_to_recordset(coalesce(payload -> 'log', '[]'))
    as l(id text, fact_id text, at timestamptz, correct boolean, confidence text, context text, question_type text, grade smallint)
  on conflict (user_id, id) do nothing;

  return current_version + 1;
end;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
