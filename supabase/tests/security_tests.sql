-- Automated security tests for schema.sql, run against a LOCAL PostgreSQL
-- loaded with tests/supabase_stub.sql + schema.sql (see tests/run_tests.sh).
-- NEVER run this on your real Supabase project: it creates fake users.
\set ON_ERROR_STOP 1
\set QUIET 1

-- ------------------------------------------------------------------
-- Test helpers (live in their own schema, dropped at the end)
-- ------------------------------------------------------------------
create schema if not exists t;
grant usage on schema t to anon, authenticated;

create or replace function t.login(p_uid uuid, p_aal text default 'aal1') returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, false);
$$;
create or replace function t.logout() returns void language sql as $$
  select set_config('request.jwt.claims', '', false); $$;
grant execute on function t.login(uuid, text), t.logout() to anon, authenticated;

-- ok(condition, message): raises if the condition is false
create or replace function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'PASS: %', msg;
end $$;
grant execute on function t.ok(boolean, text) to anon, authenticated;

-- fails(sql, message): passes only if running the SQL raises an error
create or replace function t.fails(q text, msg text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    raise notice 'PASS: % (blocked: %)', msg, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (statement was allowed)', msg;
end $$;
grant execute on function t.fails(text, text) to anon, authenticated;

-- today's date in Malaysia (the site's start dates use Malaysian time)
create or replace function t.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Kuala_Lumpur')::date $$;
grant execute on function t.today() to anon, authenticated;

-- ------------------------------------------------------------------
-- Test data (as the database owner)
-- ------------------------------------------------------------------
reset role;
select t.logout();
delete from auth.users where email like '%@test.local';
delete from public.quizzes where title like 'TEST %';
delete from public.lessons where title like 'TEST %';
delete from public.announcements where title like 'TEST %';

-- Sign-ups. V1 tries to make itself an active admin through the form data.
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{"full_name":"Admin"}'),
 ('00000000-0000-0000-0000-000000000001', 'v1@test.local',
    '{"full_name":"Vol One","phone":"012","role":"admin","status":"active","available_days":["Mon","Funday"],"consent":true}'),
 ('00000000-0000-0000-0000-000000000002', 'v2@test.local', '{"full_name":"Vol Two"}'),
 ('00000000-0000-0000-0000-000000000003', 'pending@test.local', '{"full_name":"Pending P"}'),
 ('00000000-0000-0000-0000-000000000004', 'inactive@test.local', '{"full_name":"Inactive I"}'),
 ('00000000-0000-0000-0000-000000000005', 'onbreak@test.local', '{"full_name":"Break B"}'),
 ('00000000-0000-0000-0000-00000000000b', 'helper@test.local', '{"full_name":"Helper H"}');

select t.ok((select role = 'volunteer' and status = 'pending' from public.profiles
             where id = '00000000-0000-0000-0000-000000000001'),
            'sign-up form cannot choose role/status');
select t.ok((select consent_at is not null from public.profiles
             where id = '00000000-0000-0000-0000-000000000001'),
            'consent recorded (old "available_days" form data is ignored)');
select t.ok(not exists (select 1 from information_schema.columns
                        where table_schema = 'public' and table_name = 'profiles'
                          and column_name = 'available_days'),
            'the old "free days" column is gone');

-- Start date ("Volunteer since"). Someone already helping gives the day they
-- started; anything odd falls back to the day they sign up (Malaysian time).
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000d1', 'start1@test.local', '{"full_name":"Since 2019","started_on":"2019-03-01"}'),
 ('00000000-0000-0000-0000-0000000000d2', 'start2@test.local', '{"full_name":"No such day","started_on":"2023-02-30"}'),
 ('00000000-0000-0000-0000-0000000000d3', 'start3@test.local', '{"full_name":"Future","started_on":"2999-01-01"}'),
 ('00000000-0000-0000-0000-0000000000d4', 'start4@test.local', '{"full_name":"Too early","started_on":"1949-12-31"}'),
 ('00000000-0000-0000-0000-0000000000d5', 'start5@test.local', '{"full_name":"Words","started_on":"last year"}'),
 ('00000000-0000-0000-0000-0000000000d6', 'start6@test.local', '{"full_name":"Number","started_on":20190301}');
insert into auth.users (id, email, raw_user_meta_data)
select '00000000-0000-0000-0000-0000000000d7', 'start7@test.local',
       jsonb_build_object('full_name', 'Since yesterday', 'started_on', to_char(t.today() - 1, 'YYYY-MM-DD'));
select t.ok((select started_on = date '2019-03-01' from public.profiles where email = 'start1@test.local'),
            'Sign-up: someone already helping keeps the day they started');
select t.ok((select started_on = t.today() - 1 from public.profiles where email = 'start7@test.local'),
            'Sign-up: a start date of yesterday is kept');
select t.ok((select count(*) = 6 and bool_and(started_on = t.today()) from public.profiles
             where email in ('start2@test.local','start3@test.local','start4@test.local',
                             'start5@test.local','start6@test.local','v2@test.local')),
            'Sign-up: no start date, or an impossible, future or too-early one, gives the sign-up day');
update public.settings set ask_start_date = false;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000d8', 'start8@test.local', '{"full_name":"Locked","started_on":"2019-03-01"}');
select t.ok((select started_on = t.today() from public.profiles where email = 'start8@test.local'),
            'Sign-up with the start-date question switched off: the start date is the sign-up day');
update public.settings set ask_start_date = true;
delete from auth.users where email like 'start_@test.local';
select t.ok(not exists (select 1 from public.profiles where email like 'start_@test.local'), 'Start-date test accounts removed');

-- The one-line "make me the owner" from SETUP.md
update public.profiles set role = 'owner', status = 'active' where email = 'admin@test.local';
update public.profiles set status = 'active'
 where id in ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',
              '00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005');
update public.profiles set status = 'inactive' where id = '00000000-0000-0000-0000-000000000004';
update public.profiles set status = 'on_break' where id = '00000000-0000-0000-0000-000000000005';

insert into public.lessons (title, published) values ('TEST lesson pub', true), ('TEST lesson draft', false);
insert into public.announcements (title, body) values ('TEST news', 'hello');

