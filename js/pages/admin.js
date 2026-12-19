// =====================================================================
//  Admin pages: Dashboard, the people list, Lessons editor, Announcements
//  editor, Admin team. Every action here is ALSO checked by the database
//  (is_admin() + aal2), so hiding a button is only for convenience.
// =====================================================================
import { sb, state, isOwner, fetchAll } from '../supabase.js';
import {
  h, mount, field, dateField, select, notice, errText, schemaHint, busy, toast, openDialog, confirmBox, extLink,
  fmtDate, fmtDateTime, daysSince, monthKey, statusPill, statusLabel, pill, safeUrl,
  pageHead, emptyState, avatar, fmtNumber, howLong, startedOn, myDateInput, START_MIN,
} from '../ui.js';
import { icon } from '../icons.js';
import { downloadCsv } from '../csv.js';
import { W, countPeople } from '../words.js';
import { ALL_STATES, placeText, placePicker, loadAreaLists, stateOptions } from '../areas.js';
import { linkButton } from '../links.js';
import { progressRing, pinnedFirst, MAX_PINS } from './volunteer.js';

const PAGE_SIZE = 50;

/** WhatsApp link for a Malaysian phone number someone typed when signing up (digits only). */
function whatsAppUrl(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `6${digits}`;
  return digits.length >= 9 && digits.length <= 15 ? `https://wa.me/${digits}` : null;
}

function person(p) {
  return h('div', { class: 'person' }, avatar(p.full_name, 'md'),
    h('div', { class: 'person-text' }, h('strong', {}, p.full_name || '–'), h('span', { class: 'small' }, p.email || '')));
}

