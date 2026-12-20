# How to change the name, the logo and the word "volunteer"

Everything here is a small change to a file. You don't need to know how to code.

**How to change a file on GitHub**
1. Open your repository on github.com and click the file (for example `config.js`).
2. Click the **pencil** (Edit this file).
3. Change only the words between the quote marks `'…'`. Keep the quote marks and the comma at the end of the line.
4. Click **Commit changes…**, then **Commit changes** again.

To add a picture (a logo or an icon): open the `assets` folder on GitHub → **Add file → Upload files** → drag the file in → **Commit changes**. A file with the same name replaces the old one.

After any change, wait 1–2 minutes and refresh the website (see "Checking the result" at the end).

---

## 1. The website's name

The name (now **PSKK Volunteer**) is in three places. Change all three to the same name.

| File | What to change | Where it shows |
|---|---|---|
| `config.js` | `ORG_NAME: 'PSKK Volunteer',` | Top bar, bottom of every page, browser tab |
| `index.html` | the line `<title>PSKK Volunteer</title>` near the top, and `PSKK Volunteer` in the `description` line under it | Browser tab while the page loads, search results |
| `manifest.webmanifest` | `"name"` and `"short_name"` | The app name when someone adds the site to their phone's home screen |

`short_name` sits under the icon on a phone. Some phones cut long names short ("PSKK Volunt…"), so you may want a shorter one there, e.g. `"PSKK"`.

## 2. The word for your people ("volunteer")

If one day you call them something else, for example "part-timer" or "member", change **two lines** in `config.js`:

```js
  PERSON: 'volunteer',     // one person
  PEOPLE: 'volunteers',    // more than one
```

For example:

```js
  PERSON: 'part-timer',
  PEOPLE: 'part-timers',
```

- Write the words in **small letters**. The website adds a capital letter where one is needed ("Part-timer" at the start of a sentence, "Part-timers" in the menu).
- This changes the word on **every page** at once: menus, buttons, messages, the dashboard, the CSV file name, and "Volunteer Portal" under the name in the top bar.
- It does not slow the website down: the word is read once when the page opens.
- The website's name (section 1) is separate. If the name also says "Volunteer", change it there too.
- **Not changed by this** (change them by hand if you want):
  - the emails Supabase sends (Supabase → **Authentication → Emails → Templates**),
  - the privacy note on the sign-up form (`PRIVACY_NOTE` in `config.js`),
  - the text of your own lessons, announcements and quizzes,
  - the "Why join us" words on the front page, if an admin typed their own words in **Settings → Front page** (the original words change by themselves),
  - these guides (README, SETUP), which are only for admins.

Inside the database, everyone who signs up is still stored as a "volunteer". That is only an internal label, which nobody sees on the website, so leave it.

## 3. The logo

Your logo shows in the small white square next to the name, at the top and at the bottom of every page. Without a logo, a heart shows there.

1. Make a **square** picture of your logo, at least **256 × 256** pixels, as **PNG** (or SVG). A see-through background is fine: it sits on a white square.
2. Name it simply, for example `logo.png`, and upload it to the `assets` folder.
3. In `config.js`, change `LOGO_URL: '',` to:
   ```js
   LOGO_URL: 'assets/logo.png',
   ```
4. To go back to the heart, set it back to `''`.

The logo must be a file in the `assets` folder. A link to a picture on another website will **not** show: the site's security settings only allow pictures from its own folder.

## 4. The app icon (phone home screen and browser tab)

These are separate from the logo. Make them from your logo, keep the **same file names**, and upload them to the `assets` folder to replace the old ones:

| File | Size (pixels) | Used for |
|---|---|---|
| `icon.svg` | any (square) | Browser tab icon |
| `icon-192.png` | 192 × 192 | Android home screen |
| `icon-512.png` | 512 × 512 | Android home screen and install screen |
| `icon-maskable-512.png` | 512 × 512 | Android round or squircle icons: keep the logo inside the **middle 80%** and fill the whole square with a background colour (no see-through corners) |
| `apple-touch-icon.png` | 180 × 180 | iPhone and iPad home screen: no see-through corners |

If you only have a PNG logo and no SVG, make `icon.svg` anyway or ask someone to convert it. Free websites such as realfavicongenerator.net can make all the sizes from one picture.

## 5. The name on emails

Emails come from the sender you set up in Supabase. To change the name people see in their inbox:
- Supabase → **Authentication → Emails → SMTP Settings** → **Sender name** (e.g. "PSKK Volunteer") → **Save**.
- Look through **Authentication → Emails → Templates** for the old name or the old word, and change it there too.

## 6. Checking the result

- GitHub Pages needs **1–2 minutes** to publish a change. Phones may keep the old copy for up to about **10 minutes**. If something looks old, wait a little and refresh.
- **Home-screen icons and app names are saved on each phone** when the site is added. Phones keep the old icon and name until that person removes the shortcut and adds the site again (iPhone: **Share → Add to Home Screen**; Android Chrome: **⋮ → Add to Home screen**).
- If a page shows the heart instead of your logo, check that the file name in `LOGO_URL` matches the uploaded file exactly. Capital letters matter: `Logo.PNG` and `logo.png` are different files.
- If the website stops loading after you changed `config.js`, a quote mark or comma was probably removed by accident. Open the file's **History** on GitHub to compare with the last version that worked, and fix that line.