insert into public.quizzes (title, opens_at, closes_at, published, marks_mode) values
 ('TEST open immediate', now() - interval '1 day', now() + interval '1 day', true, 'immediate'),
 ('TEST open release',   now() - interval '1 day', now() + interval '1 day', true, 'on_release'),
 ('TEST timed',          now() - interval '1 day', now() + interval '1 day', true, 'immediate'),
 ('TEST closed',         now() - interval '3 day', now() - interval '1 day', true, 'immediate'),
 ('TEST draft',          now() - interval '1 day', now() + interval '1 day', false, 'immediate');
update public.quizzes set time_limit_minutes = 5 where title = 'TEST timed';

-- 2 questions per quiz: Q1 answer A (1 mark), Q2 True/False answer B (1 mark)
insert into public.quiz_questions (quiz_id, position, question_type, question, option_a, option_b, option_c, option_d)
select id, 1, 'mcq', 'Q1', 'a', 'b', 'c', 'd' from public.quizzes where title like 'TEST %';
insert into public.quiz_questions (quiz_id, position, question_type, question, option_a, option_b)
select id, 2, 'truefalse', 'Q2', 'True', 'False' from public.quizzes where title like 'TEST %';
insert into public.quiz_answer_keys (question_id, correct)
select id, case when position = 1 then 'A' else 'B' end from public.quiz_questions
where quiz_id in (select id from public.quizzes where title like 'TEST %');

-- Badge levels: completed -> Good Job, 80% -> Nice Work, 100% -> Wonderful
insert into public.quiz_badge_levels (quiz_id, min_percent, badge_id)
select q.id, l.pct, b.id
from public.quizzes q
cross join (values (0,'good_job'),(80,'nice_work'),(100,'wonderful')) l(pct, key)
join public.badges b on b.builtin_key = l.key
where q.title like 'TEST %';

create temp table ids as
select (select id from public.quizzes where title='TEST open immediate') qi,
       (select id from public.quizzes where title='TEST open release')   qr,
       (select id from public.quizzes where title='TEST timed')          qt,
       (select id from public.quizzes where title='TEST closed')         qc,
       (select id from public.quizzes where title='TEST draft')          qd,
       (select id from public.lessons where title='TEST lesson pub')     lp;
grant select on ids to authenticated, anon;

-- helper to build a full-marks answer object for a quiz
create or replace function t.answers(p_quiz bigint, p_right boolean) returns jsonb language sql as $$
  select jsonb_object_agg(id::text, case when position = 1 then (case when p_right then 'A' else 'C' end)
                                         else 'B' end)
  from public.quiz_questions where quiz_id = p_quiz $$;
grant execute on function t.answers(bigint, boolean) to authenticated;

-- ==================================================================
-- ANONYMOUS VISITOR
-- ==================================================================
set role anon;
select t.ok(public.active_volunteer_count() = 2, 'anon: active volunteer count works (2: owner, on-break and inactive not counted)');
select t.fails('select * from public.profiles', 'anon: cannot read profiles');
select t.fails('select * from public.lessons', 'anon: cannot read lessons');
select t.fails('select * from public.quiz_answer_keys', 'anon: cannot read answer keys');
select t.fails('select public.submit_quiz(1, ''{}'')', 'anon: cannot call submit_quiz');
select t.fails('select public.is_admin()', 'anon: cannot call helper functions');
reset role;

-- ==================================================================
-- ACTIVE VOLUNTEER V1
-- ==================================================================
select t.login('00000000-0000-0000-0000-000000000001');
set role authenticated;

select t.ok((select count(*) from public.profiles) = 1, 'V1: sees only own profile (no team list)');
select t.ok(not public.is_admin(), 'V1: is not admin');
select t.fails($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'V1: cannot change own role');
do $$ begin
  update public.profiles set status = 'active', full_name = 'Hacked' where id = auth.uid();
  perform t.ok((select full_name from public.profiles where id = auth.uid()) = 'Vol One',
               'V1: cannot edit own profile (update affects 0 rows)');
end $$;
select t.fails($$insert into public.profiles (id) values (gen_random_uuid())$$, 'V1: cannot insert profiles');
select t.fails($$update public.profiles set active_since = now() - interval '9 years'$$, 'V1: cannot fake active_since');
do $$ begin
  update public.profiles set started_on = date '2001-01-01' where id = auth.uid();
  perform t.ok((select started_on = t.today() from public.profiles where id = auth.uid()),
               'V1: cannot change own start date (update affects 0 rows)');
end $$;

select t.ok((select count(*) from public.quiz_answer_keys) = 0, 'V1: answer keys return nothing');
select t.ok((select count(*) from public.quiz_attempts) = 0, 'V1: attempts table returns nothing');
select t.ok((select count(*) from public.quiz_badge_levels) = 0, 'V1: badge levels return nothing');
select t.fails($$insert into public.quiz_answer_keys values (1,'A')$$, 'V1: cannot write answer keys');

select t.ok((select count(*) from public.lessons) = 1, 'V1: sees published lessons only');
select t.ok((select count(*) from public.quizzes where title like 'TEST %') = 4, 'V1: sees published quizzes only');
select t.ok((select count(*) from public.quiz_questions q join ids on q.quiz_id = ids.qd) = 0, 'V1: no questions of draft quiz');
select t.ok((select count(*) from public.quiz_questions q join ids on q.quiz_id = ids.qc) = 0, 'V1: no questions of closed quiz');
select t.ok((select count(*) from public.quiz_questions q join ids on q.quiz_id = ids.qi) = 2, 'V1: sees questions of open quiz');
select t.ok((select count(*) from public.quiz_questions q join ids on q.quiz_id = ids.qt) = 0, 'V1: timed quiz questions hidden before Start');

-- lesson progress
select t.fails($$insert into public.lesson_progress (user_id, lesson_id, done_at)
                 select auth.uid(), id, now() - interval '1 year' from public.lessons limit 1$$,
               'V1: cannot set own done_at');
select t.fails($$insert into public.lesson_progress (user_id, lesson_id)
                 select '00000000-0000-0000-0000-000000000002', id from public.lessons limit 1$$,
               'V1: cannot tick a lesson for someone else');
