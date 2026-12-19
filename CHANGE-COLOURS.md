# How to change the colours of pinned announcements and Files & links

Everything here is a small change to **one file**: `css/style.css`. You don't need to know how to code.
(The main teal and the other colours of the website are explained in the README, under "Colours".)

**How to change the file on GitHub**
1. Open your repository on github.com, open the `css` folder and click `style.css`.
2. Click the **pencil** (Edit this file).
3. The colours are near the top (from about line 70), under **Colours you can change easily**. Change only the colour codes.
4. Click **Commit changes…**, then **Commit changes** again.

After the change, wait 1–2 minutes and refresh the website.

**What a colour code looks like:** `#` and then 6 letters or numbers, for example `#FDEDF4`. To find the code of a colour, search Google for **color picker**, choose a colour, and copy the code under **HEX**.

Change only the code. Keep the `;` at the end of the line. For example, this line:

```css
  --pinned-box: #FDEDF4;       /* the box (light pink) */
```

becomes:

```css
  --pinned-box: #FFF0E0;       /* the box (light pink) */
```

The words between `/*` and `*/` are only notes for people. You can leave them or change them; the website ignores them.

---

## 1. Pinned announcements

These 4 lines decide how a pinned announcement looks: on the Home page, on the Announcements page and on the admin page.

```css
  --pinned-box: #FDEDF4;       /* the box (light pink) */
  --pinned-edge: #E99DBE;      /* its thin border */
  --pinned-tag: #F7B7D3;       /* the "📌 Pinned" tag */
  --pinned-stripe: #E80088;    /* the bold stripe on its left side (magenta) */
```

The stripe has no text on it, so it can be a strong colour. Now it is magenta, `#E80088`.

The easiest way: copy the 4 codes of one row of the [ready-made colours](#3-ready-made-colours) below.

## 2. Files & links

When an admin adds a link, they choose one of 5 colours: **Teal, Sky, Pink, Yellow** or **Lime**. Each colour has 3 lines. For example, Sky:

```css
  /* Sky */
  --link-sky-box: #E2F5FD;
  --link-sky-edge: #B6E4F8;
  --link-sky-icon: #6DCFF6;
```

- **box** is the button, **edge** is its border, and **icon** is the square with the icon. The icon colour is also the dot next to the colour's name when an admin chooses a colour.
- Every link that uses that colour changes at once.

**To turn one of the 5 into a different colour** (for example Lime into Orange):
1. In `css/style.css`, change the 3 lime lines to the orange codes from the table below.
2. Open `js/links.js` and click the pencil. Change the name admins see when they choose a colour:
   ```js
     { value: 'lime', label: 'Lime' },
   ```
   becomes:
   ```js
     { value: 'lime', label: 'Orange' },
   ```
3. Keep `value: 'lime'` exactly as it is. The database only accepts these 5 values (teal, sky, pink, yellow, lime). It is a hidden label that nobody sees.

Links that already use Lime turn orange too.

## 3. Ready-made colours

Each row has been checked: the text on these colours is easy to read and meets the accessibility standard (WCAG AA), and each stripe stands out clearly from its box.

| Colour | box | edge | tag / icon | stripe (pinned only) |
|---|---|---|---|---|
| Pink (pinned now) | `#FDEDF4` | `#E99DBE` | `#F7B7D3` | `#E80088` |
| Yellow | `#FFFCCB` | `#E3D600` | `#FFF32A` | `#B38B00` |
| Sky | `#E2F5FD` | `#5BC0EA` | `#6DCFF6` | `#0288D1` |
| Lime | `#F1F6D3` | `#9DB31D` | `#BFD730` | `#679200` |
| Teal | `#E6F6F5` | `#00A99E` | `#5FD0C6` | `#008C82` |
| Orange | `#FFF0E0` | `#F2A65A` | `#FFB870` | `#E66000` |
| Red | `#FFEBEB` | `#F08A8A` | `#FFA3A3` | `#E53935` |
| Purple | `#F3EEFF` | `#B9A2F2` | `#CDBBFA` | `#7E57C2` |

For example, to make pinned announcements orange:

```css
  --pinned-box: #FFF0E0;
  --pinned-edge: #F2A65A;
  --pinned-tag: #FFB870;
  --pinned-stripe: #E66000;
```

For a link colour, use the **tag / icon** code for the `-icon` line. Links have no stripe, so skip that column.

## 4. Choosing your own colours

Text and icons on these colours are always **dark**. So:
- **box**: a very light colour, almost white.
- **edge**: a little stronger than the box.
- **tag / icon**: a bright or soft colour. **Never a dark one.**
- **stripe**: a strong colour. It has no text on it, so it may be dark.

To be sure it is easy to read, check it at **webaim.org/resources/contrastchecker**:
- Foreground `#4A5D5B` (the grey text), Background: your **box** code.
- Foreground `#10211F` (the dark text), Background: your **tag / icon** code.

Both must show **Pass** next to "WCAG AA" for normal text.

For the stripe: Foreground your **stripe** code, Background your **box** code. "Graphical Objects and User Interface Components" should show **Pass**, so the stripe stands out clearly.

Pinned announcements always say **📌 Pinned** in words, so people who don't see colours well still know which ones are pinned.

## 5. Checking the result

- GitHub Pages needs **1–2 minutes** to publish a change. Phones may keep the old look for up to about **10 minutes**. If something looks old, wait a little and refresh.
- If a colour did not change, or turned white or grey, look at the line you changed:
  - the code starts with `#` and has 6 letters or numbers,
  - the line still ends with `;`,
  - nothing else on the line was deleted by accident.
- To undo a change: open the file's **History** on GitHub, find the last version that looked right, and copy the old codes back.
