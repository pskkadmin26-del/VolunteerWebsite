// =====================================================================
//  Optional Cloudflare Turnstile CAPTCHA for sign-up, login and password
//  reset. Used only when CONFIG.TURNSTILE_SITE_KEY is filled in AND CAPTCHA
//  protection is turned on in Supabase (see SETUP.md). Supabase checks the
//  token on its server; the browser cannot skip it.
// =====================================================================
import { CONFIG } from '../config.js';
import { h } from './ui.js';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading = null;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load the CAPTCHA. Check your connection.'));
      document.head.append(s);
    });
  }
  return loading;
}

/**
 * Adds a CAPTCHA box to a form. Returns { el, getToken(), reset() }.
 * When CAPTCHA is not configured, el is empty and getToken() returns undefined.
 */
export function captchaBox() {
  const el = h('div', { class: 'captcha' });
  if (!CONFIG.TURNSTILE_SITE_KEY) return { el, getToken: () => undefined, reset() {} };

  let token = '';
  let widgetId = null;
  loadScript().then(() => {
    widgetId = window.turnstile.render(el, {
      sitekey: CONFIG.TURNSTILE_SITE_KEY,
      callback: (t) => { token = t; },
      'expired-callback': () => { token = ''; },
    });
  }).catch((e) => el.append(h('p', { class: 'error-text' }, e.message)));

  return {
    el,
    getToken: () => {
      if (!token) throw new Error('Please complete the "I am human" check.');
      return token;
    },
    reset: () => { token = ''; if (widgetId !== null) window.turnstile.reset(widgetId); },
  };
}