// ---------------------------------------------------------------------
//  Dashboard
// ---------------------------------------------------------------------
export async function dashboard() {
  const [peopleRes, quizRes, attemptRes, lessonRes, progRes, linkRes] = await Promise.all([
    fetchAll('profiles', 'id, full_name, area, state, status, created_at',
      (q) => q.eq('role', 'volunteer').order('created_at', { ascending: false }).order('id')),
    sb.from('quizzes').select('id, title, opens_at, closes_at, marks_mode, marks_released').eq('published', true)
      .order('closes_at', { ascending: false }).order('id'),
    fetchAll('quiz_attempts', 'quiz_id, user_id, score, max_score', (q) => q.not('submitted_at', 'is', null).order('id')),
    sb.from('lessons').select('id, title').eq('published', true).order('position').order('id'),
    fetchAll('lesson_progress', 'user_id, lesson_id', (q) => q.order('user_id').order('lesson_id')),
    sb.from('links').select('id, title, url, note, color').in('audience', ['admins', 'both']).eq('published', true).order('position').order('id'),
  ]);
  if (peopleRes.error) return notice('error', errText(peopleRes.error), schemaHint(peopleRes.error));
  const people = peopleRes.data;
  const now = Date.now();

  const count = (s) => people.filter((p) => p.status === s).length;
  const total = people.length;
  const pending = count('pending');
  const active = people.filter((p) => p.status === 'active');
  const activeIds = new Set(active.map((p) => p.id));
  const thisMonth = monthKey(now);
  const newThisMonth = people.filter((p) => monthKey(p.created_at) === thisMonth).length;

  // 1. Number boxes. Each one opens the list of those people.
  const kpi = ({ iconName, tone, label, name, value, whole = null, href }) => {
    const share = whole ? Math.round((value / whole) * 100) : null;
    return h('a', {
      class: `card stat stat-link kpi${whole !== null ? ' has-ring' : ''}`, href,
      'aria-label': whole !== null
        ? `${name}: ${value} of ${countPeople(whole, fmtNumber)}, ${share}%. Show the list.`
        : `${name}: ${value}. Show the list.`,
    },
      h('span', { class: 'kpi-text' },
        h('span', { class: `stat-icon tone-${tone}`, 'aria-hidden': 'true' }, icon(iconName, { size: 20 })),
        h('span', { class: 'stat-value' }, fmtNumber(value)),
        h('span', { class: 'stat-label' }, label)),
      whole !== null ? progressRing(value, whole, { size: 'sm', className: 'kpi-ring' }) : null,
      h('span', { class: 'stat-go', 'aria-hidden': 'true' }, icon('chevronRight', { size: 18 })));
  };
  const list = (query = '') => `#/admin/volunteers${query}`;
  const tiles = h('div', { class: 'stat-grid cols-3 kpi-grid' },
    kpi({ iconName: 'users', tone: 'brand', label: `Total ${W.people}`, name: `Total ${W.people}`, value: total, href: list() }),
    kpi({ iconName: 'sparkles', tone: 'brand', label: 'New this month', name: 'New this month', value: newThisMonth, href: list('?new=month') }),
    kpi({ iconName: 'hourglass', tone: 'yellow', label: '⏳ Pending', name: 'Pending', value: pending, href: list('?status=pending') }),
    kpi({ iconName: 'checkCircle', tone: 'lime', label: '✅ Active', name: 'Active', value: active.length, whole: total, href: list('?status=active') }),
    kpi({ iconName: 'pause', tone: 'sky', label: '⏸️ On break', name: 'On break', value: count('on_break'), whole: total, href: list('?status=on_break') }),
    kpi({ iconName: 'userX', tone: 'pink', label: '⛔ Inactive', name: 'Inactive', value: count('inactive'), whole: total, href: list('?status=inactive') }));

  // Submitted quiz attempts by people who are active now.
  const attempts = attemptRes.error ? [] : attemptRes.data;
  const tookQuiz = (quizId) => attempts.filter((a) => a.quiz_id === quizId && activeIds.has(a.user_id));
  const quizzes = quizRes.error ? [] : quizRes.data;
  const isOpen = (q) => new Date(q.opens_at).getTime() <= now && now < new Date(q.closes_at).getTime();
  const marksWaiting = (q) => q.marks_mode === 'on_release' && !q.marks_released && new Date(q.closes_at).getTime() <= now;

  // 2. Needs your attention
  const todo = [];
  if (pending) {
    const waiting = people.filter((p) => p.status === 'pending');
    const names = waiting.slice(0, 3).map((p) => p.full_name || p.email || '').filter(Boolean);
    todo.push({
      iconName: 'hourglass', tone: 'yellow', btn: 'Review', href: list('?status=pending'),
      label: `Review the ${countPeople(pending)} waiting for approval`,
      title: `${countPeople(pending)} waiting for approval`,
      sub: names.join(', ') + (waiting.length > names.length ? ` and ${waiting.length - names.length} more` : ''),
    });
  }
  for (const q of quizzes.filter((x) => isOpen(x) && new Date(x.closes_at).getTime() - now <= 3 * 86400e3)
    .sort((a, b) => new Date(a.closes_at) - new Date(b.closes_at))) {
    const days = calendarDaysUntil(q.closes_at);
    todo.push({
      iconName: 'clock', tone: 'pink', btn: 'Open', href: `#/admin/quiz/${q.id}/results`,
      label: `Open the results of ${q.title}`,
      title: `${q.title} closes ${days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`,
      sub: `Closes ${fmtDateTime(q.closes_at)} · ${tookQuiz(q.id).length} of ${fmtNumber(active.length)} have taken it`,
    });
  }
  for (const q of quizzes.filter(marksWaiting)) {
    todo.push({
      iconName: 'lock', tone: 'sky', btn: 'Open', href: `#/admin/quiz/${q.id}/results`,
      label: `Open ${q.title} to release the marks`,
      title: `${q.title}: marks not released yet`,
      sub: `Closed ${fmtDate(q.closes_at)} · ${attempts.filter((a) => a.quiz_id === q.id).length} took it`,
    });
  }
  const attention = h('section', { class: 'card', 'aria-labelledby': 'dash-todo' },
    h('div', { class: 'card-head' }, h('h2', { id: 'dash-todo' }, 'Needs your attention'),
      todo.length ? pill('pill pill-yellow', '📌', `${todo.length} to do`) : null),
    quizRes.error ? notice('error', errText(quizRes.error)) : null,
    todo.length === 0
      ? h('p', { class: 'attn-empty' }, icon('checkCircle', { size: 20 }), 'All done. Nothing needs your attention right now.')
      : h('ul', { class: 'attn-list' }, todo.map((t) => h('li', { class: 'attn' },
        h('span', { class: `attn-icon tone-${t.tone}`, 'aria-hidden': 'true' }, icon(t.iconName, { size: 19 })),
        h('div', { class: 'attn-text' }, h('span', { class: 'attn-title' }, t.title), t.sub ? h('span', { class: 'attn-sub' }, t.sub) : null),
        h('a', { class: 'btn btn-small', href: t.href, 'aria-label': t.label }, t.btn)))));

  // 3. Newest sign-ups
  const recent = people.slice(0, 6);
  const newest = h('section', { class: 'card', 'aria-labelledby': 'dash-new' },
    h('div', { class: 'card-head' }, h('h2', { id: 'dash-new' }, 'Newest sign-ups'),
      h('a', { class: 'small', href: list(), 'aria-label': `See all ${W.people}` }, 'See all')),
    recent.length === 0 ? h('p', { class: 'muted' }, `No ${W.people} yet.`)
      : h('ul', { class: 'recent-list' }, recent.map((p) => h('li', {},
        h('div', { class: 'person' }, avatar(p.full_name, 'sm'),
          h('div', { class: 'person-text' }, h('strong', {}, p.full_name || '–'),
            h('span', { class: 'small' }, placeText(p) ? `${placeText(p)} · ` : '', h('span', { class: 'nowrap' }, fmtDate(p.created_at))))),
        statusPill(p.status)))));

  // 4. Quick actions, then the links for admins
  const quick = (href, iconName, label) => h('a', { class: 'quick-action', href },
    h('span', { class: 'qa-icon', 'aria-hidden': 'true' }, icon(iconName, { size: 18 })), label);
  const adminLinks = linkRes.error ? [] : linkRes.data.map(linkButton).filter(Boolean);
  const linksBox = h('section', { class: 'card', 'aria-labelledby': 'dash-links' },
    h('div', { class: 'card-head' }, h('h2', { id: 'dash-links' }, 'Admin links'),
      h('a', { class: 'small', href: '#/admin/links' }, 'Change')),
    linkRes.error ? notice('error', errText(linkRes.error), schemaHint(linkRes.error))
      : adminLinks.length ? h('ul', { class: 'link-list link-grid' }, adminLinks.map((b) => h('li', {}, b)))
        : h('p', { class: 'muted small' }, 'Links with “Admins” ticked (for example a planning sheet) show here. Add them on ',
          h('a', { href: '#/admin/links' }, 'Links & files'), '.'));

  // 5. Statistics: lessons finished and quizzes taken by people who are active now.
  const progress = progRes.error ? [] : progRes.data;
  const meter = (part, whole) => {
    const fill = h('i');
    fill.style.width = `${whole ? Math.min(100, (part / whole) * 100) : 0}%`;
    return h('div', { class: 'meter', 'aria-hidden': 'true' }, fill);
  };
  const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
  const outOf = `Out of ${fmtNumber(active.length)} active ${active.length === 1 ? W.person : W.people}`;
  const lessons = lessonRes.error ? [] : lessonRes.data;
  const lessonRows = lessons.map((l, i) => {
    const done = progress.filter((r) => r.lesson_id === l.id && activeIds.has(r.user_id)).length;
    return h('li', { class: 'meter-row' },
      h('div', { class: 'meter-top' },
        h('span', { class: 'meter-name' }, h('span', { class: 'meter-num' }, `${i + 1}.`), l.title),
        h('span', { class: 'meter-fig' }, `${done} of ${fmtNumber(active.length)}`, h('strong', {}, `${pct(done, active.length)}%`))),
      meter(done, active.length));
  });
  const LESSONS_SHOWN = 10;
  const lessonList = h('ul', { class: 'meter-list' }, lessonRows.map((li, i) => { li.hidden = i >= LESSONS_SHOWN; return li; }));
  let moreLessons = null;
  if (lessonRows.length > LESSONS_SHOWN) {
    moreLessons = h('button', { class: 'btn btn-small btn-outline stats-more', type: 'button', 'aria-expanded': 'false' }, `Show all ${lessonRows.length} lessons`);
    moreLessons.addEventListener('click', () => {
      lessonRows.forEach((li) => { li.hidden = false; });
      moreLessons.remove();
    });
  }
  const lessonCard = h('section', { class: 'card', 'aria-labelledby': 'dash-lessons' },
    h('div', { class: 'card-head' }, h('h2', { id: 'dash-lessons' }, 'Lesson progress'), h('span', { class: 'small muted' }, outOf)),
    lessonRes.error || progRes.error ? notice('error', errText(lessonRes.error || progRes.error))
      : lessons.length ? [lessonList, moreLessons] : h('p', { class: 'muted' }, 'No lessons yet.'));

  const shownQuizzes = quizzes.filter((q) => new Date(q.opens_at).getTime() <= now).slice(0, 6);
  const quizCard = h('section', { class: 'card', 'aria-labelledby': 'dash-quizzes' },
    h('div', { class: 'card-head' }, h('h2', { id: 'dash-quizzes' }, 'Quiz results'), h('span', { class: 'small muted' }, outOf)),
    quizRes.error || attemptRes.error ? notice('error', errText(quizRes.error || attemptRes.error))
      : shownQuizzes.length === 0 ? h('p', { class: 'muted' }, 'No quizzes have opened yet.')
        : h('ul', { class: 'quiz-stats' }, shownQuizzes.map((q) => {
          const took = tookQuiz(q.id);
          const avg = took.length ? took.reduce((s, a) => s + Number(a.score || 0), 0) / took.length : null;
          const max = took.reduce((m, a) => Math.max(m, Number(a.max_score || 0)), 0);
          const tag = isOpen(q) ? pill('pill pill-lime', '✅', 'Open')
            : marksWaiting(q) ? pill('pill pill-sky', '🔒', 'Marks not out') : pill('pill pill-pink', '⏸️', 'Closed');
          return h('li', { class: 'quiz-stat' },
            h('div', { class: 'quiz-stat-top' }, h('a', { class: 'quiz-stat-title', href: `#/admin/quiz/${q.id}/results` }, q.title), tag),
            meter(took.length, active.length),
            h('div', { class: 'quiz-stat-foot' },
              h('span', {}, `${took.length} of ${fmtNumber(active.length)} took it`),
              avg === null ? h('span', {}, 'No marks yet')
                : h('span', {}, 'Average mark ', h('strong', {}, `${avg.toFixed(1)} / ${max}`))));
        })));

  const first = (state.profile?.full_name || '').split(' ')[0];
  return h('div', { class: 'stack' },
    pageHead('Dashboard', {
      subtitle: first ? `Welcome back, ${first}. Here is how your ${W.person} team is doing.` : `Here is how your ${W.person} team is doing.`,
    }),
    tiles,
    h('div', { class: 'two-col' }, attention, newest),
    h('section', { class: 'stack-sm', 'aria-labelledby': 'dash-quick' },
      h('h2', { class: 'h3', id: 'dash-quick' }, 'Quick actions'),
      h('div', { class: 'quick-actions' },
        quick('#/admin/announcements', 'bell', 'Post an announcement'),
        quick('#/admin/quiz/new', 'quiz', 'Create a quiz'),
        quick('#/admin/lessons', 'book', 'Add a lesson'),
        quick('#/admin/badges', 'award', 'Give a badge'))),
    linksBox,
    h('section', { class: 'stats-sec', 'aria-labelledby': 'dash-stats' },
      h('h2', { class: 'h3', id: 'dash-stats' }, 'Statistics'),
      h('div', { class: 'stats-grid' }, lessonCard, quizCard)));
}

