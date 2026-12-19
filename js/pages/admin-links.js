// =====================================================================
//  Admin: "Links & files". Buttons that open the team's Google Sheets,
//  Excel files, Drive folders, forms... One list, in the order the admin
//  chooses. Each link is for active people (their Home page), for admins
//  (the admin dashboard) or for both: audience 'volunteers', 'admins' or
//  'both'. The database decides who can read each link (RLS on public.links).
// =====================================================================
import { sb } from '../supabase.js';
import {
  h, mount, field, notice, errText, schemaHint, busy, toast, openDialog, confirmBox, pill, pageHead, emptyState, safeUrl,
} from '../ui.js';
import { icon } from '../icons.js';
import { W } from '../words.js';
import { LINK_COLORS, linkButton, linkKind } from '../links.js';

const forPeople = (audience) => audience === 'volunteers' || audience === 'both';
const forAdmins = (audience) => audience === 'admins' || audience === 'both';
/** The two tick boxes as one database value (null when neither is ticked). */
const audienceOf = (people, admins) => (people && admins ? 'both' : people ? 'volunteers' : admins ? 'admins' : null);

/** Who can see a link, in words (the colour is only extra). */
function audiencePills(audience) {
  return [
    forPeople(audience) ? pill('pill pill-sky', '👥', W.People) : null,
    forAdmins(audience) ? pill('pill pill-brand', '🛡️', 'Admins') : null,
  ];
}

