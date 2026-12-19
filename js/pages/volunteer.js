// =====================================================================
//  Pages for people who may use the website: Home, My profile, Learn,
//  Quizzes, Take a quiz, Announcements. Plus the status page for pending,
//  on-break and inactive accounts.
// =====================================================================
import { sb, state, isActive, helpWhatsAppUrl } from '../supabase.js';
import {
  h, mount, notice, errText, busy, fmtDate, fmtDateTime, daysSince, statusPill, pill, extLink, toast,
  openDialog, confirmBox, pageHead, emptyState, avatar, statTile,
} from '../ui.js';
import { icon } from '../icons.js';
import { badgeSvg } from '../badges.js';
import { W } from '../words.js';
import { placeText } from '../areas.js';
import { linkButton } from '../links.js';

// ---------------------------------------------------------------------
//  Pending, on-break and inactive accounts see only this.
// ---------------------------------------------------------------------
export async function statusPage() {
  const p = state.profile;
  if (!p) {
    return h('div', { class: 'state-page' },
      h('div', { class: 'state-icon is-error' }, icon('alert', { size: 30 })),
      h('h1', {}, 'My account'),
      notice('warn', 'We could not find your account details. Please contact the admin.'));
  }
  const first = (p.full_name || '').split(' ')[0];
  if (p.status === 'pending') {
    return h('div', { class: 'state-page' },
      h('div', { class: 'state-icon is-pending' }, icon('hourglass', { size: 30 })),
      statusPill('pending'),
      h('h1', {}, first ? `Thanks for registering, ${first}!` : 'Thanks for registering!'),
      h('p', { class: 'muted' }, 'Your account is waiting for admin approval. Once you are approved, you can log in here to see lessons, quizzes and announcements.'),
      h('div', { class: 'card' },
        h('h2', { class: 'h3' }, 'What happens next'),
        h('ol', { class: 'timeline' },
          h('li', { class: 'is-done' }, h('span', { class: 'dot' }, icon('check', { size: 16 })),
            h('div', {}, h('strong', {}, 'You registered'), h('span', { class: 'small muted' }, fmtDate(p.created_at)))),
          h('li', { class: 'is-now' }, h('span', { class: 'dot' }, '2'),
            h('div', {}, h('strong', {}, 'The admin checks your details'), h('span', { class: 'small muted' }, 'They may call or message you.'))),
          h('li', {}, h('span', { class: 'dot' }, '3'),
            h('div', {}, h('strong', {}, 'You start learning'), h('span', { class: 'small muted' }, 'Lessons, quizzes, news and badges.'))))));
  }
  // On a break or inactive, but the Settings page lets them use the website.
  if (p.status !== 'pending' && p.status !== 'active' && isActive()) {
    return h('div', { class: 'state-page' },
      h('div', { class: `state-icon ${p.status === 'on_break' ? 'is-break' : 'is-off'}` }, icon(p.status === 'on_break' ? 'pause' : 'userX', { size: 30 })),
      statusPill(p.status),
      h('h1', {}, p.status === 'on_break' ? 'You\'re on a break' : 'Your account is not active'),
      h('p', { class: 'muted' }, 'You can still use the website: lessons, quizzes, announcements and your badges are all there.'),
      h('a', { class: 'btn btn-lg', href: '#/home' }, 'Go to my Home page', icon('arrowRight', { size: 20 })));
  }
  if (p.status === 'on_break') {
    return h('div', { class: 'state-page' },
      h('div', { class: 'state-icon is-break' }, icon('pause', { size: 30 })),
      statusPill('on_break'),
      h('h1', {}, first ? `You're on a break, ${first}` : 'You\'re on a break'),
      h('p', { class: 'muted' }, 'Lessons, quizzes and announcements are paused for now. Your progress, quiz marks and badges are kept safe.'),
      h('div', { class: 'card' },
        h('h2', { class: 'h3' }, 'Ready to come back?'),
        h('p', { class: 'muted' }, 'Contact the admin. Once they make your account active again, everything will be here, just as you left it.')));
  }
  if (p.status === 'inactive') {
    return h('div', { class: 'state-page' },
      h('div', { class: 'state-icon is-off' }, icon('userX', { size: 30 })),
      statusPill('inactive'),
      h('h1', {}, 'Your account is not active right now'),
      h('p', { class: 'muted' }, 'If you would like to join in again, please contact the admin.'));
  }
  return h('div', { class: 'state-page' },
    h('div', { class: 'state-icon' }, icon('checkCircle', { size: 30 })),
    statusPill('active'),
    h('h1', {}, 'You are approved!'),
    h('p', { class: 'muted' }, 'Welcome to the team.'),
    h('a', { class: 'btn btn-lg', href: '#/home' }, 'Go to my Home page', icon('arrowRight', { size: 20 })));
}

// ---------------------------------------------------------------------
//  Home: the start page for everyone who may use the website. It brings
//  together news, progress, lessons, quizzes, badges and files & links.
// ---------------------------------------------------------------------
const NEW_DAYS = 7;          // announcements this new get a "New" tag
const SOON_DAYS = 3;         // quizzes closing this soon get "Closing soon"
const LINKS_SHOWN = 5;       // more links sit behind "Show all"
const SLIDE_MS = 4500;       // the lessons row moves on every 4.5 seconds
const isNew = (value) => daysSince(value) <= NEW_DAYS;
const RAIL_TONES = ['sky', 'lime', 'yellow', 'pink'];
const ANN_HOME = 6;          // Home shows 6 announcements: the pinned ones first, then the newest
const ANN_PER_SLIDE = 3;     // on a phone they sit 3 to a slide; a swipe shows the rest
export const MAX_PINS = 3;   // the database refuses a 4th pinned announcement

/** Pinned announcements first (the newest pin on top), then the newest. */
export function pinnedFirst(list) {
  const time = (value) => (value ? new Date(value).getTime() : 0);
  return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)
    || (a.pinned && b.pinned ? time(b.pinned_at) - time(a.pinned_at) : 0)
    || time(b.created_at) - time(a.created_at)
    || Number(b.id) - Number(a.id));
}

/** "Good morning" before 12 pm, "Good afternoon" until 7 pm, then "Good evening" (Malaysia time). */
function greeting() {
  const hour = new Date(Date.now() + 8 * 3600e3).getUTCHours();
  return hour < 12 ? 'Good morning' : hour < 19 ? 'Good afternoon' : 'Good evening';
}

