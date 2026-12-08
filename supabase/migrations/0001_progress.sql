-- GK Quest: per-learner progress (profiles, card_state, review_log), synced from the web app.
-- Every row belongs to one signed-in user, and row-level security lets a user see and change
-- only their own rows. Safe to run more than once.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  goal text not null default 'bcs' check (goal in ('bcs', 'general')),
  exam_date date,
  daily_minutes integer not null default 15 check (daily_minutes between 1 and 240),
  onboarded boolean not null default false,
  profile_updated_at timestamptz,
  -- When this progress began (reset or import); a newer epoch replaces older copies.
  epoch timestamptz not null default '1970-01-01T00:00:00Z',
  lessons_done text[] not null default '{}',
  active_days text[] not null default '{}',
  confusions jsonb not null default '[]',
  exams jsonb not null default '[]',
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

create table if not exists public.review_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  fact_id text not null,
  at timestamptz not null,
  correct boolean not null,
  confidence text not null check (confidence in ('sure', 'unsure', 'guessed')),
  context text not null,
  question_type text not null,
  -- FSRS grade, or null when the answer did not move the schedule (e.g. a right exam answer).
  grade smallint,
  primary key (user_id, fact_id, at)
);
create index if not exists review_log_recent on public.review_log (user_id, at desc);

-- Keep updated_at current.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists card_state_touch on public.card_state;
create trigger card_state_touch before update on public.card_state for each row execute function public.touch_updated_at();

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

-- Signed-in users reach these tables through the Data API; visitors who are not signed in do not.
revoke all on public.profiles, public.card_state, public.review_log from anon;
grant select, insert, update, delete on public.profiles, public.card_state, public.review_log to authenticated;