insert into public.lesson_progress (user_id, lesson_id) select auth.uid(), id from public.lessons limit 1;
select t.ok((select count(*) from public.lesson_progress) = 1, 'V1: can tick own lesson');

-- quizzes
select t.fails($$select public.submit_quiz((select qc from ids), '{}')$$, 'V1: cannot submit a closed quiz');
select t.fails($$select public.submit_quiz((select qd from ids), '{}')$$, 'V1: cannot submit a draft quiz');
select t.fails($$select public.submit_quiz((select qt from ids), '{}')$$, 'V1: timed quiz needs Start first');

select t.ok((public.submit_quiz((select qi from ids), t.answers((select qi from ids), true)) ->> 'score')::int = 2,
            'V1: immediate quiz marked on server (2/2)');
select t.fails($$select public.submit_quiz((select qi from ids), '{}')$$, 'V1: only one attempt');
select t.ok((public.submit_quiz((select qr from ids), t.answers((select qr from ids), false))) = '{"marks_visible": false}'::jsonb,
            'V1: release-later quiz returns no mark');
select t.ok((select score is null and max_score is null and state = 'submitted'
             from public.get_my_quizzes() where quiz_id = (select qr from ids)),
            'V1: get_my_quizzes hides unreleased mark');
select t.ok((select score = 2 from public.get_my_quizzes() where quiz_id = (select qi from ids)),
            'V1: get_my_quizzes shows released mark');

-- badges
select t.ok((select count(*) from public.volunteer_badges) = 1, 'V1: sees only the badge of the immediate quiz (other is hidden until release)');
select t.ok((select b.builtin_key from public.volunteer_badges vb join public.badges b on b.id = vb.badge_id) = 'wonderful',
            'V1: highest level badge awarded (100% -> Wonderful)');
select t.fails($$insert into public.volunteer_badges (user_id, badge_id)
                 select auth.uid(), id from public.badges limit 1$$, 'V1: cannot give self a badge');
do $$ begin
  delete from public.volunteer_badges;
  update public.badges set name = 'Hacked';
  perform t.ok((select count(*) from public.volunteer_badges) = 1, 'V1: cannot remove own badge');
  perform t.ok(not exists (select 1 from public.badges where name = 'Hacked'), 'V1: cannot rename badges');
end $$;

-- timed quiz: start, see questions, submit in time
select t.ok(public.start_quiz((select qt from ids)) <= now() + interval '5 minutes', 'V1: start timed quiz returns deadline');
select t.ok((select count(*) from public.quiz_questions q join ids on q.quiz_id = ids.qt) = 2, 'V1: timed quiz questions visible after Start');

-- admin-only functions
select t.fails($$select public.admin_delete_volunteer('00000000-0000-0000-0000-000000000002')$$, 'V1: cannot delete volunteers');
select t.fails($$select public.admin_save_quiz_questions((select qi from ids), '[]')$$, 'V1: cannot edit quiz questions');
do $$ begin
  delete from public.quiz_attempts;
  perform t.ok((select state = 'submitted' from public.get_my_quizzes() where quiz_id = (select qi from ids)),
               'V1: cannot reset own attempt');
end $$;
reset role;

-- make V1's timed attempt late, then try to submit
update public.quiz_attempts set started_at = now() - interval '10 minutes'
 where quiz_id = (select qt from ids) and user_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select t.fails($$select public.submit_quiz((select qt from ids), '{}')$$, 'V1: timed quiz rejected after time limit');
reset role;

-- ==================================================================
-- ACTIVE VOLUNTEER V2 cannot see V1's things
-- ==================================================================
select t.login('00000000-0000-0000-0000-000000000002');
set role authenticated;
select t.ok((select count(*) from public.profiles) = 1, 'V2: sees only own profile');
select t.ok((select count(*) from public.volunteer_badges) = 0, 'V2: cannot see V1 badges');
select t.ok((select count(*) from public.lesson_progress) = 0, 'V2: cannot see V1 progress');
select t.ok((select count(*) from public.get_my_quizzes() where submitted_at is not null) = 0, 'V2: get_my_quizzes shows only own attempts');
reset role;

-- ==================================================================
-- PENDING, ON BREAK and INACTIVE accounts see nothing but their own profile
-- ==================================================================
select t.login('00000000-0000-0000-0000-000000000003');
set role authenticated;
select t.ok((select status from public.profiles) = 'pending', 'Pending: can see own status');
select t.ok((select count(*) from public.lessons) + (select count(*) from public.announcements)
          + (select count(*) from public.quizzes) + (select count(*) from public.quiz_questions)
          + (select count(*) from public.badges) = 0, 'Pending: sees no lessons/announcements/quizzes/badges');
select t.ok((select count(*) from public.get_my_quizzes()) = 0, 'Pending: get_my_quizzes empty');
select t.fails($$select public.submit_quiz((select qi from ids), '{}')$$, 'Pending: cannot submit quiz');
select t.fails($$select public.start_quiz((select qi from ids))$$, 'Pending: cannot start quiz');
select t.fails($$insert into public.lesson_progress (user_id, lesson_id) select auth.uid(), lp from ids$$, 'Pending: cannot tick lessons');
reset role;

select t.login('00000000-0000-0000-0000-000000000004');
set role authenticated;
select t.ok((select status from public.profiles) = 'inactive', 'Inactive: can see own status');
select t.ok((select count(*) from public.lessons) + (select count(*) from public.announcements)
          + (select count(*) from public.quizzes) = 0, 'Inactive: sees no content');
reset role;

select t.login('00000000-0000-0000-0000-000000000005');
set role authenticated;
select t.ok((select status from public.profiles) = 'on_break', 'On break: can see own status');
select t.ok((select count(*) from public.profiles) = 1, 'On break: sees only own profile');
select t.ok((select count(*) from public.lessons) + (select count(*) from public.announcements)
          + (select count(*) from public.quizzes) + (select count(*) from public.quiz_questions)
          + (select count(*) from public.badges) + (select count(*) from public.volunteer_badges) = 0,
            'On break: sees no lessons/announcements/quizzes/badges');
