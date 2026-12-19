// =====================================================================
//  Admin: badge manager. Create / edit badges (12 designs), switch them on
//  or off, see how many people hold each, give or remove by hand.
// =====================================================================
import { sb, fetchAll } from '../supabase.js';
import {
  h, mount, field, select, notice, errText, busy, toast, openDialog, confirmBox, fmtDate,
  pill, pageHead, emptyState,
} from '../ui.js';
import { icon } from '../icons.js';
import { badgeSvg, DESIGNS, DESIGN_KEYS } from '../badges.js';
import { W, countPeople } from '../words.js';

let pickerCount = 0;

/** Badge form: design picker + name + description + live preview. */
function badgeForm(initial, onSave, saveLabel) {
  const n = ++pickerCount;
  const b = { name: '', description: '', design: 'star', ...initial };
  const name = field('Badge name', { value: b.name, required: true, maxlength: 60 });
  const desc = field('Short description (optional)', { value: b.description, maxlength: 200 });
  const preview = h('div', { class: 'badge-preview', 'aria-live': 'polite' });
  const drawPreview = () => mount(preview,
    badgeSvg(b.design, { size: 110 }),
    h('strong', {}, name.input.value.trim() || 'Badge name'),
    desc.input.value.trim() ? h('span', { class: 'small' }, desc.input.value.trim()) : null);

  const picker = h('fieldset', { class: 'field' }, h('legend', {}, 'Design'),
    h('div', { class: 'design-grid' }, DESIGN_KEYS.map((key) => {
      const id = `design-${n}-${key}`;
      const radio = h('input', { type: 'radio', name: `design-${n}`, value: key, id, checked: b.design === key, class: 'sr-only-radio' });
      radio.addEventListener('change', () => { b.design = key; drawPreview(); });
      return h('label', { class: 'design-tile', for: id }, radio, badgeSvg(key, { size: 52 }), h('span', { class: 'small' }, DESIGNS[key].label));
    })));

  name.input.addEventListener('input', drawPreview);
  desc.input.addEventListener('input', drawPreview);
  drawPreview();

  const msg = h('div', { 'aria-live': 'polite' });
  const save = h('button', { class: 'btn', type: 'submit' }, saveLabel);
  const form = h('form', { class: 'form' },
    h('div', { class: 'badge-form-grid' },
      h('div', { class: 'stack-sm' }, name.wrap, desc.wrap, picker),
      h('div', {}, h('p', { class: 'small muted' }, 'Preview'), preview)),
    msg, save);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    busy(save, async () => {
      const error = await onSave({ name: name.input.value.trim(), description: desc.input.value.trim(), design: b.design });
      if (error) msg.replaceChildren(notice('error', errText(error)));
    });
  });
  return form;
}

