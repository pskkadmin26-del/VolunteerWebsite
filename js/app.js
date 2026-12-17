// =====================================================================
//  App start-up, navigation and the hash router.
//  Routes look like  #/home  #/learn  #/quiz/5  #/admin/quiz/5/results
//  (the part after # never reaches GitHub Pages, so refresh never 404s).
// =====================================================================
import { CONFIG } from '../config.js';
import { h, mount, notice, toast, skeleton, avatar, extLink, errText } from './ui.js';
import { icon } from './icons.js';
import {
  sb, libraryLoaded, isConfigured, state, refreshState, isLoggedIn, isActive, isAdmin, isAdminRole, isOwner,
  adminNeedsCode, adminNeeds2fa,
} from './supabase.js';
import * as pub from './pages/public.js';
import * as vol from './pages/volunteer.js';
import * as adm from './pages/admin.js';
import * as quizAdmin from './pages/admin-quizzes.js';
import * as badgeAdmin from './pages/admin-badges.js';
import * as mfa from './pages/mfa.js';

// access: 'public' (anyone), 'guest' (logged out only), 'user' (any logged-in),
//         'active' (active volunteers and admins), 'admin' (admins + owner), 'owner'
// nav: which menu item to highlight on this page.
const ROUTES = [
  { path: 'home', title: 'Home', access: 'public', render: pub.home, wide: true },
  { path: 'register', title: 'Join us', access: 'guest', render: pub.register },
  { path: 'login', title: 'Log in', access: 'guest', render: pub.login },
  { path: 'forgot', title: 'Forgot password', access: 'guest', render: pub.forgot },
  { path: 'reset-password', title: 'New password', access: 'user', render: pub.resetPassword },
  { path: 'status', title: 'My account', access: 'user', render: vol.statusPage },
  { path: 'mfa', title: 'Two-factor login', access: 'user', render: mfa.page },
  { path: 'profile', title: 'My profile', access: 'active', render: vol.profile },
  { path: 'learn', title: 'Learn', access: 'active', render: vol.learn },
  { path: 'quizzes', title: 'Quizzes', access: 'active', render: vol.quizzes },
  { path: 'quiz/:id', title: 'Quiz', access: 'active', render: vol.takeQuiz, nav: 'quizzes' },
  { path: 'announcements', title: 'Announcements', access: 'active', render: vol.announcements },
  { path: 'admin', title: 'Dashboard', access: 'admin', render: adm.dashboard },
  { path: 'admin/volunteers', title: 'Volunteers', access: 'admin', render: adm.volunteers },
  { path: 'admin/lessons', title: 'Lessons', access: 'admin', render: adm.lessons },
  { path: 'admin/announcements', title: 'Announcements', access: 'admin', render: adm.announcements },
  { path: 'admin/quizzes', title: 'Quizzes', access: 'admin', render: quizAdmin.list },
  { path: 'admin/quiz/:id', title: 'Quiz builder', access: 'admin', render: quizAdmin.builder, nav: 'admin/quizzes' },
  { path: 'admin/quiz/:id/results', title: 'Quiz results', access: 'admin', render: quizAdmin.results, nav: 'admin/quizzes' },
  { path: 'admin/badges', title: 'Badges', access: 'admin', render: badgeAdmin.page },
  { path: 'admin/team', title: 'Admin team', access: 'owner', render: adm.team },
];

function matchRoute(hash) {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (parts.length === 0) parts.push('home');
  for (const r of ROUTES) {
    const rp = r.path.split('/');
    if (rp.length !== parts.length) continue;
    const params = {};
    const ok = rp.every((seg, i) => {
      if (seg.startsWith(':')) {
        try { params[seg.slice(1)] = decodeURIComponent(parts[i]); } catch { return false; }
        return true;
      }
      return seg === parts[i];
    });
    if (ok) return { route: r, params };
  }
  return null;
}

