-- Tests for migrations/0001_progress.sql on plain Postgres (see auth-stub.sql). Every check raises
-- on failure, so `psql -v ON_ERROR_STOP=1` exits non-zero if anything is wrong.
\set u1 '11111111-1111-1111-1111-111111111111'
\set u2 '22222222-2222-2222-2222-222222222222'

create function pg_temp.push(body text) returns bigint language sql as $$ select public.sync_push(body::jsonb) $$;
create function pg_temp.profile(v bigint, epoch text, extra text default '') returns text language sql as $$
  select format('{"expected_version":%s,"wipe":false,"profile":{"goal":"bcs","exam_date":null,"daily_minutes":15,"onboarded":true,"profile_updated_at":null,"epoch":"%s","lessons_done":["1.1"],"active_days":[],"confusions":[],"exams":[]}%s}', v, epoch, extra)
$$;
create function pg_temp.expect_error(body text, state text) returns void language plpgsql as $$
begin
  perform public.sync_push(body::jsonb);
  raise exception 'expected error %', state;
exception when others then
  if sqlstate <> state then raise exception 'expected %, got % (%)', state, sqlstate, sqlerrm; end if;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u1', false);

do $$ begin
  -- First push creates the profile at version 1 with one card and one answer.
  if pg_temp.push(replace(pg_temp.profile(0, 'initial', ',"cards":[{"fact_id":"f1","state":{"x":1},"mastery":"learning","reps":1,"due_at":"2026-12-09T10:00:00.000Z","last_review_at":"2026-12-08T10:00:00.000Z"}],"log":[{"id":"e1","fact_id":"f1","at":"2026-12-08T10:00:00.000Z","correct":true,"confidence":"sure","context":"review","question_type":"mcq","grade":3}]'), '', '')) <> 1 then
    raise exception 'first push should return version 1';
  end if;
  -- A push based on an old version is refused, and changes nothing.
  perform pg_temp.expect_error(pg_temp.profile(0, 'other'), '40001');
  if (select epoch from public.profiles) <> 'initial' then raise exception 'refused push changed the profile'; end if;
  -- A repeated answer id is ignored; new ones are added.
  perform pg_temp.push(pg_temp.profile(1, 'initial', ',"log":[{"id":"e1","fact_id":"f1","at":"2026-12-08T10:00:00.000Z","correct":true,"confidence":"sure","context":"review","question_type":"mcq","grade":3},{"id":"e2","fact_id":"f1","at":"2026-12-08T10:00:00.000Z","correct":false,"confidence":"unsure","context":"exam","question_type":"mcq","grade":null}]'));
  if (select count(*) from public.review_log) <> 2 then raise exception 'expected 2 answers'; end if;
  if (select version from public.profiles) <> 2 then raise exception 'expected version 2'; end if;
  -- A bad row rolls back the whole push.
  perform pg_temp.expect_error(pg_temp.profile(2, 'initial', ',"log":[{"id":"e3","fact_id":"f1","at":"2026-12-08T11:00:00.000Z","correct":true,"confidence":"maybe","context":"review","question_type":"mcq","grade":3}]'), '23514');
  if (select version from public.profiles) <> 2 then raise exception 'failed push was not rolled back'; end if;
  -- A wipe (reset) clears cards and answers and starts the new run.
  perform pg_temp.push(replace(pg_temp.profile(2, 'run-2'), '"wipe":false', '"wipe":true'));
  if (select count(*) from public.card_state) + (select count(*) from public.review_log) <> 0 then raise exception 'wipe left rows'; end if;
  if (select epoch from public.profiles) <> 'run-2' then raise exception 'wipe did not set the epoch'; end if;
end $$;

-- Another user sees nothing of user 1 and cannot write their rows.
select set_config('request.jwt.claim.sub', :'u2', false);
do $$ begin
  if (select count(*) from public.profiles) <> 0 then raise exception 'user 2 sees user 1'; end if;
  update public.profiles set goal = 'general';
  delete from public.card_state;
  begin
    insert into public.profiles (user_id) values ('11111111-1111-1111-1111-111111111111');
    raise exception 'user 2 wrote a row for user 1';
  exception when insufficient_privilege then null;
  end;
  if pg_temp.push(pg_temp.profile(0, 'initial')) <> 1 then raise exception 'user 2 own first push failed'; end if;
end $$;
reset role;
do $$ begin
  if (select goal from public.profiles where user_id = '11111111-1111-1111-1111-111111111111') <> 'bcs' then raise exception 'user 2 changed user 1'; end if;
end $$;

-- Visitors who are not signed in have no access at all.
set role anon;
do $$ begin
  begin
    perform count(*) from public.profiles;
    raise exception 'anon read profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sync_push('{}');
    raise exception 'anon called sync_push';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'sync_push tests passed'