/** Whole days from today until a date, on the Malaysian calendar (0 = today). */
function calendarDaysUntil(value) {
  const day = (t) => { const d = new Date(t + 8 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  return Math.round((day(new Date(value).getTime()) - day(Date.now())) / 86400000);
}

// ---------------------------------------------------------------------
//  The people list (W.People: "Volunteers")
// ---------------------------------------------------------------------
export async function volunteers() {
  const [peopleRes, progRes, attRes, badgeRes, areaLists] = await Promise.all([
    fetchAll('profiles', '*', (q) => q.eq('role', 'volunteer').order('created_at', { ascending: false }).order('id')),
    fetchAll('lesson_progress', 'user_id', (q) => q.order('user_id').order('lesson_id')),
    fetchAll('quiz_attempts', 'user_id', (q) => q.not('submitted_at', 'is', null).order('id')),
    fetchAll('volunteer_badges', 'user_id', (q) => q.order('id')),
    loadAreaLists(),
  ]);
  const err = peopleRes.error || progRes.error || attRes.error || badgeRes.error;
  if (err) return notice('error', errText(err), schemaHint(err));

  const tally = (rows) => rows.reduce((m, r) => m.set(r.user_id, (m.get(r.user_id) || 0) + 1), new Map());
  const lessonsDone = tally(progRes.data), quizzesDone = tally(attRes.data), badgesHeld = tally(badgeRes.data);
  const people = peopleRes.data;

  // ?status=pending or ?new=month in the address (from the dashboard) pre-selects a filter.
  const FILTERS = ['pending', 'active', 'on_break', 'inactive'];
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  let status = FILTERS.includes(params.get('status')) ? params.get('status') : '';
  let onlyNew = params.get('new') === 'month';
  let limit = PAGE_SIZE;
  const thisMonth = monthKey(Date.now());

  const search = h('input', { type: 'search', id: 'vol-search', placeholder: 'Search name, phone, area or email', 'aria-label': `Search ${W.people}`, autocomplete: 'off' });
  const filterBox = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': `Show ${W.people}` });
  const tbody = h('tbody');
  const countText = h('p', { class: 'count-text', 'aria-live': 'polite' });
  const moreBtn = h('button', { type: 'button', class: 'btn btn-outline' });
  moreBtn.addEventListener('click', () => { limit += PAGE_SIZE; draw(); });

  // State and area filters (the area list follows the chosen state).
  const stateFilter = h('select', { id: 'vol-state', 'aria-label': 'Filter by state' });
  const areaFilter = h('select', { id: 'vol-area', 'aria-label': 'Filter by area' });
  const newToggle = h('button', { type: 'button', class: 'btn btn-small btn-outline filter-toggle', 'aria-pressed': String(onlyNew) });
  const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });
  function drawPlaceFilters() {
    const chosenState = stateFilter.value;
    const chosenArea = areaFilter.value;
    const states = ALL_STATES.filter((st) => people.some((p) => p.state === st));
    mount(stateFilter, h('option', { value: '' }, 'All states'),
      states.map((st) => h('option', { value: st, selected: st === chosenState }, st)),
      people.some((p) => !p.state) ? h('option', { value: '-', selected: chosenState === '-' }, 'No state given') : null);
    stateFilter.value = states.includes(chosenState) || chosenState === '-' ? chosenState : '';
    const inState = people.filter((p) => !stateFilter.value || (stateFilter.value === '-' ? !p.state : p.state === stateFilter.value));
    const areas = [...new Set(inState.map((p) => (p.area || '').trim()).filter(Boolean))].sort(byName);
    mount(areaFilter, h('option', { value: '' }, 'All areas'), areas.map((a) => h('option', { value: a, selected: a === chosenArea }, a)));
    areaFilter.value = areas.includes(chosenArea) ? chosenArea : '';
    mount(newToggle, icon(onlyNew ? 'check' : 'sparkles', { size: 16 }), 'New this month');
    newToggle.setAttribute('aria-pressed', String(onlyNew));
  }
  stateFilter.addEventListener('change', () => { areaFilter.value = ''; limit = PAGE_SIZE; drawPlaceFilters(); draw(); });
  areaFilter.addEventListener('change', () => { limit = PAGE_SIZE; draw(); });
  newToggle.addEventListener('click', () => { onlyNew = !onlyNew; limit = PAGE_SIZE; drawPlaceFilters(); draw(); });

  const filtered = () => {
    const q = search.value.trim().toLowerCase();
    const st = stateFilter.value, ar = areaFilter.value;
    return people.filter((p) => (!status || p.status === status)
      && (!onlyNew || monthKey(p.created_at) === thisMonth)
      && (!st || (st === '-' ? !p.state : p.state === st))
      && (!ar || (p.area || '').trim() === ar)
      && (!q || [p.full_name, p.phone, p.area, p.state, p.email].some((v) => (v || '').toLowerCase().includes(q))));
  };

  function drawFilters() {
    const options = [['', 'All'], ...FILTERS.map((s) => [s, statusLabel(s)])];
    mount(filterBox, options.map(([value, label]) => {
      const n = value ? people.filter((p) => p.status === value).length : people.length;
      const radio = h('input', { type: 'radio', name: 'vol-status', value, checked: status === value });
      radio.addEventListener('change', () => { status = value; limit = PAGE_SIZE; draw(); });
      return h('label', {}, radio, label, h('span', { class: 'count' }, String(n)));
    }));
  }

  async function setStatus(p, newStatus, btn) {
    const before = p.status;
    await busy(btn, async () => {
      const { data, error } = await sb.from('profiles').update({ status: newStatus }).eq('id', p.id).select().single();
      if (error) { toast(errText(error), 'error'); return; }
      Object.assign(p, data);
      const who = p.full_name || p.email;
      toast({
        active: before === 'pending' ? `${who} is approved.` : `${who} is active again.`,
        on_break: `${who} is now on a break.`,
        inactive: `${who} is now inactive.`,
      }[newStatus] || `${who} is now ${statusLabel(newStatus)}.`, 'ok');
      refresh();
    });
  }

  async function remove(p, btn) {
    const ok = await confirmBox(`${p.full_name || p.email} and their login will be deleted for good. Their progress, quiz marks and badges are deleted too. This cannot be undone.\n\nTo keep their history, use Deactivate instead.`,
      { title: `Delete this ${W.person}?`, ok: 'Delete for good', danger: true });
    if (!ok) return false;
    let done = false;
    await busy(btn, async () => {
      const { error } = await sb.rpc('admin_delete_volunteer', { p_user_id: p.id });
      if (error) { toast(errText(error), 'error'); return; }
      people.splice(people.indexOf(p), 1);
      toast(`${W.Person} deleted.`, 'ok');
      done = true;
      refresh();
    });
    return done;
  }

  function edit(p) {
    const name = field('Full name', { value: p.full_name, maxlength: 120, required: true });
    const phone = field('Phone', { value: p.phone, maxlength: 30, type: 'tel' });
    const place = placePicker({ lists: areaLists, state: p.state || '', area: p.area || '' });
    const skills = field('Skills', { tag: 'textarea', rows: 3, value: p.skills, maxlength: 1000 });
    const since = dateField(`${W.Person} since`, { required: true, min: START_MIN, max: myDateInput(), value: myDateInput(startedOn(p)) },
      'The day they started. Not sure of the exact day? Pick the 1st of the month.');
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, 'Save changes');
    const form = h('form', { class: 'form' },
      notice('info', `Email: ${p.email}. Only they can change their own email.`),
      h('div', { class: 'grid-2' }, name.wrap, phone.wrap),
      place.el,
      since.wrap,
      skills.wrap, msg, save);
    const dlg = openDialog(`Edit ${p.full_name || 'details'}`, form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const where = place.value();
        const { data, error } = await sb.from('profiles').update({
          full_name: name.input.value.trim(), phone: phone.input.value.trim(),
          state: where.state, area: where.area,
          skills: skills.input.value.trim(),
          started_on: since.input.value,
        }).eq('id', p.id).select().single();
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
        Object.assign(p, data);
        dlg.close();
        toast('Saved.', 'ok');
        refresh();
      });
    });
  }

  function makeAdmin(p) {
    const title = field('Title shown on their profile', { value: 'Coordinator', maxlength: 40, required: true },
      'For example: Coordinator, Team Leader, Admin.');
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, 'Make admin');
    const form = h('form', { class: 'form' },
      h('p', {}, `${p.full_name || p.email} will be able to use the admin pages: approve and edit ${W.people}, ` +
        `manage lessons, announcements, quizzes, badges, links and settings, and export CSV files with ${W.people}' details.`),
      notice('info', `Only you (the owner) can delete ${W.people} or make and remove admins. Admins don't need two-factor ` +
        'login, so ask them to use a strong password that they don\'t use anywhere else.'),
      title.wrap, msg, save);
    const dlg = openDialog('Make admin', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const { error } = await sb.rpc('owner_set_admin', { p_user_id: p.id, p_make_admin: true, p_title: title.input.value.trim() });
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
        people.splice(people.indexOf(p), 1);   // now listed on the Admin team page
        dlg.close();
        toast(`${p.full_name || 'They'} is now an admin.`, 'ok');
        refresh();
      });
    });
  }

  /** One window with everything about one person and every action. */
  function manage(p) {
    const row = (iconName, label, value) => h('div', { class: 'dl-row' },
      h('dt', {}, icon(iconName, { size: 18 }), label), h('dd', {}, value || '–'));
    const actions = h('div', { class: 'manage-actions' });
    const dlg = openDialog(`${W.Person} details`,
      h('div', { class: 'manage-head' }, avatar(p.full_name, 'lg'),
        h('div', {}, h('strong', {}, p.full_name || '–'), h('span', { class: 'small muted block' }, p.email), statusPill(p.status))),
      h('dl', { class: 'dl dl-grid' },
        row('phone', 'Phone', p.phone),
        row('mapPin', 'Area', placeText(p)),
        row('sparkles', 'Skills', p.skills),
        row('calendar', `${W.Person} since`, `${fmtDate(startedOn(p))} · ${howLong(startedOn(p))}`),
        row('clock', 'Registered', fmtDate(p.created_at)),
        row('checkCircle', 'Approved', p.active_since ? fmtDate(p.active_since) : 'Not yet'),
        row('book', 'Progress', `${lessonsDone.get(p.id) || 0} lessons · ${quizzesDone.get(p.id) || 0} quizzes · ${badgesHeld.get(p.id) || 0} badges`),
        row('shield', 'Consent given', p.consent_at ? fmtDate(p.consent_at) : 'No')),
      actions);
    const add = (label, cls, iconName, fn) => {
      const b = h('button', { type: 'button', class: `btn ${cls}` }, icon(iconName, { size: 18 }), label);
      b.addEventListener('click', () => fn(b));
      actions.append(b);
    };
    const wa = whatsAppUrl(p.phone);
    if (wa) actions.append(extLink(wa, 'WhatsApp', { class: 'btn btn-outline' }));
    const to = (newStatus) => async (b) => { await setStatus(p, newStatus, b); dlg.close(); };
    if (p.status === 'pending') add('Approve', '', 'check', to('active'));
    if (p.status === 'on_break') add('End break', '', 'play', to('active'));
    if (p.status === 'inactive') add('Reactivate', '', 'refresh', to('active'));
    if (p.status === 'active') add('Put on break', 'btn-outline', 'pause', to('on_break'));
    if (p.status === 'active' || p.status === 'on_break') add('Deactivate', 'btn-outline', 'userX', to('inactive'));
    add('Edit details', 'btn-outline', 'edit', () => { dlg.close(); edit(p); });
    // Owner-only powers (the database refuses them for helper admins too).
    if (isOwner() && p.status === 'active') add('Make admin', 'btn-outline', 'crown', () => { dlg.close(); makeAdmin(p); });
    if (isOwner()) add('Delete', 'btn-danger', 'trash', async (b) => { if (await remove(p, b)) dlg.close(); });
  }

  function draw() {
    const rows = filtered();
    const visible = rows.slice(0, limit);
    countText.textContent = rows.length === people.length
      ? countPeople(people.length, fmtNumber)
      : `Showing ${fmtNumber(rows.length)} of ${fmtNumber(people.length)}`;
    moreBtn.hidden = rows.length <= limit;
    moreBtn.textContent = `Show more (${fmtNumber(rows.length - limit)} more)`;
    mount(tbody, rows.length === 0
      ? h('tr', {}, h('td', { colspan: 7 }, emptyState('search', `No ${W.people} match`, 'Try a different search or filter.')))
      : visible.map((p) => {
        const actions = h('div', { class: 'row-actions end' });
        if (p.status === 'pending') {
          const approve = h('button', { type: 'button', class: 'btn btn-small', 'aria-label': `Approve ${p.full_name}` }, icon('check', { size: 16 }), 'Approve');
          approve.addEventListener('click', () => setStatus(p, 'active', approve));
          actions.append(approve);
        }
        actions.append(h('button', { type: 'button', class: 'btn btn-small btn-outline', 'aria-label': `Manage ${p.full_name}`, onclick: () => manage(p) }, 'Manage'));
        return h('tr', {},
          h('th', { scope: 'row' }, person(p)),
          h('td', { 'data-label': 'Phone', class: 'nowrap' }, p.phone || '–'),
          h('td', { 'data-label': 'Area' }, placeText(p) || '–'),
          h('td', { 'data-label': 'Status' }, statusPill(p.status)),
          h('td', { 'data-label': `${W.Person} since` }, startedOn(p)
            ? h('span', {}, fmtDate(startedOn(p)), h('span', { class: 'small muted block' }, howLong(startedOn(p)))) : '–'),
          h('td', { 'data-label': 'Progress' }, h('span', { class: 'mini-stats' },
            h('span', { title: 'Lessons done' }, icon('book', { size: 16 }), String(lessonsDone.get(p.id) || 0)),
            h('span', { title: 'Quizzes done' }, icon('quiz', { size: 16 }), String(quizzesDone.get(p.id) || 0)),
            h('span', { title: 'Badges' }, icon('award', { size: 16 }), String(badgesHeld.get(p.id) || 0)),
            h('span', { class: 'sr-only' }, `${lessonsDone.get(p.id) || 0} lessons, ${quizzesDone.get(p.id) || 0} quizzes, ${badgesHeld.get(p.id) || 0} badges`))),
          h('td', { class: 'cell-actions' }, actions));
      }));
  }

  function refresh() { drawFilters(); drawPlaceFilters(); draw(); }

  function exportCsv() {
    const rows = filtered().map((p) => [p.full_name, p.email, p.phone, p.state || '', p.area,
      p.skills, statusLabel(p.status), fmtDate(p.created_at), fmtDate(startedOn(p)), startedOn(p) ? daysSince(startedOn(p)) : '',
      p.active_since ? fmtDate(p.active_since) : '', lessonsDone.get(p.id) || 0, quizzesDone.get(p.id) || 0,
      badgesHeld.get(p.id) || 0, p.consent_at ? fmtDate(p.consent_at) : 'No']);
    const fileWord = W.people.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'people';
    downloadCsv(`${fileWord}-${fmtDate(Date.now())}.csv`, [['Name', 'Email', 'Phone', 'State', 'Area', 'Skills',
      'Status', 'Registered', `${W.Person} since`, `Days as a ${W.person}`, 'Approved', 'Lessons done', 'Quizzes done', 'Badges', 'Consent given'], ...rows]);
    toast(`Downloaded ${countPeople(rows.length)}. Keep this file safe: it has personal details.`, 'ok');
  }

  search.addEventListener('input', () => { limit = PAGE_SIZE; draw(); });
  refresh();

  return h('div', { class: 'stack' },
    pageHead(W.People, {
      subtitle: `Approve new ${W.people}, update details and see everyone's progress.`,
      actions: h('button', { class: 'btn btn-outline', type: 'button', onclick: exportCsv }, icon('download', { size: 18 }), 'Export CSV'),
    }),
    h('div', { class: 'toolbar' },
      h('div', { class: 'search-box' }, icon('search', { size: 18 }), search),
      filterBox),
    h('div', { class: 'filter-row' },
      h('div', { class: 'filter-select' }, icon('mapPin', { size: 16 }), stateFilter),
      h('div', { class: 'filter-select' }, areaFilter),
      newToggle),
    countText,
    h('div', { class: 'table-wrap responsive', role: 'region', 'aria-label': W.People, tabindex: '0' },
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, [W.Person, 'Phone', 'Area', 'Status', `${W.Person} since`, 'Progress', ''].map((t) =>
          h('th', { scope: 'col' }, t || h('span', { class: 'sr-only' }, 'Actions'))))),
        tbody)),
    moreBtn);
}

