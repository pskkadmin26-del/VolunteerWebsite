// =====================================================================
//  Two-factor login (authenticator app / TOTP) with Supabase Auth MFA.
//  Only the OWNER needs it: the DATABASE refuses the owner's admin powers
//  unless this login was verified with a code (aal2). See mfa_ok().
//  Helper admins don't need it. (If a helper already has an authenticator
//  app on their account, the database asks them for the code too.)
// =====================================================================
import { sb, state, isAdmin } from '../supabase.js';
import { h, field, notice, errText, busy, authPage } from '../ui.js';

/** Supabase gives the QR code as raw SVG after "data:image/svg+xml;utf-8,".
 *  Encode it, so characters such as "#" cannot cut the picture short. */
function qrSrc(qr) {
  const prefix = 'data:image/svg+xml;utf-8,';
  if (typeof qr !== 'string' || !qr.startsWith(prefix)) return qr;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.slice(prefix.length))}`;
}

function codeForm(onCode, buttonLabel) {
  const code = field('6-digit code from your authenticator app', {
    inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6, required: true,
    class: 'code-input', placeholder: '••••••', spellcheck: 'false',
  });
  const msg = h('div', { 'aria-live': 'polite' });
  const button = h('button', { class: 'btn btn-lg btn-block', type: 'submit' }, buttonLabel);
  const form = h('form', { class: 'form', novalidate: true }, code.wrap, msg, button);
  let running = false;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (running) return;
    const value = code.input.value.replace(/\s/g, '');
    if (!/^\d{6}$/.test(value)) { msg.replaceChildren(notice('error', 'Please type the 6 digits.')); return; }
    msg.replaceChildren();
    running = true;
    busy(button, async () => {
      try {
        const error = await onCode(value);
        if (error) {
          msg.replaceChildren(notice('error', /invalid|expired/i.test(error.message || '')
            ? 'That code is wrong or expired. Try the newest code in the app.' : errText(error)));
          code.input.value = '';
          code.input.focus();
        }
      } finally { running = false; }
    });
  });
  // Keep digits only, and send the form as soon as all 6 are typed.
  code.input.addEventListener('input', () => {
    const digits = code.input.value.replace(/\D/g, '').slice(0, 6);
    if (digits !== code.input.value) code.input.value = digits;
    if (digits.length === 6 && !running) form.requestSubmit?.();
  });
  return form;
}

export async function page(_params, { refresh }) {
  const isOwnerAccount = state.profile?.role === 'owner';
  const { data: factors, error } = await sb.auth.mfa.listFactors();
  if (error) return notice('error', errText(error));
  const verified = (factors.totp || []).filter((f) => f.status === 'verified');

  if (!verified.length && !isOwnerAccount) {
    return authPage({ iconName: 'shield', title: 'Two-factor login', text: '' },
      h('div', { class: 'card auth-card' },
        notice('info', 'Only the owner account uses two-factor login. You don\'t need to set anything up.')));
  }

  // 1) Factor exists: enter a code (or confirm it is on).
  if (verified.length) {
    if (state.aal?.currentLevel === 'aal2') {
      return authPage({ iconName: 'shield', title: 'Two-factor login is on', text: 'This login is verified.' },
        h('div', { class: 'card auth-card stack-sm' },
          notice('ok', 'Each time you log in, you will be asked for a code from your authenticator app.'),
          h('p', { class: 'small muted' }, 'Lost your phone? See "Lost authenticator" in SETUP.md.'),
          isAdmin() ? h('a', { class: 'btn btn-block', href: '#/admin' }, 'Go to the dashboard') : null));
    }
    const factorId = verified[0].id;
    return authPage({ iconName: 'lock', title: 'Enter your code', text: 'Open your authenticator app and type the current code for this site.' },
      h('div', { class: 'card auth-card' }, codeForm(async (code) => {
        const { error: e } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
        if (e) return e;
        await refresh('auto');
        return null;
      }, 'Verify')));
  }

  // 2) The owner has no factor yet: set one up (the admin pages stay
  //    locked until this is done).
  // Remove half-finished set-ups first (allowed for unverified factors).
  for (const f of (factors.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) {
    await sb.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data: enrolled, error: enrollError } = await sb.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}`,
  });
  if (enrollError) {
    return authPage({ iconName: 'shield', title: 'Set up two-factor login', text: '' }, notice('error', errText(enrollError)));
  }

  return authPage({
    iconName: 'shield', title: 'Set up two-factor login', wide: true,
    text: 'The owner account needs a code from your phone before the admin pages open. It takes about two minutes.',
  },
    h('div', { class: 'stack' },
      h('div', { class: 'card auth-card' },
        h('ol', { class: 'steps-list' },
          h('li', {}, 'Install an authenticator app on your phone, e.g. Google Authenticator, Microsoft Authenticator or 2FAS.'),
          h('li', {}, 'In the app, tap "+" and scan this QR code. (Or type the key below.)'),
          h('li', {}, 'Type the 6-digit code the app shows.'))),
      h('div', { class: 'card qr-card' },
        h('img', { src: qrSrc(enrolled.totp.qr_code), alt: 'QR code for your authenticator app', width: 200, height: 200 }),
        h('p', { class: 'small' }, 'Key: ', h('code', { class: 'secret' }, enrolled.totp.secret))),
      h('div', { class: 'card auth-card' }, codeForm(async (code) => {
        const { error: e } = await sb.auth.mfa.challengeAndVerify({ factorId: enrolled.id, code });
        if (e) return e;
        await refresh('mfa');
        return null;
      }, 'Turn on two-factor login')),
      notice('warn', 'After this, every owner login needs a code from this phone. Keep the key above somewhere safe as a backup.')));
}
