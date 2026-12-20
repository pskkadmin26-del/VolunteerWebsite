-- =====================================================================
--  VOLUNTEER PORTAL: database schema for Supabase (PostgreSQL)
-- ---------------------------------------------------------------------
--  Paste this whole file into Supabase > SQL Editor > New query > Run.
--  It is safe to run again: tables use IF NOT EXISTS, functions use
--  CREATE OR REPLACE, policies and triggers are dropped and re-created,
--  and the ready-made badges are inserted only if they are missing.
--
--  SECURITY MODEL (read this first)
--  * The website's code is public, so the DATABASE does all the protecting.
--  * Every table has Row Level Security (RLS) turned on. With RLS on and no
--    policy, nobody can read or write anything (deny-all). Each policy
--    below opens exactly one small door for one role.
--  * Table privileges are also granted explicitly (and only the columns
--    that are needed), so even a missing policy cannot open a door.
--  * Roles live in public.profiles:
--      owner     = the one super admin (you). Made ONLY in the SQL Editor.
--      admin     = helper admins. Made / removed by the owner on the website.
--      volunteer = everyone else.
--    Status is "pending" / "active" / "on_break" / "inactive" ("on_break" =
--    temporarily not active). Only "active" people can use the portal,
--    unless the admin's Settings page also lets people "on a break" or
--    "inactive" in (they keep their status). "Pending" people never get in.
--    The browser can never set
--    role or status at sign-up (a trigger does), nobody may update the
--    "role" column directly, and only the owner can promote / demote admins
--    (through owner_set_admin(), which can never create an owner).
--  * Quiz answer keys live in their own table that only the admin can read.
--    Quizzes are marked by the submit_quiz() function on the server.
--  * The OWNER always needs two-factor login (aal2) to use admin powers.
--    Helper admins do not need it (unless they already have a verified
--    authenticator app on their account: then they must use it too).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- The 13 states and 3 Federal Territories of Malaysia, used to check the
-- "state" column of profiles and areas. (The website has the same list in
-- js/areas.js: change both together.)
create or replace function public.malaysia_states()
returns text[]
language sql immutable set search_path = ''
as $$
  select array['Johor','Kedah','Kelantan','Melaka','Negeri Sembilan','Pahang','Penang','Perak',
               'Perlis','Sabah','Sarawak','Selangor','Terengganu',
               'Kuala Lumpur','Labuan','Putrajaya']::text[];
$$;

-- One row per person who signed up. Created by the on_auth_user_created
-- trigger (section 3), never by the browser.
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null default '',
  full_name      text not null default ''  check (char_length(full_name) <= 120),
  phone          text not null default ''  check (char_length(phone) <= 30),
  area           text not null default ''  check (char_length(area) <= 120),
  skills         text not null default ''  check (char_length(skills) <= 1000),
  consent_at     timestamptz,                       -- when they ticked the privacy box
  role           text not null default 'volunteer' check (role in ('volunteer','admin','owner')),
  title          text not null default '' check (char_length(title) <= 40),   -- e.g. "Coordinator" (admins only)
  status         text not null default 'pending'   check (status in ('pending','active','on_break','inactive')),
  active_since   timestamptz,                       -- set automatically the FIRST time status becomes active
  -- the day they started volunteering, shown as "Volunteer since" (see 3a and 3c)
  started_on     date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date)
                 check (started_on >= date '1950-01-01'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Upgrades for databases created by an earlier version of this script.
alter table public.profiles add column if not exists title text not null default '' check (char_length(title) <= 40);
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('volunteer','admin','owner'));
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check (status in ('pending','active','on_break','inactive'));
-- The sign-up form no longer asks which days people are free, so the old
-- column (and any answers in it) is removed.
alter table public.profiles drop column if exists available_days;
-- State (from the list above, or '' when not given). "area" holds the
-- district or town inside that state.
alter table public.profiles add column if not exists state text not null default '';
alter table public.profiles drop constraint if exists profiles_state_check;
alter table public.profiles add constraint profiles_state_check
  check (state = '' or state = any (public.malaysia_states()));
-- The day they started volunteering ("Volunteer since"). Set at sign-up:
-- the day they give on the form (only while the Settings page asks for it),
-- otherwise the day they sign up. Only an admin can change it later.
alter table public.profiles add column if not exists started_on date;
-- People who signed up before this column existed: the day they were
-- approved (or signed up), in Malaysian time. An admin can change it.
update public.profiles
   set started_on = (coalesce(active_since, created_at) at time zone 'Asia/Kuala_Lumpur')::date
 where started_on is null;
alter table public.profiles alter column started_on set default ((now() at time zone 'Asia/Kuala_Lumpur')::date);
alter table public.profiles alter column started_on set not null;
alter table public.profiles drop constraint if exists profiles_started_on_check;
alter table public.profiles add constraint profiles_started_on_check check (started_on >= date '1950-01-01');
-- There can only ever be ONE owner.
create unique index if not exists profiles_one_owner on public.profiles ((true)) where role = 'owner';