// ---------------------------------------------------------------------
//  Lessons editor
// ---------------------------------------------------------------------
export async function lessons() {
  const page = h('div', { class: 'stack' });
  let list = [];

  async function load() {
    const { data, error } = await sb.from('lessons').select('*').order('position').order('id');
    if (error) { mount(page, notice('error', errText(error))); return; }
    list = data;
    draw();
  }

  async function move(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    // Save the new order (only rows whose position changed).
    const updates = list.map((l, i) => ({ l, pos: (i + 1) * 10 })).filter(({ l, pos }) => l.position !== pos);
    for (const { l, pos } of updates) {
      const { error } = await sb.from('lessons').update({ position: pos }).eq('id', l.id);
      if (error) { toast(errText(error), 'error'); return load(); }
      l.position = pos;
    }
    draw();
  }

  function editor(lesson) {
    const isNew = !lesson;
    const l = lesson || { title: '', body: '', video_url: '', published: false };
    const title = field('Title', { value: l.title, required: true, maxlength: 200 });
    const body = field('Lesson text', { tag: 'textarea', rows: 9, value: l.body, maxlength: 20000 });
    const url = field('Video or file link (optional)', { type: 'url', value: l.video_url || '', placeholder: 'https://youtu.be/… or https://drive.google.com/…' },
      'YouTube links play inside the lesson. Other links (e.g. Google Drive) open in a new tab. Must start with https://');
    const pub = h('input', { type: 'checkbox', id: 'lesson-pub', checked: l.published });
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, 'Save lesson');
    const form = h('form', { class: 'form' }, title.wrap, body.wrap, url.wrap,
      h('label', { class: 'check', for: 'lesson-pub' }, pub, h('span', {}, `Published (${W.people} can see it)`)), msg, save);
    const dlg = openDialog(isNew ? 'New lesson' : 'Edit lesson', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const link = url.input.value.trim();
      if (link && !safeUrl(link)) { msg.replaceChildren(notice('error', 'The link must start with https://')); return; }
      busy(save, async () => {
        const row = { title: title.input.value.trim(), body: body.input.value, video_url: link || null, published: pub.checked };
        const { error } = isNew
          ? await sb.from('lessons').insert({ ...row, position: (list.length + 1) * 10 })
          : await sb.from('lessons').update(row).eq('id', l.id);
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
        dlg.close();
        toast('Lesson saved.', 'ok');
        load();
      });
    });
  }

  async function whoFinished(l, btn) {
    await busy(btn, async () => {
      const [{ data, error }, { count: activeCount }] = await Promise.all([
        fetchAll('lesson_progress', 'user_id, done_at, profiles(full_name, status)', (q) => q.eq('lesson_id', l.id).order('done_at').order('user_id')),
        sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'active').eq('role', 'volunteer'),
      ]);
      if (error) { toast(errText(error), 'error'); return; }
      openDialog(`Finished: ${l.title}`,
        h('p', { class: 'muted' }, `${data.length} finished · ${activeCount ?? 0} active ${activeCount === 1 ? W.person : W.people}`),
        data.length === 0 ? emptyState('book', 'Nobody yet', `${W.People} who tick this lesson will appear here.`)
          : h('ul', { class: 'recent-list' }, data.map((r) =>
            h('li', {}, h('div', { class: 'person' }, avatar(r.profiles?.full_name, 'sm'), h('strong', {}, r.profiles?.full_name || '(unknown)')),
              h('span', { class: 'small muted' }, fmtDate(r.done_at))))));
    });
  }

  async function togglePublish(l, btn) {
    await busy(btn, async () => {
      const { error } = await sb.from('lessons').update({ published: !l.published }).eq('id', l.id);
      if (error) { toast(errText(error), 'error'); return; }
      l.published = !l.published;
      toast(l.published ? 'Lesson published.' : 'Lesson moved to drafts.', 'ok');
      draw();
    });
  }

  async function del(l, btn) {
    if (!(await confirmBox(`"${l.title}" will be deleted. Everyone's ticks for it are deleted too.`, { title: 'Delete this lesson?', ok: 'Delete', danger: true }))) return;
    await busy(btn, async () => {
      const { error } = await sb.from('lessons').delete().eq('id', l.id);
      if (error) { toast(errText(error), 'error'); return; }
      toast('Lesson deleted.', 'ok');
      await load();
    });
  }

  function draw() {
    const newBtn = h('button', { class: 'btn', type: 'button', onclick: () => editor(null) }, icon('plus', { size: 18 }), 'New lesson');
    mount(page,
      pageHead('Lessons', { subtitle: `Short lessons ${W.people} read and watch on their phones. Use the arrows to change the order.`, actions: newBtn }),
      list.length === 0 ? emptyState('book', 'No lessons yet', 'Add your first lesson: some text, and a YouTube or Google Drive link if you like.')
        : h('ol', { class: 'item-list' }, list.map((l, i) => {
          const b = (label, cls, fn, extra = {}) => {
            const btn = h('button', { type: 'button', class: `btn btn-small ${cls}`, ...extra }, label);
            btn.addEventListener('click', () => fn(btn));
            return btn;
          };
          return h('li', { class: 'card item' },
            h('div', { class: 'item-main' },
              h('span', { class: 'item-num', 'aria-hidden': 'true' }, String(i + 1)),
              h('div', {},
                h('h2', {}, l.title),
                h('div', { class: 'row-actions' },
                  l.published ? pill('pill pill-lime', '✅', 'Published') : pill('pill pill-yellow', '⏳', 'Draft'),
                  l.video_url ? pill('pill pill-soft', null, /youtu/.test(l.video_url) ? 'Video' : 'Link') : null))),
            h('div', { class: 'item-actions' },
              h('span', { class: 'order-btns' },
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${l.title} up`, disabled: i === 0, onclick: () => move(i, -1) }, icon('arrowUp', { size: 18 })),
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${l.title} down`, disabled: i === list.length - 1, onclick: () => move(i, 1) }, icon('arrowDown', { size: 18 }))),
              b('Edit', 'btn-outline', () => editor(l)),
              b(l.published ? 'Unpublish' : 'Publish', l.published ? 'btn-outline' : '', (btn) => togglePublish(l, btn)),
              b('Who finished?', 'btn-outline', (btn) => whoFinished(l, btn)),
              b('Delete', 'btn-danger', (btn) => del(l, btn))));
        })));
  }

  await load();
  return page;
}

