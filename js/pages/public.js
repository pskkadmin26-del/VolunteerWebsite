// =====================================================================
//  Public pages: Home, Register, Login, Forgot password, New password.
// =====================================================================
import { CONFIG } from '../../config.js';
import { sb, state, refreshState, isActive, adminNeeds2fa } from '../supabase.js';
import { h, field, dateField, notice, errText, busy, fmtNumber, authPage, myDateInput, START_MIN } from '../ui.js';
import { icon } from '../icons.js';
import { captchaBox } from '../captcha.js';
import { badgeSvg } from '../badges.js';
import { W } from '../words.js';
import { placePicker, loadAreaLists } from '../areas.js';

const signupsOpen = () => state.settings.signups_open !== false;
const CLOSED_TEXT = 'Sign-ups are closed right now. Please check again later.';

/** Shown instead of the sign-up form while the Settings page has sign-ups closed. */
function signupsClosed() {
  const message = String(state.settings.signups_closed_message || '').trim() || CLOSED_TEXT;
  return h('div', { class: 'card auth-card state-page' },
    h('div', { class: 'state-icon is-pending' }, icon('lock', { size: 30 })),
    h('h2', {}, 'Sign-ups are closed'),
    h('p', { class: 'pre muted' }, message),
    h('a', { class: 'btn btn-outline', href: '#/login' }, 'I already have an account: log in'));
}


/** The address Supabase email links should come back to (this page, no hash). */
const siteUrl = () => location.origin + location.pathname;

/** Centred card layout used by the log-in style pages. */

// ---------------------------------------------------------------------
export async function home() {
  const count = h('strong', {}, '…');
  sb.rpc('active_volunteer_count').then(({ data, error }) => {
    count.textContent = error ? '–' : fmtNumber(data ?? 0);
  });
  const loggedIn = Boolean(state.session);
  const open = signupsOpen();
  const myPage = adminNeeds2fa() ? '#/mfa' : isActive() ? '#/home' : '#/status';

  const step = (n, title, text) => h('div', { class: 'card step' },
    h('span', { class: 'step-num', 'aria-hidden': 'true' }, String(n)), h('h3', {}, title), h('p', {}, text));
  const feature = (iconName, tone, title, text) => h('div', { class: 'card feature' },
    h('div', { class: `feature-icon tone-${tone}` }, icon(iconName, { size: 24 })), h('h3', {}, title), h('p', {}, text));

  return h('div', { class: 'home' },
    h('section', { class: 'hero' },
      h('div', { class: 'hero-inner' },
        h('div', { class: 'hero-copy' },
          h('p', { class: 'hero-eyebrow' }, icon('heart', { size: 16 }), `${W.Person} programme`),
          h('h1', {}, 'Make a real difference with ', h('span', { class: 'hero-highlight' }, CONFIG.ORG_NAME)),
          h('p', { class: 'hero-lead' }, 'Give a few hours when you can, learn new skills on your phone, and earn badges along the way.'),
          h('div', { class: 'hero-actions' },
            loggedIn
              ? h('a', { class: 'btn btn-light btn-lg', href: myPage }, 'Go to my account', icon('arrowRight', { size: 20 }))
              : open ? h('a', { class: 'btn btn-light btn-lg', href: '#/register' }, 'Join the team', icon('arrowRight', { size: 20 })) : null,
            loggedIn ? null : h('a', { class: `btn btn-lg ${open ? 'btn-ghost-light' : 'btn-light'}`, href: '#/login' }, 'Log in')),
          h('p', { class: 'hero-proof' }, h('span', { class: 'pulse-dot', 'aria-hidden': 'true' }), count, h('span', {}, ` active ${W.people} and counting`))),
        heroArt())),

    h('section', { class: 'section' },
      h('div', { class: 'section-head' },
        h('p', { class: 'eyebrow' }, 'How it works'),
        h('h2', {}, 'Start helping in three simple steps'),
        h('p', {}, 'No experience needed. We will guide you all the way.')),
      h('div', { class: 'steps-grid' },
        step(1, 'Register', 'Tell us your name, phone number and area. It takes about two minutes.'),
        step(2, 'Get approved', 'Our admin checks everyone who signs up, so the team stays safe and trusted.'),
        step(3, 'Learn and earn badges', 'Short lessons and quizzes on your phone. Earn a badge for every quiz you finish.'))),

    h('section', { class: 'section' },
      h('div', { class: 'section-head' },
        h('p', { class: 'eyebrow' }, 'Why join us'),
        h('h2', {}, 'Made for busy people'),
        h('p', {}, `Our ${W.people} help out when they can, around work, study and family.`)),
      h('div', { class: 'feature-grid' },
        feature('clock', 'sky', 'Flexible time', 'No fixed schedule. Help out whenever it suits you.'),
        feature('book', 'lime', 'Learn on your phone', 'Short lessons and videos you can finish on the bus or at home.'),
        feature('award', 'yellow', 'Get recognised', 'Collect badges and see how long you have been part of the team.'))),

    loggedIn || !open
      ? h('div', { class: 'home-spacer' })
      : h('section', { class: 'cta-band' },
        h('h2', {}, 'Ready to make a difference?'),
        h('p', {}, 'Registration is free and takes about two minutes.'),
        h('a', { class: 'btn btn-dark btn-lg', href: '#/register' }, 'Join us today', icon('arrowRight', { size: 20 }))));
}

