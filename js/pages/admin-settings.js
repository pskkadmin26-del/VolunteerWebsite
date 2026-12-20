// =====================================================================
//  Admin: Settings (every admin can use it). A short menu with four pages
//  under it, like a phone's settings:
//    Sign up    - sign-ups open or closed, "Your time with us", the areas
//                 people choose from on the sign-up form
//    Front page - "Why join us" on the first page: on/off and its words
//    Access     - whether people on a break or inactive can use the website
//    Helpline   - the "Need help?" WhatsApp number and email
//  The database checks every change (is_admin() in the policies), and a
//  trigger records who changed what, for the "Last changed by" lines.
// =====================================================================
import { sb, applySettings } from '../supabase.js';
import { h, mount, field, notice, errText, schemaHint, busy, toast, confirmBox, openDialog, fmtDateTime, pill, pageHead, extLink } from '../ui.js';
import { icon } from '../icons.js';
import { W, countPeople } from '../words.js';
import { STATES, TERRITORIES, loadAreaLists } from '../areas.js';
import { WHY_ICONS, WHY_MAX, WHY_KEYS, whyOriginal, whyWords, whyChanged, whyJoinUs } from '../why-join.js';

const DUPLICATE = '23505';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** WhatsApp number as saved: digits only, with the country code. "012-345 6789" -> "60123456789". */
function cleanWhatsApp(text) {
  let digits = String(text || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `6${digits}`;
  return digits;
}

let rowCount = 0;

/** The pages under Settings. */
function parts() {
  return {
    signup: { title: 'Sign up', iconName: 'userPlus', sub: 'Sign-ups open or closed, “Your time with us”, and areas',
      subtitle: 'Who can join, the “Your time with us” question, and the areas people choose from.' },
    front: { title: 'Front page', iconName: 'home', sub: 'The “Why join us” part of the first page',
      subtitle: 'The first page of the website, which everyone sees before they log in.' },
    access: { title: 'Access', iconName: 'lock', sub: 'Who can use the website',
      subtitle: `Whether ${W.people} on a break or inactive can still use the website.` },
    helpline: { title: 'Helpline', iconName: 'chat', sub: 'The “Need help?” WhatsApp number and email',
      subtitle: `The WhatsApp number and email ${W.people} see in the “Need help?” box.` },
  };
}

/** The Settings menu: one row per page, with what is set now (in words). */
function menu(settings) {
  const info = parts();
  const word = (text) => pill('pill pill-soft', '', text);
  const wa = Boolean(settings.contact_whatsapp), em = Boolean(settings.contact_email);
  const rows = [
    ['signup', [word(settings.signups_open ? 'Sign-ups open' : 'Sign-ups closed'),
      word(settings.ask_start_date !== false ? '“Your time with us”: on' : '“Your time with us”: off')]],
    ['front', [word(settings.why_show !== false ? '“Why join us”: on' : '“Why join us”: off'),
      word(whyChanged(settings) ? 'Your own words' : 'Original words')]],
    ['access', [word(settings.allow_on_break ? 'On break: can use it' : 'On break: no access'),
      word(settings.allow_inactive ? 'Inactive: can use it' : 'Inactive: no access')]],
    ['helpline', [word(wa && em ? 'WhatsApp and email' : wa ? 'WhatsApp only' : em ? 'Email only' : 'Not set, so the box is hidden')]],
  ];
  return h('div', { class: 'stack settings' },
    pageHead('Settings', { subtitle: 'These are for the whole website. Every admin can change them.' }),
    h('ul', { class: 'set-menu' }, rows.map(([key, state]) => h('li', {},
      h('a', { class: 'set-link', href: `#/admin/settings/${key}` },
        h('span', { class: 'set-link-icon' }, icon(info[key].iconName, { size: 22 })),
        h('span', { class: 'set-link-text' },
          h('span', { class: 'set-link-title' }, info[key].title),
          h('span', { class: 'set-link-sub' }, info[key].sub),
          h('span', { class: 'set-link-state' }, state)),
        h('span', { class: 'set-link-chev' }, icon('chevronRight', { size: 20 })))))));
}

export async function page({ part = '' } = {}) {
  const info = parts();
  if (!info[part]) part = '';   // the menu
  const [settingsRes, changesRes, breakRes, inactiveRes, firstLists] = await Promise.all([
    sb.from('settings').select('*').eq('id', 1).single(),
    part ? sb.from('setting_changes').select('key, changed_at, profiles(full_name)') : null,
    part === 'access' ? sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'on_break') : null,
    part === 'access' ? sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'inactive') : null,
    part === 'signup' ? loadAreaLists() : null,
  ]);
  if (settingsRes.error) return notice('error', errText(settingsRes.error), schemaHint(settingsRes.error));
  let settings = settingsRes.data;
  applySettings(settings);
  if (!part) return menu(settings);

  // ---- "Last changed by ... on ..." under each setting -------------------
  const lastLines = new Map();   // key -> element
  const lastLine = (key) => {
    const el = h('p', { class: 'set-last' });
    lastLines.set(key, el);
    return el;
  };
  function drawChanges(rows) {
    const byKey = new Map((rows || []).map((r) => [r.key, r]));
    for (const [key, el] of lastLines) {
      const r = byKey.get(key);
      const who = r?.profiles?.full_name;
      mount(el, r ? [icon('clock', { size: 15 }), who ? `Last changed by ${who} on ${fmtDateTime(r.changed_at)}` : `Last changed on ${fmtDateTime(r.changed_at)}`] : null);
      el.hidden = !r;
    }
  }
  async function reloadChanges() {
    const { data, error } = await sb.from('setting_changes').select('key, changed_at, profiles(full_name)');
    if (!error) drawChanges(data);
  }

  /** Save some settings columns. Returns true when it worked. */
  async function save(values) {
    const { data, error } = await sb.from('settings').update(values).eq('id', 1).select().single();
    if (error) { toast(errText(error), 'error'); return false; }
    settings = data;
    applySettings(data);
    reloadChanges();
    return true;
  }

  /** One row with an On/Off switch. The word "On"/"Off" and the knob both show the state. */
  function switchRow({ title, sub, meta = null, key, on, change }) {
    const id = `set-${++rowCount}`;
    const word = h('span', { class: 'set-state', 'aria-hidden': 'true' }, on ? 'On' : 'Off');
    const sw = h('button', {
      class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(on),
      'aria-labelledby': `${id}-t`, 'aria-describedby': `${id}-s`,
    });
    sw.addEventListener('click', () => busy(sw, async () => {
      const next = sw.getAttribute('aria-checked') !== 'true';
      if (await change(next)) {
        sw.setAttribute('aria-checked', String(next));
        word.textContent = next ? 'On' : 'Off';
      }
    }));
    return h('li', { class: 'set-row' },
      h('div', { class: 'set-text' },
        h('strong', { class: 'set-title', id: `${id}-t` }, title),
        h('p', { class: 'set-sub', id: `${id}-s` }, sub),
        meta, lastLine(key)),
      h('div', { class: 'set-ctrl' }, word, sw));
  }

  // ---- Access: who can use the website ---------------------------------
  function accessCard() {
    const onBreak = breakRes.count ?? 0;
    const inactive = inactiveRes.count ?? 0;
    return h('section', { class: 'card', 'aria-labelledby': 'set-access' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-access' }, 'Who can use the website')),
      h('p', { class: 'muted set-intro' }, `Active ${W.people} can always use it. Pending ${W.people} must be approved first, so they never get in.`),
      h('ul', { class: 'set-list' },
        switchRow({
          title: `${W.People} on break can use the website`,
          sub: 'They keep their “On break” status. When this is off, they only see a page that says they are on a break.',
          meta: onBreak ? pill('pill pill-sky', '⏸️', `${onBreak} on break now`) : pill('pill pill-soft', '', 'No one on break now'),
          key: 'access_on_break',
          on: settings.allow_on_break,
          change: async (next) => {
            if (!(await save({ allow_on_break: next }))) return false;
            toast(next ? `${W.People} on break can now use the website.` : `${W.People} on break now see only the “On break” page.`, 'ok');
            return true;
          },
        }),
        switchRow({
          title: `Inactive ${W.people} can use the website`,
          sub: 'They keep their “Inactive” status. When this is off, they only see a page that says their account is not active.',
          meta: inactive ? pill('pill pill-pink', '⛔', `${inactive} inactive now`) : pill('pill pill-soft', '', 'No one inactive now'),
          key: 'access_inactive',
          on: settings.allow_inactive,
          change: async (next) => {
            if (!(await save({ allow_inactive: next }))) return false;
            toast(next ? `Inactive ${W.people} can now use the website.` : `Inactive ${W.people} now see only the “not active” page.`, 'ok');
            return true;
          },
        })),
      h('p', { class: 'small muted' }, `Admin pages always need the status “Active”. An admin who is on a break or inactive can only use the ${W.person} pages, and only while the switch above lets them in.`));
  }

  // ---- Sign up: open or closed, and "Your time with us" ----------------
  function signupCards() {
    const closedMsg = field('Message when sign-ups are closed', {
      tag: 'textarea', rows: 3, maxlength: 300, value: settings.signups_closed_message || '',
      placeholder: 'e.g. Sign-ups are closed for now. Please check again in January.',
    }, 'Shown on the “Join us” page instead of the form. If you leave it empty, people see: “Sign-ups are closed right now. Please check again later.”');
    const msgSave = h('button', { class: 'btn btn-outline', type: 'submit' }, 'Save message');
    const msgForm = h('form', { class: 'form set-form' }, closedMsg.wrap, msgSave);
    msgForm.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(msgSave, async () => {
        if (await save({ signups_closed_message: closedMsg.input.value.trim() })) toast('Message saved.', 'ok');
      });
    });
    const signups = h('section', { class: 'card', 'aria-labelledby': 'set-signups' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-signups' }, 'Open or closed')),
      h('ul', { class: 'set-list' },
        switchRow({
          title: 'New people can sign up',
          sub: 'When this is off, the “Join us” page shows the message below instead of the form, and the database refuses new accounts. People who already have an account can still log in.',
          key: 'signups',
          on: settings.signups_open,
          change: async (next) => {
            if (!next && !(await confirmBox('New people will not be able to sign up until you turn this on again. People who already have an account can still log in.',
              { title: 'Close sign-ups?', ok: 'Close sign-ups' }))) return false;
            if (!(await save({ signups_open: next }))) return false;
            toast(next ? 'Sign-ups are open.' : 'Sign-ups are closed.', 'ok');
            return true;
          },
        })),
      msgForm);
    const timeCard = h('section', { class: 'card', 'aria-labelledby': 'set-time' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-time' }, 'Your time with us')),
      h('ul', { class: 'set-list' },
        switchRow({
          title: 'Show it on the “Join us” form',
          sub: `On: people choose “I’m new” or “I’m already a ${W.person}”, and people already helping pick the day they started. `
            + `Off: this part is hidden and everyone starts on the day they sign up. Either way, an admin can change anyone’s date in Edit details.`,
          key: 'start_date',
          on: settings.ask_start_date !== false,
          change: async (next) => {
            if (!(await save({ ask_start_date: next }))) return false;
            toast(next ? 'The “Join us” form shows “Your time with us” again.'
              : `“Your time with us” is hidden. New ${W.people} now start on the day they sign up.`, 'ok');
            return true;
          },
        })));
    return [signups, timeCard];
  }

  // ---- Helpline: the "Need help?" contact ------------------------------
  function contactCard() {
    const wa = field('WhatsApp number', {
      type: 'tel', inputmode: 'numeric', autocomplete: 'off', maxlength: 20,
      value: settings.contact_whatsapp || '', placeholder: 'e.g. 60123456789',
    }, 'With the country code (60 for Malaysia). A number that starts with 0 gets the 6 added for you.');
    const em = field('Email', {
      type: 'email', autocomplete: 'off', maxlength: 254,
      value: settings.contact_email || '', placeholder: 'e.g. help@example.com',
    });
    const contactMsg = h('div');
    const testLink = h('p', { class: 'small' });
    const drawTestLink = () => {
      const digits = settings.contact_whatsapp || '';
      mount(testLink, digits ? ['Check that it works: ', extLink(`https://wa.me/${digits}`, 'open the WhatsApp chat')] : null);
      testLink.hidden = !digits;
    };
    drawTestLink();
    const contactSave = h('button', { class: 'btn', type: 'submit' }, 'Save');
    const contactForm = h('form', { class: 'form set-form', novalidate: true }, wa.wrap, em.wrap,
      notice('info', 'Use a PSKK number and email, not someone’s personal ones. They also show at the bottom of the public pages, where anyone can see them.'),
      contactMsg, contactSave, testLink);
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const digits = cleanWhatsApp(wa.input.value);
      const email = em.input.value.trim();
      if (digits && (digits.length < 9 || digits.length > 15)) {
        contactMsg.replaceChildren(notice('error', 'The WhatsApp number should have 9 to 15 digits, with the country code, e.g. 60123456789.'));
        wa.input.focus();
        return;
      }
      if (email && (!EMAIL_RE.test(email) || email.length > 254)) {
        contactMsg.replaceChildren(notice('error', 'Please check the email address, e.g. help@example.com.'));
        em.input.focus();
        return;
      }
      contactMsg.replaceChildren();
      busy(contactSave, async () => {
        if (!(await save({ contact_whatsapp: digits, contact_email: email }))) return;
        wa.input.value = settings.contact_whatsapp || '';
        em.input.value = settings.contact_email || '';
        drawTestLink();
        toast(digits || email ? 'Contact details saved.' : 'Saved. The “Need help?” box is now hidden.', 'ok');
      });
    });
    return h('section', { class: 'card', 'aria-labelledby': 'set-contact' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-contact' }, '“Need help?” contact')),
      h('p', { class: 'muted set-intro' }, `${W.People} see this in the “Need help?” box on their Home page, and it shows at the bottom of every page. Leave both empty to hide it.`),
      contactForm,
      lastLine('contact'));
  }

  // ---- Sign up: areas for the sign-up form -------------------------------
  function areasCard() {
    let lists = firstLists;
    let chosen = 'Sabah';
    let showAllAreas = false;
    const AREAS_SHOWN = 8;   // a long list is folded, with "Show all"

    const areaWrap = h('div', { class: 'stack-sm' });
    const stateSel = h('select', { id: 'area-state' });
    stateSel.addEventListener('change', () => { chosen = stateSel.value; showAllAreas = false; drawAreas(); });

    async function reloadAreas() {
      lists = await loadAreaLists();
      drawAreas();
      reloadChanges();
    }

    function renameArea(a) {
      const f = field('New name', { value: a.name, maxlength: 80, required: true, autocomplete: 'off' },
        `People in ${chosen} who chose “${a.name}” get the new name too.`);
      const msg = h('div');
      const ok = h('button', { class: 'btn', type: 'submit' }, 'Rename');
      const form = h('form', { class: 'form' }, f.wrap, msg, ok);
      const dlg = openDialog(`Rename “${a.name}”`, form);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = f.input.value.trim();
        if (!name) { f.input.value = ''; form.reportValidity(); return; }
        busy(ok, async () => {
          const { data, error } = await sb.rpc('admin_rename_area', { p_area_id: a.id, p_new_name: name });
          if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
          dlg.close();
          const n = Number(data) || 0;
          toast(n ? `Renamed. The area was also changed for ${countPeople(n)}.` : 'Renamed.', 'ok');
          await reloadAreas();
        });
      });
    }

    async function removeArea(a, btn, isLast) {
      const text = `“${a.name}” will be taken off the ${chosen} list. People who already chose it keep it.` +
        (isLast ? ` It is the last one, so people in ${chosen} will type their town instead.` : '');
      if (!(await confirmBox(text, { title: 'Remove this area?', ok: 'Remove', danger: true }))) return;
      await busy(btn, async () => {
        const { error } = await sb.from('areas').delete().eq('id', a.id);
        if (error) { toast(errText(error), 'error'); return; }
        toast(`“${a.name}” removed.`, 'ok');
        await reloadAreas();
      });
    }

    function drawAreas() {
      const opt = (s) => {
        const n = (lists.get(s) || []).length;
        return h('option', { value: s, selected: s === chosen }, n ? `${s} (${n} areas)` : s);
      };
      mount(stateSel, h('optgroup', { label: 'States' }, STATES.map(opt)), h('optgroup', { label: 'Federal Territories' }, TERRITORIES.map(opt)));
      stateSel.value = chosen;

      const names = lists.get(chosen) || [];
      const input = h('input', { type: 'text', id: 'area-new', maxlength: 80, required: true, autocomplete: 'off', placeholder: 'Area name' });
      const addBtn = h('button', { class: 'btn', type: 'submit' }, icon('plus', { size: 18 }), 'Add');
      const addMsg = h('div');
      const addForm = h('form', { class: 'area-add' },
        h('label', { for: input.id }, names.length ? `Add an area to the ${chosen} list` : `Start a list for ${chosen}`),
        h('div', { class: 'area-add-row' }, input, addBtn),
        addMsg);
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) { input.value = ''; addForm.reportValidity(); return; }
        busy(addBtn, async () => {
          const { error } = await sb.from('areas').insert({ state: chosen, name });
          if (error) {
            addMsg.replaceChildren(notice('error', error.code === DUPLICATE ? 'That name is already in the list.' : errText(error)));
            return;
          }
          toast(`“${name}” added to ${chosen}.`, 'ok');
          await reloadAreas();
          document.getElementById('area-new')?.focus();
        });
      });

      mount(areaWrap,
        names.length
          ? h('p', { class: 'small muted' }, `People in ${chosen} choose one of these ${names.length} areas when they sign up (or “Other” and type it).`)
          : notice('info', `${chosen} has no list, so people in ${chosen} type their town when they sign up. Add areas below to give them a list to choose from instead.`),
        names.length ? h('ul', { class: 'area-list', id: 'area-list' }, names.map((a, i) => {
          const rm = h('button', { type: 'button', class: 'btn btn-small btn-danger', 'aria-label': `Remove ${a.name}` }, 'Remove');
          rm.addEventListener('click', () => removeArea(a, rm, names.length === 1));
          return h('li', { class: 'area-item', hidden: !showAllAreas && i >= AREAS_SHOWN },
            h('span', { class: 'area-name' }, a.name),
            h('span', { class: 'area-actions' },
              h('button', { type: 'button', class: 'btn btn-small btn-outline', 'aria-label': `Rename ${a.name}`, onclick: () => renameArea(a) }, 'Rename'),
              rm));
        })) : null,
        names.length > AREAS_SHOWN ? h('button', {
          type: 'button', class: 'btn btn-small btn-outline area-more', 'aria-expanded': String(showAllAreas), 'aria-controls': 'area-list',
          onclick: () => { showAllAreas = !showAllAreas; drawAreas(); },
        }, showAllAreas ? 'Show fewer' : `Show all ${names.length} areas`) : null,
        addForm);
    }
    drawAreas();

    return h('section', { class: 'card', 'aria-labelledby': 'set-areas' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-areas' }, 'Areas for the sign-up form')),
      h('p', { class: 'muted set-intro' }, 'People choose their state, then their area. A state with a list here gets a drop-down list; any other state gets a box to type the town. Sabah starts with its districts.'),
      h('div', { class: 'field' }, h('label', { for: stateSel.id }, 'State'), stateSel),
      areaWrap,
      lastLine('areas'));
  }

  // ---- Front page: "Why join us" -----------------------------------------
  function whyShowCard() {
    return h('section', { class: 'card', 'aria-labelledby': 'set-why-show' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-why-show' }, '“Why join us”')),
      h('ul', { class: 'set-list' },
        switchRow({
          title: 'Show it on the front page',
          sub: 'The part with reasons to join, under “How it works”. Off: it is hidden. The words below are kept for when you turn it on again.',
          key: 'why_show',
          on: settings.why_show !== false,
          change: async (next) => {
            if (!(await save({ why_show: next }))) return false;
            toast(next ? '“Why join us” is on the front page again.' : '“Why join us” is hidden from the front page.', 'ok');
            return true;
          },
        })));
  }

  function whyWordsCard() {
    const original = whyOriginal();
    const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim();   // one line, no extra spaces
    const label = field('Small label', { maxlength: WHY_MAX.label, autocomplete: 'off' },
      'The small capital letters above the heading. Leave it empty to hide it.');
    const title = field('Heading', { maxlength: WHY_MAX.title, required: true, autocomplete: 'off' });
    const intro = field('Short text', { tag: 'textarea', rows: 2, maxlength: WHY_MAX.intro },
      'Under the heading. Leave it empty to hide it.');
    const items = [1, 2, 3].map((n) => {
      const itemTitle = field('Title', { maxlength: WHY_MAX.itemTitle, autocomplete: 'off' });
      const itemText = field('Text', { tag: 'textarea', rows: 2, maxlength: WHY_MAX.itemText });
      const group = `why-icon-${n}-${++rowCount}`;
      const radios = WHY_ICONS.map(([name, text]) => h('input', { type: 'radio', name: group, value: name, class: 'sr-only-radio' }));
      const picks = h('div', { class: 'icon-picks' }, WHY_ICONS.map(([name, text], i) =>
        h('label', { class: 'icon-pick', title: text }, radios[i], icon(name, { size: 22 }), h('span', { class: 'sr-only' }, text))));
      return {
        n, itemTitle, itemText,
        box: h('fieldset', { class: 'why-item' }, h('legend', {}, `Item ${n}`),
          h('fieldset', { class: 'field' }, h('legend', {}, 'Icon'), picks), itemTitle.wrap, itemText.wrap),
        icon: () => radios.find((r) => r.checked)?.value || original[`why_${n}_icon`],
        setIcon: (name) => radios.forEach((r) => { r.checked = r.value === name; }),
      };
    });

    /** Put the words in the boxes. */
    function fill() {
      const w = whyWords(settings);
      label.input.value = w.why_label;
      title.input.value = w.why_title;
      intro.input.value = w.why_intro;
      for (const it of items) {
        it.setIcon(w[`why_${it.n}_icon`]);
        it.itemTitle.input.value = w[`why_${it.n}_title`];
        it.itemText.input.value = w[`why_${it.n}_text`];
      }
    }

    /** The words in the boxes, as settings columns. A word that is the same
     *  as the original is saved as null, so it keeps following the original. */
    function values() {
      const v = { why_label: clean(label.input.value), why_title: clean(title.input.value), why_intro: clean(intro.input.value) };
      for (const it of items) {
        v[`why_${it.n}_icon`] = it.icon();
        v[`why_${it.n}_title`] = clean(it.itemTitle.input.value);
        v[`why_${it.n}_text`] = clean(it.itemText.input.value);
      }
      for (const key of WHY_KEYS) if (v[key] === original[key]) v[key] = null;
      return v;
    }

    const status = h('span');
    const drawStatus = () => mount(status, whyChanged(settings)
      ? pill('pill pill-sky', '', 'Your own words') : pill('pill pill-soft', '', 'Original words'));
    // The preview repeats the boxes above, so screen readers skip it.
    const preview = h('div', { class: 'why-preview-body', 'aria-hidden': 'true' });
    const drawPreview = () => mount(preview, whyJoinUs(values(), { preview: true }));

    const saveBtn = h('button', { class: 'btn', type: 'submit' }, 'Save words');
    const resetBtn = h('button', { class: 'btn btn-outline', type: 'button' }, 'Back to the original words');
    const form = h('form', { class: 'form set-form' },
      label.wrap, title.wrap, intro.wrap,
      h('p', { class: 'hint' }, 'Up to 3 items. To hide one, leave its title and text empty.'),
      items.map((it) => it.box),
      h('div', { class: 'why-preview' },
        h('p', { class: 'why-preview-label' }, icon('eye', { size: 18 }), 'Preview: how it looks on the front page'),
        preview),
      h('div', { class: 'why-actions' }, saveBtn, resetBtn));
    form.addEventListener('input', drawPreview);
    form.addEventListener('change', drawPreview);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!clean(title.input.value)) title.input.value = '';   // only spaces: ask for a heading
      if (!form.checkValidity()) { form.reportValidity(); return; }
      busy(saveBtn, async () => {
        if (!(await save(values()))) return;
        fill(); drawStatus(); drawPreview();
        toast('Saved. The front page shows the new words.', 'ok');
      });
    });
    resetBtn.addEventListener('click', async () => {
      if (!(await confirmBox('The small label, heading, short text and the 3 items go back to the words the website started with.',
        { title: 'Back to the original words?', ok: 'Yes, go back' }))) return;
      await busy(resetBtn, async () => {
        if (!(await save(Object.fromEntries(WHY_KEYS.map((key) => [key, null]))))) return;
        fill(); drawStatus(); drawPreview();
        toast('Back to the original words.', 'ok');
      });
    });
    fill(); drawStatus(); drawPreview();

    return h('section', { class: 'card', 'aria-labelledby': 'set-why-words' },
      h('div', { class: 'card-head' }, h('h2', { id: 'set-why-words' }, 'The words'), status),
      h('p', { class: 'muted set-intro' }, 'Anyone can see the front page, so write for the public. The words show exactly as typed (no links or bold).'),
      form,
      lastLine('why_words'));
  }

  const cards = {
    signup: () => [...signupCards(), areasCard()],
    access: () => [accessCard()],
    helpline: () => [contactCard()],
    front: () => [whyShowCard(), whyWordsCard()],
  }[part]();
  drawChanges(changesRes.error ? [] : changesRes.data);

  return h('div', { class: 'stack settings' },
    pageHead(info[part].title, { subtitle: info[part].subtitle, back: { href: '#/admin/settings', label: 'Settings' } }),
    ...cards);
}