// ---------------------------------------------------------------------
//  Announcements editor. Up to 3 published announcements can be pinned:
//  they stay at the top for everyone until an admin unpins them. The
//  database keeps the limit too (trigger announcements_pin_rules).
// ---------------------------------------------------------------------
export async function announcements() {
  const page = h('div', { class: 'stack' });
  let list = [];
  const pinnedCount = () => list.filter((a) => a.pinned).length;

  async function load(focusPin = null) {
    const { data, error } = await sb.from('announcements').select('*').order('created_at', { ascending: false }).order('id', { ascending: false });
    if (error) { mount(page, notice('error', errText(error), schemaHint(error))); return; }
    list = pinnedFirst(data);
    draw();
    // Keep the keyboard on the same announcement's Pin / Unpin button.
    if (focusPin != null) page.querySelector(`[data-pin="${focusPin}"]`)?.focus();
  }

  function editor(a) {
    const isNew = !a;
    const row = a || { title: '', body: '', published: true, pinned: false };
    const title = field('Title', { value: row.title, required: true, maxlength: 200 });
    const body = field('Message', { tag: 'textarea', rows: 9, value: row.body, maxlength: 10000 });
    const pub = h('input', { type: 'checkbox', id: 'ann-pub', checked: row.published });
    const pin = h('input', { type: 'checkbox', id: 'ann-pin', checked: !!row.pinned, 'aria-describedby': 'ann-pin-hint' });
    const pinFull = !row.pinned && pinnedCount() >= MAX_PINS;
    const pinHint = h('p', { class: 'hint check-hint', id: 'ann-pin-hint' });
    const syncPin = () => {
      pin.disabled = !pub.checked || pinFull;
      if (!pub.checked) pin.checked = false;
      pinHint.textContent = !pub.checked ? 'Only published announcements can be pinned.'
        : pinFull ? `${MAX_PINS} are pinned already. Unpin one first.` : `It stays at the top until you unpin it (${MAX_PINS} at most).`;
    };
    pub.addEventListener('change', syncPin);
    syncPin();
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, isNew ? 'Post announcement' : 'Save changes');
    const form = h('form', { class: 'form' }, title.wrap, body.wrap,
      h('label', { class: 'check', for: 'ann-pub' }, pub, h('span', {}, `Published (${W.people} can see it)`)),
      h('div', {},
        h('label', { class: 'check', for: 'ann-pin' }, pin, h('span', {}, h('span', { 'aria-hidden': 'true' }, '📌 '), 'Pin to the top')),
        pinHint),
      msg, save);
    const dlg = openDialog(isNew ? 'New announcement' : 'Edit announcement', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const values = { title: title.input.value.trim(), body: body.input.value, published: pub.checked, pinned: pub.checked && pin.checked };
        // Only send "pinned" when it changes, so a database without the
        // newest schema.sql can still save the title and message.
        if (values.pinned === !!row.pinned) delete values.pinned;
        const { error } = isNew
          ? await sb.from('announcements').insert(values)
          : await sb.from('announcements').update(values).eq('id', row.id);
        if (error) { msg.replaceChildren(notice('error', errText(error), schemaHint(error))); return; }
        dlg.close();
        toast(isNew ? 'Announcement posted.' : 'Saved.', 'ok');
        load();
      });
    });
  }

  async function togglePin(a, btn) {
    const pin = !a.pinned;
    await busy(btn, async () => {
      const { error } = await sb.from('announcements').update({ pinned: pin }).eq('id', a.id);
      if (error) { toast(errText(error) + schemaHint(error), 'error'); await load(a.id); return; }
      toast(pin ? 'Pinned to the top.' : 'Unpinned.', 'ok');
      await load(a.id);
    });
  }

  async function del(a, btn) {
    if (!(await confirmBox(`"${a.title}" will be deleted.`, { title: 'Delete this announcement?', ok: 'Delete', danger: true }))) return;
    await busy(btn, async () => {
      const { error } = await sb.from('announcements').delete().eq('id', a.id);
      if (error) { toast(errText(error), 'error'); return; }
      toast('Announcement deleted.', 'ok');
      await load();
    });
  }

  function draw() {
    const newBtn = h('button', { class: 'btn', type: 'button', onclick: () => editor(null) }, icon('plus', { size: 18 }), 'New announcement');
    const full = pinnedCount() >= MAX_PINS;
    mount(page,
      pageHead('Announcements', { subtitle: `News and updates for active ${W.people}. Pin up to ${MAX_PINS} to keep them at the top.`, actions: newBtn }),
      list.length === 0 ? emptyState('bell', 'No announcements yet', 'Post your first update for the team.')
        : h('ul', { class: 'item-list' }, list.map((a) => {
          const delBtn = h('button', { type: 'button', class: 'btn btn-small btn-danger' }, 'Delete');
          delBtn.addEventListener('click', () => del(a, delBtn));
          let pinPart = null;
          if (a.published) {
            const blocked = !a.pinned && full;
            const pinBtn = h('button', {
              type: 'button', class: 'btn btn-small btn-outline', disabled: blocked, dataset: { pin: String(a.id) },
              'aria-label': `${a.pinned ? 'Unpin' : 'Pin'} “${a.title}”`,
            }, h('span', { 'aria-hidden': 'true' }, '📌'), a.pinned ? 'Unpin' : 'Pin');
            pinBtn.addEventListener('click', () => togglePin(a, pinBtn));
            pinPart = blocked ? [pinBtn, h('span', { class: 'small muted' }, `Unpin one first (${MAX_PINS} at most)`)] : pinBtn;
          }
          return h('li', { class: `card post${a.pinned ? ' is-pinned' : ''}` },
            h('div', { class: 'post-meta' },
              a.pinned ? pill('pill pill-pinned', '📌', 'Pinned') : null,
              a.published ? pill('pill pill-lime', '✅', 'Published') : pill('pill pill-yellow', '⏳', 'Draft'),
              h('span', { class: 'inline-badge' }, icon('calendar', { size: 16 }), fmtDateTime(a.created_at))),
            h('h2', {}, a.title),
            h('p', { class: 'pre clamp post-body muted' }, a.body),
            h('div', { class: 'row-actions' },
              h('button', { type: 'button', class: 'btn btn-small btn-outline', onclick: () => editor(a) }, icon('edit', { size: 16 }), 'Edit'),
              pinPart, delBtn));
        })));
  }

  await load();
  return page;
}