create table if not exists public.lessons (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 200),
  body        text not null default '' check (char_length(body) <= 20000),
  video_url   text check (video_url is null or (video_url ~ '^https://' and char_length(video_url) <= 500)),
  position    integer not null default 0,
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.lesson_progress (
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  lesson_id  bigint not null references public.lessons (id)  on delete cascade,
  done_at    timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.announcements (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 200),
  body        text not null default '' check (char_length(body) <= 10000),
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Pinned announcements stay at the top (3 at most; see the trigger in 3d).
-- pinned_at is set by the server when an announcement is pinned.
alter table public.announcements add column if not exists pinned boolean not null default false;
alter table public.announcements add column if not exists pinned_at timestamptz;

-- The 12 badge designs are drawn by the website (inline SVG). The database
-- only stores which design a badge uses.
create table if not exists public.badges (
  id           bigint generated always as identity primary key,
  name         text not null check (char_length(name) between 1 and 60),
  description  text not null default '' check (char_length(description) <= 200),
  design       text not null check (design in ('star','thumbs_up','heart','trophy','rocket','bolt',
                                               'crown','rosette','bulb','book','target','shield')),
  enabled      boolean not null default true,
  builtin_key  text unique,                         -- set only on the 3 ready-made badges
  created_at   timestamptz not null default now()
);

create table if not exists public.quizzes (
  id                  bigint generated always as identity primary key,
  title               text not null check (char_length(title) between 1 and 200),
  description         text not null default '' check (char_length(description) <= 2000),
  opens_at            timestamptz not null default now(),
  closes_at           timestamptz not null default (now() + interval '7 days'),
  time_limit_minutes  integer check (time_limit_minutes is null or time_limit_minutes between 1 and 600),
  published           boolean not null default false,
  marks_mode          text not null default 'immediate' check (marks_mode in ('immediate','on_release')),
  marks_released      boolean not null default false,
  badges_enabled      boolean not null default true,
  created_at          timestamptz not null default now(),
  check (closes_at > opens_at)
);

-- Questions WITHOUT the answers. For True/False questions option_a = 'True',
-- option_b = 'False' and option_c / option_d are null.
create table if not exists public.quiz_questions (
  id             bigint generated always as identity primary key,
  quiz_id        bigint not null references public.quizzes (id) on delete cascade,
  position       integer not null default 0,
  question_type  text not null check (question_type in ('mcq','truefalse')),
  question       text not null check (char_length(question) between 1 and 1000),
  option_a       text not null check (char_length(option_a) <= 300),
  option_b       text not null check (char_length(option_b) <= 300),
  option_c       text check (char_length(option_c) <= 300),
  option_d       text check (char_length(option_d) <= 300),
  marks          integer not null default 1 check (marks between 0 and 100)
);
create index if not exists quiz_questions_quiz_idx on public.quiz_questions (quiz_id);

-- ADMIN ONLY. Volunteers have no privilege on this table at all.
create table if not exists public.quiz_answer_keys (
  question_id  bigint primary key references public.quiz_questions (id) on delete cascade,
  correct      text not null check (correct in ('A','B','C','D'))
);

-- ADMIN ONLY to read. Volunteers get their own results via get_my_quizzes().
create table if not exists public.quiz_attempts (
  id            bigint generated always as identity primary key,
  quiz_id       bigint not null references public.quizzes (id) on delete cascade,
  user_id       uuid   not null references public.profiles (id) on delete cascade,
  started_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  score         integer,
  max_score     integer,
  answers       jsonb,
  unique (quiz_id, user_id)                          -- one attempt each
);

-- Which badge a quiz gives at which score. min_percent 0 = "completed".
create table if not exists public.quiz_badge_levels (
  id           bigint generated always as identity primary key,
  quiz_id      bigint not null references public.quizzes (id) on delete cascade,
  min_percent  integer not null check (min_percent between 0 and 100),
  badge_id     bigint not null references public.badges (id) on delete cascade,
  unique (quiz_id, min_percent)
);

-- Badges held by volunteers. quiz_id/attempt_id are set when a quiz awarded
-- it; both are null for badges the admin gave by hand. Deleting the attempt
-- (admin "reset attempt") deletes the badge too.
create table if not exists public.volunteer_badges (
  id          bigint generated always as identity primary key,
  user_id     uuid   not null references public.profiles (id) on delete cascade,
  badge_id    bigint not null references public.badges (id)   on delete cascade,
  quiz_id     bigint references public.quizzes (id) on delete cascade,
  attempt_id  bigint references public.quiz_attempts (id) on delete cascade,
  awarded_at  timestamptz not null default now(),
  unique (user_id, quiz_id)                         -- one badge per quiz (nulls = hand-given, not limited)
);
create index if not exists volunteer_badges_user_idx on public.volunteer_badges (user_id);

-- Website settings (ONE row, id = 1), changed on the admin's Settings page.
-- Everyone may read them (the footer shows the contact details); only an
-- admin may change them.
create table if not exists public.settings (
  id                      integer primary key default 1 check (id = 1),
  -- "Need help?" contact. WhatsApp: digits only with the country code.
  contact_whatsapp        text not null default '' check (contact_whatsapp ~ '^([0-9]{9,15})?$'),
  contact_email           text not null default '' check (contact_email = '' or (
                            char_length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  -- Let people "on a break" / "inactive" use the website (they keep their status).
  allow_on_break          boolean not null default false,
  allow_inactive          boolean not null default false,
  -- Sign-ups: when closed, the database refuses new accounts.
  signups_open            boolean not null default true,
  signups_closed_message  text not null default '' check (char_length(signups_closed_message) <= 300),
  -- The sign-up form asks people already volunteering when they started.
  -- Off: their start date is the day they sign up.
  ask_start_date          boolean not null default true,
  -- (The words of "Why join us" on the front page are added just below.)
  areas_seeded            boolean not null default false,   -- the Sabah list was added once
  updated_at              timestamptz not null default now()
);
alter table public.settings add column if not exists ask_start_date boolean not null default true;
-- "Why join us" on the front page (Settings -> Front page). A word that is
-- empty (null) shows the original words, which are in js/why-join.js; ''
-- hides that line or item. why_show: Off hides the whole part.
alter table public.settings
  add column if not exists why_show    boolean not null default true,
  add column if not exists why_label   text,
  add column if not exists why_title   text,
  add column if not exists why_intro   text,
  add column if not exists why_1_icon  text,
  add column if not exists why_1_title text,
  add column if not exists why_1_text  text,
  add column if not exists why_2_icon  text,
  add column if not exists why_2_title text,
  add column if not exists why_2_text  text,
  add column if not exists why_3_icon  text,
  add column if not exists why_3_title text,
  add column if not exists why_3_text  text;
alter table public.settings drop constraint if exists settings_why_check;
alter table public.settings add constraint settings_why_check check (
      (why_label is null or char_length(why_label) <= 40)
  and (why_title is null or (char_length(why_title) <= 60 and btrim(why_title) <> ''))   -- a heading is needed
  and (why_intro is null or char_length(why_intro) <= 200)
  and coalesce(char_length(why_1_title), 0) <= 40 and coalesce(char_length(why_1_text), 0) <= 160
  and coalesce(char_length(why_2_title), 0) <= 40 and coalesce(char_length(why_2_text), 0) <= 160
  and coalesce(char_length(why_3_title), 0) <= 40 and coalesce(char_length(why_3_text), 0) <= 160
  -- only the icons the Settings page offers (names from js/icons.js)
  and array_remove(array[why_1_icon, why_2_icon, why_3_icon], null)
      <@ array['clock','book','award','heart','users','sparkles','mapPin','calendar','chat','shield']
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- When each setting was last changed on the website, and by whom.
-- ADMIN ONLY to read; written only by triggers (section 3).
create table if not exists public.setting_changes (
  key         text primary key check (key in ('access_on_break','access_inactive','signups','contact','areas','start_date','why_show','why_words')),
  changed_by  uuid references public.profiles (id) on delete set null,
  changed_at  timestamptz not null default now()
);
alter table public.setting_changes drop constraint if exists setting_changes_key_check;
alter table public.setting_changes add constraint setting_changes_key_check
  check (key in ('access_on_break','access_inactive','signups','contact','areas','start_date','why_show','why_words'));

-- Ready-made lists of areas (districts / towns) per state for the sign-up
-- form. A state with no list here gets a box to type the town instead.
create table if not exists public.areas (
  id          bigint generated always as identity primary key,
  state       text not null check (state = any (public.malaysia_states())),
  name        text not null check (char_length(btrim(name)) between 1 and 80 and char_length(name) <= 80),
  created_at  timestamptz not null default now()
);
create unique index if not exists areas_state_name_key on public.areas (state, lower(name));

-- "Files & links": buttons that open a Google Sheet, Excel file, Drive
-- folder, form... (https:// only). audience 'volunteers' = shown to active
-- volunteers on their Home page; 'admins' = shown only on the admin
-- dashboard; 'both' = shown in both places.
create table if not exists public.links (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(btrim(title)) between 1 and 80 and char_length(title) <= 80),
  url         text not null check (char_length(url) <= 1000 and url ~ '^https://[^[:space:]]+$'),
  note        text not null default '' check (char_length(note) <= 200),
  color       text not null default 'teal' check (color in ('teal','sky','pink','yellow','lime')),
  audience    text not null default 'volunteers' check (audience in ('volunteers','admins','both')),
  published   boolean not null default true,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.links drop constraint if exists links_audience_check;
alter table public.links add constraint links_audience_check check (audience in ('volunteers','admins','both'));


-- ---------------------------------------------------------------------
-- 2. HELPER FUNCTIONS used inside policies
--    SECURITY DEFINER = runs with the owner's rights so it can look at
--    profiles without hitting the profiles policies (no recursion).
--    search_path = '' stops anyone hijacking names, so every name is
--    written in full (public.profiles, auth.uid(), ...).
-- ---------------------------------------------------------------------

-- True when the logged-in user may use the website (lessons, quizzes,
-- announcements, links): their status is "active", or the Settings page
-- also lets people "on a break" or "inactive" in. "Pending" never passes.
-- (Admin powers need status "active" itself: see is_admin().)
create or replace function public.is_active()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    left join public.settings s on s.id = 1
    where p.id = (select auth.uid())
      and (p.status = 'active'
           or (p.status = 'on_break' and coalesce(s.allow_on_break, false))
           or (p.status = 'inactive' and coalesce(s.allow_inactive, false)))
  );
$$;

-- True when this login may use admin powers as far as two-factor login is
-- concerned:
--   * the OWNER must ALWAYS have passed two-factor login (aal2) in this
--     session; without an authenticator app the owner has no admin powers,
--     so the website sends them to set one up first;
--   * a helper admin is fine without it, unless they have a verified
--     authenticator app on their account (then this session must be aal2).
create or replace function public.mfa_ok()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or (
      not exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'owner'
      )
      and not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      )
    );
$$;

-- True for an ACTIVE admin OR owner (the owner only with 2FA). Used for the
-- admin interface: approvals, content, quizzes, badges, CSV export.
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','owner') and p.status = 'active'
  ) and public.mfa_ok();
$$;

-- True only for the ACTIVE owner, logged in with 2FA (aal2). Used for the
-- powers kept for one person: deleting people and making/removing admins.
create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'owner' and p.status = 'active'
  ) and public.mfa_ok();
