// =====================================================================
//  States of Malaysia, and the "State + Area" fields used by the sign-up
//  form and the admin's "Edit details" window.
//
//  A state can have a ready-made list of areas (districts or towns), kept
//  in the database table "areas" and changed on the admin Settings page.
//  Sabah starts with its districts. For a state with no list, people type
//  their town instead.
// =====================================================================
import { sb, fetchAll } from './supabase.js';
import { h, mount } from './ui.js';

// The same list as public.malaysia_states() in supabase/schema.sql.
export const STATES = ['Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Penang',
  'Perak', 'Perlis', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'];
export const TERRITORIES = ['Kuala Lumpur', 'Labuan', 'Putrajaya'];
export const ALL_STATES = [...STATES, ...TERRITORIES];

const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/** "Kota Kinabalu, Sabah" (either part may be missing). */
export const placeText = (p) => [p?.area, p?.state].filter(Boolean).join(', ');

/**
 * The ready-made lists: Map of state -> [{ id, name }] sorted by name.
 * If the lists cannot be loaded, the map is empty and every state simply
 * gets a box to type the town.
 */
export async function loadAreaLists() {
  const lists = new Map();
  if (!sb) return lists;
  try {
    const { data, error } = await fetchAll('areas', 'id, state, name', (q) => q.order('id'));
    if (error) return lists;
    for (const row of data) {
      if (!lists.has(row.state)) lists.set(row.state, []);
      lists.get(row.state).push({ id: row.id, name: row.name });
    }
    for (const names of lists.values()) names.sort((a, b) => byName(a.name, b.name));
  } catch { /* keep the empty map */ }
  return lists;
}

/** <option>s for a state <select>, in two groups. */
export function stateOptions(selected = '', firstLabel = 'Choose your state') {
  const opt = (value, label) => h('option', { value, selected: value === selected }, label);
  return [
    opt('', firstLabel),
    h('optgroup', { label: 'States' }, STATES.map((s) => opt(s, s))),
    h('optgroup', { label: 'Federal Territories' }, TERRITORIES.map((s) => opt(s, s))),
  ];
}

let pickerCount = 0;
const OTHER = '__other__';

/**
 * State + Area fields.
 *   const place = placePicker({ lists, state: 'Sabah', area: 'Papar', required: true });
 *   form.append(place.el);
 *   place.value()  ->  { state: 'Sabah', area: 'Papar' }
 */
export function placePicker({ lists = new Map(), state = '', area = '', required = false } = {}) {
  const id = `place${++pickerCount}`;
  const reqMark = () => (required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null);

  const stateSel = h('select', { id: `${id}-state`, required, autocomplete: 'address-level1' },
    stateOptions(ALL_STATES.includes(state) ? state : ''));
  const stateField = h('div', { class: 'field' }, h('label', { for: stateSel.id }, 'State', reqMark()), stateSel);

  const listSel = h('select', { id: `${id}-list`, required });
  const typed = h('input', { type: 'text', id: `${id}-typed`, maxlength: 120, autocomplete: 'address-level2' });
  const areaLabel = h('label', {}, 'Area', reqMark());
  const hint = h('p', { class: 'hint', id: `${id}-hint` });
  const otherLabel = h('label', { for: typed.id }, 'Type your area', reqMark());
  const areaBox = h('div', { class: 'stack-sm' });
  const areaField = h('div', { class: 'field' }, areaLabel, hint, areaBox);

  let current = area;       // remembered while the state changes
  let otherChosen = false;  // "Other" picked in the list, nothing typed yet

  function draw() {
    const names = lists.get(stateSel.value) || [];
    typed.required = required;
    if (names.length) {
      const inList = names.some((n) => n.name === current);
      const choice = inList ? current : (current || otherChosen) ? OTHER : '';
      mount(listSel,
        h('option', { value: '' }, 'Choose your area'),
        names.map((n) => h('option', { value: n.name, selected: n.name === choice }, n.name)),
        h('option', { value: OTHER, selected: choice === OTHER }, 'Other (not in the list)'));
      listSel.value = choice;
      areaLabel.htmlFor = listSel.id;
      hint.textContent = 'Choose the district nearest to you.';
      listSel.setAttribute('aria-describedby', hint.id);
      const other = listSel.value === OTHER;
      typed.value = other ? current : '';
      typed.placeholder = '';
      typed.required = required && other;
      mount(areaBox, listSel, other ? h('div', { class: 'field' }, otherLabel, typed) : null);
    } else {
      areaLabel.htmlFor = typed.id;
      hint.textContent = stateSel.value ? 'Your town or area, e.g. Kuching or Petaling Jaya.' : 'Choose your state first, then your town or area.';
      typed.setAttribute('aria-describedby', hint.id);
      typed.placeholder = 'e.g. Petaling Jaya';
      typed.value = current;
      mount(areaBox, typed);
    }
  }

  let shownState = stateSel.value;
  stateSel.addEventListener('change', () => {
    // A district from one state's list makes no sense in another state.
    const inList = (st) => (lists.get(st) || []).some((n) => n.name === current);
    if (inList(shownState)) current = '';
    const names = lists.get(stateSel.value) || [];
    if (names.length && !inList(stateSel.value)) current = '';
    otherChosen = false;
    shownState = stateSel.value;
    draw();
  });
  listSel.addEventListener('change', () => {
    otherChosen = listSel.value === OTHER;
    current = otherChosen ? '' : listSel.value;
    draw();
    if (otherChosen) typed.focus();
  });
  typed.addEventListener('input', () => { current = typed.value; });
  draw();

  return {
    el: h('div', { class: 'grid-2' }, stateField, areaField),
    value() {
      const usingList = areaBox.contains(listSel) && listSel.value && listSel.value !== OTHER;
      return { state: stateSel.value, area: (usingList ? listSel.value : typed.value).trim() };
    },
  };
}
