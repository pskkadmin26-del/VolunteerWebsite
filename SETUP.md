# Volunteer Portal: setup guide

This guide takes you from nothing to a working site. It takes about 30–45 minutes. You don't need to know how to code.

**What you need**
- A free [Supabase](https://supabase.com) account (the database and logins).
- A free [GitHub](https://github.com) account (hosts the website for free with GitHub Pages).
- A phone with an authenticator app (Google Authenticator, Microsoft Authenticator or 2FAS) for your owner login. Only the owner needs one.

> Supabase moves menu items around from time to time. If a name below doesn't match exactly, look for the nearest match. The settings themselves stay the same.

---

## 1. Create the Supabase project

1. Log in at supabase.com → **New project**.
2. Name: e.g. `volunteer-portal`. Choose a strong **database password** and keep it in a password manager. The website never uses it.
3. Region: **Southeast Asia (Singapore)**, which is closest to Malaysia.
4. Click **Create new project** and wait 1–2 minutes.

## 2. Run the database script

1. In your project, open **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this project, copy **all** of it, paste it in, and click **Run**.
3. You should see "Success. No rows returned".

You can run the script again later, for example after an update. It keeps your data. It never deletes tables or volunteers.

**After every update of the website files, run the latest `schema.sql` again straight away** (same steps). Until you do, new pages may show a message that the database needs the latest `supabase/schema.sql`.

> Ignore the files in `supabase/tests/`. They are for testing on a separate computer, never for your real project.

## 3. Set up logins (Authentication)

### 3a. Site URL and redirect URLs
Your GitHub Pages address will be `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO-NAME/` (step 7 shows where to find it exactly).

Go to **Authentication → URL Configuration**:
- **Site URL**: your GitHub Pages address, e.g. `https://pskkadmin26-del.github.io/VolunteerWebsite/` (with the `/` at the end). Copy it exactly as GitHub shows it in step 7: capital letters matter.
- **Redirect URLs**: add the same address. If you also test on your computer, add `http://localhost:8000/` too.

These make the "confirm your email" and "reset password" links come back to your site. Supabase refuses to send people anywhere that isn't on this list.

### 3b. Email sending (custom SMTP): required before real volunteers join
Supabase's built-in email sender is **only for testing**. It sends only to the email addresses of your own Supabase team members, and only about 2 emails an hour. Real volunteers would **never** receive the "confirm your email" or "reset your password" emails.

So, before you invite volunteers, connect a proper email sender:

1. Create a free account with an email-sending service, for example **Brevo** or **Resend**. (A Gmail account with an *app password* also works for a small group. Gmail asks you to turn on its 2-Step Verification first.)
2. The service shows you its **SMTP** details: host, port, username and password.
3. In Supabase go to **Authentication → Emails → SMTP Settings**, turn on **Enable custom SMTP**, and paste those details. Fill in **Sender email** (an address you own) and **Sender name** (your organisation's name).
4. Go to **Authentication → Rate Limits**. With custom SMTP, the email limit starts at **30 an hour**. Raise it (e.g. to 100) if many volunteers may register on the same day.
5. Test it: register with an email address that is **not** in your Supabase team, and check that the email arrives. Look in the spam folder too. If it lands in spam, follow your email service's guide to verify your sending domain.

### 3c. Email confirmation: keep it on or turn it off?
Go to **Authentication → Sign In / Providers → Email**. You'll see **Confirm email**.

| | **Keep ON** (recommended) | **Turn OFF** |
|---|---|---|
| What happens | The volunteer must click a link in an email before they can log in. | They can log in straight after registering, and see "Pending". |
| Good | Proves the email really belongs to them: no typos, and nobody can sign up using someone else's email. "Forgot password" will definitely reach them. | One step fewer. Fewer emails sent. |
| Bad | One more step for the volunteer. | Typos and fake emails get through. You only notice when you check them before approving. |

Because you approve every sign-up anyway, **turning it off is acceptable**: a fake account can never see anything until you approve it. Our advice: **keep it ON** once custom SMTP works (step 3b). Note that "Forgot password" needs custom SMTP either way.

### 3d. Passwords
In the same Email provider settings, set **Minimum password length** to at least **8**. Turn on **Leaked password protection** if your plan offers it.

### 3e. Two-factor (MFA)
Go to **Authentication → Multi-Factor**. Make sure **TOTP (App Authenticator)** is **enabled**. It is on by default. Only the owner account uses it.

### 3f. Keep "Allow new users to sign up" ON
Volunteers register themselves. Every new account starts as *pending* and sees nothing until you approve it.

To stop sign-ups for a while, use the website instead: admin menu → **Settings → Sign up**. While sign-ups are closed, the database refuses **every** new account, including one you add with **Add user** in the Supabase dashboard, so open sign-ups first if you need to do that.

## 4. Recommended: turn on CAPTCHA for sign-ups

This stops robots creating hundreds of fake accounts.

1. Create a free **Cloudflare Turnstile** widget at dash.cloudflare.com → **Turnstile** → **Add widget**. For **Hostname**, enter `YOUR-GITHUB-USERNAME.github.io` (and `localhost` for testing). You get a **Site key** and a **Secret key**.
2. In Supabase → **Authentication → Attack Protection** → turn on **CAPTCHA protection**, choose **Turnstile**, and paste the **Secret key**.
3. In `config.js`, paste the **Site key** (not the secret key) into `TURNSTILE_SITE_KEY`.

Do steps 2 and 3 together: once CAPTCHA is on in Supabase, sign-up, login and "forgot password" stop working until the site key is in `config.js`.

## 5. Put your project's URL and key in `config.js`

1. In Supabase, click **Connect** (top of the dashboard), or go to **Project Settings → API Keys**.
2. Copy the **Project URL**, e.g. `https://abcdefgh.supabase.co`.
3. Copy the **Publishable key**. It starts with `sb_publishable_`. Older projects can use the **anon / public** key instead.
4. Open `config.js` and replace:
   - `SUPABASE_URL`: your Project URL
   - `SUPABASE_PUBLISHABLE_KEY`: your publishable key
   - `ORG_NAME`: your organisation's name
5. Optional: edit `PRIVACY_NOTE` (shown on the registration form).
6. The "Need help?" WhatsApp number and email are not in this file: set them on the website once you are the owner (admin menu → **Settings → Helpline**).

> ⚠️ **Never** use the **secret** key (`sb_secret_…`) or the **service_role** key anywhere in this project. Those keys skip every security rule. The publishable key is safe to publish because the database rules decide what it can do.

**Name, logo and app icon later:** see [CHANGE-NAME-AND-LOGO.md](CHANGE-NAME-AND-LOGO.md). **Colours of pinned announcements and links:** see [CHANGE-COLOURS.md](CHANGE-COLOURS.md).

## 6. Make yourself the owner (the one super admin)

1. Open your site (step 7), or test locally (see "Testing on your computer" below), and **register** with your own email like any volunteer. Confirm the email if asked.
2. In Supabase → **SQL Editor**, run this one line with **your** email:

```sql
update public.profiles set role = 'owner', status = 'active' where email = 'you@example.com';
```

3. Log out and log in again on the site. The site now asks you to **set up two-factor login** first: install an authenticator app, scan the QR code and type the 6-digit code. The admin pages open only after this.
4. You'll see the admin menu, plus **Admin team** (owner only). From now on, every owner login needs a code from your phone. The database itself enforces this (`aal2`), so a stolen password alone is not enough.

**Who can do what**

| | Helper admin | Owner (you) |
|---|---|---|
| Dashboard, volunteers list, approve / edit volunteers, put on break, deactivate | ✅ | ✅ |
| Lessons, announcements, quizzes, results, badges | ✅ | ✅ |
| Export CSV | ✅ | ✅ |
| Delete a volunteer permanently | ❌ | ✅ |
| Make / remove admins, change their title, deactivate an admin | ❌ | ✅ |
| Needs two-factor login (code from a phone app) | No | Yes, always |

- There can only ever be **one owner**. The database refuses a second one, and the owner can only be set here in the SQL Editor, never on the website.
- **To add a helper admin:** they register and you approve them. Then go to **Volunteers → Make admin**, and type their title (e.g. "Coordinator"). The title shows on their profile.
- **To remove one:** go to **Admin team → Remove admin**. They become a normal volunteer again.
- Helper admins log in with just their email and password. They can see and export volunteers' personal details, so ask them to use a **strong password they don't use anywhere else**, and remove admins who stop helping.
- CSV files contain volunteers' personal data, so admins should store them safely and delete them when done (PDPA).

**Handing the owner role to someone else** (SQL Editor, two lines, in this order):
```sql
update public.profiles set role = 'admin', title = 'Admin' where role = 'owner';
update public.profiles set role = 'owner', status = 'active' where email = 'new-owner@example.com';
```
The new owner then logs out and in again, and the site asks them to set up two-factor login before the admin pages open.

For a full handover (the Gmail, GitHub and Supabase accounts too, and moving every two-factor code to the new owner's phone), follow [HANDOVER.md](HANDOVER.md).

## 7. Upload to GitHub and turn on Pages

1. On GitHub, create a **public** repository (e.g. `my-website`), or use your existing one.
2. Upload all project files, keeping the folders: `index.html`, `config.js`, `manifest.webmanifest`, `.nojekyll`, the folders `css/`, `js/` (including `js/vendor/`), `fonts/`, `assets/`, `supabase/`, and the `.md` files.
   *Easy way:* on the repository page, click **Add file → Upload files**, drag the files and folders in, then **Commit changes**.
3. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then the branch **main**, folder **/ (root)** → **Save**.
4. After 1–2 minutes the page shows **"Your site is live at …"**. That's your address. Make sure it is in Supabase's Site URL / Redirect URLs (step 3a).

The site uses addresses like `…/#/learn`, so refreshing any page works on GitHub Pages without 404 errors.

**After you change a file:** GitHub Pages needs 1–2 minutes to publish it, and phones may keep the old copy for up to about 10 minutes. If something looks old, wait a little and refresh.

## Testing on your computer (optional)

In the project folder, run `python3 -m http.server 8000` and open `http://localhost:8000/`. Add `http://localhost:8000/` to Supabase's Redirect URLs.

## Everyday admin

- **Approve volunteers:** Volunteers → **Approve**. The day of the first approval is kept as **Approved** and never resets.
- **"Volunteer since"** is the day someone started volunteering. The sign-up form asks if they are new or already a volunteer: people already helping pick the day they started, and new people start on the day they sign up. If a date is wrong, change it in Volunteers → **Manage** → **Edit details** → **Volunteer since** (any day from 1950 to today). People who signed up before this question existed start on the day they were approved; fix theirs the same way.
- **Find people by status:** the Volunteers list has tabs for **All, Pending, Active, On break** and **Inactive**, with a count on each. You can also filter by **state**, **area** and **New this month**. The number boxes on the dashboard open the matching list.
- **Put on break** (Volunteers → **Manage**) when someone is away for a while, e.g. exams, travel or a new baby. They keep their history but can't see lessons, quizzes or news until you tap **End break**. Their page tells them they are on a break. If you would rather let people on a break keep using the website, turn on **Settings → Access → Volunteers on break can use the website** (there is the same switch for inactive people). They keep their status, and admin pages always need "Active".
- **Deactivate** when someone has stopped volunteering. They keep their history but see nothing. **Reactivate** brings them back. Use this instead of delete if you may want them back.
- **Delete** (owner only) removes the person *and their login* (done safely inside the database, without the secret key). It cannot be undone.
- **Quizzes:** Quiz builder → **New quiz**. Paste questions from Excel with columns `Question | A | B | C | D | Answer`.
- **Release marks:** quiz **Results** → **Release marks** (for quizzes set to "only after I tap Release marks").
- **On phones:** volunteers can add the site to their home screen so it opens like an app. iPhone: **Share → Add to Home Screen**. Android (Chrome): **⋮ → Add to Home screen** (or **Install app**).
- **Settings** has four pages. Every admin can change them, and each setting shows who changed it last and when. The Settings menu also shows what each page is set to now.
  - **Sign up:**
    - **Open or closed:** whether new people can sign up, and the message people see while sign-ups are closed.
    - **Your time with us:** while it is **On**, the "Join us" form asks people to choose "I'm new" or "I'm already a volunteer", and people already helping pick the day they started. Turn it **Off** once your existing volunteers have all signed up: this part disappears and everyone who signs up after that starts on the day they sign up. Admins can still change anyone's date in **Edit details**.
    - **Areas for the sign-up form:** people choose their state, then their area. Sabah starts with its 30 districts; add, rename or remove areas here. Renaming an area also changes it for everyone who already chose it. A state without a list gets a box to type the town.
  - **Front page:** the "Why join us" part of the first page, which everyone sees before they log in.
    - **Show it on the front page:** turn it **Off** to hide the whole part. Your words are kept for when you turn it on again.
    - **The words:** change the small label, the heading, the short text, and the title, text and icon of up to 3 items. To hide an item, leave its title and text empty. The **Preview** shows how it will look before you tap **Save words**. **Back to the original words** puts back the words the website started with.
    - The words show exactly as typed (no links or bold), and anyone can see them, so write for the public. You can't see the front page while you are logged in, so use the preview (or open the site in a private window).
  - **Access:** the on-break and inactive switches above (who can use the website).
  - **Helpline:** the "Need help?" WhatsApp number and/or email. Volunteers see a "Need help?" box on their Home page, and both show at the bottom of every page, also for visitors. Use your organisation's number and email, not someone's personal ones. Leave both empty to hide them.
- **Pin an announcement:** Announcements → **📌 Pin**. Pinned announcements stay at the top of everyone's Home page and Announcements page, with a "📌 Pinned" tag, until you tap **Unpin**. At most 3 can be pinned at a time (the database refuses a 4th), and only published ones: unpublishing an announcement unpins it.
  - The Home page shows 6 announcements: the pinned ones first, then the newest. On a phone they sit 3 to a slide (people swipe for the rest); on a computer all 6 show at once. Each shows one line of its message; **See all** shows every announcement in full.
- **Links & files** (admin menu → Content): buttons that open your Google Sheets, Excel files, Drive folders or forms in a new tab. Choose a colour, and tick who can see it: **Active volunteers** (their Home page), **Admins** (your dashboard), or both. All your links are in one list; use the arrows to change the order. Links must start with `https://`.
  - The website only keeps the link. **Who can open the file is set in the file's own Share settings** (Google: **Share → General access**). "Anyone with the link" means anyone who gets the link, even after they leave, so don't put phone numbers or other personal details in a file shared that way.
  - For a shared logsheet where each person has their own tab, use **Data → Protect sheets and ranges** in Google Sheets so people can't change other people's tabs by mistake.

## Keeping it running

**1. The free plan pauses quiet projects.** Supabase pauses a free project after **7 days with little or no activity**. Supabase emails the project owner before this happens. While it is paused, the site shows "The volunteer system is not answering right now" and nobody can log in.
- To wake it up: log in at supabase.com, open the project and click **Restore project**. It takes a few minutes. Paused projects can be restored from the dashboard for at least 90 days, so don't leave it longer.
- Normal use (volunteers and admins logging in during the week) counts as activity, so an active group rarely gets paused. The paid **Pro** plan never pauses.
- Make sure the email address on your Supabase account is one you read, so you see the warning in time.

**2. Make your own backups.** On the free plan you cannot download backups from Supabase, so keep your own copies:
- *Simple (anyone):* once a month, go to **Volunteers → Export CSV** and keep the file somewhere safe and private (it holds personal data).
- *Full (someone technical):* with the Supabase CLI, run `supabase db dump --db-url "CONNECTION-STRING" -f schema.sql` and `supabase db dump --db-url "CONNECTION-STRING" --data-only -f data.sql`. The connection string is under **Connect** in the Supabase dashboard; it contains your database password, so never share it or save it on GitHub. People who already have PostgreSQL installed can use `pg_dump` with the same connection string instead.

**3. Once a month, a five-minute check**
- Log in as admin, approve anyone pending, and glance at the dashboard.
- Export the volunteers CSV (backup above).
- Try **Forgot password** with a test account, to prove emails still arrive.
- In Supabase, look at **Authentication → Users** for strange sign-ups, and read any emails from Supabase about pausing or usage.

## Lost your authenticator phone?

In Supabase → SQL Editor (your Supabase login is the backup, so protect it with 2FA too: **Account → Security**):

```sql
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'you@example.com');
```

Then log in: the site takes you straight to setting up two-factor login again.

## Upgrading supabase-js (optional, rarely needed)

The site keeps its own copy of the Supabase library in `js/vendor/supabase-2.120.1.js`, so it never depends on another website being up. Leave it alone unless you have a reason to upgrade. To upgrade:

1. Download the new version's `dist/umd/supabase.js` file from npm (for example with `npm pack @supabase/supabase-js@2.X.Y` and unpacking it).
2. Save it as `js/vendor/supabase-2.X.Y.js` and delete the old file.
3. In `index.html`, change the `<script src="js/vendor/supabase-…js">` line to the new file name.
4. Test everything with SECURITY-CHECKLIST.md before volunteers use it.

## Custom Supabase domain?

If you use a custom domain instead of `*.supabase.co`, add it to `connect-src` in the `Content-Security-Policy` line at the top of `index.html`.

## Finally

Work through **SECURITY-CHECKLIST.md** with a test volunteer account before inviting real volunteers.