/** Decorative picture for the home page (hidden from screen readers). */
function heroArt() {
  const medal = badgeSvg('trophy', { size: 118 });
  return h('div', { class: 'hero-art', 'aria-hidden': 'true' },
    h('div', { class: 'art-ring r1' }), h('div', { class: 'art-ring r2' }),
    h('div', { class: 'art-medal' }, medal),
    h('div', { class: 'art-card c1' }, badgeSvg('heart', { size: 40 }),
      h('div', {}, h('strong', {}, 'Good Job!'), h('span', {}, 'New badge earned'))),
    h('div', { class: 'art-card c2' }, badgeSvg('star', { size: 40 }),
      h('div', {}, h('strong', {}, 'Nice Work'), h('span', {}, 'Safety quiz · 90%'))),
    h('div', { class: 'art-card c3' },
      h('div', { class: 'row-between' }, h('strong', {}, 'Lessons'), h('span', {}, '4 of 6 done')),
      h('div', { class: 'mini-bar' }, h('span', {}))));
}

// ---------------------------------------------------------------------
export async function register() {
  const title = { iconName: 'userPlus', title: 'Join us', text: 'Fill in this form to sign up. Fields marked * are required.', wide: true };
  if (!signupsOpen()) return authPage({ ...title, text: '' }, signupsClosed());
  const name = field('Full name', { name: 'full_name', required: true, maxlength: 120, autocomplete: 'name' });
  const email = field('Email', { type: 'email', required: true, autocomplete: 'email', maxlength: 200, inputmode: 'email' });
  const password = field('Password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' },
    'At least 8 characters.');
  const phone = field('Phone', { type: 'tel', required: true, maxlength: 30, autocomplete: 'tel', placeholder: '012-345 6789' });
  const place = placePicker({ lists: await loadAreaLists(), required: true });
  const skills = field('Skills (optional)', { tag: 'textarea', rows: 3, maxlength: 1000 }, 'Anything you are good at: cooking, driving, teaching, IT…');

  // New, or already helping? Asked only while the Settings page says so. The
  // database checks the day (and ignores it when the switch is off), and an
  // admin can change it later.
  const askStart = state.settings.ask_start_date !== false;
  const startNew = h('input', { type: 'radio', name: 'start-kind', id: 'start-new', value: 'new', required: true });
  const startOld = h('input', { type: 'radio', name: 'start-kind', id: 'start-old', value: 'existing', required: true });
  const startDate = dateField('When did you start?', { min: START_MIN, max: myDateInput() },
    'Not sure of the exact day? Pick the 1st of the month.');
  const showStartDate = () => {
    startDate.wrap.hidden = !startOld.checked;
    startDate.input.required = startOld.checked;
  };
  startNew.addEventListener('change', showStartDate);
  startOld.addEventListener('change', showStartDate);
  showStartDate();
  const startChoice = h('fieldset', { class: 'field fieldset' },
    h('legend', {}, `Are you new, or already a ${W.person} with us?`, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
    h('div', { class: 'choice-col' },
      h('label', { class: 'choice', for: 'start-new' }, startNew, h('span', {}, 'I’m new')),
      h('label', { class: 'choice', for: 'start-old' }, startOld, h('span', {}, `I’m already a ${W.person}`))));

  const consent = h('input', { type: 'checkbox', id: 'consent', required: true });
  const consentBox = h('div', { class: 'field consent' },
    h('label', { for: 'consent' }, consent, h('span', {}, 'I agree that my details may be used as described below.')),
    h('p', { class: 'hint' }, CONFIG.PRIVACY_NOTE));

  const captcha = captchaBox();
  const msg = h('div', { 'aria-live': 'polite' });
  const button = h('button', { class: 'btn btn-lg btn-block', type: 'submit' }, 'Create my account');

  const section = (iconName, title, ...fields) => h('div', { class: 'form-section' },
    h('h2', { class: 'form-section-title' }, icon(iconName, { size: 20 }), title), ...fields);

  const form = h('form', { class: 'card auth-card form', novalidate: true },
    section('user', 'About you', name.wrap, email.wrap, password.wrap),
    askStart ? section('calendar', 'Your time with us', startChoice, startDate.wrap) : null,
    section('phone', 'How we can reach you', phone.wrap),
    section('mapPin', 'Where you are', place.el),
    section('sparkles', 'How you can help', skills.wrap),
    h('div', { class: 'form-section' }, consentBox, captcha.el, msg, button,
      h('p', { class: 'form-foot' }, 'Already registered? ', h('a', { href: '#/login' }, 'Log in'))));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.replaceChildren();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const where = place.value();
    await busy(button, async () => {
      try {
        const { data, error } = await sb.auth.signUp({
          email: email.input.value.trim(),
          password: password.input.value,
          options: {
            emailRedirectTo: siteUrl(),
            captchaToken: captcha.getToken(),
            // Copied into public.profiles by the database trigger. Role and
            // status are NOT taken from here: the database always sets
            // volunteer / pending.
            data: {
              full_name: name.input.value.trim(),
              phone: phone.input.value.trim(),
              state: where.state,
              area: where.area,
              skills: skills.input.value.trim(),
              consent: consent.checked,
              // Only for people already helping; otherwise it is the day they sign up.
              ...(askStart && startOld.checked ? { started_on: startDate.input.value } : {}),
            },
          },
        });
        if (error) throw error;
        // If email confirmation is on, there is no session yet.
        const mustConfirm = !data.session;
        form.replaceWith(h('div', { class: 'card auth-card state-page' },
          h('div', { class: 'state-icon' }, icon(mustConfirm ? 'mail' : 'checkCircle', { size: 30 })),
          h('h2', {}, mustConfirm ? 'Check your email' : 'Thanks for registering!'),
          mustConfirm
            ? h('p', { class: 'muted' }, 'We have sent you an email. Tap the link in it to confirm your address. Then our admin will approve your account.')
            : h('p', { class: 'muted' }, 'Our admin will check and approve your account. You can log in at any time to see your status.'),
          h('a', { class: 'btn btn-lg', href: mustConfirm ? '#/login' : '#/status' }, mustConfirm ? 'Go to log in' : 'See my status')));
        if (!mustConfirm) await refreshState();
      } catch (err) {
        captcha.reset();
        // The database refuses new accounts while sign-ups are closed
        // (Supabase reports this as "Database error saving new user").
        if (/Database error saving new user/i.test(String(err?.message))) {
          await refreshState().catch(() => {});
          if (!signupsOpen()) { form.replaceWith(signupsClosed()); return; }
          msg.replaceChildren(notice('error', 'We could not create your account. Please check your details and try again.'));
          return;
        }
        msg.replaceChildren(notice('error', errText(err)));
      }
    });
  });

  return authPage(title, form);
}

