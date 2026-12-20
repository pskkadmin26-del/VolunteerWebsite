// =====================================================================
//  "Why join us" on the front page. Admins change its words in
//  Settings -> Front page (the why_* columns of the settings table).
//  A word that is empty (null) shows the original words below; '' hides
//  that line or item. Everything is shown as plain text (h() uses
//  textContent), so the words can never add links or code to the page.
// =====================================================================
import { h } from './ui.js';
import { icon } from './icons.js';
import { W } from './words.js';

/** Icons an admin can pick, with a name for screen readers. Keep this list
 *  in step with settings_why_check in supabase/schema.sql. */
export const WHY_ICONS = [
  ['clock', 'Clock'], ['book', 'Book'], ['award', 'Badge'], ['heart', 'Heart'], ['users', 'People'],
  ['sparkles', 'Sparkles'], ['mapPin', 'Map pin'], ['calendar', 'Calendar'], ['chat', 'Chat'], ['shield', 'Shield'],
];

/** The most letters for each part (the database checks the same). */
export const WHY_MAX = { label: 40, title: 60, intro: 200, itemTitle: 40, itemText: 160 };

const TONES = ['sky', 'lime', 'yellow'];   // the soft colour behind the icon of item 1, 2 and 3

/** The words the website started with. */
export function whyOriginal() {
  return {
    why_label: 'Why join us',
    why_title: 'Made for busy people',
    why_intro: `Our ${W.people} help out when they can, around work, study and family.`,
    why_1_icon: 'clock', why_1_title: 'Flexible time', why_1_text: 'No fixed schedule. Help out whenever it suits you.',
    why_2_icon: 'book', why_2_title: 'Learn on your phone', why_2_text: 'Short lessons and videos you can finish on the bus or at home.',
    why_3_icon: 'award', why_3_title: 'Get recognised', why_3_text: 'Collect badges and see how long you have been part of the team.',
  };
}
export const WHY_KEYS = Object.keys(whyOriginal());

const isIcon = (name) => WHY_ICONS.some(([n]) => n === name);

/** The words to show: each saved word, or the original where none is saved. */
export function whyWords(settings = {}) {
  const original = whyOriginal();
  const words = {};
  for (const key of WHY_KEYS) {
    const saved = settings[key];
    words[key] = saved === null || saved === undefined ? original[key] : String(saved).trim();
  }
  for (const n of [1, 2, 3]) {
    if (!isIcon(words[`why_${n}_icon`])) words[`why_${n}_icon`] = original[`why_${n}_icon`];
  }
  if (!words.why_title) words.why_title = original.why_title;   // there is always a heading
  return words;
}

/** True when an admin has changed any of the words. */
export const whyChanged = (settings = {}) => WHY_KEYS.some((key) => settings[key] !== null && settings[key] !== undefined);

/** The "Why join us" part, or null while it is switched off.
 *  preview: build it even when it is off (for the Settings page). */
export function whyJoinUs(settings = {}, { preview = false } = {}) {
  if (!preview && settings.why_show === false) return null;
  const w = whyWords(settings);
  const items = [1, 2, 3]
    .map((n) => ({ n, iconName: w[`why_${n}_icon`], title: w[`why_${n}_title`], text: w[`why_${n}_text`] }))
    .filter((item) => item.title || item.text);   // an empty item is hidden
  return h('section', { class: 'section why-join' },
    h('div', { class: 'section-head' },
      w.why_label ? h('p', { class: 'eyebrow' }, w.why_label) : null,
      h('h2', {}, w.why_title),
      w.why_intro ? h('p', {}, w.why_intro) : null),
    items.length ? h('div', { class: 'feature-grid' }, items.map((item) => h('div', { class: 'card feature' },
      h('div', { class: `feature-icon tone-${TONES[item.n - 1]}` }, icon(item.iconName, { size: 24 })),
      item.title ? h('h3', {}, item.title) : null,
      item.text ? h('p', {}, item.text) : null))) : null);
}