export function go(path) {
  if (location.hash === `#/${path}`) render();
  else location.hash = `#/${path}`;
}

/** Where to send someone after login, or when they open a page they can't use. */
function homeFor() {
  if (!isLoggedIn()) return 'home';
  if (adminNeeds2fa()) return 'mfa';
  if (isAdmin()) return 'admin';
  if (isActive()) return 'profile';
  return 'status';
}

// ---------------------------------------------------------------------
//  Menus. One list of links feeds the top bar (laptop), the side menu
//  (admins on laptop), the slide-out menu and the bottom tab bar (phone).
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);

function navModel() {
  if (!isLoggedIn()) return { groups: [], tabs: [] };
  const volunteerLinks = [
    { path: 'profile', label: 'My profile', icon: 'user', tab: 'Profile' },
    { path: 'learn', label: 'Learn', icon: 'book', tab: 'Learn' },
    { path: 'quizzes', label: 'Quizzes', icon: 'quiz', tab: 'Quizzes' },
    { path: 'announcements', label: 'Announcements', icon: 'bell', tab: 'News' },
  ];
  if (adminNeeds2fa()) {
    const label = adminNeedsCode() ? 'Enter 2FA code' : 'Set up 2FA';
    return { groups: [{ items: [{ path: 'mfa', label, icon: 'shield' }] }], tabs: [] };
  }
  if (isAdmin()) {
    const manage = [
      { path: 'admin', label: 'Dashboard', icon: 'grid', tab: 'Dashboard' },
      { path: 'admin/volunteers', label: 'Volunteers', icon: 'users', tab: 'Volunteers' },
    ];
    if (isOwner()) manage.push({ path: 'admin/team', label: 'Admin team', icon: 'crown' });
    const content = [
      { path: 'admin/lessons', label: 'Lessons', icon: 'edit' },
      { path: 'admin/announcements', label: 'Announcements', icon: 'bell', tab: 'Posts' },
      { path: 'admin/quizzes', label: 'Quizzes', icon: 'quiz', tab: 'Quizzes' },
      { path: 'admin/badges', label: 'Badges', icon: 'award' },
    ];
    // What volunteers see, so admins can check their lessons and quizzes.
    const asVolunteer = volunteerLinks.filter((l) => l.path !== 'profile').map((l) => ({ ...l, tab: undefined }));
    return {
      sidebar: true,
      groups: [
        { label: 'Manage', items: manage },
        { label: 'Content', items: content },
        { label: 'Volunteer view', items: asVolunteer },
        { label: 'My account', items: [
          { path: 'profile', label: 'My profile', icon: 'user' },
          // Only the owner uses two-factor login.
          ...(isOwner() ? [{ path: 'mfa', label: 'Two-factor login', icon: 'shield' }] : []),
        ] },
      ],
      tabs: [...manage, ...content].filter((l) => l.tab),
    };
  }
  if (isActive()) return { groups: [{ items: volunteerLinks }], tabs: volunteerLinks };
  return { groups: [{ items: [{ path: 'status', label: 'My account', icon: 'user' }] }], tabs: [] };
}

function navLink(item, current, cls) {
  return h('a', { class: cls, href: `#/${item.path}`, 'aria-current': current === item.path ? 'page' : null },
    icon(item.icon, { size: 20 }), h('span', {}, item.label));
}

function navGroups(model, current) {
  return model.groups.map((g) => h('div', { class: 'nav-group' },
    g.label ? h('p', { class: 'nav-group-label' }, g.label) : null,
    h('ul', { class: 'nav-list' }, g.items.map((it) => h('li', {}, navLink(it, current, 'nav-link'))))));
}

function renderBrand() {
  const brand = $('brand');
  if (CONFIG.LOGO_URL) {
    mount(brand, h('img', { src: CONFIG.LOGO_URL, alt: CONFIG.ORG_NAME, class: 'logo-img' }));
  } else {
    mount(brand,
      h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, icon('heart', { size: 20 })),
      h('span', { class: 'brand-text' },
        h('span', { class: 'brand-name' }, CONFIG.ORG_NAME),
        h('span', { class: 'brand-sub' }, 'Volunteer Portal')));
  }
}

