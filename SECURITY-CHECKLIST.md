# Security test checklist

Do this once before launch, and again after any change to `supabase/schema.sql`.

The website's buttons don't matter here: an attacker would skip the website and talk to the database directly. So these tests do the same, using the browser's **developer console**.

## Get ready

1. Register **two test volunteers**, e.g. `test1@…` and `test2@…`. Use real inboxes or email aliases if confirmation is on.
2. As admin: approve **test1** and **test2**. Create a published, open quiz (marks set to **Only after I tap "Release marks"**) with badge levels, and a lesson. As test2, take the quiz so test2 has a mark and a badge.
3. Register a third account, **test3**, and leave it **pending**.
4. Log in on the site as **test1**, on a computer.
5. Open the developer console: press **F12** (or right-click → Inspect) → **Console** tab.
6. Paste this once. It connects as the logged-in user. Put in your own URL and key from `config.js`:

```js
const c = supabase.createClient('https://YOUR-PROJECT-REF.supabase.co', 'sb_publishable_…');
const me = (await c.auth.getUser()).data.user.id;
const show = async (p) => { const r = await p; console.log(r.error ? '⛔ BLOCKED: ' + r.error.message : r.data); };
```

If Chrome refuses to paste, type `allow pasting` first.

**Pass** = an empty list `[]`, `null`, `0 rows`, or **⛔ BLOCKED**. **Fail** = you see someone else's data, or a change goes through. Stop and report any fail.

## As test1 (active volunteer)

| # | Check | Paste | Expected |
|---|---|---|---|
| 1 | Can't read other volunteers (no team list) | `await show(c.from('profiles').select('*'))` | Only **your own** row |
| 2 | Can't read answer keys | `await show(c.from('quiz_answer_keys').select('*'))` | `[]` |
| 3 | Can't read anyone's attempts/marks (not even your own, directly) | `await show(c.from('quiz_attempts').select('*'))` | `[]` |
| 4 | Can't read quiz badge levels | `await show(c.from('quiz_badge_levels').select('*'))` | `[]` |
| 5 | Can't see other people's badges | `await show(c.from('volunteer_badges').select('*'))` | Only rows with your own `user_id` (none from test2) |
| 6 | Can't see other people's lesson progress | `await show(c.from('lesson_progress').select('*'))` | Only your own rows |
| 7 | Can't make yourself admin | `await show(c.from('profiles').update({ role: 'admin' }).eq('id', me))` | ⛔ BLOCKED (permission denied) |
| 8 | Can't change your own status | `await show(c.from('profiles').update({ status: 'active' }).eq('id', me).select())` | `[]` (0 rows changed) |
| 9 | Can't edit your own details (or your start date) | `await show(c.from('profiles').update({ full_name: 'X', started_on: '2000-01-01' }).eq('id', me).select())` | `[]`, and your name and "Volunteer since" are unchanged |
| 10 | Can't give yourself a badge | `await show(c.from('volunteer_badges').insert({ user_id: me, badge_id: 1 }))` | ⛔ BLOCKED (row-level security) |
| 11 | Can't remove or change badges | `await show(c.from('volunteer_badges').delete().eq('user_id', me).select())` then `await show(c.from('badges').update({ name: 'X' }).eq('id', 1).select())` | `[]` both times |
| 12 | Can't reset your own attempt | `await show(c.from('quiz_attempts').delete().eq('user_id', me).select())` | `[]` |
| 13 | Can't delete people | `await show(c.rpc('admin_delete_volunteer', { p_user_id: me }))` | ⛔ BLOCKED: Admins only |
| 14 | Can't edit quizzes | `await show(c.from('quizzes').update({ title: 'X' }).neq('id', 0).select())` | `[]` |
| 15 | Hidden marks stay hidden | Take the release-later quiz, then `await show(c.rpc('get_my_quizzes'))` | `score` and `max_score` are `null` for that quiz |
| 16 | Hidden badge stays hidden | After 15: `await show(c.from('volunteer_badges').select('*'))` | No badge for that quiz yet |
| 17 | Only one attempt | `await show(c.rpc('submit_quiz', { p_quiz_id: QUIZ_ID, p_answers: {} }))` (QUIZ_ID = the quiz you took) | ⛔ BLOCKED: already taken |
| 18 | Can't read a draft quiz's questions | Make a quiz **unpublished**, then `await show(c.from('quiz_questions').select('*').eq('quiz_id', DRAFT_ID))` | `[]` |
| 19 | Pasted text is shown as text | As admin, post an announcement titled `<img src=x onerror=alert(1)>`, then view it as test1 | The text shows literally; no pop-up appears |

Then, as admin, tap **Release marks**. Repeat 15 and 16 as test1: the mark and the badge now appear.

## As test3 (pending)

Log out, log in as **test3**, and paste the setup lines again.

| # | Check | Paste | Expected |
|---|---|---|---|
| 20 | Sees own status only | `await show(c.from('profiles').select('status'))` | One row: `pending` |
| 21 | Sees no content | `await show(c.from('lessons').select('*'))`, then the same for `announcements`, `quizzes`, `quiz_questions`, `badges` | `[]` each time |
| 22 | Can't take quizzes | `await show(c.rpc('get_my_quizzes'))` then `await show(c.rpc('submit_quiz', { p_quiz_id: QUIZ_ID, p_answers: {} }))` | `[]`, then ⛔ BLOCKED: not active |
| 23 | Friendly page | Open the site as test3 | "Waiting for admin approval" message; no lessons/quizzes menu |