/** A ring that fills up to show a share (the number beside it says it in words too). */
export function progressRing(done, total, { size = 'md', className = '' } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const R = 52, SW = 12, C = 2 * Math.PI * R;
  const share = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const make = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 120 120', class: 'ring-svg', 'aria-hidden': 'true', focusable: 'false' });
  svg.append(make('circle', { cx: 60, cy: 60, r: R, class: 'ring-track' }));
  if (share > 0) {
    // Round line ends add half the line width at each end, so the arc is
    // drawn that much shorter: what you see matches the number exactly.
    svg.append(make('circle', {
      cx: 60, cy: 60, r: R, class: 'ring-fill',
      'stroke-dasharray': `${Math.max(0, C * share - SW).toFixed(2)} ${C.toFixed(2)}`,
      'stroke-dashoffset': String(-SW / 2), transform: 'rotate(-90 60 60)',
    }));
  }
  return h('span', { class: `ring ring-${size} ${className}`.trim(), 'aria-hidden': 'true' }, svg,
    h('span', { class: 'ring-num' }, h('span', {}, String(Math.round(share * 100)), h('small', {}, '%'))));
}

function secHead(iconName, tone, title, id, link = null) {
  return h('div', { class: 'dash-head' },
    h('h2', { id }, h('span', { class: `sec-icon ${tone}`, 'aria-hidden': 'true' }, icon(iconName, { size: 18 })), title),
    link);
}
const seeAll = (href, text = 'See all', label = null) =>
  h('a', { class: 'see', href, 'aria-label': label }, text, icon('chevronRight', { size: 16 }));
const loadError = (error) => notice('error', errText(error));

/** The sliding row of lesson cards. Moves on by itself, stops for good once touched. */
function lessonRail(lessons, done) {
  const nextId = lessons.find((l) => !done.has(l.id))?.id;
  const cards = lessons.map((l, i) => {
    const isDone = done.has(l.id);
    const isNext = l.id === nextId;
    const video = Boolean(youTubeId(l.video_url || ''));
    const href = `#/learn?open=${l.id}`;
    return h('li', { class: `rail-card${isNext ? ' is-next' : ''}${isDone ? ' is-done' : ''}` },
      h('div', { class: `rail-top ${RAIL_TONES[i % RAIL_TONES.length]}` },
        h('span', { class: 'rail-num' }, `Lesson ${i + 1}`),
        h('span', { class: 'rail-icon', 'aria-hidden': 'true' }, icon(isDone ? 'check' : video ? 'play' : 'book', { size: 22 }))),
      h('div', { class: 'rail-body' },
        h('a', { class: 'rail-title', href }, l.title),
        h('span', { class: 'rail-meta' }, icon(video ? 'play' : 'book', { size: 15 }), video ? 'Video' : 'Reading'),
        h('div', { class: 'rail-foot' },
          isDone ? pill('pill pill-lime', '✅', 'Done') : isNext ? pill('pill pill-sky', '▶️', 'Up next') : pill('pill pill-soft', '📘', 'Not started'),
          isNext ? h('a', { class: 'btn btn-small', href, 'aria-label': `Continue: ${l.title}` }, 'Continue', icon('arrowRight', { size: 16 })) : null)));
  });
  const rail = h('ul', { class: 'rail', 'aria-label': 'Your lessons' }, cards);
  const many = cards.length > 10;
  const dots = many ? null : h('div', { class: 'dots', 'aria-hidden': 'true' }, cards.map(() => h('span')));
  const counter = many ? h('p', { class: 'rail-count', 'aria-hidden': 'true' }) : null;
  const prev = h('button', { class: 'icon-btn rail-btn', type: 'button', 'aria-label': 'Previous lessons' }, icon('chevronLeft', { size: 20 }));
  const next = h('button', { class: 'icon-btn rail-btn', type: 'button', 'aria-label': 'Next lessons' }, icon('chevronRight', { size: 20 }));

  const step = () => (cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : rail.clientWidth);
  const index = () => Math.max(0, Math.min(cards.length - 1, Math.round(rail.scrollLeft / Math.max(1, step()))));
  const atEnd = () => rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 4;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goTo = (i, smooth = true) => {
    const target = Math.max(0, Math.min(cards.length - 1, i));
    rail.scrollTo({ left: cards[target].offsetLeft - cards[0].offsetLeft, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  };
  const paint = () => {
    const at = index();
    if (dots) [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
    if (counter) counter.textContent = `${at + 1} / ${cards.length}`;
    prev.disabled = rail.scrollLeft <= 4;
    next.disabled = atEnd();
  };
  rail.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });

  // Moving by itself: never with "reduce motion", paused while the mouse is
  // over it or the page is hidden, and stopped for good once someone
  // touches, scrolls, clicks or uses the keyboard on it.
  let timer = null, stopped = reduceMotion, hovered = false, shown = false;
  const stop = () => { stopped = true; clearInterval(timer); };
  for (const ev of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'focusin']) rail.addEventListener(ev, stop, { passive: true });
  rail.addEventListener('mouseenter', () => { hovered = true; });
  rail.addEventListener('mouseleave', () => { hovered = false; });
  prev.addEventListener('click', () => { stop(); goTo(index() - 1); });
  next.addEventListener('click', () => { stop(); goTo(atEnd() ? cards.length - 1 : index() + 1); });

  // Once on screen: start at "Up next", then move on every few seconds.
  requestAnimationFrame(() => {
    const start = Math.max(0, lessons.findIndex((l) => l.id === nextId));
    goTo(start, false);
    paint();
    if (stopped || cards.length < 2) return;
    timer = setInterval(() => {
      if (!rail.isConnected) { if (shown) clearInterval(timer); return; }   // the user left the page
      shown = true;
      if (stopped || hovered || document.hidden || rail.scrollWidth <= rail.clientWidth + 4) return;
      goTo(atEnd() ? 0 : index() + 1);
    }, SLIDE_MS);
  });

  return {
    rail, dots, counter, buttons: h('div', { class: 'rail-btns' }, prev, next),
    at: index,
    restore: (i) => requestAnimationFrame(() => { goTo(i, false); paint(); }),
  };
}