function renderFooter() {
  const contact = [];
  if (CONFIG.CONTACT_WHATSAPP) {
    const digits = String(CONFIG.CONTACT_WHATSAPP).replace(/\D/g, '');
    if (digits) contact.push(extLink(`https://wa.me/${digits}`, 'WhatsApp us', { class: 'footer-link' }));
  }
  if (CONFIG.CONTACT_EMAIL) contact.push(h('span', { class: 'footer-text' }, icon('mail', { size: 16 }), ' ', CONFIG.CONTACT_EMAIL));
  mount($('footer'),
    h('div', { class: 'footer-inner' },
      h('div', { class: 'footer-brand' },
        h('span', { class: 'brand-mark small', 'aria-hidden': 'true' }, icon('heart', { size: 16 })),
        h('span', {}, CONFIG.ORG_NAME)),
      contact.length ? h('div', { class: 'footer-contact' }, contact) : null,
      h('p', { class: 'footer-copy' }, `© ${new Date().getFullYear()} ${CONFIG.ORG_NAME}. All rights reserved.`)));
}

function renderChrome(current) {
  const model = navModel();
  const loggedIn = isLoggedIn();
  const flat = model.groups.flatMap((g) => g.items);
  document.body.classList.toggle('has-sidebar', Boolean(model.sidebar));
  document.body.classList.toggle('has-tabbar', model.tabs.length > 0);

  // Top bar links (laptop, volunteers only; admins use the side menu).
  mount($('topnav'), model.sidebar ? null : flat.length > 1 ? flat.map((it) => navLink(it, current, 'topnav-link')) : null);

  // Right side of the top bar.
  const end = $('appbar-end');
  if (!loggedIn) {
    mount(end,
      current === 'login' ? null : h('a', { class: 'btn btn-appbar-ghost', href: '#/login' }, 'Log in'),
      current === 'register' ? null : h('a', { class: 'btn btn-appbar', href: '#/register' }, 'Join us'));
  } else {
    const p = state.profile;
    mount(end,
      p ? h('a', { class: 'user-chip', href: `#/${adminNeeds2fa() ? 'mfa' : isActive() ? 'profile' : 'status'}`, title: 'My profile' },
        avatar(p.full_name, 'sm'), h('span', { class: 'user-chip-name' }, (p.full_name || p.email || '').split(' ')[0])) : null,
      h('button', { class: 'btn btn-appbar-ghost logout-wide', type: 'button', onclick: logout }, icon('logout', { size: 18 }), 'Log out'),
      h('button', {
        class: 'icon-btn menu-btn', type: 'button', id: 'menu-btn', 'aria-label': 'Open menu',
        'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: openDrawer,
      }, icon('menu', { size: 24 })));
  }

  // Side menu (admins on laptop).
  const sidebar = $('sidebar');
  sidebar.hidden = !model.sidebar;
  mount(sidebar, model.sidebar ? navGroups(model, current) : null);

  // Bottom tab bar (phones).
  const tabbar = $('tabbar');
  tabbar.hidden = model.tabs.length === 0;
  mount(tabbar, model.tabs.map((t) => h('a', { class: 'tab', href: `#/${t.path}`, 'aria-current': current === t.path ? 'page' : null },
    h('span', { class: 'tab-icon' }, icon(t.icon, { size: 22 })), h('span', { class: 'tab-label' }, t.tab))));

  // Slide-out menu content (built now, opened by the menu button).
  const drawer = $('drawer');
  const p = state.profile;
  mount(drawer, h('div', { class: 'drawer-inner' },
    h('div', { class: 'drawer-head' },
      p ? h('div', { class: 'drawer-user' }, avatar(p.full_name, 'md'),
        h('div', {}, h('strong', {}, p.full_name || p.email || ''), h('span', { class: 'small muted block' }, p.email || ''))) : h('span', {}),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close menu', onclick: () => drawer.close() }, icon('close'))),
    h('nav', { 'aria-label': 'Menu' }, navGroups(model, current)),
    h('div', { class: 'drawer-foot' },
      h('button', { class: 'nav-link nav-button', type: 'button', onclick: logout }, icon('logout'), h('span', {}, 'Log out')))));
}

function openDrawer() {
  const drawer = $('drawer');
  if (drawer.open) return;
  drawer.showModal();
  $('menu-btn')?.setAttribute('aria-expanded', 'true');
}

function renderNetwork() {
  const bar = $('netbar');
  if (navigator.onLine === false) {
    mount(bar, h('div', { class: 'banner-inner' }, icon('wifiOff', { size: 20 }),
      h('span', {}, 'You are offline. You can keep reading, but nothing can be saved until you are back online.')));
    bar.hidden = false;
  } else {
    bar.hidden = true;
  }
}

async function logout() {
  if ($('drawer').open) $('drawer').close();
  try { await sb.auth.signOut(); } catch (err) { console.error(err); }
  await refreshState().catch(() => {});
  toast('You have logged out.', 'ok');
  go('home');
}

// ---------------------------------------------------------------------
//  Loading indicator: thin bar at the top + grey placeholders if slow.
// ---------------------------------------------------------------------
function progressStart() {
  const bar = $('route-progress');
  bar.classList.remove('done');
  void bar.offsetWidth;              // restart the animation
  bar.classList.add('active');
}
function progressDone() {
  const bar = $('route-progress');
  bar.classList.remove('active');
  bar.classList.add('done');
}

function errorState(title, text, retry) {
  return h('div', { class: 'state-page' },
    h('div', { class: 'state-icon is-error' }, icon('alert', { size: 30 })),
    h('h1', {}, title),
    h('p', { class: 'muted' }, text),
    h('div', { class: 'row-actions center' },
      retry ? h('button', { class: 'btn', type: 'button', onclick: retry }, icon('refresh', { size: 18 }), 'Try again') : null,
      h('a', { class: 'btn btn-outline', href: '#/home' }, 'Go to the home page')));
}

// ---------------------------------------------------------------------
//  Router
// ---------------------------------------------------------------------
let renderCount = 0;

export async function render() {
  const app = $('app');
  const thisRender = ++renderCount;
  const found = matchRoute(location.hash);
  if (!found) { go(homeFor()); return; }
  const { route, params } = found;

  // Logged in, but the profile could not be loaded (e.g. no internet).
  if (isLoggedIn() && !state.profile && state.error) {
    renderChrome('');
    mount(app, errorState('We can\'t reach the volunteer system',
      errText(state.error), () => refreshAndRender()));
    return;
  }

  // Who may see this page? (Cosmetic only: the database enforces the real rules.)
  const allowed = {
    public: true,
    guest: !isLoggedIn(),
    user: isLoggedIn(),
    active: isLoggedIn() && isActive() && !adminNeeds2fa(),
    admin: isAdmin(),
    owner: isOwner(),
  }[route.access];
  if (!allowed) {
    if (isAdminRole() && adminNeeds2fa()) { go('mfa'); return; }
    if (!isLoggedIn() && route.access !== 'guest') { go('login'); return; }
    go(homeFor());
    return;
  }

  document.title = `${route.title} · ${CONFIG.ORG_NAME}`;
  if ($('drawer').open) $('drawer').close();
  const current = route.nav || route.path;
  renderChrome(current);
  document.body.classList.toggle('page-wide', Boolean(route.wide));

  progressStart();
  // Only show grey placeholders if the page takes a moment (avoids flicker).
  const slowTimer = setTimeout(() => { if (thisRender === renderCount) mount(app, skeleton()); }, 180);

  let content;
  try {
    content = await route.render(params, { go, refresh: refreshAndRender });
  } catch (err) {
    console.error(err);
    content = errorState('This page could not be loaded', errText(err), () => render());
  }
  clearTimeout(slowTimer);
  if (thisRender !== renderCount) return;   // the user already moved to another page
  progressDone();

  const page = h('div', { class: 'page page-enter' }, content);
  mount(app, page);
  window.scrollTo(0, 0);
  // Move focus to the page heading for screen-reader and keyboard users.
  const heading = app.querySelector('h1');
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
}

export async function refreshAndRender(path) {
  try {
    await refreshState();
  } catch (err) {
    console.error(err);
    state.error = err;
  }
  if (path) go(path === 'auto' ? homeFor() : path);
  else render();
}

// ---------------------------------------------------------------------
//  Start-up
// ---------------------------------------------------------------------
async function start() {
  // GitHub Pages can't send anti-framing headers, so refuse to run inside
  // someone else's frame (stops "clickjacking" tricks).
  if (window.top !== window.self) {
    document.body.textContent = 'This page cannot be shown inside another site.';
    return;
  }
  renderBrand();
  renderFooter();
  renderNetwork();
  window.addEventListener('online', () => { renderNetwork(); toast('You are back online.', 'ok'); });
  window.addEventListener('offline', renderNetwork);

  const drawer = $('drawer');
  drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.close(); });
  drawer.addEventListener('close', () => $('menu-btn')?.setAttribute('aria-expanded', 'false'));
  $('skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    $('app').focus();
  });

  // Last line of defence: never fail silently.
  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
    toast(errText(e.reason), 'error');
  });

  const app = $('app');
  if (!libraryLoaded) {
    mount(app, errorState('The page did not load properly',
      'Please check your internet connection, then reload the page.', () => location.reload()));
    return;
  }
  if (!isConfigured) {
    mount(app, h('div', { class: 'state-page' },
      h('div', { class: 'state-icon' }, icon('sparkles', { size: 30 })),
      h('h1', {}, 'Almost there'),
      notice('warn', 'Open config.js and fill in SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (see SETUP.md).')));
    return;
  }

  // Links from emails arrive as  https://site/#access_token=...  or  #error=...
  const authError = new URLSearchParams(location.hash.slice(1)).get('error_description');
  let recovering = /type=recovery/.test(location.hash);

  sb.auth.onAuthStateChange((event) => {
    // Don't call Supabase directly inside this callback (the docs warn it can
    // deadlock); schedule the work instead.
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      setTimeout(() => refreshAndRender('reset-password'), 0);
    } else if (event === 'SIGNED_OUT') {
      setTimeout(() => refreshAndRender('home'), 0);
    }
  });

  try {
    await refreshState();     // waits until any email link has been processed
  } catch (err) {
    console.error(err);
    state.error = err;
  }
  window.addEventListener('hashchange', render);

  // Coming back to the app after a while (e.g. phone unlocked): check
  // whether the account changed, such as a pending volunteer being approved.
  let hiddenAt = Date.now();
  const accessKey = () => JSON.stringify([state.session?.user?.id, state.profile?.status, state.profile?.role, state.aal?.currentLevel, state.aal?.nextLevel]);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (Date.now() - hiddenAt < 5 * 60 * 1000) return;
    const before = accessKey();
    try { await refreshState(); } catch { return; }
    if (accessKey() !== before) render();
  });

  if (authError) {
    location.hash = '#/login';
    await render();
    $('app').prepend(notice('error', `That link did not work: ${authError.replace(/\+/g, ' ')}. Please try again.`));
    return;
  }
  if (recovering) { go('reset-password'); return; }
  if (!location.hash || location.hash === '#' || !location.hash.startsWith('#/')) { go(homeFor()); return; }
  render();
}

start();