select t.ok((select count(*) from public.get_my_quizzes()) = 0, 'On break: get_my_quizzes empty');
select t.fails($$select public.submit_quiz((select qi from ids), '{}')$$, 'On break: cannot submit quiz');
select t.fails($$select public.start_quiz((select qi from ids))$$, 'On break: cannot start quiz');
select t.fails($$insert into public.lesson_progress (user_id, lesson_id) select auth.uid(), lp from ids$$,
               'On break: cannot tick lessons');
select t.ok(not public.is_active() and not public.is_admin(), 'On break: not active, not admin');
do $$ begin
  update public.profiles set status = 'active' where id = auth.uid();
  perform t.ok((select status from public.profiles) = 'on_break', 'On break: cannot switch self back to active');
end $$;
reset role;

-- ==================================================================
-- OWNER: admin powers ALWAYS need two-factor login (aal2)
-- ==================================================================
select t.login('00000000-0000-0000-0000-00000000000a', 'aal1');   -- password only, no app yet
set role authenticated;
select t.ok(public.is_active(), 'Owner at aal1: is an active user');
select t.ok(not public.is_admin() and not public.is_owner(), 'Owner without 2FA set up (aal1): NOT admin, NOT owner');
select t.ok((select count(*) from public.profiles) = 1, 'Owner without 2FA set up (aal1): sees only own profile');
select t.ok((select count(*) from public.quiz_answer_keys) = 0, 'Owner without 2FA set up (aal1): cannot read answer keys');
select t.fails($$select public.admin_delete_volunteer('00000000-0000-0000-0000-000000000002')$$,
               'Owner without 2FA set up (aal1): cannot delete volunteers');
select t.fails($$select public.owner_set_admin('00000000-0000-0000-0000-000000000001', true, 'X')$$,
               'Owner without 2FA set up (aal1): cannot make admins');
reset role;
-- the owner sets up the authenticator app (Supabase stores a verified factor)
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-00000000000a', 'verified');
select t.login('00000000-0000-0000-0000-00000000000a', 'aal1');
set role authenticated;
select t.ok(not public.is_admin() and not public.is_owner(), 'Owner with 2FA, password only (aal1): NOT admin, NOT owner');
select t.ok((select count(*) from public.quiz_answer_keys) = 0, 'Owner with 2FA, password only (aal1): cannot read answer keys');
reset role;

-- ==================================================================
-- ADMIN
-- ==================================================================
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select t.ok(public.is_admin() and public.is_owner(), 'Owner with 2FA code (aal2): is admin and owner');
select t.ok((select count(*) from public.profiles) = 7, 'Owner: sees all profiles');
select t.ok((select count(*) from public.quiz_answer_keys) > 0, 'Admin: sees answer keys');
select t.fails($$update public.profiles set role = 'admin' where email = 'v2@test.local'$$, 'Admin: cannot change roles from the website');
select t.fails($$update public.profiles set status = 'inactive' where id = auth.uid()$$, 'Admin: cannot deactivate self');
select t.fails($$update public.profiles set status = 'on_break' where id = auth.uid()$$, 'Admin: cannot put self on a break');
select t.fails($$update public.profiles set status = 'holiday' where email = 'v1@test.local'$$, 'Admin: unknown status refused');

-- the start date ("Volunteer since")
update public.profiles set started_on = date '2015-06-01' where email = 'v1@test.local';
select t.ok((select started_on = date '2015-06-01' from public.profiles where email = 'v1@test.local'),
            'Admin: can change a volunteer''s start date');
select t.fails($$update public.profiles set started_on = t.today() + 1 where email = 'v1@test.local'$$,
               'Admin: a start date in the future is refused');
select t.fails($$update public.profiles set started_on = date '1949-12-31' where email = 'v1@test.local'$$,
               'Admin: a start date before 1950 is refused');
select t.fails($$update public.profiles set started_on = null where email = 'v1@test.local'$$,
               'Admin: the start date cannot be left empty');
update public.profiles set started_on = t.today() where email = 'v2@test.local';
select t.ok((select started_on = t.today() from public.profiles where email = 'v2@test.local'),
            'Admin: today is allowed as a start date');
select t.ok((select started_on = date '2015-06-01' from public.profiles where email = 'v1@test.local'),
            'Admin: refused changes leave the start date as it was');

-- release marks -> V1 now sees the second badge
update public.quizzes set marks_released = true where id = (select qr from ids);
reset role;
select t.login('00000000-0000-0000-0000-000000000001');
set role authenticated;
select t.ok((select count(*) from public.volunteer_badges) = 2, 'V1: badge appears after marks released');
select t.ok((select score = 1 from public.get_my_quizzes() where quiz_id = (select qr from ids)), 'V1: mark appears after release (1/2)');
reset role;

-- reset attempt removes its badge
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
delete from public.quiz_attempts where quiz_id = (select qi from ids) and user_id = '00000000-0000-0000-0000-000000000001';
select t.ok(not exists (select 1 from public.volunteer_badges where quiz_id = (select qi from ids)), 'Admin: reset attempt removes its badge');

-- approve -> active_since set once and kept through break/deactivate/reactivate
update public.profiles set status = 'active' where email = 'pending@test.local';
reset role;
create temp table first_approval as select active_since from public.profiles where email = 'pending@test.local';
grant select on first_approval to authenticated;
select pg_sleep(0.05);
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
update public.profiles set status = 'on_break' where email = 'pending@test.local';
select t.ok((select status = 'on_break' from public.profiles where email = 'pending@test.local'),
            'Admin: can put a volunteer on a break');
update public.profiles set status = 'active'   where email = 'pending@test.local';
update public.profiles set status = 'inactive' where email = 'pending@test.local';
update public.profiles set status = 'active'   where email = 'pending@test.local';
select t.ok((select p.active_since = f.active_since and p.active_since is not null
             from public.profiles p, first_approval f where p.email = 'pending@test.local'),
            'Admin: active_since stays at first approval date (through break and deactivation)');

-- admin delete removes login
select public.admin_delete_volunteer('00000000-0000-0000-0000-000000000002');
reset role;
select t.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000002'), 'Admin: delete volunteer removes login too');
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select t.fails($$select public.admin_delete_volunteer('00000000-0000-0000-0000-00000000000a')$$, 'Admin: cannot delete self');
reset role;