export async function page() {
  const pageEl = h('div', { class: 'stack' });
  let links = [];

  async function load() {
    const { data, error } = await sb.from('links').select('*').order('position').order('id');
    if (error) { mount(pageEl, notice('error', errText(error), schemaHint(error))); return; }
    links = data;
    draw();
  }

  const lastPosition = () => links.reduce((m, l) => Math.max(m, l.position || 0), 0);

  /** Save a new order: positions 10, 20, 30... */
  async function saveOrder(list) {
    const jobs = list.map((l, i) => ({ l, pos: (i + 1) * 10 })).filter(({ l, pos }) => l.position !== pos)
      .map(({ l, pos }) => sb.from('links').update({ position: pos }).eq('id', l.id));
    const results = await Promise.all(jobs);
    const failed = results.find((r) => r.error);
    if (failed) toast(errText(failed.error), 'error');
  }

  async function move(link, step, btn) {
    const list = links.slice();
    const i = list.indexOf(link);
    const j = i + step;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await busy(btn, async () => {
      await saveOrder(list);
      await load();
      // Keep the keyboard where it was: on the same button of the moved link.
      document.querySelector(`[data-link="${link.id}"][data-move="${step}"]`)?.focus();
    });
  }

  async function toggleShown(link, btn) {
    await busy(btn, async () => {
      const { error } = await sb.from('links').update({ published: !link.published }).eq('id', link.id);
      if (error) { toast(errText(error), 'error'); return; }
      toast(link.published ? 'Hidden. It no longer shows on the website.' : 'Shown again.', 'ok');
      await load();
    });
  }

  async function del(link, btn) {
    if (!(await confirmBox(`“${link.title}” will be deleted from this website. The file itself is not touched.`,
      { title: 'Delete this link?', ok: 'Delete', danger: true }))) return;
    await busy(btn, async () => {
      const { error } = await sb.from('links').delete().eq('id', link.id);
      if (error) { toast(errText(error), 'error'); return; }
      toast('Link deleted.', 'ok');
      await load();
    });
  }

  function editor(link) {
    const isNew = !link;
    const row = link || { title: '', url: '', note: '', color: 'teal', audience: 'volunteers', published: true };
    const title = field('Title', { value: row.title, required: true, maxlength: 80, autocomplete: 'off', placeholder: 'e.g. Event logsheet' });
    const url = field('Link', {
      type: 'url', value: row.url, required: true, maxlength: 1000, autocomplete: 'off', inputmode: 'url',
      placeholder: 'https://docs.google.com/spreadsheets/…',
    }, 'Copy it from the file’s Share button. It must start with https://');
    const note = field('Short note (optional)', { value: row.note, maxlength: 200, autocomplete: 'off', placeholder: 'e.g. Fill in after each event' },
      'A few words under the title. If you leave it empty, the button says what the link opens, e.g. “Google Sheets”.');

    const radios = (name, options, current) => h('div', { class: 'choice-row', role: 'radiogroup' }, options.map((o) => {
      const id = `${name}-${o.value}`;
      return h('label', { class: `choice ${o.cls || ''}`, for: id },
        h('input', { type: 'radio', name, id, value: o.value, checked: o.value === current }),
        o.swatch ? h('span', { class: `swatch swatch-${o.value}`, 'aria-hidden': 'true' }) : null,
        h('span', {}, o.label));
    }));
    const colorGroup = radios('link-color', LINK_COLORS.map((c) => ({ ...c, swatch: true })), row.color);
    const colorField = h('fieldset', { class: 'field fieldset' }, h('legend', {}, 'Colour'), colorGroup);
    // Who can see it: tick one or both.
    const forPeopleBox = h('input', { type: 'checkbox', id: 'link-aud-volunteers', checked: forPeople(row.audience), 'aria-describedby': 'link-aud-hint' });
    const forAdminsBox = h('input', { type: 'checkbox', id: 'link-aud-admins', checked: forAdmins(row.audience), 'aria-describedby': 'link-aud-hint' });
    const audienceOption = (input, label, sub) => h('label', { class: 'choice choice-block', for: input.id }, input,
      h('span', {}, h('strong', {}, label), h('span', { class: 'small muted block' }, sub)));
    const audienceField = h('fieldset', { class: 'field fieldset' },
      h('legend', {}, 'Who can see it'),
      h('p', { class: 'hint', id: 'link-aud-hint' }, 'Tick one or both.'),
      h('div', { class: 'choice-col' },
        audienceOption(forPeopleBox, `Active ${W.people}`, 'On their Home page'),
        audienceOption(forAdminsBox, 'Admins', 'On the admin dashboard')));
    const shown = h('input', { type: 'checkbox', id: 'link-shown', checked: row.published });
    const shownField = h('label', { class: 'check', for: 'link-shown' }, shown, h('span', {}, 'Show this link on the website'));

    const preview = h('div', { class: 'link-preview' });
    const values = () => ({
      title: title.input.value.trim(),
      url: url.input.value.trim(),
      note: note.input.value.trim(),
      color: colorGroup.querySelector('input:checked')?.value || 'teal',
      audience: audienceOf(forPeopleBox.checked, forAdminsBox.checked),
      published: shown.checked,
    });
    const drawPreview = () => {
      const v = values();
      const safe = safeUrl(v.url);
      const btn = safe && safe.startsWith('https://') ? linkButton({ ...v, url: safe, title: v.title || 'Your title' }, { preview: true }) : null;
      mount(preview, h('p', { class: 'small muted' }, 'Preview'),
        btn || h('p', { class: 'small muted preview-empty' }, 'Type a link that starts with https:// to see the button.'));
    };
    drawPreview();

    const msg = h('div');
    const save = h('button', { class: 'btn', type: 'submit' }, isNew ? 'Add link' : 'Save changes');
    const form = h('form', { class: 'form', novalidate: true }, title.wrap, url.wrap, note.wrap, colorField, audienceField, shownField, preview, msg, save);
    form.addEventListener('input', drawPreview);
    form.addEventListener('change', drawPreview);
    const dlg = openDialog(isNew ? 'New link' : 'Edit link', form);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = values();
      const safe = safeUrl(v.url);
      if (!v.title) { msg.replaceChildren(notice('error', 'Please give the link a title.')); title.input.focus(); return; }
      if (!v.audience) {
        msg.replaceChildren(notice('error', `Tick who can see it: Active ${W.people}, Admins, or both.`));
        forPeopleBox.focus();
        return;
      }
      if (!safe || !safe.startsWith('https://') || /\s/.test(v.url)) {
        msg.replaceChildren(notice('error', 'The link must be a full web address that starts with https:// (copy it from the file’s Share button).'));
        url.input.focus();
        return;
      }
      if (safe.length > 1000) { msg.replaceChildren(notice('error', 'That link is too long.')); url.input.focus(); return; }
      msg.replaceChildren();
      busy(save, async () => {
        const row2 = { ...v, url: safe };
        let error;
        if (isNew) {
          row2.position = lastPosition() + 10;   // new links go at the end
          ({ error } = await sb.from('links').insert(row2));
        } else {
          ({ error } = await sb.from('links').update(row2).eq('id', row.id));
        }
        if (error) {
          // "both" needs the newest schema.sql (an older database only knows one or the other).
          const oldDatabase = error.code === '23514' && /audience/.test(String(error.message || ''));
          msg.replaceChildren(oldDatabase
            ? notice('error', 'To show a link to both, the database needs the latest supabase/schema.sql: open the Supabase SQL Editor, paste the whole file and press Run (see SETUP.md).')
            : notice('error', errText(error), schemaHint(error)));
          return;
        }
        dlg.close();
        toast(isNew ? 'Link added.' : 'Saved.', 'ok');
        await load();
      });
    });
  }

  function linkItem(link, i, count) {
    const kind = linkKind(link.url);
    const btn = (label, cls, iconName, fn, extra = {}) => {
      const b = h('button', { type: 'button', class: `btn btn-small ${cls}`, ...extra }, iconName ? icon(iconName, { size: 16 }) : null, label);
      b.addEventListener('click', () => fn(b));
      return b;
    };
    const up = btn('', 'btn-outline icon-only', 'arrowUp', (b) => move(link, -1, b),
      { 'aria-label': `Move “${link.title}” up`, title: 'Move up', disabled: i === 0, dataset: { link: String(link.id), move: '-1' } });
    const down = btn('', 'btn-outline icon-only', 'arrowDown', (b) => move(link, 1, b),
      { 'aria-label': `Move “${link.title}” down`, title: 'Move down', disabled: i === count - 1, dataset: { link: String(link.id), move: '1' } });
    return h('li', { class: `card link-item ${link.published ? '' : 'is-hidden'}` },
      h('div', { class: 'link-item-main' },
        linkButton(link) || h('p', { class: 'small' }, link.title),
        h('div', { class: 'link-item-meta' },
          h('span', { class: 'sr-only' }, 'Who can see it: '),
          audiencePills(link.audience),
          link.published ? pill('pill pill-lime', '✅', 'Shown') : pill('pill pill-yellow', '🙈', 'Hidden'),
          h('span', { class: 'small muted' }, kind.label))),
      h('div', { class: 'row-actions link-item-actions' },
        up, down,
        btn('Edit', 'btn-outline', 'edit', () => editor(link), { 'aria-label': `Edit “${link.title}”` }),
        btn(link.published ? 'Hide' : 'Show', 'btn-outline', link.published ? 'eyeOff' : 'eye', (b) => toggleShown(link, b),
          { 'aria-label': `${link.published ? 'Hide' : 'Show'} “${link.title}”` }),
        btn('Delete', 'btn-danger', 'trash', (b) => del(link, b), { 'aria-label': `Delete “${link.title}”` })));
  }

  function draw() {
    const newBtn = h('button', { class: 'btn', type: 'button', onclick: () => editor(null) }, icon('plus', { size: 18 }), 'New link');
    mount(pageEl,
      pageHead('Links & files', {
        subtitle: 'Buttons that open your Google Sheets, Excel files, Drive folders and forms in a new tab.',
        actions: newBtn,
      }),
      notice('info', 'This page only keeps the link. Who can open the file itself is set in the file’s own Share settings ',
        '(for example in Google Drive: Share, then General access), so check those too.'),
      links.length === 0
        ? emptyState('link', 'No links yet', `Add a link to a logsheet, form or folder. Then tick who can see it: active ${W.people}, admins, or both.`)
        : h('section', { class: 'stack-sm', 'aria-labelledby': 'links-all' },
          h('div', { class: 'group-head' },
            h('div', {},
              h('h2', { id: 'links-all' }, `Your links (${links.length})`),
              h('p', { class: 'small muted' },
                h('span', { 'aria-hidden': 'true' }, '👥 '), h('strong', {}, W.People), `: on the Home page of active ${W.people}. `,
                h('span', { 'aria-hidden': 'true' }, '🛡️ '), h('strong', {}, 'Admins'), `: on the admin dashboard. ${W.People} never receive a link that is only for admins.`))),
          h('ul', { class: 'item-list' }, links.map((l, i) => linkItem(l, i, links.length)))));
  }

  await load();
  return pageEl;
}