/**
 * Arrows and dots under a list that slides sideways on a phone, a few items
 * to a slide. It never moves by itself, so there's time to read. Wider
 * screens show the whole list at once, and the CSS hides these.
 */
function slidePager(list, perSlide, what) {
  const items = list.children;
  const slides = Math.ceil(items.length / perSlide);
  const dots = h('div', { class: 'dots', 'aria-hidden': 'true' },
    Array.from({ length: slides }, (_, i) => h('span', { class: i === 0 ? 'on' : null })));
  const prev = h('button', { class: 'icon-btn rail-btn', type: 'button', 'aria-label': `Previous ${what}`, disabled: true },
    icon('chevronLeft', { size: 20 }));
  const next = h('button', { class: 'icon-btn rail-btn', type: 'button', 'aria-label': `Next ${what}` },
    icon('chevronRight', { size: 20 }));

  const step = () => (items.length > perSlide ? items[perSlide].offsetLeft - items[0].offsetLeft : list.clientWidth);   // one slide
  const atEnd = () => list.scrollLeft >= list.scrollWidth - list.clientWidth - 4;
  const index = () => (atEnd() ? slides - 1 : Math.max(0, Math.min(slides - 1, Math.round(list.scrollLeft / Math.max(1, step())))));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goTo = (i) => list.scrollTo({ left: Math.max(0, Math.min(slides - 1, i)) * step(), behavior: reduceMotion ? 'auto' : 'smooth' });
  const paint = () => {
    const at = index();
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
    prev.disabled = list.scrollLeft <= 4;
    next.disabled = atEnd();
  };
  list.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
  prev.addEventListener('click', () => goTo(index() - 1));
  next.addEventListener('click', () => goTo(index() + 1));
  // Turning the phone, or the page being laid out again, can move the list without a scroll.
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (list.isConnected) paint(); }).observe(list);
  return h('div', { class: 'slide-pager' }, prev, dots, next);
}

function quizRow(q) {
  const closes = new Date(q.closes_at).getTime();
  const opens = new Date(q.opens_at).getTime();
  const now = Date.now();
  const takeable = q.state !== 'submitted' && q.is_open;
  let line, tag = null, cls = '';
  if (q.state === 'submitted') {
    if (q.marks_visible) {
      cls = ' is-marks';
      line = h('span', { class: 'quiz-row-sub' }, 'Your marks are out: ', h('strong', {}, `${q.score} / ${q.max_score}`));
    } else {
      line = h('span', { class: 'quiz-row-sub' }, 'Submitted. Your marks will show here once they are released.');
    }
  } else if (now < opens) {
    line = h('span', { class: 'quiz-row-sub' }, icon('calendar', { size: 15 }), h('span', {}, 'Opens ', h('span', { class: 'nowrap' }, fmtDateTime(q.opens_at))));
  } else if (q.is_open) {
    line = h('span', { class: 'quiz-row-sub' }, icon('calendar', { size: 15 }), h('span', {}, 'Closes ', h('span', { class: 'nowrap' }, fmtDateTime(q.closes_at))));
    if (q.state === 'started') tag = pill('pill pill-sky', 'ℹ️', 'In progress');
    if (closes - now <= SOON_DAYS * 86400e3) tag = pill('pill pill-yellow', '⏳', 'Closing soon');
  } else {
    line = h('span', { class: 'quiz-row-sub' }, 'Closed');
  }
  return h('li', { class: `quiz-row${cls}` },
    h('div', { class: 'quiz-row-text' }, h('span', { class: 'quiz-row-title' }, q.title), line, tag ? h('span', {}, tag) : null),
    takeable ? h('a', { class: 'btn btn-small', href: `#/quiz/${q.quiz_id}`, 'aria-label': `${q.state === 'started' ? 'Continue' : 'Start'}: ${q.title}` },
      q.state === 'started' ? 'Continue' : 'Start') : null);
}

/** Which quizzes to show first: open ones (closing soonest), then coming soon, then results. */
function pickQuizzes(list) {
  const now = Date.now();
  const rank = (q) => (q.state !== 'submitted' && q.is_open ? 0 : q.state !== 'submitted' && now < new Date(q.opens_at).getTime() ? 1
    : q.state === 'submitted' && q.marks_visible ? 2 : q.state === 'submitted' ? 3 : 4);
  return list.filter((q) => rank(q) < 4)
    .sort((a, b) => rank(a) - rank(b) || (rank(a) <= 1 ? new Date(a.closes_at) - new Date(b.closes_at)
      : new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0)))
    .slice(0, 3);
}