-- ==================================================================
-- OWNER and HELPER ADMINS
-- ==================================================================
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
update public.profiles set status = 'active' where email = 'helper@test.local';
select t.ok(public.is_owner(), 'Owner: is owner');
select t.fails($$select public.owner_set_admin('00000000-0000-0000-0000-00000000000a', false)$$, 'Owner: cannot demote self');
select t.fails($$select public.owner_set_admin('00000000-0000-0000-0000-000000000004', true, 'X')$$,
               'Owner: only active volunteers can become admins (inactive refused)');
select public.owner_set_admin('00000000-0000-0000-0000-00000000000b', true, 'Coordinator');
select t.ok((select role = 'admin' and title = 'Coordinator' from public.profiles where email = 'helper@test.local'),
            'Owner: can make an admin with a title');
reset role;
select t.fails($$update public.profiles set role = 'owner' where email = 'helper@test.local'$$, 'Only ONE owner can exist (even via SQL)');

select t.login('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select t.ok(public.is_admin() and not public.is_owner(), 'Helper admin without 2FA (aal1): is admin but not owner');
select t.ok((select count(*) from public.profiles) >= 5, 'Helper admin: sees the volunteer list (CSV export)');
select t.ok((select count(*) from public.quiz_answer_keys) > 0, 'Helper admin: can manage quizzes (sees answer keys)');
select t.fails($$select public.owner_set_admin('00000000-0000-0000-0000-000000000001', true, 'Boss')$$, 'Helper admin: cannot make admins');
select t.fails($$select public.owner_set_admin('00000000-0000-0000-0000-00000000000b', false)$$, 'Helper admin: cannot remove admins');
select t.fails($$select public.admin_delete_volunteer('00000000-0000-0000-0000-000000000001')$$, 'Helper admin: cannot delete volunteers');
select t.fails($$update public.profiles set role = 'owner' where id = auth.uid()$$, 'Helper admin: cannot change roles directly');
do $$ begin
  update public.profiles set status = 'inactive', full_name = 'Hacked', started_on = date '2001-01-01'
   where email = 'admin@test.local';
  perform t.ok((select status = 'active' and full_name = 'Admin' and started_on = t.today()
                from public.profiles where email = 'admin@test.local'),
               'Helper admin: cannot edit or deactivate the owner (or change the owner''s start date)');
  update public.profiles set started_on = date '2018-01-01' where email = 'onbreak@test.local';
  perform t.ok((select started_on = date '2018-01-01' from public.profiles where email = 'onbreak@test.local'),
               'Helper admin: can change a volunteer''s start date');
  update public.profiles set status = 'active' where email = 'inactive@test.local';
  perform t.ok((select status = 'active' from public.profiles where email = 'inactive@test.local'),
               'Helper admin: can approve / reactivate volunteers');
  update public.profiles set status = 'active'   where email = 'onbreak@test.local';
  update public.profiles set status = 'on_break' where email = 'onbreak@test.local';
  perform t.ok((select status = 'on_break' from public.profiles where email = 'onbreak@test.local'),
               'Helper admin: can end a break and start one');
end $$;
reset role;

select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select t.fails($$select public.admin_delete_volunteer('00000000-0000-0000-0000-00000000000b')$$, 'Owner: must remove admin role before deleting');
update public.profiles set status = 'inactive' where email = 'helper@test.local';
select t.ok((select status = 'inactive' from public.profiles where email = 'helper@test.local'), 'Owner: can deactivate an admin');
reset role;
select t.login('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select t.ok(not public.is_admin(), 'Deactivated admin: loses admin access');
reset role;
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select public.owner_set_admin('00000000-0000-0000-0000-00000000000b', false);
select t.ok((select role = 'volunteer' and title = '' from public.profiles where email = 'helper@test.local'),
            'Owner: can turn an admin back into a volunteer');
reset role;

-- A helper admin who DOES have an authenticator app on their account must use it.
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
update public.profiles set status = 'active' where email = 'helper@test.local';
select public.owner_set_admin('00000000-0000-0000-0000-00000000000b', true, 'Coordinator');
reset role;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-00000000000b', 'verified');
select t.login('00000000-0000-0000-0000-00000000000b', 'aal1');
set role authenticated;
select t.ok(not public.is_admin(), 'Helper admin with 2FA, password only (aal1): NOT admin');
select t.ok((select count(*) from public.quiz_answer_keys) = 0, 'Helper admin with 2FA, password only (aal1): cannot read answer keys');
select t.ok((select count(*) from public.profiles) = 1, 'Helper admin with 2FA, password only (aal1): sees only own profile');
reset role;
select t.login('00000000-0000-0000-0000-00000000000b', 'aal2');
set role authenticated;
select t.ok(public.is_admin() and not public.is_owner(), 'Helper admin with 2FA code (aal2): is admin, not owner');
reset role;

-- ==================================================================
-- SETTINGS, AREAS and LINKS (Settings page, sign-up areas, Files & links)
-- ==================================================================
reset role;
select t.logout();
update public.profiles set status = 'inactive' where email = 'inactive@test.local';
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000c3', 'pending2@test.local', '{"full_name":"Still Pending"}');
insert into public.links (title, url, audience, published) values
 ('TEST logsheet', 'https://docs.google.com/spreadsheets/d/abc/edit', 'volunteers', true),
 ('TEST hidden',   'https://drive.google.com/drive/folders/x',        'volunteers', false),
 ('TEST admin',    'https://docs.google.com/spreadsheets/d/adm/edit', 'admins',     true);
select t.ok((select count(*) from public.settings) = 1, 'Settings: exactly one row');
select t.fails($$insert into public.settings (id) values (2)$$, 'Settings: a second row is refused');
select t.ok((select count(*) from public.areas where state = 'Sabah') = 30, 'Areas: Sabah starts with its 30 districts');
select t.fails($$insert into public.areas (state, name) values ('Sabah', 'kota kinabalu')$$, 'Areas: the same name twice in one state is refused');
select t.fails($$insert into public.areas (state, name) values ('Atlantis', 'X')$$, 'Areas: unknown state refused');
select t.fails($$insert into public.links (title, url) values ('X', 'http://example.org')$$, 'Links: http:// refused');
select t.fails($$insert into public.links (title, url) values ('X', 'javascript:alert(1)')$$, 'Links: javascript: refused');
select t.fails($$insert into public.links (title, url) values ('X', 'https://exa mple.org')$$, 'Links: a space in the link refused');
select t.fails($$insert into public.links (title, url, color) values ('X', 'https://example.org', 'red')$$, 'Links: unknown colour refused');
select t.fails($$update public.profiles set state = 'Atlantis' where email = 'v1@test.local'$$, 'Profiles: unknown state refused');

set role anon;
select t.ok((select signups_open from public.settings), 'anon: reads the public settings (footer contact, sign-ups open)');
select t.ok((select ask_start_date from public.settings), 'anon: reads whether the "Join us" form asks when they started');
select t.fails($$update public.settings set ask_start_date = false$$, 'anon: cannot switch off the start-date question');
select t.ok((select why_show and why_title is null from public.settings), 'anon: reads the front page "Why join us" settings');
select t.fails($$update public.settings set why_title = 'Hacked'$$, 'anon: cannot change the front page words');
select t.fails($$update public.settings set why_show = false$$, 'anon: cannot hide "Why join us"');
select t.ok((select count(*) from public.areas) >= 30, 'anon: reads the area lists (sign-up form)');
select t.fails('select * from public.links', 'anon: cannot read links');
select t.fails('select * from public.setting_changes', 'anon: cannot read who changed settings');
select t.fails($$update public.settings set signups_open = false$$, 'anon: cannot change settings');
select t.fails($$insert into public.areas (state, name) values ('Sabah', 'Test town')$$, 'anon: cannot add areas');
select t.fails($$select public.admin_rename_area(1, 'X')$$, 'anon: cannot rename areas');
reset role;

select t.login('00000000-0000-0000-0000-000000000001');
set role authenticated;
select t.ok((select count(*) from public.links where title like 'TEST %') = 1
            and (select min(title) from public.links where title like 'TEST %') = 'TEST logsheet',
            'V1: sees only shown links for volunteers (not hidden ones, not admin-only ones)');
select t.ok((select count(*) from public.setting_changes) = 0, 'V1: cannot read who changed settings');
select t.fails($$insert into public.links (title, url) values ('X', 'https://example.org')$$, 'V1: cannot add links');
select t.fails($$insert into public.areas (state, name) values ('Sabah', 'Test town')$$, 'V1: cannot add areas');
select t.fails($$select public.admin_rename_area((select min(id) from public.areas), 'X')$$, 'V1: cannot rename areas');
do $$ begin
  update public.settings set allow_on_break = true, signups_open = false, contact_email = 'evil@example.org',
                             ask_start_date = false, why_show = false, why_title = 'Hacked', why_1_text = 'Visit evil.example';
  update public.links set url = 'https://evil.example' where title like 'TEST %';
  delete from public.links where title like 'TEST %';
  delete from public.areas where state = 'Sabah';
end $$;
reset role;
select t.ok((select not allow_on_break and signups_open and contact_email = '' and ask_start_date from public.settings),
            'V1: cannot change settings');
select t.ok((select why_show and why_title is null and why_1_text is null from public.settings),
            'V1: cannot change or hide the front page words');
select t.ok((select count(*) from public.links where title like 'TEST %') = 3
            and not exists (select 1 from public.links where url like '%evil%'), 'V1: cannot change or delete links');
select t.ok((select count(*) from public.areas where state = 'Sabah') = 30, 'V1: cannot remove areas');
select t.ok(not exists (select 1 from public.setting_changes), 'V1: cannot put their name on the "Last changed by" log');

-- The Settings switches let people on a break / inactive use the website.
select t.login('00000000-0000-0000-0000-000000000005');   -- on a break
set role authenticated;
select t.ok(not public.is_active() and (select count(*) from public.links) = 0, 'On break, switch off: no access, no links');
reset role;
select t.logout();
update public.settings set allow_on_break = true;
select t.login('00000000-0000-0000-0000-000000000005');
set role authenticated;
select t.ok(public.is_active() and not public.is_admin(), 'On break, switch on: may use the website, still not admin');
select t.ok((select count(*) from public.lessons where title like 'TEST %') = 1
            and (select count(*) from public.links where title like 'TEST %') = 1, 'On break, switch on: sees lessons and links');
select t.ok((select status from public.profiles) = 'on_break', 'On break, switch on: keeps the "On break" status');
reset role;
select t.login('00000000-0000-0000-0000-000000000004');   -- inactive
set role authenticated;
select t.ok(not public.is_active(), 'Inactive: still shut out while only the on-break switch is on');
reset role;
select t.logout();
update public.settings set allow_inactive = true;
select t.login('00000000-0000-0000-0000-000000000004');
set role authenticated;
select t.ok(public.is_active() and (select count(*) from public.lessons where title like 'TEST %') = 1,
            'Inactive, switch on: may use the website');
reset role;
select t.login('00000000-0000-0000-0000-0000000000c3');   -- pending
set role authenticated;
select t.ok((select status from public.profiles) = 'pending' and not public.is_active()
            and (select count(*) from public.lessons) + (select count(*) from public.links) = 0,
            'Pending: never let in, even with both switches on');
reset role;
select t.logout();
update public.profiles set status = 'on_break' where email = 'helper@test.local';
select t.login('00000000-0000-0000-0000-00000000000b', 'aal2');
set role authenticated;
select t.ok(public.is_active() and not public.is_admin(), 'Admin on a break (switch on): volunteer pages only, no admin powers');
reset role;
select t.logout();
update public.profiles set status = 'active' where email = 'helper@test.local';
update public.settings set allow_on_break = false, allow_inactive = false;

-- Sign-ups closed: the database refuses new accounts (also ones made in the dashboard).
update public.settings set signups_open = false;
select t.fails($$insert into auth.users (id, email, raw_user_meta_data)
                 values ('00000000-0000-0000-0000-0000000000c1', 'closed@test.local', '{"full_name":"Late"}')$$,
               'Sign-ups closed: new accounts are refused');
update public.settings set signups_open = true;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000c1', 'open@test.local',
    '{"full_name":"On time","state":"Sabah","area":"Papar","role":"owner","status":"active"}'),
 ('00000000-0000-0000-0000-0000000000c2', 'nostate@test.local', '{"full_name":"No state","state":"Atlantis"}');
select t.ok((select state = 'Sabah' and area = 'Papar' and role = 'volunteer' and status = 'pending'
             from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'),
            'Sign-ups open: state and area saved; still a pending volunteer');
select t.ok((select state = '' from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'),
            'Sign-up with an unknown state: the state is left empty');

-- Admins
select t.login('00000000-0000-0000-0000-00000000000a', 'aal1');   -- owner, password only
set role authenticated;
do $$ begin update public.settings set signups_open = false; end $$;
reset role;
select t.ok((select signups_open from public.settings), 'Owner without the 2FA code (aal1): cannot change settings');

select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
update public.settings set contact_whatsapp = '60123456789', contact_email = 'help@test.local';
select t.ok((select contact_whatsapp = '60123456789' from public.settings), 'Owner: changes the "Need help?" contact');
select t.ok((select changed_by = '00000000-0000-0000-0000-00000000000a' from public.setting_changes where key = 'contact'),
            'Owner: the change is logged with who made it');
update public.settings set ask_start_date = false;
select t.ok((select not ask_start_date from public.settings)
            and (select changed_by = '00000000-0000-0000-0000-00000000000a' from public.setting_changes where key = 'start_date'),
            'Owner: switches off the start-date question; the change is logged');
reset role;
select t.login('00000000-0000-0000-0000-00000000000b', 'aal2');   -- helper admin
set role authenticated;
update public.settings set ask_start_date = true;
select t.ok((select ask_start_date from public.settings)
            and (select changed_by = '00000000-0000-0000-0000-00000000000b' from public.setting_changes where key = 'start_date'),
            'Helper admin: switches the start-date question back on; the change is logged');
update public.settings set why_title = 'Help your town', why_1_icon = 'heart', why_2_title = '', why_2_text = '';
select t.ok((select why_title = 'Help your town' and why_1_icon = 'heart' and why_2_title = '' from public.settings)
            and (select changed_by = '00000000-0000-0000-0000-00000000000b' from public.setting_changes where key = 'why_words'),
            'Helper admin: changes the front page words (and hides item 2); the change is logged');
update public.settings set why_show = false;
select t.ok((select not why_show from public.settings)
            and (select changed_by = '00000000-0000-0000-0000-00000000000b' from public.setting_changes where key = 'why_show'),
            'Helper admin: hides "Why join us"; the change is logged');
select t.fails($$update public.settings set why_title = ''$$, 'Helper admin: the heading cannot be empty');
select t.fails($$update public.settings set why_title = '   '$$, 'Helper admin: the heading cannot be only spaces');
select t.fails($$update public.settings set why_title = repeat('x', 61)$$, 'Helper admin: heading longer than 60 letters refused');
select t.fails($$update public.settings set why_label = repeat('x', 41)$$, 'Helper admin: small label longer than 40 letters refused');
select t.fails($$update public.settings set why_intro = repeat('x', 201)$$, 'Helper admin: short text longer than 200 letters refused');
select t.fails($$update public.settings set why_3_title = repeat('x', 41)$$, 'Helper admin: item title longer than 40 letters refused');
select t.fails($$update public.settings set why_3_text = repeat('x', 161)$$, 'Helper admin: item text longer than 160 letters refused');
select t.fails($$update public.settings set why_2_icon = 'skull'$$, 'Helper admin: only the offered icons are allowed');
select t.fails($$update public.settings set why_1_icon = ''$$, 'Helper admin: an empty icon name is refused');
reset role;
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
update public.settings set why_show = true, why_title = null, why_1_icon = null, why_2_title = null, why_2_text = null;
select t.ok((select why_show and why_title is null and why_1_icon is null and why_2_title is null from public.settings)
            and (select changed_by = '00000000-0000-0000-0000-00000000000a' from public.setting_changes where key = 'why_words'),
            'Owner: puts back the original words and shows "Why join us" again; the change is logged');
reset role;
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select t.fails($$update public.settings set contact_whatsapp = '+60 12-345'$$, 'Owner: WhatsApp number must be digits only');
select t.fails($$update public.settings set contact_email = 'not an email'$$, 'Owner: email is checked');
select t.fails($$update public.settings set areas_seeded = false$$, 'Owner: cannot change the internal areas_seeded flag');
insert into public.areas (state, name) values ('Sarawak', 'Kuching');
select t.ok((select count(*) from public.areas where state = 'Sarawak') = 1, 'Owner: adds an area');
select t.ok((select changed_by = '00000000-0000-0000-0000-00000000000a' from public.setting_changes where key = 'areas'),
            'Owner: area changes are logged');
insert into public.links (title, url, audience, published) values ('TEST new', 'https://forms.gle/abc', 'admins', true);
select t.ok((select count(*) from public.links where title like 'TEST %') = 4, 'Owner: sees every link (hidden and admin-only too)');
reset role;
select t.logout();
update public.profiles set state = 'Sabah', area = 'Papar' where email = 'v1@test.local';
select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');
set role authenticated;
select t.fails($$select public.admin_rename_area((select id from public.areas where state = 'Sabah' and name = 'Papar'), 'tuaran')$$,
               'Owner: cannot rename an area to a name already in the list');
select t.ok(public.admin_rename_area((select id from public.areas where state = 'Sabah' and name = 'Papar'), 'Papar Town') = 2,
            'Owner: renames an area; the 2 people who chose it move with it');
reset role;
select t.ok((select area from public.profiles where email = 'v1@test.local') = 'Papar Town', 'Rename: the volunteer''s area changed too');

select t.login('00000000-0000-0000-0000-00000000000b', 'aal2');
set role authenticated;
select t.ok((select count(*) from public.setting_changes) >= 2, 'Helper admin: reads who changed settings');
update public.settings set allow_on_break = true;
select t.ok((select allow_on_break from public.settings), 'Helper admin: can change settings');
update public.settings set allow_on_break = false;
delete from public.links where title = 'TEST new';
select t.ok(not exists (select 1 from public.links where title = 'TEST new'), 'Helper admin: deletes a link');
reset role;

-- ------------------------------------------------------------------
-- Links for both volunteers and admins; pinned announcements (3 at most)
-- ------------------------------------------------------------------
select t.logout();
insert into public.links (title, url, audience, published) values
 ('TEST both', 'https://docs.google.com/spreadsheets/d/both/edit', 'both', true);
select t.fails($$insert into public.links (title, url, audience) values ('X', 'https://example.org', 'everyone')$$,
               'Links: unknown audience refused');
insert into public.announcements (title, body, published) values
 ('TEST pin 1', 'a', true), ('TEST pin 2', 'b', true), ('TEST pin 3', 'c', true),
 ('TEST pin 4', 'd', true), ('TEST pin draft', 'e', false);

select t.login('00000000-0000-0000-0000-000000000001');   -- V1, active volunteer
set role authenticated;
select t.ok((select count(*) from public.links where title like 'TEST %') = 2
            and exists (select 1 from public.links where title = 'TEST both'),
            'V1: sees the links for both volunteers and admins');
select t.ok(not exists (select 1 from public.links where audience = 'admins'), 'V1: still no links that are only for admins');
do $$ begin
  update public.announcements set pinned = true where title like 'TEST pin%';
end $$;
select t.fails($$insert into public.announcements (title, body, pinned) values ('TEST mine', 'x', true)$$,
               'V1: cannot post a pinned announcement');
reset role;
select t.ok(not exists (select 1 from public.announcements where pinned), 'V1: cannot pin announcements');

select t.login('00000000-0000-0000-0000-00000000000a', 'aal1');   -- owner, password only
set role authenticated;
do $$ begin
  update public.announcements set pinned = true where title = 'TEST pin 1';
end $$;
reset role;
select t.ok(not exists (select 1 from public.announcements where pinned), 'Owner without the 2FA code (aal1): cannot pin');

select t.login('00000000-0000-0000-0000-00000000000a', 'aal2');   -- owner with the code
set role authenticated;
select t.ok((select count(*) from public.links where title = 'TEST both') = 1, 'Owner: sees the links for both');
update public.announcements set pinned = true where title in ('TEST pin 1', 'TEST pin 2', 'TEST pin 3');
select t.ok((select count(*) from public.announcements where pinned) = 3, 'Owner: pins 3 announcements');
select t.ok(not exists (select 1 from public.announcements where pinned and pinned_at is null),
            'Pins: the server records when each was pinned');
select t.fails($$update public.announcements set pinned = true where title = 'TEST pin 4'$$, 'Pins: a 4th pin is refused');
select t.fails($$insert into public.announcements (title, body, pinned) values ('TEST pin 5', 'x', true)$$,
               'Pins: a new pinned announcement is refused while 3 are pinned');
update public.announcements set pinned_at = '2000-01-01' where title = 'TEST pin 2';
update public.announcements set title = 'TEST pin 2 (edited)' where title = 'TEST pin 2';
select t.ok((select pinned and pinned_at > '2001-01-01' from public.announcements where title = 'TEST pin 2 (edited)'),
            'Pins: editing keeps the pin; the pin time cannot be changed by hand');
update public.announcements set pinned = false where title = 'TEST pin 1';
select t.ok((select not pinned and pinned_at is null from public.announcements where title = 'TEST pin 1'), 'Owner: unpins one');
update public.announcements set pinned = true where title = 'TEST pin 4';
select t.ok((select pinned from public.announcements where title = 'TEST pin 4'), 'Owner: can pin another after unpinning one');
update public.announcements set published = false where title = 'TEST pin 3';
select t.ok((select not pinned and pinned_at is null from public.announcements where title = 'TEST pin 3'),
            'Pins: hiding an announcement (draft) unpins it');
update public.announcements set pinned = true where title = 'TEST pin draft';
select t.ok((select not pinned from public.announcements where title = 'TEST pin draft'), 'Pins: a draft cannot be pinned');
reset role;

select t.login('00000000-0000-0000-0000-00000000000b', 'aal2');   -- helper admin (set up an app earlier, so uses the code)
set role authenticated;
update public.announcements set pinned = false where title = 'TEST pin 4';
update public.announcements set pinned = true where title = 'TEST pin 1';
select t.ok((select count(*) from public.announcements where pinned) = 2
            and (select pinned from public.announcements where title = 'TEST pin 1'), 'Helper admin: pins and unpins');
reset role;

select t.login('00000000-0000-0000-0000-000000000001');   -- V1 again
set role authenticated;
select t.ok((select count(*) from public.announcements where pinned) = 2
            and not exists (select 1 from public.announcements where title = 'TEST pin 3'),
            'V1: sees which announcements are pinned (and no drafts)');
do $$ begin
  update public.announcements set pinned = false where pinned;
end $$;
reset role;
select t.ok((select count(*) from public.announcements where pinned) = 2, 'V1: cannot unpin announcements');
select t.logout();

-- ------------------------------------------------------------------
-- Every public table has RLS on
-- ------------------------------------------------------------------
select t.ok(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
            'All public tables have RLS enabled');
select t.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(p.proconfig) c where c = 'search_path=""')),
  'All security definer functions pin search_path to empty');

-- clean up
select t.logout();
delete from auth.users where email like '%@test.local';
delete from public.quizzes where title like 'TEST %';
delete from public.lessons where title like 'TEST %';
delete from public.announcements where title like 'TEST %';
delete from public.links where title like 'TEST %';
delete from public.areas where state = 'Sarawak';
update public.areas set name = 'Papar' where state = 'Sabah' and name = 'Papar Town';
update public.settings set contact_whatsapp = '', contact_email = '', allow_on_break = false, allow_inactive = false,
                           signups_open = true, ask_start_date = true, why_show = true,
                           why_label = null, why_title = null, why_intro = null,
                           why_1_icon = null, why_1_title = null, why_1_text = null,
                           why_2_icon = null, why_2_title = null, why_2_text = null,
                           why_3_icon = null, why_3_title = null, why_3_text = null;
delete from public.setting_changes;
drop schema t cascade;
\echo ALL SECURITY TESTS PASSED