// ---------------------------------------------------------------------
export async function login(_params, { refresh }) {
  const email = field('Email', { type: 'email', required: true, autocomplete: 'email', inputmode: 'email' });
  const password = field('Password', { type: 'password', required: true, autocomplete: 'current-password' });
  const captcha = captchaBox();
  const msg = h('div', { 'aria-live': 'polite' });
  const button = h('button', { class: 'btn btn-lg btn-block', type: 'submit' }, 'Log in');
  const form = h('form', { class: 'card auth-card form', novalidate: true },
    email.wrap, password.wrap,
    h('p', { class: 'forgot-row' }, h('a', { href: '#/forgot' }, 'Forgot your password?')),
    captcha.el, msg, button,
    signupsOpen() ? h('div', { class: 'divider' }, 'New here?') : null,
    signupsOpen() ? h('a', { class: 'btn btn-outline btn-block', href: '#/register' }, 'Join us') : null);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    msg.replaceChildren();
    await busy(button, async () => {
      try {
        const { error } = await sb.auth.signInWithPassword({
          email: email.input.value.trim(),
          password: password.input.value,
          options: { captchaToken: captcha.getToken() },
        });
        if (error) throw error;
        await refresh('auto');
      } catch (err) {
        captcha.reset();
        const text = /Email not confirmed/i.test(err.message)
          ? 'Please confirm your email first: tap the link in the email we sent you.'
          : /Invalid login/i.test(err.message) ? 'Wrong email or password.' : errText(err);
        msg.replaceChildren(notice('error', text));
      }
    });
  });

  return authPage({ iconName: 'login', title: 'Welcome back', text: 'Log in to your account.' }, form);
}

