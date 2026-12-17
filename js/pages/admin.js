// =====================================================================
//  Admin pages: Dashboard, Volunteers, Lessons editor, Announcements
//  editor, Admin team. Every action here is ALSO checked by the database
//  (is_admin() + aal2), so hiding a button is only for convenience.
// =====================================================================
import { sb, state, isOwner, fetchAll } from '../supabase.js';
import {
  h, mount, field, select, notice, errText, busy, toast, openDialog, confirmBox, extLink,
  fmtDate, fmtDateTime, daysSince, monthKey, monthLabel, statusPill, statusLabel, pill, safeUrl,
  pageHead, emptyState, avatar, statTile, fmtNumber,
} from '../ui.js';
import { icon } from '../icons.js';
import { downloadCsv } from '../csv.js';

const PAGE_SIZE = 50;

/** WhatsApp link for a Malaysian phone number typed by a volunteer (digits only). */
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
  const { data: people, error } = await fetchAll('profiles', 'id, full_name, area, status, created_at',
    (q) => q.eq('role', 'volunteer').order('created_at', { ascending: false }).order('id'));
  if (error) return notice('error', errText(error));

  const count = (s) => people.filter((p) => p.status === s).length;
  const thisMonth = monthKey(Date.now());
  const newThisMonth = people.filter((p) => monthKey(p.created_at) === thisMonth).length;

  // Last 12 months, oldest first.
  const months = [];
  const now = new Date(Date.now() + 8 * 3600e3);   // Malaysia "today"
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  const perMonth = months.map((m) => people.filter((p) => monthKey(p.created_at) === m).length);
  const max = Math.max(1, ...perMonth);

  const chart = h('div', { class: 'chart', role: 'img', 'aria-label': `Sign-ups per month for the last 12 months: ${months.map((m, i) => `${monthLabel(m)} ${perMonth[i]}`).join(', ')}` },
    months.map((m, i) => {
      const bar = h('div', { class: `bar ${perMonth[i] === 0 ? 'is-zero' : ''}` });
      bar.style.height = `${Math.max(perMonth[i] ? 4 : 1.5, (perMonth[i] / max) * 100)}%`;
      return h('div', { class: 'bar-col', 'aria-hidden': 'true' },
        h('div', { class: 'bar-track' }, perMonth[i] ? h('span', { class: 'bar-value' }, fmtNumber(perMonth[i])) : null, bar),
        h('span', { class: 'bar-label' }, monthLabel(m).slice(0, 3)));
    }));

  const pending = count('pending');
  const first = (state.profile?.full_name || '').split(' ')[0];
  const recent = people.slice(0, 6);
  const quick = (href, iconName, label) => h('a', { class: 'quick-action', href },
    h('span', { class: 'qa-icon' }, icon(iconName, { size: 18 })), label);

  return h('div', { class: 'stack' },
    pageHead('Dashboard', { subtitle: first ? `Welcome back, ${first}. Here is how your volunteer team is doing.` : 'Here is how your volunteer team is doing.' }),
    pending ? h('div', { class: 'callout' },
      h('div', { class: 'callout-text' }, h('span', { class: 'callout-icon' }, icon('hourglass', { size: 20 })),
        h('span', {}, `${pending} volunteer${pending === 1 ? ' is' : 's are'} waiting for approval`)),
      h('a', { class: 'btn btn-dark', href: '#/admin/volunteers?status=pending' }, 'Review now', icon('arrowRight', { size: 18 }))) : null,
    h('div', { class: 'stat-grid cols-6' },
      statTile('users', 'Total volunteers', fmtNumber(people.length), 'brand'),
      statTile('checkCircle', '✅ Active', fmtNumber(count('active')), 'lime'),
      statTile('hourglass', '⏳ Pending', fmtNumber(pending), 'yellow'),
      statTile('pause', '⏸️ On break', fmtNumber(count('on_break')), 'sky'),
      statTile('userX', '⛔ Inactive', fmtNumber(count('inactive')), 'pink'),
      statTile('sparkles', 'New this month', fmtNumber(newThisMonth), 'brand')),
    h('div', { class: 'two-col' },
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h2', {}, 'Sign-ups per month'), h('span', { class: 'small muted' }, 'Last 12 months')),
        chart),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h2', {}, 'Newest sign-ups'), h('a', { class: 'small', href: '#/admin/volunteers' }, 'See all')),
        recent.length === 0 ? h('p', { class: 'muted' }, 'No volunteers yet.')
          : h('ul', { class: 'recent-list' }, recent.map((p) => h('li', {},
            h('div', { class: 'person' }, avatar(p.full_name, 'sm'),
              h('div', { class: 'person-text' }, h('strong', {}, p.full_name || '–'), h('span', { class: 'small' }, `${p.area || ''}${p.area ? ' · ' : ''}${fmtDate(p.created_at)}`))),
            statusPill(p.status)))))),
    h('section', {},
      h('h2', { class: 'h3' }, 'Quick actions'),
      h('div', { class: 'quick-actions' },
        quick('#/admin/announcements', 'bell', 'Post an announcement'),
        quick('#/admin/quiz/new', 'quiz', 'Create a quiz'),
        quick('#/admin/lessons', 'book', 'Add a lesson'),
        quick('#/admin/badges', 'award', 'Give a badge'))));
}