$$;

-- True when quiz questions may be shown to the current user.
create or replace function public.can_view_quiz_questions(p_quiz_id bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or (
    public.is_active() and exists (
      select 1 from public.quizzes q
      where q.id = p_quiz_id
        and q.published
        and now() between q.opens_at and q.closes_at
        and (
          q.time_limit_minutes is null
          -- timed quiz: only after "Start" created an unfinished attempt
          or exists (select 1 from public.quiz_attempts a
                     where a.quiz_id = q.id and a.user_id = (select auth.uid())
                       and a.submitted_at is null)
        )
    )
  );
$$;

-- True when marks (and therefore badges) for a quiz may be shown to volunteers.
create or replace function public.quiz_marks_visible(p_quiz_id bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_quiz_id is null or exists (
    select 1 from public.quizzes q
    where q.id = p_quiz_id and (q.marks_mode = 'immediate' or q.marks_released)
  );
$$;


-- ---------------------------------------------------------------------
-- 3. TRIGGERS
-- ---------------------------------------------------------------------

-- 3a. Create a profile when someone signs up. Data comes from the sign-up
--     form (user metadata) but role and status are ALWAYS fixed here, so
--     the browser cannot choose them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_state text := btrim(coalesce(meta ->> 'state', ''));
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_started date;
begin
  -- The Settings page can close sign-ups: then no new account is made.
  if not coalesce((select s.signups_open from public.settings s where s.id = 1), true) then
    raise exception 'Sign-ups are closed right now.' using errcode = '42501';
  end if;
  if not (v_state = any (public.malaysia_states())) then
    v_state := '';   -- not one of the states: leave it empty
  end if;
  -- When they started volunteering: the day from the form is used only while
  -- the Settings page asks for it, and only if it is a real day from 1950 to
  -- today. Otherwise (and for people who are new) it is the day they sign up.
  if coalesce((select s.ask_start_date from public.settings s where s.id = 1), true)
     and coalesce(meta ->> 'started_on', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    begin
      v_started := (meta ->> 'started_on')::date;
    exception when others then
      v_started := null;   -- not a real day, e.g. 2023-02-30
    end;
    if v_started < date '1950-01-01' or v_started > v_today then
      v_started := null;
    end if;
  end if;
  insert into public.profiles
    (id, email, full_name, phone, area, state, skills, consent_at, started_on, role, status)
  values (
    new.id,
    coalesce(new.email, ''),
    left(btrim(coalesce(meta ->> 'full_name', '')), 120),
    left(btrim(coalesce(meta ->> 'phone', '')), 30),
    left(btrim(coalesce(meta ->> 'area', '')), 120),
    v_state,
    left(btrim(coalesce(meta ->> 'skills', '')), 1000),
    case when meta ->> 'consent' = 'true' then now() end,
    coalesce(v_started, v_today),
    'volunteer',   -- always
    'pending'      -- always
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3b. Keep the copy of the email in profiles in step with auth.users.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- 3c. Profile bookkeeping: set active_since the FIRST time a volunteer is
--     approved (it never moves after that), keep the start date out of the
--     future, and stamp updated_at.
create or replace function public.profiles_before_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- an admin cannot change their own status (and so lock themselves out)
  if new.id = (select auth.uid()) and new.status is distinct from old.status then
    raise exception 'You cannot change your own status.';
  end if;
  if new.status = 'active' and old.active_since is null then
    new.active_since := now();
  elsif old.active_since is not null then
    new.active_since := old.active_since;   -- cannot be changed once set
  end if;
  if new.started_on is distinct from old.started_on
     and new.started_on > (now() at time zone 'Asia/Kuala_Lumpur')::date then
    raise exception 'The start date cannot be in the future.' using errcode = '22008';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

-- 3d. updated_at on lessons and announcements.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists lessons_touch on public.lessons;
create trigger lessons_touch before update on public.lessons
  for each row execute function public.touch_updated_at();

drop trigger if exists announcements_touch on public.announcements;
create trigger announcements_touch before update on public.announcements
  for each row execute function public.touch_updated_at();

-- Pinned announcements: at most 3, and only shown ones. The server keeps
-- pinned_at (when it was pinned) so the newest pin comes first.
create or replace function public.announcements_pin_rules()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.published then
    new.pinned := false;               -- a hidden announcement cannot stay pinned
  end if;
  if new.pinned then
    if tg_op = 'INSERT' or not old.pinned then
      perform pg_advisory_xact_lock(hashtext('announcement pins'));   -- one pin at a time
      if (select count(*) from public.announcements a
          where a.pinned and a.id is distinct from new.id) >= 3 then
        raise exception 'Only 3 announcements can be pinned. Unpin one first.'
          using errcode = 'P0001';
      end if;
      new.pinned_at := now();
    else
      new.pinned_at := old.pinned_at;  -- stays as it was
    end if;
  else
    new.pinned_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists announcements_pin_rules on public.announcements;
create trigger announcements_pin_rules before insert or update on public.announcements
  for each row execute function public.announcements_pin_rules();

drop trigger if exists links_touch on public.links;
create trigger links_touch before update on public.links
  for each row execute function public.touch_updated_at();

drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- 3e. "Last changed by ... on ..." for the Settings page. Recorded here on
--     the server, so it cannot be faked. Changes made in the SQL Editor
--     (no logged-in user) are not recorded.
create or replace function public.note_setting_change(p_key text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only an admin's change is logged. (The areas trigger runs once per
  -- statement, even when the rules let a volunteer's statement change no
  -- rows at all; without this check that would log the volunteer's name.)
  if (select auth.uid()) is null or not public.is_admin() then return; end if;
  insert into public.setting_changes (key, changed_by, changed_at)
  values (p_key, (select auth.uid()), now())
  on conflict (key) do update set changed_by = excluded.changed_by, changed_at = excluded.changed_at;
end;
$$;

create or replace function public.settings_after_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.allow_on_break is distinct from old.allow_on_break then
    perform public.note_setting_change('access_on_break');
  end if;
  if new.allow_inactive is distinct from old.allow_inactive then
    perform public.note_setting_change('access_inactive');
  end if;
  if (new.signups_open, new.signups_closed_message) is distinct from (old.signups_open, old.signups_closed_message) then
    perform public.note_setting_change('signups');
  end if;
  if (new.contact_whatsapp, new.contact_email) is distinct from (old.contact_whatsapp, old.contact_email) then
    perform public.note_setting_change('contact');
  end if;
  if new.ask_start_date is distinct from old.ask_start_date then
    perform public.note_setting_change('start_date');
  end if;
  if new.why_show is distinct from old.why_show then
    perform public.note_setting_change('why_show');
  end if;
  if (new.why_label, new.why_title, new.why_intro,
      new.why_1_icon, new.why_1_title, new.why_1_text,
      new.why_2_icon, new.why_2_title, new.why_2_text,
      new.why_3_icon, new.why_3_title, new.why_3_text)
     is distinct from
     (old.why_label, old.why_title, old.why_intro,
      old.why_1_icon, old.why_1_title, old.why_1_text,
      old.why_2_icon, old.why_2_title, old.why_2_text,
      old.why_3_icon, old.why_3_title, old.why_3_text) then
    perform public.note_setting_change('why_words');
  end if;
  return null;
end;
$$;

drop trigger if exists settings_after_update on public.settings;
create trigger settings_after_update after update on public.settings
  for each row execute function public.settings_after_update();

create or replace function public.areas_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.note_setting_change('areas');
  return null;
end;
$$;

drop trigger if exists areas_after_change on public.areas;
create trigger areas_after_change after insert or update or delete on public.areas
  for each statement execute function public.areas_after_change();


-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY: on for every table, then one policy per door
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.lessons           enable row level security;
alter table public.lesson_progress   enable row level security;
alter table public.announcements     enable row level security;
alter table public.badges            enable row level security;
alter table public.quizzes           enable row level security;
alter table public.quiz_questions    enable row level security;
alter table public.quiz_answer_keys  enable row level security;
alter table public.quiz_attempts     enable row level security;
alter table public.quiz_badge_levels enable row level security;
alter table public.volunteer_badges  enable row level security;
alter table public.settings          enable row level security;
alter table public.setting_changes   enable row level security;
alter table public.areas             enable row level security;
alter table public.links             enable row level security;

-- Remove any old policies so re-running gives exactly this set.
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('profiles','lessons','lesson_progress','announcements','badges',
                               'quizzes','quiz_questions','quiz_answer_keys','quiz_attempts',
                               'quiz_badge_levels','volunteer_badges',
                               'settings','setting_changes','areas','links')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles: everyone sees only their own row (even when pending, on a
-- break or inactive, so they can see their status). The admin sees and edits everyone.
create policy "own profile: read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "admin: read profiles" on public.profiles
  for select to authenticated using ((select public.is_admin()));
-- Admins edit / approve / deactivate VOLUNTEERS only. The owner may also
-- edit and deactivate admins. (Nobody can change their own status: trigger.)
create policy "admin: update volunteers" on public.profiles
  for update to authenticated
  using (role = 'volunteer' and (select public.is_admin()))
  with check (role = 'volunteer' and (select public.is_admin()));
create policy "owner: update anyone" on public.profiles
  for update to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
create policy "owner: delete volunteers" on public.profiles
  for delete to authenticated using ((select public.is_owner()) and role = 'volunteer');
-- (no insert policy: profiles are made only by the sign-up trigger)

-- lessons: active volunteers read published lessons; admin does everything.
create policy "active: read published lessons" on public.lessons
  for select to authenticated using (published and (select public.is_active()));
create policy "admin: all lessons" on public.lessons
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- lesson_progress: active volunteers tick/untick their own published lessons.
create policy "active: read own progress" on public.lesson_progress
  for select to authenticated using (user_id = (select auth.uid()) and (select public.is_active()));
create policy "active: tick own lesson" on public.lesson_progress
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select public.is_active())
    and exists (select 1 from public.lessons l where l.id = lesson_id and l.published));
create policy "active: untick own lesson" on public.lesson_progress
  for delete to authenticated using (user_id = (select auth.uid()) and (select public.is_active()));
create policy "admin: read progress" on public.lesson_progress
  for select to authenticated using ((select public.is_admin()));

-- announcements
create policy "active: read published announcements" on public.announcements
  for select to authenticated using (published and (select public.is_active()));
create policy "admin: all announcements" on public.announcements
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- badges (names and designs are not secret, but only active users need them)
create policy "active: read badges" on public.badges
  for select to authenticated using ((select public.is_active()));
create policy "admin: all badges" on public.badges
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- quizzes: active volunteers see published quizzes (titles, dates, settings).
create policy "active: read published quizzes" on public.quizzes
  for select to authenticated using (published and (select public.is_active()));
create policy "admin: all quizzes" on public.quizzes
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- quiz_questions: only while the quiz is published and open (timed: after Start).
create policy "active: read open quiz questions" on public.quiz_questions
  for select to authenticated using ((select public.can_view_quiz_questions(quiz_id)));
create policy "admin: all questions" on public.quiz_questions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ADMIN-ONLY tables
create policy "admin: all answer keys" on public.quiz_answer_keys
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin: read attempts" on public.quiz_attempts
  for select to authenticated using ((select public.is_admin()));
create policy "admin: reset attempts" on public.quiz_attempts
  for delete to authenticated using ((select public.is_admin()));
create policy "admin: all badge levels" on public.quiz_badge_levels
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- volunteer_badges: own badges only, and quiz badges only once marks are visible.
create policy "active: read own visible badges" on public.volunteer_badges
  for select to authenticated using (
    user_id = (select auth.uid()) and (select public.is_active())
    and public.quiz_marks_visible(quiz_id));
create policy "admin: read badges held" on public.volunteer_badges
  for select to authenticated using ((select public.is_admin()));
create policy "admin: give badge" on public.volunteer_badges
  for insert to authenticated with check ((select public.is_admin()));
create policy "admin: remove badge" on public.volunteer_badges
  for delete to authenticated using ((select public.is_admin()));

-- settings: everyone reads the one row (footer contact, sign-ups open?);
-- only an admin changes it (and only some columns: section 6).
create policy "everyone: read settings" on public.settings
  for select to anon, authenticated using (true);
create policy "admin: change settings" on public.settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin: read setting changes" on public.setting_changes
  for select to authenticated using ((select public.is_admin()));

-- areas: everyone reads the lists (the sign-up form needs them); the admin
-- adds and removes (renames go through admin_rename_area()).
create policy "everyone: read areas" on public.areas
  for select to anon, authenticated using (true);
create policy "admin: all areas" on public.areas
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- links: active volunteers see the shown links meant for them ('volunteers'
-- or 'both'); the admin sees and edits all (including the admin-only ones).
create policy "active: read volunteer links" on public.links
  for select to authenticated using (published and audience in ('volunteers','both') and (select public.is_active()));
create policy "admin: all links" on public.links
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));


-- ---------------------------------------------------------------------
-- 5. FUNCTIONS the website calls (RPC)
-- ---------------------------------------------------------------------

-- 5a. PUBLIC: number of active volunteers (count only, no names).
create or replace function public.active_volunteer_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.profiles
  where status = 'active' and role = 'volunteer';
$$;

-- 5b. VOLUNTEER: list of published quizzes with MY state and MY mark
--     (mark is null until marks are visible for that quiz).
create or replace function public.get_my_quizzes()
returns table (
  quiz_id bigint, title text, description text, opens_at timestamptz, closes_at timestamptz,
  time_limit_minutes integer, is_open boolean, state text, started_at timestamptz,
  submitted_at timestamptz, marks_visible boolean, score integer, max_score integer
)
language sql stable security definer set search_path = ''
as $$
  select q.id, q.title, q.description, q.opens_at, q.closes_at, q.time_limit_minutes,
         now() between q.opens_at and q.closes_at,
         case when a.submitted_at is not null then 'submitted'
              when a.id is not null then 'started'
              else 'not_started' end,
         a.started_at, a.submitted_at,
         (q.marks_mode = 'immediate' or q.marks_released),
         case when a.submitted_at is not null and (q.marks_mode = 'immediate' or q.marks_released)
              then a.score end,
         case when a.submitted_at is not null and (q.marks_mode = 'immediate' or q.marks_released)
              then a.max_score end
  from public.quizzes q
  left join public.quiz_attempts a on a.quiz_id = q.id and a.user_id = (select auth.uid())
  where q.published and public.is_active()
  order by q.opens_at desc;
$$;

-- 5c. VOLUNTEER: start a quiz (needed for timed quizzes: begins the clock).
--     Returns the deadline the countdown should use.
create or replace function public.start_quiz(p_quiz_id bigint)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  q public.quizzes;
  a public.quiz_attempts;
  uid uuid := auth.uid();
begin
  if uid is null or not public.is_active() then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  select * into q from public.quizzes where id = p_quiz_id and published;
  if not found then raise exception 'Quiz not found.'; end if;

  select * into a from public.quiz_attempts where quiz_id = p_quiz_id and user_id = uid;
  if found then
    if a.submitted_at is not null then raise exception 'You have already taken this quiz.'; end if;
  else
    if now() not between q.opens_at and q.closes_at then raise exception 'This quiz is not open.'; end if;
    insert into public.quiz_attempts (quiz_id, user_id) values (p_quiz_id, uid)
    returning * into a;
  end if;

  if q.time_limit_minutes is null then
    return q.closes_at;
  end if;
  return least(a.started_at + make_interval(mins => q.time_limit_minutes), q.closes_at);
end;
$$;

-- 5d. VOLUNTEER: submit answers. Marks on the server, saves the score and
--     awards the badge. p_answers looks like {"12":"A","13":"B"} (question id -> letter).
create or replace function public.submit_quiz(p_quiz_id bigint, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  q          public.quizzes;
  a          public.quiz_attempts;
  v_score    integer;
  v_max      integer;
  v_pct      numeric;
  v_deadline timestamptz;
  v_badge    public.badges;
  v_clean    jsonb;
  grace      constant interval := interval '60 seconds';   -- network delay allowance
begin
  if uid is null or not public.is_active() then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Answers are missing.';
  end if;

  select * into q from public.quizzes where id = p_quiz_id and published;
  if not found then raise exception 'Quiz not found.'; end if;

  -- lock my attempt row (if any) so two submits at once cannot both count
  select * into a from public.quiz_attempts
  where quiz_id = p_quiz_id and user_id = uid for update;

  if a.id is not null and a.submitted_at is not null then
    raise exception 'You have already taken this quiz.';
  end if;

  if q.time_limit_minutes is not null then
    if a.id is null then raise exception 'Please start the quiz first.'; end if;
    v_deadline := least(a.started_at + make_interval(mins => q.time_limit_minutes), q.closes_at);
    if now() > v_deadline + grace then
      raise exception 'Time is up for this quiz. Please contact the admin.';
    end if;
  else
    if now() < q.opens_at or now() > q.closes_at + grace then
      raise exception 'This quiz is not open.';
    end if;
  end if;

  -- keep only answers to this quiz's questions, as single letters A-D
  select coalesce(jsonb_object_agg(qq.id::text, upper(p_answers ->> qq.id::text)), '{}'::jsonb)
    into v_clean
  from public.quiz_questions qq
  where qq.quiz_id = p_quiz_id
    and upper(p_answers ->> qq.id::text) in ('A','B','C','D');

  -- mark it
  select coalesce(sum(qq.marks) filter (where k.correct = v_clean ->> qq.id::text), 0),
         coalesce(sum(qq.marks), 0)
    into v_score, v_max
  from public.quiz_questions qq
  left join public.quiz_answer_keys k on k.question_id = qq.id
  where qq.quiz_id = p_quiz_id;

  if a.id is null then
    insert into public.quiz_attempts (quiz_id, user_id, submitted_at, score, max_score, answers)
    values (p_quiz_id, uid, now(), v_score, v_max, v_clean)
    returning * into a;
  else
    update public.quiz_attempts
       set submitted_at = now(), score = v_score, max_score = v_max, answers = v_clean
     where id = a.id
    returning * into a;
  end if;

  -- award the badge for the highest level reached (one per quiz)
  v_pct := case when v_max > 0 then (v_score * 100.0) / v_max else 100 end;
  if q.badges_enabled then
    select b.* into v_badge
    from public.quiz_badge_levels l
    join public.badges b on b.id = l.badge_id and b.enabled
    where l.quiz_id = p_quiz_id and l.min_percent <= v_pct
    order by l.min_percent desc
    limit 1;

    if v_badge.id is not null then
      insert into public.volunteer_badges (user_id, badge_id, quiz_id, attempt_id)
      values (uid, v_badge.id, p_quiz_id, a.id)
      on conflict (user_id, quiz_id) do nothing;
    end if;
  end if;

  -- only reveal the mark and badge if this quiz shows marks straight away
  if q.marks_mode = 'immediate' or q.marks_released then
    return jsonb_build_object(
      'marks_visible', true, 'score', v_score, 'max_score', v_max,
      'badge', case when v_badge.id is null then null
                    else jsonb_build_object('name', v_badge.name, 'design', v_badge.design,
                                            'description', v_badge.description) end);
  end if;
  return jsonb_build_object('marks_visible', false);
end;
$$;

-- 5e. OWNER: delete a volunteer AND their login. Runs as the database owner
--     (who may delete from auth.users) so no secret key is needed in the
--     browser. It refuses unless the caller is the owner with aal2 (2FA),
--     and never deletes an admin or owner account.
create or replace function public.admin_delete_volunteer(p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Only the owner can delete volunteers.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot delete your own account here.';
  end if;
  if exists (select 1 from public.profiles where id = p_user_id and role <> 'volunteer') then
    raise exception 'Remove their admin role first.';
  end if;
  -- deleting the login cascades to the profile, progress, attempts and badges
  delete from auth.users where id = p_user_id;
  -- (in case a profile exists without a login)
  delete from public.profiles where id = p_user_id;
end;
$$;

-- 5e2. OWNER: make an active volunteer an admin (with a title), change an
--      admin's title, or turn an admin back into a volunteer.
--      It can never create or remove the owner.
create or replace function public.owner_set_admin(p_user_id uuid, p_make_admin boolean, p_title text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target public.profiles;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can make or remove admins.' using errcode = '42501';
  end if;
  select * into target from public.profiles where id = p_user_id for update;
  if not found then raise exception 'Person not found.'; end if;
  if target.role = 'owner' then raise exception 'The owner role cannot be changed here.'; end if;

  if p_make_admin then
    if target.status <> 'active' then raise exception 'Only active volunteers can become admins.'; end if;
    update public.profiles
       set role = 'admin',
           title = left(btrim(coalesce(nullif(btrim(p_title), ''), 'Admin')), 40)
     where id = p_user_id;
  else
    update public.profiles set role = 'volunteer', title = '' where id = p_user_id;
  end if;
end;
$$;

-- 5f. ADMIN: replace all questions (and answer keys) of a quiz in one go.
--     SECURITY INVOKER: it runs with the admin's own rights, so RLS still applies.
--     p_questions: [{"question_type":"mcq","question":"..","option_a":"..",
--                    "option_b":"..","option_c":"..","option_d":"..","correct":"A","marks":1}, ...]
create or replace function public.admin_save_quiz_questions(p_quiz_id bigint, p_questions jsonb)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  item  jsonb;
  pos   integer := 0;
  v_id  bigint;
  v_type text;
  v_correct text;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be a list.';
  end if;

  delete from public.quiz_questions where quiz_id = p_quiz_id;   -- keys cascade

  for item in select * from jsonb_array_elements(p_questions) loop
    pos := pos + 1;
    v_type := coalesce(item ->> 'question_type', 'mcq');
    v_correct := upper(coalesce(item ->> 'correct', ''));
    if v_type = 'truefalse' then
      if v_correct not in ('A','B') then raise exception 'Question %: answer must be True or False.', pos; end if;
    elsif v_correct not in ('A','B','C','D') then
      raise exception 'Question %: answer must be A, B, C or D.', pos;
    end if;

    insert into public.quiz_questions
      (quiz_id, position, question_type, question, option_a, option_b, option_c, option_d, marks)
    values (
      p_quiz_id, pos, v_type, btrim(item ->> 'question'),
      case when v_type = 'truefalse' then 'True'  else btrim(item ->> 'option_a') end,
      case when v_type = 'truefalse' then 'False' else btrim(item ->> 'option_b') end,
      case when v_type = 'truefalse' then null    else nullif(btrim(item ->> 'option_c'), '') end,
      case when v_type = 'truefalse' then null    else nullif(btrim(item ->> 'option_d'), '') end,
      coalesce((item ->> 'marks')::integer, 1)
    )
    returning id into v_id;

    insert into public.quiz_answer_keys (question_id, correct) values (v_id, v_correct);
  end loop;
  return pos;
end;
$$;

-- 5g. ADMIN: rename an area in a ready-made list, and change it for the
--     people who already chose it (same state) in the same go.
--     Returns how many people's area was changed.
create or replace function public.admin_rename_area(p_area_id bigint, p_new_name text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  a      public.areas;
  v_name text := btrim(coalesce(p_new_name, ''));
  n      integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'The name must be 1 to 80 characters long.';
  end if;
  select * into a from public.areas where id = p_area_id for update;
  if not found then raise exception 'That area is not in the list any more.'; end if;
  if v_name = a.name then return 0; end if;
  if exists (select 1 from public.areas
             where state = a.state and lower(name) = lower(v_name) and id <> a.id) then
    raise exception '"%" is already in the list.', v_name;
  end if;
  update public.areas set name = v_name where id = a.id;
  update public.profiles set area = v_name where state = a.state and area = a.name;
  get diagnostics n = row_count;
  return n;
end;
$$;


-- ---------------------------------------------------------------------
-- 6. PRIVILEGES. Start from nothing, then grant only what is needed.
--    (RLS policies above still decide WHICH ROWS each person may touch.)
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- profiles: read own (RLS); admin/owner may update ONLY these columns.
-- "role", "title", "email", "id", "active_since" and "created_at" can never
-- be changed directly from the website (role/title only via owner_set_admin).
grant select on public.profiles to authenticated;
grant update (full_name, phone, area, state, skills, status, started_on) on public.profiles to authenticated;
grant delete on public.profiles to authenticated;

grant select, insert, update, delete on public.lessons       to authenticated;
grant select, insert, update, delete on public.announcements to authenticated;
grant select, insert, update, delete on public.badges        to authenticated;
grant select, insert, update, delete on public.quizzes       to authenticated;
grant select, insert, update, delete on public.quiz_questions    to authenticated;
grant select, insert, update, delete on public.quiz_answer_keys  to authenticated;  -- RLS: admin only
grant select, insert, update, delete on public.quiz_badge_levels to authenticated;  -- RLS: admin only
grant select, delete                 on public.quiz_attempts     to authenticated;  -- RLS: admin only
grant select, delete                 on public.lesson_progress   to authenticated;
grant insert (user_id, lesson_id)    on public.lesson_progress   to authenticated;  -- done_at is set by the server
grant select, delete                 on public.volunteer_badges  to authenticated;
grant insert (user_id, badge_id)     on public.volunteer_badges  to authenticated;  -- admin hand-gives only (RLS)
-- settings: everyone reads; admin (RLS) may change only these columns.
grant select on public.settings to anon, authenticated;
grant update (contact_whatsapp, contact_email, allow_on_break, allow_inactive,
              signups_open, signups_closed_message, ask_start_date,
              why_show, why_label, why_title, why_intro,
              why_1_icon, why_1_title, why_1_text, why_2_icon, why_2_title, why_2_text,
              why_3_icon, why_3_title, why_3_text) on public.settings to authenticated;
grant select on public.setting_changes to authenticated;                            -- RLS: admin only
grant select on public.areas to anon, authenticated;
grant insert (state, name), delete on public.areas to authenticated;                -- RLS: admin only
grant select, delete on public.links to authenticated;
grant insert (title, url, note, color, audience, published, position),
      update (title, url, note, color, audience, published, position) on public.links to authenticated;
grant usage on all sequences in schema public to authenticated;

-- functions
grant execute on function public.active_volunteer_count()            to anon, authenticated;
grant execute on function public.is_active()                         to authenticated;
grant execute on function public.is_admin()                          to authenticated;
grant execute on function public.can_view_quiz_questions(bigint)     to authenticated;
grant execute on function public.quiz_marks_visible(bigint)          to authenticated;
grant execute on function public.get_my_quizzes()                    to authenticated;
grant execute on function public.start_quiz(bigint)                  to authenticated;
grant execute on function public.submit_quiz(bigint, jsonb)          to authenticated;
grant execute on function public.admin_delete_volunteer(uuid)        to authenticated;
grant execute on function public.admin_save_quiz_questions(bigint, jsonb) to authenticated;
grant execute on function public.mfa_ok()                            to authenticated;
grant execute on function public.is_owner()                          to authenticated;
grant execute on function public.owner_set_admin(uuid, boolean, text) to authenticated;
grant execute on function public.admin_rename_area(bigint, text)     to authenticated;
grant execute on function public.malaysia_states()                   to anon, authenticated;  -- used by checks
-- trigger functions are never called directly, so they get no grants.

-- Stop Supabase's default privileges from silently granting access to
-- tables/functions created LATER by the same owner (you add grants by hand).
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 7. READY-MADE BADGES (added only if missing; names can be edited later)
-- ---------------------------------------------------------------------
insert into public.badges (name, description, design, builtin_key) values
  ('Good Job',  'You completed the quiz.',   'thumbs_up', 'good_job'),
  ('Nice Work', 'You scored 80% or more.',   'star',      'nice_work'),
  ('Wonderful', 'You scored full marks!',    'trophy',    'wonderful')
on conflict (builtin_key) do nothing;


-- ---------------------------------------------------------------------
-- 8. READY-MADE LIST OF AREAS: the districts of Sabah. Added ONCE (so a
--    district the admin removes later does not come back when this file
--    is run again). Change the list on the website: Settings > Areas.
-- ---------------------------------------------------------------------
do $$
begin
  if not coalesce((select areas_seeded from public.settings where id = 1), false) then
    insert into public.areas (state, name)
    select 'Sabah', d from unnest(array[
      'Beaufort','Beluran','Kalabakan','Keningau','Kinabatangan','Kota Belud','Kota Kinabalu',
      'Kota Marudu','Kuala Penyu','Kudat','Kunak','Lahad Datu','Membakut','Nabawan','Paitan',
      'Papar','Penampang','Pitas','Putatan','Ranau','Sandakan','Semporna','Sipitang','Sook',
      'Tambunan','Tawau','Telupid','Tenom','Tongod','Tuaran']) as t(d)
    on conflict do nothing;
    update public.settings set areas_seeded = true where id = 1;
  end if;
end $$;

-- Done. Next: make your own account the OWNER (see SETUP.md, step 6).