export async function page(_params, { go }) {
  const [badgeRes, heldRes, peopleRes] = await Promise.all([
    sb.from('badges').select('*').order('id'),
    fetchAll('volunteer_badges', 'badge_id', (q) => q.order('id')),
    fetchAll('profiles', 'id, full_name', (q) => q.eq('role', 'volunteer').eq('status', 'active').order('full_name').order('id')),
  ]);
  const err = badgeRes.error || heldRes.error || peopleRes.error;
  if (err) return notice('error', errText(err));
  const badges = badgeRes.data;
  const holders = heldRes.data.reduce((m, r) => m.set(r.badge_id, (m.get(r.badge_id) || 0) + 1), new Map());
  const reload = () => go('admin/badges');

  // --- create (in a pop-up) ---
  function openCreate() {
    const dlg = openDialog('New badge', badgeForm({}, async (values) => {
      const { error } = await sb.from('badges').insert(values);
      if (error) return error;
      dlg.close();
      toast('Badge created.', 'ok');
      reload();
      return null;
    }, 'Create badge'));
  }

  // --- list of badges ---
  const list = h('ul', { class: 'badge-admin-list' }, badges.map((b) => {
    const toggle = h('button', { type: 'button', class: `btn btn-small ${b.enabled ? 'btn-outline' : ''}` },
      icon(b.enabled ? 'pause' : 'play', { size: 16 }), b.enabled ? 'Switch off' : 'Switch on');
    toggle.addEventListener('click', () => busy(toggle, async () => {
      const { error } = await sb.from('badges').update({ enabled: !b.enabled }).eq('id', b.id);
      if (error) { toast(errText(error), 'error'); return; }
      toast(b.enabled ? `"${b.name}" switched off.` : `"${b.name}" switched on.`, 'ok');
      reload();
    }));
    const edit = h('button', { type: 'button', class: 'btn btn-small btn-outline' }, icon('edit', { size: 16 }), 'Edit');
    edit.addEventListener('click', () => {
      const dlg = openDialog(`Edit badge: ${b.name}`, badgeForm(b, async (values) => {
        const { error } = await sb.from('badges').update(values).eq('id', b.id);
        if (error) return error;
        dlg.close();
        toast('Badge saved.', 'ok');
        reload();
        return null;
      }, 'Save changes'));
    });
    const count = holders.get(b.id) || 0;
    return h('li', { class: `card badge-admin ${b.enabled ? '' : 'is-off'}` },
      badgeSvg(b.design, { size: 64 }),
      h('div', { class: 'badge-admin-text' },
        h('strong', {}, b.name),
        b.description ? h('span', { class: 'small' }, b.description) : null,
        h('span', { class: 'small' }, b.builtin_key ? 'Ready-made · ' : '', `${countPeople(count)} ${count === 1 ? 'holds' : 'hold'} this`),
        b.enabled ? pill('pill pill-lime', '✅', 'On') : pill('pill pill-pink', '⏸️', 'Off')),
      h('div', { class: 'row-actions' }, edit, toggle));
  }));

  // --- give / remove by hand ---
  const personSel = h('select', { id: 'give-person' },
    select([{ value: '', label: '— Choose someone —' }, ...peopleRes.data.map((p) => ({ value: p.id, label: p.full_name || '(no name)' }))]));
  const enabledBadges = badges.filter((b) => b.enabled);
  const badgeSel = h('select', { id: 'give-badge' }, select(enabledBadges.map((b) => ({ value: b.id, label: b.name }))));
  const giveBtn = h('button', { type: 'button', class: 'btn' }, icon('award', { size: 18 }), 'Give badge');
  const held = h('div', { 'aria-live': 'polite' });
  const heldTitle = h('h3', { hidden: true }, 'Badges they hold');

  let heldRequest = 0;
  async function showHeld() {
    const ask = ++heldRequest;            // ignore answers to older requests
    heldTitle.hidden = !personSel.value;
    if (!personSel.value) { held.replaceChildren(); return; }
    const { data, error } = await sb.from('volunteer_badges')
      .select('id, awarded_at, quiz_id, badges(name, design), quizzes(title)').eq('user_id', personSel.value).order('awarded_at');
    if (ask !== heldRequest) return;
    if (error) { mount(held, notice('error', errText(error))); return; }
    mount(held, data.length === 0 ? h('p', { class: 'muted' }, 'No badges yet.') : h('ul', { class: 'held-list' }, data.map((vb) => {
      const rm = h('button', { type: 'button', class: 'btn btn-small btn-danger', 'aria-label': `Remove ${vb.badges?.name || 'badge'}` },
        icon('trash', { size: 16 }), 'Remove');
      rm.addEventListener('click', async () => {
        const fromQuiz = vb.quiz_id ? '\n\nThis badge came from a quiz. To let them earn it again, reset their quiz attempt instead.' : '';
        if (!(await confirmBox(`"${vb.badges?.name}" will be taken away from them.${fromQuiz}`,
          { title: 'Remove this badge?', ok: 'Remove badge', danger: true }))) return;
        await busy(rm, async () => {
          const { error: e } = await sb.from('volunteer_badges').delete().eq('id', vb.id);
          if (e) { toast(errText(e), 'error'); return; }
          toast('Badge removed.', 'ok');
          await showHeld();
        });
      });
      return h('li', {},
        h('span', { class: 'inline-badge' }, badgeSvg(vb.badges?.design, { size: 32 }),
          h('span', {}, h('strong', {}, vb.badges?.name || 'Badge'),
            h('span', { class: 'small muted block' }, `${fmtDate(vb.awarded_at)} · ${vb.quiz_id ? vb.quizzes?.title || 'Quiz' : 'Given by admin'}`))),
        rm);
    })));
  }
  personSel.addEventListener('change', showHeld);
  giveBtn.addEventListener('click', () => busy(giveBtn, async () => {
    if (!personSel.value || !badgeSel.value) { toast('Choose a person and a badge.', 'error'); return; }
    const { error } = await sb.from('volunteer_badges').insert({ user_id: personSel.value, badge_id: Number(badgeSel.value) });
    if (error) { toast(errText(error), 'error'); return; }
    toast('Badge given.', 'ok');
    await showHeld();
  }));

  const newBtn = h('button', { type: 'button', class: 'btn', onclick: openCreate }, icon('plus', { size: 18 }), 'New badge');

  return h('div', { class: 'stack' },
    pageHead('Badges', { subtitle: 'Quizzes give badges automatically. You can also give one by hand.', actions: newBtn }),
    badges.length === 0
      ? emptyState('award', 'No badges yet', 'Create your first badge.', null)
      : list,
    h('section', { class: 'card stack-sm' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Give or remove a badge by hand')),
      peopleRes.data.length === 0
        ? h('p', { class: 'muted' }, `There are no active ${W.people} yet.`)
        : h('div', { class: 'stack-sm' },
          h('div', { class: 'grid-2' },
            h('div', { class: 'field' }, h('label', { for: 'give-person' }, W.Person), personSel),
            h('div', { class: 'field' }, h('label', { for: 'give-badge' }, 'Badge'), badgeSel)),
          enabledBadges.length === 0 ? notice('warn', 'Switch on a badge first.') : giveBtn,
          heldTitle,
          held)));
}