export async function home() {
  const p = state.profile;
  const [annRes, linkRes, lessonRes, progressRes, quizRes, badgeRes] = await Promise.all([
    // Pinned ones first (3 at most), then the newest: 6 in all.
    sb.from('announcements').select('id, title, body, created_at, pinned, pinned_at').eq('published', true)
      .order('pinned', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(ANN_HOME),
    sb.from('links').select('id, title, url, note, color').in('audience', ['volunteers', 'both']).eq('published', true)
      .order('position').order('id'),
    sb.from('lessons').select('id, title, video_url').eq('published', true).order('position').order('id'),
    sb.from('lesson_progress').select('lesson_id').eq('user_id', p.id),
    sb.rpc('get_my_quizzes'),
    sb.from('volunteer_badges').select('id, awarded_at, quiz_id, badges(name, design), quizzes(title)', { count: 'exact' })
      .eq('user_id', p.id).order('awarded_at', { ascending: false }).order('id', { ascending: false }).limit(3),
  ]);

  // Hello
  const first = String(p.full_name || '').trim().split(/\s+/)[0];
  const since = p.active_since || p.created_at;
  const hello = h('div', { class: 'dash-hello' },
    h('h1', {}, first ? `${greeting()}, ${first} 👋` : `${greeting()} 👋`),
    h('p', {}, p.status === 'on_break' ? 'You’re on a break, but you can still use the website.'
      : p.status === 'inactive' ? 'Your account is not active, but you can still use the website.'
        : 'Here’s what’s new for you today.'),
    h('div', { class: 'dash-hello-row' }, statusPill(p.status),
      since ? h('span', { class: 'small muted' }, `${W.Person} since ${fmtDate(since)}`) : null));

  // Announcements: the pinned ones first, then the newest, 6 in all. On a
  // phone they sit 3 to a slide (a swipe shows the rest); wider screens show
  // them all at once. "See all" opens every announcement in full.
  const annShown = annRes.error ? [] : pinnedFirst(annRes.data).slice(0, ANN_HOME);
  const annSlides = annShown.length > ANN_PER_SLIDE;
  const annList = h('ul', { class: `ann-list${annSlides ? ' ann-slides' : ''}` }, annShown.map((a) => {
    const fresh = isNew(a.created_at);
    return h('li', { class: `ann${a.pinned ? ' is-pinned' : fresh ? ' is-new' : ''}` },
      h('span', { class: 'ann-title' }, a.title),
      a.body ? h('p', { class: 'ann-body' }, a.body) : null,
      h('div', { class: 'ann-foot' },
        h('span', { class: 'ann-date' }, fmtDate(a.created_at)),
        // One tag at most: "Pinned" wins over "New".
        a.pinned ? pill('pill pill-pinned', '📌', 'Pinned') : fresh ? pill('pill pill-yellow', '✨', 'New') : null));
  }));
  const announcementsSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-ann' },
    secHead('bell', 'sky', 'Announcements', 'home-ann', seeAll('#/announcements', 'See all', 'See all announcements')),
    annRes.error ? loadError(annRes.error)
      : annShown.length === 0 ? h('p', { class: 'muted dash-empty' }, 'No announcements yet. News from the team will show here.')
        : [annList, annSlides ? slidePager(annList, ANN_PER_SLIDE, 'announcements') : null]);

  // Files & links
  let linksSec = null;
  const links = linkRes.error ? [] : linkRes.data.map((l) => ({ l, btn: linkButton(l) })).filter((x) => x.btn);
  if (linkRes.error) {
    linksSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-links' },
      secHead('folder', 'teal', 'Files & links', 'home-links'), loadError(linkRes.error));
  } else if (links.length) {
    const list = h('ul', { class: 'link-list' }, links.map(({ btn }, i) => h('li', { hidden: i >= LINKS_SHOWN }, btn)));
    let more = null;
    if (links.length > LINKS_SHOWN) {
      more = h('button', { class: 'btn btn-outline btn-small link-more', type: 'button', 'aria-expanded': 'false' }, `Show all (${links.length})`);
      more.addEventListener('click', () => {
        const open = more.getAttribute('aria-expanded') !== 'true';
        [...list.children].forEach((li, i) => { li.hidden = !open && i >= LINKS_SHOWN; });
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? 'Show fewer' : `Show all (${links.length})`;
        if (open) list.children[LINKS_SHOWN]?.querySelector('a')?.focus();
      });
    }
    linksSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-links' },
      secHead('folder', 'teal', 'Files & links', 'home-links'), list, more);
  }

  // Progress (two rings)
  const lessons = lessonRes.error ? [] : lessonRes.data;
  const done = new Set(progressRes.error ? [] : progressRes.data.map((r) => r.lesson_id));
  const lessonsDone = lessons.filter((l) => done.has(l.id)).length;
  const quizList = quizRes.error ? [] : quizRes.data;
  const quizzesTaken = quizList.filter((q) => q.state === 'submitted').length;
  const progItem = (label, n, total, sub, empty) => h('div', { class: 'prog-item' },
    progressRing(n, total),
    h('div', { class: 'prog-txt' },
      h('span', { class: 'prog-label' }, label),
      h('span', { class: 'prog-sub' }, total ? sub : empty)));
  const progressSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-progress' },
    secHead('chart', 'teal', 'Your progress', 'home-progress'),
    lessonRes.error || progressRes.error || quizRes.error ? loadError(lessonRes.error || progressRes.error || quizRes.error) : null,
    h('div', { class: 'prog-grid' },
      progItem('Lessons', lessonsDone, lessons.length, `${lessonsDone} of ${lessons.length} finished`, 'No lessons yet'),
      progItem('Quizzes', quizzesTaken, quizList.length, `${quizzesTaken} of ${quizList.length} taken`, 'No quizzes yet')));

  // Lessons row
  let rail = null;
  const lessonSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-lessons' });
  if (lessons.length) {
    rail = lessonRail(lessons, done);
    mount(lessonSec,
      secHead('book', 'lime', 'Your lessons', 'home-lessons', h('div', { class: 'dash-head-end' }, rail.buttons, seeAll('#/learn', 'All', 'All lessons'))),
      rail.rail, rail.dots, rail.counter);
  } else {
    mount(lessonSec, secHead('book', 'lime', 'Your lessons', 'home-lessons'),
      lessonRes.error ? loadError(lessonRes.error) : h('p', { class: 'muted dash-empty' }, 'No lessons yet. New lessons will show here.'));
  }

  // Quizzes
  const shownQuizzes = pickQuizzes(quizList);
  const quizSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-quizzes' },
    secHead('quiz', 'yellow', 'Quizzes', 'home-quizzes', seeAll('#/quizzes', 'See all', 'See all quizzes')),
    quizRes.error ? loadError(quizRes.error)
      : shownQuizzes.length === 0 ? h('p', { class: 'muted dash-empty' }, 'No quizzes right now.')
        : h('ul', { class: 'quiz-rows' }, shownQuizzes.map(quizRow)));

  // Badges (the newest three)
  const badgeCount = badgeRes.count ?? badgeRes.data?.length ?? 0;
  const badgeSec = h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-badges' },
    secHead('award', 'pink', badgeCount ? `Your badges (${badgeCount})` : 'Your badges', 'home-badges',
      badgeCount ? seeAll('#/profile', 'See all', 'See all your badges') : null),
    badgeRes.error ? loadError(badgeRes.error)
      : badgeRes.data.length === 0 ? h('p', { class: 'muted dash-empty' }, 'No badges yet. Take a quiz to earn your first one!')
        : h('ul', { class: 'mini-badges' }, badgeRes.data.map((b) => h('li', { class: 'mini-badge' },
          badgeSvg(b.badges?.design, { size: 58 }),
          h('strong', {}, b.badges?.name || 'Badge'),
          h('span', { class: 'small' }, b.quiz_id ? (b.quizzes?.title || 'Quiz') : 'From the admin')))));

  // Need help? (only when the Settings page has a number or an email)
  const wa = helpWhatsAppUrl();
  const email = String(state.settings.contact_email || '').trim();
  const helpSec = wa || email ? h('section', { class: 'card dash-sec', 'aria-labelledby': 'home-help' },
    h('div', { class: 'help' },
      h('span', { class: 'sec-icon teal', 'aria-hidden': 'true' }, icon('chat', { size: 18 })),
      h('div', { class: 'help-text' },
        h('h2', { id: 'home-help' }, 'Need help?'),
        h('p', {}, wa ? 'Message the admin team on WhatsApp.' : 'Email the admin team.')),
      h('div', { class: 'help-actions' },
        wa ? extLink(wa, 'WhatsApp', { class: 'btn btn-small btn-outline' }) : null,
        email ? h('p', { class: 'help-email' }, icon('mail', { size: 16 }), h('span', {}, email)) : null))) : null;

  // Laptop: two columns. Phone: one column in its own order. The boxes are
  // moved (not copied), so the reading order always matches what you see.
  const left = [announcementsSec, progressSec, lessonSec];
  const right = [quizSec, badgeSec, linksSec, helpSec].filter(Boolean);
  const phoneOrder = [announcementsSec, progressSec, lessonSec, quizSec, badgeSec, linksSec, helpSec].filter(Boolean);
  const grid = h('div', { class: 'dash-grid' });
  const wide = window.matchMedia('(min-width: 1024px)');
  const place = () => {
    if (wide.matches) mount(grid, h('div', { class: 'dash-col' }, left), h('div', { class: 'dash-col' }, right));
    else mount(grid, phoneOrder);
  };
  place();
  const onChange = () => {
    if (!grid.isConnected) { wide.removeEventListener('change', onChange); return; }
    const at = rail ? rail.at() : 0;
    place();
    rail?.restore(at);   // moving the row back to where it was
  };
  wide.addEventListener('change', onChange);

  return h('div', { class: 'dash' }, hello, grid);
}

