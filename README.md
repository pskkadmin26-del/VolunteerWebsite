# Volunteer Portal

A website where volunteers register, learn, take quizzes and earn badges, and where your admin team approves and manages them. It runs for free on **GitHub Pages** (the website) and **Supabase** (the database and logins).

- **Setting it up:** follow [SETUP.md](SETUP.md), step by step. No coding needed.
- **Before launch:** work through [SECURITY-CHECKLIST.md](SECURITY-CHECKLIST.md) with test accounts.
- **Keeping it running:** see "Keeping it running" in SETUP.md (free-plan pausing, backups, a monthly check).
- **Handing it over to a new owner:** follow [HANDOVER.md](HANDOVER.md) (the accounts, and moving the two-factor codes to the new owner's phone).

## What is in this folder

| Path | What it is |
|---|---|
| `index.html` | The one page of the site. Also holds the security policy (Content-Security-Policy). |
| `config.js` | **Your settings**: Supabase address and publishable key, the website's name, the word for your people ("volunteer"), logo, CAPTCHA key. The only file most people need to edit. |
| `css/style.css` | The whole look: colours, spacing, layout. |
| `js/app.js` | Menus, page switching, who may open which page. |
| `js/supabase.js` | The connection to Supabase, who is logged in, and the website settings. |
| `js/pages/` | The pages: `public.js` (home, register, log in; its "Why join us" part is in `js/why-join.js`), `volunteer.js` (Home, Learn, Quizzes, profile), `admin*.js` (dashboard, volunteers, content, Links & files, Settings), `mfa.js` (two-factor login). |
| `js/ui.js`, `js/icons.js`, `js/badges.js` | Shared building blocks, icons and the 12 badge designs. |
| `js/words.js`, `js/areas.js`, `js/links.js` | The word "volunteer" from `config.js`, the state and area picker, and the Files & links buttons. |
| `js/captcha.js`, `js/csv.js` | The optional CAPTCHA (sign-up, log in and password reset), and the CSV files admins download (they open correctly in Excel). |
| `js/vendor/` | A copy of the Supabase library (supabase-js 2.120.1) and its licence. |
| `fonts/` | The Plus Jakarta Sans font and its licence. |
| `assets/` | App icons, and your logo if you add one. |
| `manifest.webmanifest` | Lets phones add the site to the home screen like an app. |
| `supabase/schema.sql` | The database: tables, security rules and server functions. |
| `supabase/tests/` | Automated security tests (for developers, run on a separate computer). |

## Making it yours

**Name, logo, app icon and the word "volunteer".** See [CHANGE-NAME-AND-LOGO.md](CHANGE-NAME-AND-LOGO.md).

**Colour of pinned announcements and of the Files & links buttons.** See [CHANGE-COLOURS.md](CHANGE-COLOURS.md).

**On the website itself (admin menu, no files to edit):**
- **Settings**, in four pages: **Sign up** (sign-ups open or closed, whether the form asks "Your time with us", and the list of areas for the sign-up form), **Front page** (show or hide "Why join us" on the first page, and change its words and icons, with a preview), **Access** (whether people on a break or inactive may still use the website) and **Helpline** (the "Need help?" WhatsApp number and email).
- **Links & files:** buttons to your Google Sheets, Excel files, Drive folders and forms. Tick who sees each one: volunteers (on their Home page), admins (on the dashboard), or both.
- **Announcements:** pin up to 3 urgent ones so they stay at the top for everyone until you unpin them.

**Colours.** The brand colours are at the top of `css/style.css` (`--brand`, `--brand-strong`, …). If you change them:
- also change `theme-color` in `index.html` and `theme_color` in `manifest.webmanifest`, and the badge ink colour `INK` in `js/badges.js`;
- check every text colour against its background with a contrast checker (e.g. WebAIM's). Text must reach **4.5 : 1**. The accent colours (sky, pink, yellow, lime) are only for backgrounds, always with dark text.

## How it stays secure

The code is public, so **the database does all the protecting**; hiding a button is only cosmetic.
- Every table has Row Level Security, starting from "deny all". Each role gets only what it needs.
- Roles (`volunteer`, `admin`, `owner`) and status (`pending`, `active`, `on_break`, `inactive`) live in the database. Sign-up always creates a *pending volunteer*; the browser can never choose its own role or status. Only *active* people can see lessons, quizzes and news.
- The day someone started volunteering ("Volunteer since") is checked by the database: the day a person gives at sign-up is kept only if it is a real day from 1950 to today, and only while the Settings switch asks for it; otherwise it is the sign-up day. After that, only admins can change it, never to a day in the future.
- Quiz answer keys never reach the browser. Marking and badges happen on the server (`submit_quiz`).
- The owner must use two-factor login: the database gives the owner's account admin powers only after a code from the authenticator app (`aal2`). Helper admins don't need it, so they should use strong passwords.
- The site only uses the **publishable** key. Never put the secret / service_role key anywhere in this project.
- Text typed by users is always shown as plain text (never as HTML), and only `https://` links are allowed.
- Settings, links and the area lists follow the same rules: everyone may read the settings and areas (the sign-up form and the front page need them), only admins may change them, and the database itself records who changed a setting last. The front page words are shown as plain text, and the database limits their length and the icons that can be chosen. Volunteers only ever receive the links that are shown and meant for them; links that are only for admins never reach their phones. The database refuses any link that does not start with `https://`.
- Settings can let people on a break or inactive keep using the website; they keep their status, never get admin powers, and *pending* people are never let in. Closing sign-ups makes the database refuse every new account.

## How it stays reliable

- **Nothing loads from other websites** except Supabase itself (and the optional CAPTCHA and YouTube lesson videos). The Supabase library and the font are stored in this project, so an outside service going down cannot break the site.
- Requests give up after 30 seconds with a clear message instead of spinning forever. Errors are explained in plain words, with a **Try again** button.
- An **offline** bar appears when the phone loses its connection.
- Quiz answers are saved on the phone as the volunteer goes, so a dropped connection or a closed tab does not lose them.
- Lists load in pages, so the admin screens keep working past 1,000 volunteers (Supabase sends at most 1,000 rows at a time).
- Buttons can't be pressed twice by accident while something is saving, and anything that deletes or changes many things asks first.

## For developers

- Plain HTML, CSS and JavaScript modules. No build step: what is in the folder is what runs.
- Build the page only with `h()` from `js/ui.js` (it uses `textContent`), never `innerHTML`. `style` attributes are blocked by the security policy, so use classes in `css/style.css`.
- New page files: add a `<link rel="modulepreload">` line for them in `index.html` so they load quickly.
- **Test locally:** `python3 -m http.server 8000` in this folder, then open `http://localhost:8000/`.
- **Database tests:** with a local PostgreSQL, run `PGHOST=… PGPORT=… PGUSER=postgres ./supabase/tests/run_tests.sh`. It loads the schema twice (to prove it can be re-run) and runs the security tests.

## Licences

- supabase-js: MIT licence, see `js/vendor/LICENSE-supabase-js.txt`.
- Plus Jakarta Sans font: SIL Open Font License 1.1, see `fonts/OFL-plus-jakarta-sans.txt`.