// ---------------------------------------------------------------------
export async function forgot() {
  const email = field('Email', { type: 'email', required: true, autocomplete: 'email', inputmode: 'email' });
  const captcha = captchaBox();
  const msg = h('div', { 'aria-live': 'polite' });
  const button = h('button', { class: 'btn btn-lg btn-block', type: 'submit' }, 'Send reset link');
  const form = h('form', { class: 'card auth-card form', novalidate: true }, email.wrap, captcha.el, msg, button,
    h('p', { class: 'form-foot' }, h('a', { href: '#/login' }, 'Back to log in')));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    await busy(button, async () => {
      try {
        const { error } = await sb.auth.resetPasswordForEmail(email.input.value.trim(), {
          redirectTo: siteUrl(),
          captchaToken: captcha.getToken(),
        });
        if (error) throw error;
        // Same message whether or not the email exists (don't reveal who is registered).
        msg.replaceChildren(notice('ok', 'If that email is registered, we have sent a reset link. Please check your inbox and spam folder.'));
      } catch (err) {
        captcha.reset();
        msg.replaceChildren(notice('error', errText(err)));
      }
    });
  });

  return authPage({ iconName: 'lock', title: 'Forgot your password?', text: 'Type your email and we will send you a link to choose a new password.' }, form);
}

// ---------------------------------------------------------------------
export async function resetPassword(_params, { refresh }) {
  const pw = field('New password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }, 'At least 8 characters.');
  const pw2 = field('Type it again', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
  const msg = h('div', { 'aria-live': 'polite' });
  const button = h('button', { class: 'btn btn-lg btn-block', type: 'submit' }, 'Save new password');
  const form = h('form', { class: 'card auth-card form', novalidate: true }, pw.wrap, pw2.wrap, msg, button);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (pw.input.value !== pw2.input.value) {
      msg.replaceChildren(notice('error', 'The two passwords are different.'));
      return;
    }
    await busy(button, async () => {
      const { error } = await sb.auth.updateUser({ password: pw.input.value });
      if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
      msg.replaceChildren(notice('ok', 'Your password has been changed.'));
      setTimeout(() => refresh('auto'), 1200);
    });
  });

  return authPage({ iconName: 'lock', title: 'Choose a new password' }, form);
}
