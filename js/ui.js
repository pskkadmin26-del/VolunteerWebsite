// =====================================================================
//  Small helpers used by every page.
//
//  SAFETY RULE: all text goes into the page with textContent (through h()),
//  never innerHTML, so text typed by users can never become HTML/script.
// =====================================================================
import { icon } from './icons.js';

/**
 * Create an element. Example:
 *   h('p', { class: 'note' }, 'Hello ', h('strong', {}, name))
 * Strings become text nodes (safe). Attributes starting with "on" take a
 * function. "href"/"src" are only allowed for safe URLs.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'class') {
      el.className = value;
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else if (key === 'href' || key === 'src') {
      const safe = safeUrl(value, { allowHash: key === 'href', allowSvgData: key === 'src' && tag === 'img' });
      if (safe) el.setAttribute(key, safe);
    } else if (key === 'value') {
      el.value = value;
    } else if (key === 'checked' || key === 'selected' || key === 'disabled' || key === 'required' || key === 'open') {
      el[key] = Boolean(value);
    } else if (key === 'style') {
      continue;   // inline style attributes are blocked by our security policy; use classes
    } else {
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Replace everything inside an element. */
export function mount(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/**
 * Returns the URL only if it is safe to put in a link: https:// links,
 * in-page "#/..." routes and same-folder files. Everything else
 * (javascript:, data:, http:, ...) returns null.
 */
export function safeUrl(url, { allowHash = false, allowSvgData = false } = {}) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  if (allowHash && u.startsWith('#')) return u;
  if (/^(assets|css|js)\/[\w./-]+$/.test(u) && !u.includes('..')) return u;   // our own files
  if (allowSvgData && u.startsWith('data:image/svg+xml')) return u;            // <img> only: MFA QR code
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/** A safe external link that opens in a new tab. */
export function extLink(url, text, attrs = {}) {
  const safe = safeUrl(url);
  if (!safe) return h('span', {}, text);
  return h('a', { href: safe, target: '_blank', rel: 'noopener noreferrer', ...attrs },
    text, icon('external', { size: 16 }), h('span', { class: 'sr-only' }, ' (opens in new tab)'));
}

// ---------------------------------------------------------------------
//  Dates. Everything is shown in Malaysia time (UTC+8, no daylight saving).
// ---------------------------------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MY_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The date/time parts as seen on a clock in Malaysia. */
function myParts(value) {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return null;
  const d = new Date(t + MY_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
}

/** "3 Mar 2026" */
export function fmtDate(value) {
  const p = value && myParts(value);
  return p ? `${p.d} ${MONTHS[p.m]} ${p.y}` : '';
}

/** "3 Mar 2026, 2:05 pm" */
export function fmtDateTime(value) {
  const p = value && myParts(value);
  if (!p) return '';
  const h12 = p.hh % 12 === 0 ? 12 : p.hh % 12;
  return `${fmtDate(value)}, ${h12}:${String(p.mm).padStart(2, '0')} ${p.hh < 12 ? 'am' : 'pm'}`;
}

/** Whole days between a date and today, counted on the Malaysian calendar. */
export function daysSince(value) {
  const a = myParts(value), b = myParts(Date.now());
  if (!a) return 0;
  return Math.max(0, Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 86400000));
}

/** The earliest start date a date box (and the database) accepts. */
export const START_MIN = '1950-01-01';

/** "2019-03-01": the Malaysian day, as a date box wants it (today when no value). */
export function myDateInput(value = Date.now()) {
  const p = myParts(value);
  return p ? `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` : '';
}

/** How long ago, in words: "12 days", "5 months", "6 years". */
export function howLong(value) {
  const a = myParts(value), b = myParts(Date.now());
  if (!a) return '';
  const days = daysSince(value);
  if (days < 60) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const months = (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0);
  return months < 24 ? `${months} months` : `${Math.floor(months / 12)} years`;
}

/** The day someone started ("Volunteer since"). Older rows fall back to
 *  the day they were approved, or signed up. */
export const startedOn = (p) => p?.started_on || p?.active_since || p?.created_at || null;

/** "2026-03": the Malaysian month, for grouping. */
export function monthKey(value) {
  const p = myParts(value);
  return p ? `${p.y}-${String(p.m + 1).padStart(2, '0')}` : '';
}
export function monthLabel(key) {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** ISO time -> value for <input type="datetime-local"> in Malaysia time. */
export function toLocalInput(value) {
  const p = value && myParts(value);
  if (!p) return '';
  const two = (n) => String(n).padStart(2, '0');
  return `${p.y}-${two(p.m + 1)}-${two(p.d)}T${two(p.hh)}:${two(p.mm)}`;
}
/** <input type="datetime-local"> value (Malaysia time) -> ISO string. */
export function fromLocalInput(str) {
  if (!str) return null;
  const d = new Date(`${str.length === 16 ? str + ':00' : str}+08:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "1,234" */
export const fmtNumber = (n) => Number(n || 0).toLocaleString('en-MY');

// ---------------------------------------------------------------------
//  Status pills: colour + icon + word (never colour alone).
// ---------------------------------------------------------------------
const STATUSES = {
  pending: ['pill pill-yellow', '⏳', 'Pending'],
  active: ['pill pill-lime', '✅', 'Active'],
  on_break: ['pill pill-sky', '⏸️', 'On break'],    // temporarily not active
  inactive: ['pill pill-pink', '⛔', 'Inactive'],
};
/** "on_break" -> "On break" */
export const statusLabel = (status) => STATUSES[status]?.[2] || String(status || '');
export function statusPill(status) {
  const [cls, emoji, word] = STATUSES[status] || ['pill pill-sky', 'ℹ️', statusLabel(status)];
  return pill(cls, emoji, word);
}

/** A pill: pill('pill pill-sky', 'ℹ️', 'Info') */
export function pill(cls, emoji, ...text) {
  return h('span', { class: cls }, emoji ? h('span', { 'aria-hidden': 'true' }, emoji) : null, ...text);
}

// ---------------------------------------------------------------------
//  Building blocks for pages
// ---------------------------------------------------------------------
/** Page title with optional back link, subtitle and buttons on the right. */
export function pageHead(title, { subtitle = '', actions = null, back = null, eyebrow = '' } = {}) {
  return h('header', { class: 'page-head' },
    h('div', { class: 'page-head-text' },
      back ? h('a', { class: 'back-link', href: back.href }, icon('chevronLeft', { size: 18 }), back.label) : null,
      eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
      h('h1', {}, title),
      subtitle ? h('p', { class: 'subtitle' }, subtitle) : null),
    actions ? h('div', { class: 'page-actions' }, actions) : null);
}

/** Friendly "nothing here yet" box. */
/** Centred page for log in, sign up and similar short forms. */
export function authPage({ iconName = 'heart', title, text, wide = false }, ...content) {
  return h('div', { class: `auth ${wide ? 'auth-wide' : ''}` },
    h('div', { class: 'auth-head' },
      h('div', { class: 'auth-mark', 'aria-hidden': 'true' }, icon(iconName, { size: 26 })),
      h('h1', {}, title),
      text ? h('p', {}, text) : null),
    ...content);
}
export function emptyState(iconName, title, text = '', action = null) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(iconName, { size: 28 })),
    h('p', { class: 'empty-title' }, title),
    text ? h('p', { class: 'empty-text' }, text) : null,
    action);
}

/** Grey placeholder shapes shown while a page loads. */
export function skeleton() {
  return h('div', { class: 'skeleton' },
    h('p', { class: 'sr-only', role: 'status' }, 'Loading…'),
    h('div', { class: 'sk sk-title', 'aria-hidden': 'true' }),
    h('div', { class: 'sk sk-line', 'aria-hidden': 'true' }),
    h('div', { class: 'sk-grid', 'aria-hidden': 'true' },
      h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' })));
}

/** Initials for an avatar circle: "Siti Aminah" -> "SA". */
export function initials(name) {
  const words = String(name || '').trim().split(/\s+/)
    .map((w) => (w.match(/\p{L}|\p{N}/u) || [''])[0]).filter(Boolean);
  if (words.length === 0) return '?';
  return (words.length === 1 ? words[0] : words[0] + words[words.length - 1]).toUpperCase();
}
export function avatar(name, size = 'md') {
  return h('span', { class: `avatar avatar-${size}`, 'aria-hidden': 'true' }, initials(name));
}

/** A number tile: statTile('book', 'Lessons done', '3 / 6', 'lime') */
export function statTile(iconName, label, value, tone = 'brand', extra = null) {
  return h('div', { class: 'card stat' },
    h('span', { class: `stat-icon tone-${tone}` }, icon(iconName, { size: 20 })),
    h('span', { class: 'stat-value' }, String(value)),
    h('span', { class: 'stat-label' }, label),
    extra);
}

// ---------------------------------------------------------------------
//  Messages
// ---------------------------------------------------------------------
let toastTimer;
/** Short message at the bottom of the screen. kind = info | ok | error */
export function toast(message, kind = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.className = `toast toast-${kind}`;
  mount(el, icon(kind === 'error' ? 'alert' : kind === 'ok' ? 'checkCircle' : 'info', { size: 20 }), h('span', {}, message));
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 6000 : 4000);
}

/** A box inside a page: kind = info | ok | warn | error. */
export function notice(kind, ...children) {
  const iconName = { info: 'info', ok: 'checkCircle', warn: 'alert', error: 'alert' }[kind] || 'info';
  return h('div', { class: `notice notice-${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    icon(iconName, { size: 20, className: 'notice-icon' }),
    h('div', { class: 'notice-body' }, ...children));
}

/** Turn a Supabase/JS error into a short friendly sentence. */
export function errText(error) {
  if (!error) return 'Something went wrong. Please try again.';
  const msg = String(error.message || error);
  if (/AbortError|TimeoutError|timed? ?out|aborted/i.test(msg)) {
    return 'The server is taking too long to answer. Check your internet connection and try again.';
  }
  if (/Failed to fetch|NetworkError|Load failed|Network request failed/i.test(msg)) {
    return navigator.onLine === false
      ? 'You are offline. Connect to the internet and try again.'
      : 'Cannot reach the server. Check your internet connection and try again.';
  }
  if (/JWT|session/i.test(msg) && /expired|missing|invalid/i.test(msg)) return 'Your login has expired. Please log in again.';
  if (/row-level security|permission denied/i.test(msg)) return 'You do not have permission to do that.';
  if (/rate limit|too many requests/i.test(msg)) return 'Too many tries in a short time. Please wait a few minutes and try again.';
  if (Number(error.status) >= 500 || /<html|<!doctype|Service Unavailable|Bad Gateway|Gateway Time/i.test(msg)) {
    return 'The server is not answering right now. Please try again in a few minutes.';
  }
  return msg.length > 200 ? 'Something went wrong. Please try again.' : msg;
}

/** Extra help when the database has not been updated with the latest schema.sql yet. */
export function schemaHint(error) {
  const msg = String(error?.message || '');
  return /schema cache|does not exist|PGRST20\d/i.test(msg) || ['42P01', '42703', '42883', 'PGRST202', 'PGRST205'].includes(error?.code)
    ? ' The database may need the latest supabase/schema.sql: open the Supabase SQL Editor, paste the whole file and press Run (see SETUP.md).'
    : '';
}

/**
 * Disable a button while an async job runs, so it cannot be double-clicked.
 * If the job crashes, the user sees a friendly message instead of nothing.
 */
export async function busy(button, job) {
  if (button.getAttribute('aria-busy') === 'true') return undefined;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    return await job();
  } catch (err) {
    console.error(err);
    toast(errText(err), 'error');
    return undefined;
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

// ---------------------------------------------------------------------
//  Form helpers
// ---------------------------------------------------------------------
let fieldCounter = 0;
/** A labelled input. Returns { wrap, input }. Password inputs get a Show button. */
export function field(label, inputAttrs = {}, hint = '') {
  const id = inputAttrs.id || `f${++fieldCounter}`;
  const tag = inputAttrs.tag || 'input';
  const attrs = { ...inputAttrs, id };
  delete attrs.tag;
  const hintId = hint ? `${id}-hint` : null;
  if (hintId) attrs['aria-describedby'] = hintId;
  const input = h(tag, attrs);
  let control = input;
  if (attrs.type === 'password') {
    const toggle = h('button', { type: 'button', class: 'reveal', 'aria-label': 'Show password', 'aria-pressed': 'false', 'aria-controls': id },
      icon('eye', { size: 20 }));
    toggle.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      mount(toggle, icon(show ? 'eyeOff' : 'eye', { size: 20 }));
    });
    control = h('div', { class: 'input-wrap' }, input, toggle);
  }
  const wrap = h('div', { class: 'field' },
    h('label', { for: id }, label, inputAttrs.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    hint ? h('p', { class: 'hint', id: hintId }, hint) : null,
    control);
  return { wrap, input };
}

/** A date box (the phone opens its calendar) with the chosen day written in
 *  words under it, e.g. "1 Aug 2021 · 5 years ago": phones write dates in
 *  different orders, and 08/01/2021 could be read as 8 January. */
export function dateField(label, inputAttrs = {}, hint = '') {
  const f = field(label, { ...inputAttrs, type: 'date' }, hint);
  const words = h('p', { class: 'hint date-words', 'aria-live': 'polite' });
  const paint = () => {
    const v = f.input.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) words.textContent = '';
    else if (v > myDateInput()) words.textContent = `${fmtDate(v)}: that day is still to come`;
    else {
      const ago = howLong(v);
      words.textContent = `${fmtDate(v)} · ${ago === '0 days' ? 'today' : `${ago} ago`}`;
    }
  };
  f.input.addEventListener('input', paint);
  f.input.addEventListener('change', paint);
  paint();
  f.wrap.append(words);
  return f;
}

/** A <select> with options [{ value, label }]. */
export function select(options, value) {
  return options.map((o) => h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label));
}

// ---------------------------------------------------------------------
//  Dialogs (native <dialog>: keyboard and screen-reader friendly)
// ---------------------------------------------------------------------
let dialogCounter = 0;

/** Modal window. Returns the dialog; call .close() to remove it. */
export function openDialog(title, ...content) {
  const titleId = `dlg-title-${++dialogCounter}`;
  const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': titleId },
    h('div', { class: 'dialog-head' },
      h('h2', { id: titleId }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('close'))),
    h('div', { class: 'dialog-body' }, ...content));
  // Tap on the dark background closes it too.
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

/**
 * Ask the user to confirm. Returns a Promise<boolean>:
 *   if (!(await confirmBox('Delete this?', { danger: true, ok: 'Delete' }))) return;
 */
export function confirmBox(message, { title = 'Are you sure?', ok = 'Yes, continue', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    const n = ++dialogCounter;
    let answer = false;
    const okBtn = h('button', { type: 'button', class: `btn ${danger ? 'btn-danger' : ''}` }, ok);
    const cancelBtn = h('button', { type: 'button', class: 'btn btn-outline' }, cancel);
    const dlg = h('dialog', { class: 'dialog dialog-confirm', role: 'alertdialog', 'aria-labelledby': `cf-t-${n}`, 'aria-describedby': `cf-m-${n}` },
      h('div', { class: 'dialog-body' },
        h('div', { class: `confirm-icon ${danger ? 'is-danger' : ''}` }, icon(danger ? 'alert' : 'info', { size: 24 })),
        h('h2', { id: `cf-t-${n}` }, title),
        h('p', { id: `cf-m-${n}`, class: 'pre' }, message),
        h('div', { class: 'dialog-actions' }, cancelBtn, okBtn)));
    okBtn.addEventListener('click', () => { answer = true; dlg.close(); });
    cancelBtn.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
    document.body.append(dlg);
    dlg.showModal();
    cancelBtn.focus();
  });
}
