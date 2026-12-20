// =====================================================================
//  Supabase connection and "who is logged in" state.
// =====================================================================
import { CONFIG } from '../config.js';

/** True when the supabase-js file (js/vendor/...) loaded. */
export const libraryLoaded = typeof window.supabase?.createClient === 'function';

export const isConfigured =
  !CONFIG.SUPABASE_URL.includes('YOUR-PROJECT-REF') && !CONFIG.SUPABASE_PUBLISHABLE_KEY.includes('REPLACE_ME');

// Give up on a request after 30 seconds, so a bad mobile connection shows a
// clear message instead of a page that spins for ever.
const REQUEST_TIMEOUT_MS = 30000;

function fetchWithTimeout(input, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), REQUEST_TIMEOUT_MS);
  const outer = init.signal;
  if (outer) {
    if (outer.aborted) controller.abort(outer.reason);
    else outer.addEventListener('abort', () => controller.abort(outer.reason), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

// window.supabase comes from js/vendor/supabase-2.120.1.js (loaded by index.html).
export const sb = libraryLoaded && isConfigured
  ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,   // handles email-confirm and password-reset links
      },
      global: { fetch: fetchWithTimeout },
    })
  : null;

/** Used until the settings row has loaded (or when it cannot be loaded). */
export const DEFAULT_SETTINGS = Object.freeze({
  contact_whatsapp: '', contact_email: '',
  allow_on_break: false, allow_inactive: false,
  signups_open: true, signups_closed_message: '', ask_start_date: true,
  // "Why join us" on the front page. null = the original words (js/why-join.js).
  why_show: true, why_label: null, why_title: null, why_intro: null,
  why_1_icon: null, why_1_title: null, why_1_text: null,
  why_2_icon: null, why_2_title: null, why_2_text: null,
  why_3_icon: null, why_3_title: null, why_3_text: null,
});

/**
 * The current state, refreshed after every login/logout:
 *   session  - Supabase session or null
 *   profile  - the user's own row from public.profiles (or null)
 *   aal      - { currentLevel, nextLevel } for two-factor login
 *   settings - the website settings (Settings page): contact, switches...
 *   error    - set when the profile could not be loaded (e.g. no internet)
 */
export const state = { session: null, profile: null, aal: null, settings: { ...DEFAULT_SETTINGS }, error: null };

const settingsListeners = new Set();
/** Run fn() whenever the settings change (the footer uses this). */
export function onSettingsChange(fn) { settingsListeners.add(fn); }

/** Keep the known settings columns from a settings row. */
export function applySettings(row) {
  if (!row) return;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const value = row[key];
    if (value === undefined) continue;
    if (value === null && DEFAULT_SETTINGS[key] !== null) continue;   // keep the default
    state.settings[key] = value;
  }
  for (const fn of settingsListeners) {
    try { fn(); } catch (err) { console.error(err); }
  }
}

/** Load the website settings. Anyone may read them; on any error the
 *  defaults stay (switches off, sign-ups open, no contact shown). */
async function loadSettings() {
  try {
    const { data, error } = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
    if (!error) applySettings(data);
  } catch { /* keep the defaults */ }
}

/** The "Need help?" WhatsApp link from the Settings page, or null. */
export function helpWhatsAppUrl() {
  const digits = String(state.settings.contact_whatsapp || '').replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15 ? `https://wa.me/${digits}` : null;
}

export async function refreshState() {
  if (!sb) return state;
  state.error = null;
  const settingsLoaded = loadSettings();   // at the same time as the login check
  const { data: { session }, error: sessionError } = await sb.auth.getSession();
  state.session = session;
  state.profile = null;
  state.aal = null;
  if (!session) {
    if (sessionError) state.error = sessionError;
    await settingsLoaded;
    return state;
  }

  // RLS lets everyone read their OWN profile (even when pending, on a break or inactive).
  const { data: profile, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  state.profile = profile || null;
  if (error) state.error = error;

  if (profile?.role === 'admin' || profile?.role === 'owner') {
    const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    state.aal = data || null;
  }
  await settingsLoaded;
  return state;
}

/**
 * Reads EVERY row of a list, page by page. Supabase sends at most 1000 rows
 * per request (its "Max rows" setting), so long lists, such as lesson ticks
 * for hundreds of volunteers, must be read in pages or they get cut short.
 *
 *   fetchAll('profiles', 'id, full_name', (q) => q.eq('role', 'volunteer').order('id'))
 *
 * `build` adds filters and MUST order by a unique column, so pages don't overlap.
 */
export async function fetchAll(table, columns, build = (q) => q, pageSize = 1000) {
  const rows = [];
  let total = null;
  for (;;) {
    const query = build(sb.from(table).select(columns, total === null ? { count: 'exact' } : {}));
    const { data, error, count } = await query.range(rows.length, rows.length + pageSize - 1);
    if (error) return { data: null, error };
    if (total === null) total = typeof count === 'number' ? count : null;
    rows.push(...data);
    const done = total === null ? data.length < pageSize : rows.length >= total;
    if (done || data.length === 0) return { data: rows, error: null };
  }
}

// Convenience checks. These only decide what to SHOW; the database decides
// what anyone can actually read or change.
export const isLoggedIn = () => Boolean(state.session);
/** May use the website: active, or on a break / inactive while the Settings
 *  page lets them in (the database's is_active() checks the same). */
export const isActive = () => {
  const status = state.profile?.status;
  return status === 'active'
    || (status === 'on_break' && state.settings.allow_on_break === true)
    || (status === 'inactive' && state.settings.allow_inactive === true);
};
/** Admin powers always need the status "active" itself. */
export const isAdminRole = () => ['admin', 'owner'].includes(state.profile?.role) && state.profile?.status === 'active';
const codeEnteredThisLogin = () => state.aal?.currentLevel === 'aal2';
/** The owner ALWAYS needs two-factor login: true until they have set it up. */
export const ownerNeeds2faSetup = () =>
  isAdminRole() && state.profile?.role === 'owner' && state.aal?.nextLevel !== 'aal2' && !codeEnteredThisLogin();
/** Has an authenticator app, but has not typed a code in this login yet.
 *  (Helper admins only get here if they already had an app on their account.) */
export const adminNeedsCode = () =>
  isAdminRole() && state.aal?.nextLevel === 'aal2' && !codeEnteredThisLogin();
/** Must finish two-factor login before the admin pages work. */
export const adminNeeds2fa = () => ownerNeeds2faSetup() || adminNeedsCode();
/** Admin with full access right now. */
export const isAdmin = () => isAdminRole() && !adminNeeds2fa();
/** The one owner (super admin), with full access right now. */
export const isOwner = () => isAdmin() && state.profile?.role === 'owner';