// ---------------------------------------------------------------------
//  My profile (view only) + My badges
// ---------------------------------------------------------------------
export async function profile() {
  const p = state.profile;
  const [badgeRes, lessonRes, progressRes, quizRes] = await Promise.all([
    sb.from('volunteer_badges')
      .select('id, awarded_at, quiz_id, badges(name, design, description), quizzes(title)')
      .eq('user_id', p.id)
      .order('awarded_at', { ascending: false }),
    sb.from('lessons').select('id').eq('published', true),
    sb.from('lesson_progress').select('lesson_id').eq('user_id', p.id),
    sb.rpc('get_my_quizzes'),
  ]);

  // Numbers for the tiles ('–' if something could not be loaded).
  let lessonsText = '–';
  if (!lessonRes.error && !progressRes.error) {
    const published = new Set(lessonRes.data.map((l) => l.id));
    const done = progressRes.data.filter((r) => published.has(r.lesson_id)).length;
    lessonsText = `${done} / ${published.size}`;
  }
  const quizzesText = quizRes.error ? '–' : String(quizRes.data.filter((q) => q.state === 'submitted').length);
  const badgesText = badgeRes.error ? '–' : String(badgeRes.data.length);

  const rolePill = p.role === 'owner' ? pill('pill pill-sky', '★', 'Owner')
    : p.role === 'admin' ? pill('pill pill-sky', '★', p.title || 'Admin') : null;

  const badgeList = badgeRes.error
    ? notice('error', errText(badgeRes.error))
    : badgeRes.data.length === 0
      ? emptyState('award', 'No badges yet', 'Take a quiz to earn your first badge!',
        h('a', { class: 'btn', href: '#/quizzes' }, 'See quizzes'))
      : h('ul', { class: 'badge-grid' }, badgeRes.data.map((b) =>
        h('li', { class: 'badge-item' },
          badgeSvg(b.badges?.design, { size: 76 }),
          h('strong', {}, b.badges?.name || 'Badge'),
          h('span', { class: 'small' }, b.quiz_id ? (b.quizzes?.title || 'Quiz') : 'Given by admin'),
          h('span', { class: 'small' }, fmtDate(b.awarded_at)))));

  const row = (iconName, label, value) => h('div', { class: 'dl-row' },
    h('dt', {}, icon(iconName, { size: 18 }), label), h('dd', {}, value || '–'));

  return h('div', { class: 'stack' },
    h('section', { class: 'card profile-hero' },
      h('div', { class: 'profile-cover', 'aria-hidden': 'true' }),
      h('div', { class: 'profile-body' },
        avatar(p.full_name, 'xl'),
        h('div', { class: 'profile-name' },
          h('h1', {}, p.full_name || 'My profile'),
          h('div', { class: 'profile-meta' },
            statusPill(p.status), rolePill,
            p.active_since ? h('span', {}, `Active since ${fmtDate(p.active_since)} · ${daysSince(p.active_since)} days`) : null)))),

    h('div', { class: 'stat-grid cols-3' },
      statTile('book', 'Lessons done', lessonsText, 'lime'),
      statTile('quiz', 'Quizzes taken', quizzesText, 'sky'),
      statTile('award', 'Badges earned', badgesText, 'yellow')),

    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'My badges')),
      badgeList),

    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'My details')),
      h('dl', { class: 'dl' },
        row('mail', 'Email', p.email),
        row('phone', 'Phone', p.phone),
        row('mapPin', 'Area', placeText(p)),
        row('sparkles', 'Skills', p.skills),
        row('clock', 'Registered', fmtDate(p.created_at))),
      h('p', { class: 'hint dl-hint' }, 'Need to change something? Please ask the admin.')));
}

// ---------------------------------------------------------------------
//  Learn
// ---------------------------------------------------------------------
/** Returns the 11-character YouTube video id, or null. */
export function youTubeId(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    let id = null;
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) {
      id = u.searchParams.get('v') || (u.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/) || [])[2];
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Embed YouTube safely (privacy-enhanced domain, sandboxed), or a plain link. */
function media(url) {
  if (!url) return null;
  const id = youTubeId(url);
  if (id) {
    return h('div', { class: 'video' },
      h('iframe', {
        src: `https://www.youtube-nocookie.com/embed/${id}`,
        title: 'Lesson video',
        loading: 'lazy',
        allow: 'encrypted-media; picture-in-picture; fullscreen',
        allowfullscreen: true,
        referrerpolicy: 'strict-origin-when-cross-origin',
        sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups',
      }));
  }
  const label = /drive\.google\.com|docs\.google\.com/.test(url) ? 'Open in Google Drive' : 'Open the lesson link';
  return extLink(url, h('span', { class: 'link-card-text' }, icon('file', { size: 20 }), ' ', label), { class: 'link-card' });
}