Repeat 21 as test1 after **putting test1 on a break** (admin → Manage → Put on break), and again after **deactivating** test1: an on-break or inactive account must also see nothing. Afterwards tap **End break** / **Reactivate**.

## Logged out (anyone on the internet)

Log out, then paste the setup lines again (skip the `me` line).

| # | Check | Paste | Expected |
|---|---|---|---|
| 24 | Count only | `await show(c.rpc('active_volunteer_count'))` | A number |
| 25 | Nothing else | `await show(c.from('profiles').select('*'))` | ⛔ BLOCKED (permission denied) |
| 25b | No links | `await show(c.from('links').select('*'))` | ⛔ BLOCKED (permission denied) |

## As a helper admin

Make test1 an admin (owner: **Volunteers → Make admin**), log in as test1, and paste the setup lines again.

| # | Check | Paste | Expected |
|---|---|---|---|
| 28 | Can't make admins | `await show(c.rpc('owner_set_admin', { p_user_id: me, p_make_admin: true, p_title: 'Boss' }))` | ⛔ BLOCKED: Only the owner… |
| 29 | Can't delete volunteers | `await show(c.rpc('admin_delete_volunteer', { p_user_id: 'ANY-VOLUNTEER-ID' }))` | ⛔ BLOCKED: Only the owner… |
| 30 | Can't become owner | `await show(c.from('profiles').update({ role: 'owner' }).eq('id', me))` | ⛔ BLOCKED (permission denied) |
| 31 | Can't edit or deactivate the owner | `await show(c.from('profiles').update({ status: 'inactive' }).eq('role', 'owner').select())` | `[]` |
| 32 | Can still do the daily work | Approve a pending volunteer on the website | Works |
| 33 | No code needed | Log out, log in again as test1 | The admin pages open without asking for a two-factor code |

Afterwards, as owner: **Admin team → Remove admin** for test1.

## Settings, links and areas

As **test1** (active volunteer), paste the setup lines again.

| # | Check | Paste | Expected |
|---|---|---|---|
| 34 | Can't change settings (or the front page words) | `await show(c.from('settings').update({ signups_open: false, why_title: 'Hacked' }).eq('id', 1).select())` | `[]` (0 rows changed) |
| 35 | Can't see who changed settings | `await show(c.from('setting_changes').select('*'))` | `[]` |
| 36 | Sees only the links meant for volunteers | `await show(c.from('links').select('title, audience, published'))` | Only rows with `audience` `"volunteers"` or `"both"`, and `published: true`; no `"admins"` links |
| 37 | Can't add links | `await show(c.from('links').insert({ title: 'X', url: 'https://example.org' }))` | ⛔ BLOCKED (row-level security) |
| 38 | Can't change the area lists | `await show(c.from('areas').delete().eq('state', 'Sabah').select())` then `await show(c.rpc('admin_rename_area', { p_area_id: 1, p_new_name: 'X' }))` | `[]`, then ⛔ BLOCKED: Admins only |
| 38b | Can't pin announcements | `await show(c.from('announcements').update({ pinned: true }).gt('id', 0).select())` | `[]` (0 rows changed) |

As **admin**, on the website:

| # | Check | Expected |
|---|---|---|
| 39 | Links & files → New link with a link that starts with `http://` | Refused: it must start with `https://` (the database refuses it too) |
| 40 | Settings → Access → turn on **Volunteers on break can use the website**, put test1 on a break, then open the site as test1 | test1 sees the Home page and lessons, still marked "On break", and no admin pages. Turn the switch off: test1 sees only the on-break page again |
| 41 | With both switches on, open the site as **test3** (pending) | Still only the "Waiting for admin approval" page |
| 42 | Announcements → pin 3 announcements | They show at the top with "📌 Pinned"; the other **Pin** buttons are greyed out ("Unpin one first"). The database refuses a 4th pin too |

Afterwards turn the switches off again (if you want them off) and end test1's break.

## Owner two-factor

| # | Check | Expected |
|---|---|---|
| 26 | Log in as the owner (2FA already set up) **but stop at the code screen**. Paste the setup lines, then `await show(c.from('profiles').select('*'))` | Only **your own** row: without the code the owner is not admin |
| 27 | Enter the code, run the same line again | All volunteers |

## Supabase dashboard checks

- [ ] **Database → Tables**: every table shows **RLS enabled**. Supabase's **Advisors → Security Advisor** shows no errors.
- [ ] **Project Settings → API Keys**: the secret / service_role key does not appear anywhere in the GitHub repository. You can search the repo for `service_role` and `sb_secret`.
- [ ] **Authentication → URL Configuration**: only your own site addresses are listed.
- [ ] **Authentication → Attack Protection**: CAPTCHA is on (recommended).
- [ ] **Authentication → Emails → SMTP Settings**: custom SMTP is on, and a "Forgot password" email reaches an address outside your Supabase team (the built-in sender only reaches team members).
- [ ] Your **Supabase account** itself has two-factor login turned on.

## Automated tests (for developers)

`supabase/tests/run_tests.sh` runs more than 180 of these checks automatically against a **local** PostgreSQL (never your real project), using a small stand-in for Supabase's `auth` schema:

```bash
PGHOST=localhost PGPORT=5432 PGUSER=postgres ./supabase/tests/run_tests.sh
```