// ---------------------------------------------------------------------
//  Admin team (OWNER ONLY): helper admins, their titles, remove / deactivate.
// ---------------------------------------------------------------------
export async function team(_params, { go }) {
  const { data, error } = await sb.from('profiles').select('*').in('role', ['admin', 'owner']).order('role', { ascending: false }).order('full_name');
  if (error) return notice('error', errText(error));
  const reload = () => go('admin/team');

  const changeTitle = (p) => {
    const title = field('Title', { value: p.title || 'Admin', maxlength: 40, required: true });
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, 'Save');
    const form = h('form', { class: 'form' }, title.wrap, msg, save);
    const dlg = openDialog(`Title for ${p.full_name || p.email}`, form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const { error: err } = await sb.rpc('owner_set_admin', { p_user_id: p.id, p_make_admin: true, p_title: title.input.value.trim() });
        if (err) { msg.replaceChildren(notice('error', errText(err))); return; }
        dlg.close();
        toast('Title saved.', 'ok');
        reload();
      });
    });
  };

  const rows = data.map((p) => {
    const actions = h('div', { class: 'row-actions end' });
    const btn = (label, cls, fn) => {
      const b = h('button', { type: 'button', class: `btn btn-small ${cls}`, 'aria-label': `${label}: ${p.full_name}` }, label);
      b.addEventListener('click', () => fn(b));
      actions.append(b);
    };
    if (p.role === 'admin') {
      btn('Change title', 'btn-outline', () => changeTitle(p));
      btn(p.status === 'active' ? 'Deactivate' : 'Reactivate', 'btn-outline', (b) => busy(b, async () => {
        const { error: err } = await sb.from('profiles').update({ status: p.status === 'active' ? 'inactive' : 'active' }).eq('id', p.id);
        if (err) { toast(errText(err), 'error'); return; }
        reload();
      }));
      btn('Remove admin', 'btn-danger', async (b) => {
        if (!(await confirmBox(`${p.full_name || p.email} will lose admin access and go back to being one of the ${W.people}.`,
          { title: 'Remove admin access?', ok: 'Remove admin', danger: true }))) return;
        busy(b, async () => {
          const { error: err } = await sb.rpc('owner_set_admin', { p_user_id: p.id, p_make_admin: false });
          if (err) { toast(errText(err), 'error'); return; }
          toast('Admin access removed.', 'ok');
          reload();
        });
      });
    }
    return h('tr', {},
      h('th', { scope: 'row' }, person(p)),
      h('td', { 'data-label': 'Title' }, p.role === 'owner' ? pill('pill pill-sky', '★', 'Owner') : pill('pill pill-sky', '★', p.title || 'Admin')),
      h('td', { 'data-label': 'Status' }, statusPill(p.status)),
      h('td', { 'data-label': 'Phone', class: 'nowrap' }, p.phone || '–'),
      h('td', { class: 'cell-actions' }, p.role === 'owner' ? h('span', { class: 'small muted' }, 'You') : actions));
  });

  return h('div', { class: 'stack' },
    pageHead('Admin team', { subtitle: 'People who can use the admin pages. Only you, the owner, can change this list.' }),
    notice('info', `Admins can approve and edit ${W.people}, manage lessons, announcements, quizzes, badges, links and settings, and export CSV files. `,
      `Only you can delete ${W.people} and make or remove admins. To add an admin, go to `,
      h('a', { href: '#/admin/volunteers' }, W.People), ', tap Manage on someone who is active, then Make admin.'),
    h('div', { class: 'table-wrap responsive', tabindex: '0', role: 'region', 'aria-label': 'Admin team' },
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Name', 'Title', 'Status', 'Phone', ''].map((t) => h('th', { scope: 'col' }, t || h('span', { class: 'sr-only' }, 'Actions'))))),
        h('tbody', {}, rows))),
    h('p', { class: 'small muted' }, `Only your owner account needs two-factor login. Admins can see and export ${W.people}' ` +
      'details, so ask them to use a strong password that they don\'t use anywhere else, and remove admins who stop helping.'));
}