export async function learn() {
  const [lessonsRes, progressRes] = await Promise.all([
    sb.from('lessons').select('id, title, body, video_url').eq('published', true).order('position').order('id'),
    sb.from('lesson_progress').select('lesson_id').eq('user_id', state.profile.id),
  ]);
  if (lessonsRes.error) return notice('error', errText(lessonsRes.error));
  const done = new Set((progressRes.data || []).map((r) => r.lesson_id));
  const lessons = lessonsRes.data;
  const head = pageHead('Learn', { subtitle: 'Short lessons to help you get started. Tick each one when you finish it.' });
  if (!lessons.length) {
    return h('div', { class: 'stack' }, head,
      emptyState('book', 'No lessons yet', 'New lessons will appear here. Please check back soon.'));
  }

  const summary = h('p', { class: 'progress-text', 'aria-live': 'polite' });
  const pct = h('span', { class: 'progress-pct' });
  const fill = h('div', { class: 'progress-fill' });
  const updateSummary = () => {
    const count = lessons.filter((l) => done.has(l.id)).length;
    summary.textContent = count === lessons.length ? `All ${lessons.length} lessons done. Well done!` : `${count} of ${lessons.length} lessons done`;
    const value = Math.round((count / lessons.length) * 100);
    pct.textContent = `${value}%`;
    fill.style.width = `${value}%`;
  };
  updateSummary();

  // #/learn?open=5 (from the Home page) opens that lesson; otherwise the first one not done.
  const wanted = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('open'));
  const firstOpen = lessons.some((l) => l.id === wanted) ? wanted : lessons.find((l) => !done.has(l.id))?.id;
  const items = lessons.map((l, i) => {
    const box = h('input', { type: 'checkbox', id: `done-${l.id}`, checked: done.has(l.id) });
    const num = h('span', { class: 'lesson-num', 'aria-hidden': 'true' });
    const stateText = h('span', { class: 'small' });
    const item = h('details', { class: 'card lesson', open: l.id === firstOpen });
    const paint = () => {
      const isDone = done.has(l.id);
      item.classList.toggle('is-done', isDone);
      mount(num, isDone ? icon('check', { size: 20 }) : String(i + 1));
      stateText.textContent = isDone ? '✅ Done' : `Lesson ${i + 1}`;
    };
    box.addEventListener('change', async () => {
      box.disabled = true;
      const { error } = box.checked
        ? await sb.from('lesson_progress').insert({ user_id: state.profile.id, lesson_id: l.id })
        : await sb.from('lesson_progress').delete().eq('user_id', state.profile.id).eq('lesson_id', l.id);
      box.disabled = false;
      if (error) { box.checked = !box.checked; toast(errText(error), 'error'); return; }
      if (box.checked) done.add(l.id); else done.delete(l.id);
      paint();
      updateSummary();
      if (box.checked) toast('Nice! Lesson marked as done.', 'ok');
    });
    paint();
    const summaryEl = h('summary', {}, num, h('span', { class: 'lesson-title' }, l.title, stateText), icon('chevronDown', { size: 22, className: 'chev' }));
    if (l.id === wanted) {
      // After the page is on screen: scroll to the lesson and put the keyboard on it.
      requestAnimationFrame(() => {
        if (!item.isConnected) return;
        item.scrollIntoView({ block: 'start' });
        summaryEl.focus({ preventScroll: true });
      });
    }
    mount(item,
      summaryEl,
      h('div', { class: 'lesson-body' },
        l.body ? h('p', { class: 'pre lesson-text' }, l.body) : null,
        media(l.video_url),
        h('label', { class: 'done-toggle', for: `done-${l.id}` }, box, 'I have finished this lesson')));
    return h('li', {}, item);
  });

  return h('div', { class: 'stack' }, head,
    h('section', { class: 'card progress-card' },
      h('div', { class: 'progress-top' }, summary, pct),
      h('div', { class: 'progress-bar', role: 'presentation' }, fill)),
    h('ol', { class: 'lesson-list' }, items));
}

// ---------------------------------------------------------------------
//  Quizzes list
// ---------------------------------------------------------------------
function quizState(q) {
  if (q.state === 'submitted') {
    if (q.marks_visible) return pill('pill pill-lime', '✅', `Done · ${q.score} / ${q.max_score}`);
    return pill('pill pill-sky', 'ℹ️', 'Submitted · marks coming soon');
  }
  const now = Date.now();
  if (now < new Date(q.opens_at).getTime()) return pill('pill pill-sky', 'ℹ️', `Opens ${fmtDateTime(q.opens_at)}`);
  if (!q.is_open) return pill('pill pill-pink', '⏸️', 'Closed');
  if (q.state === 'started') return pill('pill pill-yellow', '⏳', 'In progress');
  return pill('pill pill-yellow', '⏳', 'Not yet');
}

export async function quizzes() {
  const { data, error } = await sb.rpc('get_my_quizzes');
  if (error) return notice('error', errText(error));
  const head = pageHead('Quizzes', { subtitle: 'Check what you have learned. You get one try for each quiz.' });
  if (data.length === 0) return h('div', { class: 'stack' }, head, emptyState('quiz', 'No quizzes yet', 'When the admin adds a quiz, it will appear here.'));
  return h('div', { class: 'stack' }, head,
    h('ul', { class: 'list-plain grid-cards' }, data.map((q) =>
      h('li', { class: 'card quiz-card' },
        h('div', {}, quizState(q)),
        h('h2', {}, q.title),
        q.description ? h('p', { class: 'pre muted clamp' }, q.description) : null,
        h('div', { class: 'meta' },
          h('span', {}, icon('calendar', { size: 16 }), `${fmtDate(q.opens_at)} – ${fmtDate(q.closes_at)}`),
          q.time_limit_minutes ? h('span', {}, icon('clock', { size: 16 }), `${q.time_limit_minutes} min`) : null),
        h('div', { class: 'quiz-card-foot' },
          h('span', { class: 'small muted' }, `Closes ${fmtDateTime(q.closes_at)}`),
          q.state !== 'submitted' && q.is_open
            ? h('a', { class: 'btn btn-small', href: `#/quiz/${q.quiz_id}` }, q.state === 'started' ? 'Continue' : 'Take quiz', icon('arrowRight', { size: 16 }))
            : null)))));
}

