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

/**
 * The current state, refreshed after every login/logout:
 *   session  - Supabase session or null
 *   profile  - the user's own row from public.profiles (or null)
 *   aal      - { currentLevel, nextLevel } for two-factor login
 *   error    - set when the profile could not be loaded (e.g. no internet)
 */
export const state = { session: null, profile: null, aal: null, error: null };

export async function refreshState() {
  if (!sb) return state;
  state.error = null;
  const { data: { session }, error: sessionError } = await sb.auth.getSession();
  state.session = session;
  state.profile = null;
  state.aal = null;
  if (!session) {
    if (sessionError) state.error = sessionError;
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
export const isActive = () => state.profile?.status === 'active';
export const isAdminRole = () => ['admin', 'owner'].includes(state.profile?.role) && isActive();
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