// ---------------------------------------------------------------------
//  Volunteers
// ---------------------------------------------------------------------
export async function volunteers() {
  const [peopleRes, progRes, attRes, badgeRes] = await Promise.all([
    fetchAll('profiles', '*', (q) => q.eq('role', 'volunteer').order('created_at', { ascending: false }).order('id')),
    fetchAll('lesson_progress', 'user_id', (q) => q.order('user_id').order('lesson_id')),
    fetchAll('quiz_attempts', 'user_id', (q) => q.not('submitted_at', 'is', null).order('id')),
    fetchAll('volunteer_badges', 'user_id', (q) => q.order('id')),
  ]);
  const err = peopleRes.error || progRes.error || attRes.error || badgeRes.error;
  if (err) return notice('error', errText(err));

  const tally = (rows) => rows.reduce((m, r) => m.set(r.user_id, (m.get(r.user_id) || 0) + 1), new Map());
  const lessonsDone = tally(progRes.data), quizzesDone = tally(attRes.data), badgesHeld = tally(badgeRes.data);
  const people = peopleRes.data;

  // ?status=pending in the address (from the dashboard button) pre-selects a filter.
  const FILTERS = ['pending', 'active', 'on_break', 'inactive'];
  const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('status');
  let status = FILTERS.includes(wanted) ? wanted : '';
  let limit = PAGE_SIZE;

  const search = h('input', { type: 'search', id: 'vol-search', placeholder: 'Search name, phone, area or email', 'aria-label': 'Search volunteers', autocomplete: 'off' });
  const filterBox = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Show volunteers' });
  const tbody = h('tbody');
  const countText = h('p', { class: 'count-text', 'aria-live': 'polite' });
  const moreBtn = h('button', { type: 'button', class: 'btn btn-outline' });
  moreBtn.addEventListener('click', () => { limit += PAGE_SIZE; draw(); });

  const filtered = () => {
    const q = search.value.trim().toLowerCase();
    return people.filter((p) => (!status || p.status === status)
      && (!q || [p.full_name, p.phone, p.area, p.email].some((v) => (v || '').toLowerCase().includes(q))));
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
      { title: 'Delete this volunteer?', ok: 'Delete for good', danger: true });
    if (!ok) return false;
    let done = false;
    await busy(btn, async () => {
      const { error } = await sb.rpc('admin_delete_volunteer', { p_user_id: p.id });
      if (error) { toast(errText(error), 'error'); return; }
      people.splice(people.indexOf(p), 1);
      toast('Volunteer deleted.', 'ok');
      done = true;
      refresh();
    });
    return done;
  }

  function edit(p) {
    const name = field('Full name', { value: p.full_name, maxlength: 120, required: true });
    const phone = field('Phone', { value: p.phone, maxlength: 30, type: 'tel' });
    const area = field('Area', { value: p.area, maxlength: 120 });
    const skills = field('Skills', { tag: 'textarea', rows: 3, value: p.skills, maxlength: 1000 });
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, 'Save changes');
    const form = h('form', { class: 'form' },
      notice('info', `Email: ${p.email}. Only the volunteer can change their email.`),
      name.wrap, h('div', { class: 'grid-2' }, phone.wrap, area.wrap),
      skills.wrap, msg, save);
    const dlg = openDialog(`Edit ${p.full_name || 'volunteer'}`, form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const { data, error } = await sb.from('profiles').update({
          full_name: name.input.value.trim(), phone: phone.input.value.trim(), area: area.input.value.trim(),
          skills: skills.input.value.trim(),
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
      h('p', {}, `${p.full_name || p.email} will be able to use the admin pages: approve and edit volunteers, ` +
        'manage lessons, announcements, quizzes and badges, and export CSV files with volunteers\' details.'),
      notice('info', 'Only you (the owner) can delete volunteers or make and remove admins. Admins don\'t need two-factor ' +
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

  /** One window with everything about a volunteer and every action. */
  function manage(p) {
    const row = (iconName, label, value) => h('div', { class: 'dl-row' },
      h('dt', {}, icon(iconName, { size: 18 }), label), h('dd', {}, value || '–'));
    const actions = h('div', { class: 'manage-actions' });
    const dlg = openDialog('Volunteer details',
      h('div', { class: 'manage-head' }, avatar(p.full_name, 'lg'),
        h('div', {}, h('strong', {}, p.full_name || '–'), h('span', { class: 'small muted block' }, p.email), statusPill(p.status))),
      h('dl', { class: 'dl dl-grid' },
        row('phone', 'Phone', p.phone),
        row('mapPin', 'Area', p.area),
        row('sparkles', 'Skills', p.skills),
        row('clock', 'Registered', fmtDate(p.created_at)),
        row('checkCircle', 'Active since', p.active_since ? `${fmtDate(p.active_since)} · ${daysSince(p.active_since)} days` : ''),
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
      ? `${fmtNumber(people.length)} volunteer${people.length === 1 ? '' : 's'}`
      : `Showing ${fmtNumber(rows.length)} of ${fmtNumber(people.length)}`;
    moreBtn.hidden = rows.length <= limit;
    moreBtn.textContent = `Show more (${fmtNumber(rows.length - limit)} more)`;
    mount(tbody, rows.length === 0
      ? h('tr', {}, h('td', { colspan: 7 }, emptyState('search', 'No volunteers match', 'Try a different search or filter.')))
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
          h('td', { 'data-label': 'Area' }, p.area || '–'),
          h('td', { 'data-label': 'Status' }, statusPill(p.status)),
          h('td', { 'data-label': 'Active since' }, p.active_since
            ? h('span', {}, fmtDate(p.active_since), h('span', { class: 'small muted block' }, `${daysSince(p.active_since)} days`)) : '–'),
          h('td', { 'data-label': 'Progress' }, h('span', { class: 'mini-stats' },
            h('span', { title: 'Lessons done' }, icon('book', { size: 16 }), String(lessonsDone.get(p.id) || 0)),
            h('span', { title: 'Quizzes done' }, icon('quiz', { size: 16 }), String(quizzesDone.get(p.id) || 0)),
            h('span', { title: 'Badges' }, icon('award', { size: 16 }), String(badgesHeld.get(p.id) || 0)),
            h('span', { class: 'sr-only' }, `${lessonsDone.get(p.id) || 0} lessons, ${quizzesDone.get(p.id) || 0} quizzes, ${badgesHeld.get(p.id) || 0} badges`))),
          h('td', { class: 'cell-actions' }, actions));
      }));
  }

  function refresh() { drawFilters(); draw(); }

  function exportCsv() {
    const rows = filtered().map((p) => [p.full_name, p.email, p.phone, p.area,
      p.skills, statusLabel(p.status), fmtDate(p.created_at), p.active_since ? fmtDate(p.active_since) : '',
      p.active_since ? daysSince(p.active_since) : '', lessonsDone.get(p.id) || 0, quizzesDone.get(p.id) || 0,
      badgesHeld.get(p.id) || 0, p.consent_at ? fmtDate(p.consent_at) : 'No']);
    downloadCsv(`volunteers-${fmtDate(Date.now())}.csv`, [['Name', 'Email', 'Phone', 'Area', 'Skills',
      'Status', 'Registered', 'Active since', 'Days active', 'Lessons done', 'Quizzes done', 'Badges', 'Consent given'], ...rows]);
    toast(`Downloaded ${rows.length} volunteer${rows.length === 1 ? '' : 's'}. Keep this file safe: it has personal details.`, 'ok');
  }

  search.addEventListener('input', () => { limit = PAGE_SIZE; draw(); });
  refresh();

  return h('div', { class: 'stack' },
    pageHead('Volunteers', {
      subtitle: 'Approve new volunteers, update details and see everyone\'s progress.',
      actions: h('button', { class: 'btn btn-outline', type: 'button', onclick: exportCsv }, icon('download', { size: 18 }), 'Export CSV'),
    }),
    h('div', { class: 'toolbar' },
      h('div', { class: 'search-box' }, icon('search', { size: 18 }), search),
      filterBox),
    countText,
    h('div', { class: 'table-wrap responsive', role: 'region', 'aria-label': 'Volunteers', tabindex: '0' },
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Volunteer', 'Phone', 'Area', 'Status', 'Active since', 'Progress', ''].map((t) =>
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
      h('label', { class: 'check', for: 'lesson-pub' }, pub, h('span', {}, 'Published (volunteers can see it)')), msg, save);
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
        h('p', { class: 'muted' }, `${data.length} finished · ${activeCount ?? 0} active volunteers`),
        data.length === 0 ? emptyState('book', 'Nobody yet', 'Volunteers who tick this lesson will appear here.')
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
    if (!(await confirmBox(`"${l.title}" will be deleted. Volunteers' ticks for it are deleted too.`, { title: 'Delete this lesson?', ok: 'Delete', danger: true }))) return;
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
      pageHead('Lessons', { subtitle: 'Short lessons volunteers read and watch on their phones. Use the arrows to change the order.', actions: newBtn }),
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
//  Announcements editor
// ---------------------------------------------------------------------
export async function announcements() {
  const page = h('div', { class: 'stack' });
  let list = [];

  async function load() {
    const { data, error } = await sb.from('announcements').select('*').order('created_at', { ascending: false }).order('id', { ascending: false });
    if (error) { mount(page, notice('error', errText(error))); return; }
    list = data;
    draw();
  }

  function editor(a) {
    const isNew = !a;
    const row = a || { title: '', body: '', published: true };
    const title = field('Title', { value: row.title, required: true, maxlength: 200 });
    const body = field('Message', { tag: 'textarea', rows: 9, value: row.body, maxlength: 10000 });
    const pub = h('input', { type: 'checkbox', id: 'ann-pub', checked: row.published });
    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, isNew ? 'Post announcement' : 'Save changes');
    const form = h('form', { class: 'form' }, title.wrap, body.wrap,
      h('label', { class: 'check', for: 'ann-pub' }, pub, h('span', {}, 'Published (volunteers can see it)')), msg, save);
    const dlg = openDialog(isNew ? 'New announcement' : 'Edit announcement', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(save, async () => {
        const values = { title: title.input.value.trim(), body: body.input.value, published: pub.checked };
        const { error } = isNew
          ? await sb.from('announcements').insert(values)
          : await sb.from('announcements').update(values).eq('id', row.id);
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
        dlg.close();
        toast(isNew ? 'Announcement posted.' : 'Saved.', 'ok');
        load();
      });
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
    mount(page,
      pageHead('Announcements', { subtitle: 'News and updates for active volunteers.', actions: newBtn }),
      list.length === 0 ? emptyState('bell', 'No announcements yet', 'Post your first update for the team.')
        : h('ul', { class: 'item-list' }, list.map((a) => {
          const delBtn = h('button', { type: 'button', class: 'btn btn-small btn-danger' }, 'Delete');
          delBtn.addEventListener('click', () => del(a, delBtn));
          return h('li', { class: 'card post' },
            h('div', { class: 'post-meta' },
              a.published ? pill('pill pill-lime', '✅', 'Published') : pill('pill pill-yellow', '⏳', 'Draft'),
              h('span', { class: 'inline-badge' }, icon('calendar', { size: 16 }), fmtDateTime(a.created_at))),
            h('h2', {}, a.title),
            h('p', { class: 'pre clamp post-body muted' }, a.body),
            h('div', { class: 'row-actions' },
              h('button', { type: 'button', class: 'btn btn-small btn-outline', onclick: () => editor(a) }, icon('edit', { size: 16 }), 'Edit'), delBtn));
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
        if (!(await confirmBox(`${p.full_name || p.email} will lose admin access and become a normal volunteer again.`,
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
    notice('info', 'Admins can approve and edit volunteers, manage lessons, announcements, quizzes and badges, and export CSV files. ',
      'Only you can delete volunteers and make or remove admins. To add an admin, go to ',
      h('a', { href: '#/admin/volunteers' }, 'Volunteers'), ', tap Manage on an active volunteer, then Make admin.'),
    h('div', { class: 'table-wrap responsive', tabindex: '0', role: 'region', 'aria-label': 'Admin team' },
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Name', 'Title', 'Status', 'Phone', ''].map((t) => h('th', { scope: 'col' }, t || h('span', { class: 'sr-only' }, 'Actions'))))),
        h('tbody', {}, rows))),
    h('p', { class: 'small muted' }, 'Only your owner account needs two-factor login. Admins can see and export volunteers\' ' +
      'details, so ask them to use a strong password that they don\'t use anywhere else, and remove admins who stop helping.'));
}