// ---------------------------------------------------------------------
//  Take a quiz
// ---------------------------------------------------------------------
const SAVE_DAYS = 14;

export async function takeQuiz({ id }, { go }) {
  const quizId = Number(id);
  const back = { href: '#/quizzes', label: 'All quizzes' };
  const { data: list, error } = await sb.rpc('get_my_quizzes');
  if (error) return notice('error', errText(error));
  const q = list.find((x) => x.quiz_id === quizId);
  if (!q) return h('div', { class: 'stack' }, pageHead('Quiz', { back }), notice('warn', 'This quiz is not available.'));
  if (q.state === 'submitted') return h('div', { class: 'stack' }, pageHead(q.title, { back }), notice('info', 'You have already taken this quiz.'));
  if (!q.is_open) return h('div', { class: 'stack' }, pageHead(q.title, { back }), notice('info', 'This quiz is not open right now.'));

  const page = h('div', { class: 'stack narrow' },
    pageHead(q.title, { back, subtitle: q.description || '' }));

  // Timed quiz that hasn't started: explain first, start on tap.
  if (q.time_limit_minutes && q.state === 'not_started') {
    const startBtn = h('button', { class: 'btn btn-lg', type: 'button' }, 'Start quiz', icon('arrowRight', { size: 20 }));
    const msg = h('div', { 'aria-live': 'polite' });
    startBtn.addEventListener('click', () => busy(startBtn, async () => {
      const { error: e } = await sb.rpc('start_quiz', { p_quiz_id: quizId });
      if (e) { msg.replaceChildren(notice('error', errText(e))); return; }
      go(`quiz/${quizId}`);   // re-open the page: now in progress
    }));
    page.append(h('div', { class: 'card state-page' },
      h('div', { class: 'state-icon is-pending' }, icon('clock', { size: 30 })),
      h('h2', {}, `You have ${q.time_limit_minutes} minutes`),
      h('p', { class: 'muted' }, 'The timer starts when you tap Start, and you get one try. When time runs out, your answers are sent automatically. Make sure your internet connection is good.'),
      msg, startBtn));
    return page;
  }

  // Timed + started: get the deadline from the server (start_quiz is safe to call again).
  let deadline = null;
  if (q.time_limit_minutes) {
    const { data: d, error: e } = await sb.rpc('start_quiz', { p_quiz_id: quizId });
    if (e) return h('div', { class: 'stack' }, pageHead(q.title, { back }), notice('error', errText(e)));
    deadline = new Date(d).getTime();
  }

  const { data: questions, error: qErr } = await sb.from('quiz_questions')
    .select('id, position, question_type, question, option_a, option_b, option_c, option_d, marks')
    .eq('quiz_id', quizId).order('position');
  if (qErr) return h('div', { class: 'stack' }, pageHead(q.title, { back }), notice('error', errText(qErr)));
  if (!questions.length) return h('div', { class: 'stack' }, pageHead(q.title, { back }), notice('info', 'This quiz has no questions yet.'));

  // Keep answers on this phone in case the page reloads or the app is closed.
  const saveKey = `quiz-answers-${state.profile.id}-${quizId}`;
  let answers = {};
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) || 'null');
    if (saved && Date.now() - saved.at < SAVE_DAYS * 86400e3) answers = saved.answers || {};
  } catch { answers = {}; }
  const remember = () => {
    try { localStorage.setItem(saveKey, JSON.stringify({ at: Date.now(), answers })); } catch { /* storage full or blocked */ }
  };

  // Progress + timer bar that stays on screen while scrolling.
  const answeredText = h('span', { class: 'small' });
  const answeredFill = h('div', { class: 'progress-fill' });
  const updateAnswered = () => {
    const n = questions.filter((qq) => answers[qq.id]).length;
    answeredText.textContent = `${n} of ${questions.length} answered`;
    answeredFill.style.width = `${(n / questions.length) * 100}%`;
  };
  const bar = h('div', { class: 'quiz-bar' },
    h('div', { class: 'quiz-bar-progress' }, answeredText, h('div', { class: 'progress-bar', role: 'presentation' }, answeredFill)));

  const form = h('form', { class: 'stack', novalidate: true });
  questions.forEach((qq, i) => {
    const opts = [['A', qq.option_a], ['B', qq.option_b], ['C', qq.option_c], ['D', qq.option_d]].filter(([, t]) => t);
    form.append(h('fieldset', { class: 'card question' },
      h('legend', {}, h('span', { class: 'q-num' }, `Question ${i + 1} of ${questions.length}`,
        qq.marks !== 1 ? h('span', { class: 'pill pill-soft' }, `${qq.marks} marks`) : null)),
      h('p', { class: 'pre q-text' }, qq.question),
      h('div', { class: 'options' }, opts.map(([letter, text]) => {
        const radio = h('input', { type: 'radio', name: `q${qq.id}`, value: letter, checked: answers[qq.id] === letter });
        radio.addEventListener('change', () => {
          answers[qq.id] = letter;
          remember();
          updateAnswered();
        });
        const isTf = qq.question_type === 'truefalse';
        return h('label', { class: 'option' }, radio,
          h('span', { class: 'option-letter', 'aria-hidden': 'true' }, isTf ? (letter === 'A' ? '✓' : '✗') : letter),
          h('span', {}, isTf ? text : h('span', {}, h('span', { class: 'sr-only' }, `${letter}. `), text)));
      }))));
  });
  updateAnswered();

  const msg = h('div', { 'aria-live': 'polite' });
  const submitBtn = h('button', { class: 'btn btn-lg', type: 'submit' }, 'Submit answers');
  form.append(msg, h('div', { class: 'card submit-area' },
    h('p', { class: 'muted small' }, 'Check your answers, then submit. You cannot change them afterwards.'), submitBtn));

  let submitted = false;
  let timer = null;
  async function submit(auto) {
    if (submitted) return;
    const unanswered = questions.filter((qq) => !answers[qq.id]).length;
    if (!auto && unanswered) {
      const ok = await confirmBox(`You have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}. Submit anyway?`,
        { title: 'Some questions are empty', ok: 'Submit anyway', cancel: 'Keep answering' });
      if (!ok || submitted) return;
    }
    submitted = true;
    clearInterval(timer);
    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-busy', 'true');
    const { data: result, error: e } = await sb.rpc('submit_quiz', { p_quiz_id: quizId, p_answers: answers });
    submitBtn.removeAttribute('aria-busy');
    if (e) {
      submitted = false;
      submitBtn.disabled = false;
      msg.replaceChildren(notice('error', errText(e), ' Your answers are still saved on this phone. Please try again.'));
      return;
    }
    try { localStorage.removeItem(saveKey); } catch { /* ignore */ }
    showResult(result);
  }

  function showResult(result) {
    const box = h('div', { class: 'card result', tabindex: '-1' });
    if (result.marks_visible) {
      const pct = result.max_score ? result.score / result.max_score : 1;
      box.append(scoreRing(pct, `${result.score} / ${result.max_score}`),
        h('h2', {}, pct >= 0.8 ? 'Excellent work!' : pct >= 0.5 ? 'Well done!' : 'Thanks for trying!'),
        h('p', { class: 'muted' }, 'Your answers have been saved.'));
      if (result.badge) celebrate(result.badge);
    } else {
      box.append(h('div', { class: 'state-icon' }, icon('checkCircle', { size: 30 })),
        h('h2', {}, 'Thanks, your answers are in!'),
        h('p', { class: 'muted' }, 'Your marks will be shown once the admin releases them.'));
    }
    box.append(h('a', { class: 'btn', href: '#/quizzes' }, 'Back to quizzes'));
    page.replaceChildren(pageHead(q.title, { back }), box);
    box.focus();
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); submit(false); });

  // Countdown (the server enforces the limit too).
  if (deadline) {
    const clock = h('span', { class: 'countdown-time' });
    const live = h('span', { class: 'sr-only', 'aria-live': 'polite' });
    const countdown = h('div', { class: 'countdown', role: 'timer', 'aria-label': 'Time left' }, icon('clock', { size: 18 }), clock, live);
    bar.append(countdown);
    let lastAnnounced = null;
    let wasShown = false;
    const tick = () => {
      if (!page.isConnected) {                 // not on screen yet, or the user left the page
        if (wasShown) { clearInterval(timer); return; }
      } else {
        wasShown = true;
      }
      const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      countdown.classList.toggle('is-low', left <= 60);
      const mins = Math.ceil(left / 60);
      if ((mins <= 5 || mins % 5 === 0) && mins !== lastAnnounced && left > 0) {
        lastAnnounced = mins;
        live.textContent = `${mins} minute${mins === 1 ? '' : 's'} left`;
      }
      if (left === 0) {
        msg.replaceChildren(notice('warn', 'Time is up. Sending your answers…'));
        submit(true);
      }
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  page.append(bar, form);
  return page;
}

/** Circle that fills up to show the score. */
function scoreRing(fraction, label) {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const r = 42, circ = 2 * Math.PI * r;
  const svg = make('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' });
  const value = make('circle', { cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 9, class: 'value', 'stroke-dasharray': circ.toFixed(2) });
  value.style.strokeDashoffset = String(circ);
  svg.append(make('circle', { cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 9, class: 'track' }), value);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    value.style.strokeDashoffset = String(circ * (1 - Math.max(0, Math.min(1, fraction))));
  }));
  return h('div', { class: 'score-ring' }, svg,
    h('div', { class: 'score-ring-text' }, h('strong', {}, label), h('span', {}, `${Math.round(fraction * 100)}%`)));
}

/** Celebration pop-up for a new badge, with a burst of confetti. */
function celebrate(badge) {
  const colours = ['#6DCFF6', '#F7B7D3', '#FFF32A', '#BFD730', '#00A99E'];
  const confetti = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 36; i++) {
    const bit = h('i');
    bit.style.setProperty('--x', `${Math.random() * 100}%`);
    bit.style.setProperty('--c', colours[i % colours.length]);
    bit.style.setProperty('--r', `${Math.floor(Math.random() * 360)}deg`);
    bit.style.setProperty('--d', `${1.4 + Math.random() * 1.2}s`);
    bit.style.setProperty('--delay', `${Math.random() * 0.35}s`);
    confetti.append(bit);
  }
  const dlg = openDialog('New badge!',
    h('div', { class: 'celebrate' },
      confetti,
      badgeSvg(badge.design, { size: 150, title: badge.name }),
      h('p', { class: 'big-text' }, 'You earned ', h('strong', {}, badge.name), '!'),
      badge.description ? h('p', { class: 'muted' }, badge.description) : null,
      h('button', { class: 'btn btn-lg', type: 'button', onclick: () => dlg.close() }, 'Yay!')));
}

// ---------------------------------------------------------------------
//  Announcements
// ---------------------------------------------------------------------
const PAGE_SIZE = 20;

export async function announcements() {
  const res = await sb.from('announcements').select('id, title, body, created_at, pinned, pinned_at')
    .eq('published', true).order('pinned', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false });
  if (res.error) return notice('error', errText(res.error));
  const data = pinnedFirst(res.data);   // pinned ones stay at the top
  const head = pageHead('Announcements', { subtitle: 'News and updates from the team.' });
  if (data.length === 0) return h('div', { class: 'stack' }, head, emptyState('bell', 'No announcements yet', 'News from the team will appear here.'));

  const list = h('div', { class: 'stack' });
  const more = h('button', { type: 'button', class: 'btn btn-outline' });
  let shown = 0;
  const showNext = () => {
    const next = data.slice(shown, shown + PAGE_SIZE);
    shown += next.length;
    list.append(...next.map((a) => h('article', { class: `card post${a.pinned ? ' is-pinned' : ''}` },
      h('div', { class: 'post-meta' },
        a.pinned ? pill('pill pill-pinned', '📌', 'Pinned') : null,
        h('span', { class: 'inline-badge' }, icon('calendar', { size: 16 }), fmtDate(a.created_at)),
        isNew(a.created_at) ? pill('pill pill-yellow', '✨', 'New') : null),
      h('h2', {}, a.title),
      h('p', { class: 'pre post-body' }, a.body))));
    more.hidden = shown >= data.length;
    more.textContent = `Show older announcements (${data.length - shown})`;
  };
  more.addEventListener('click', showNext);
  showNext();
  return h('div', { class: 'stack narrow' }, head, list, more);
}
