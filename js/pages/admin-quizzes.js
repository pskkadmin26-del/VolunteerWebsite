// =====================================================================
//  Admin: quiz list, quiz builder (settings, badge levels, questions,
//  paste from Excel) and quiz results.
// =====================================================================
import { sb, fetchAll } from '../supabase.js';
import {
  h, mount, field, select, notice, errText, busy, toast, confirmBox,
  fmtDate, fmtDateTime, toLocalInput, fromLocalInput, statusPill, pill, pageHead, emptyState, statTile, avatar,
} from '../ui.js';
import { icon } from '../icons.js';
import { badgeSvg } from '../badges.js';
import { downloadCsv } from '../csv.js';
import { W, countPeople } from '../words.js';

function quizStatus(q) {
  if (!q.published) return pill('pill pill-yellow', '⏳', 'Draft');
  const now = Date.now();
  if (now < new Date(q.opens_at).getTime()) return pill('pill pill-sky', 'ℹ️', 'Upcoming');
  if (now > new Date(q.closes_at).getTime()) return pill('pill pill-pink', '⏸️', 'Closed');
  return pill('pill pill-lime', '✅', 'Open');
}

// ---------------------------------------------------------------------
//  List
// ---------------------------------------------------------------------
export async function list() {
  const [{ data: quizzes, error }, { data: attempts, error: attError }] = await Promise.all([
    sb.from('quizzes').select('*').order('opens_at', { ascending: false }).order('id', { ascending: false }),
    fetchAll('quiz_attempts', 'quiz_id', (q) => q.not('submitted_at', 'is', null).order('id')),
  ]);
  if (error || attError) return notice('error', errText(error || attError));
  const done = (attempts || []).reduce((m, a) => m.set(a.quiz_id, (m.get(a.quiz_id) || 0) + 1), new Map());
  const newBtn = h('a', { class: 'btn', href: '#/admin/quiz/new' }, icon('plus', { size: 18 }), 'New quiz');

  return h('div', { class: 'stack' },
    pageHead('Quizzes', { subtitle: 'Build quizzes, paste questions from Excel, and see results.', actions: newBtn }),
    quizzes.length === 0 ? emptyState('quiz', 'No quizzes yet', 'Create your first quiz. You can type questions or paste them from Excel.')
      : h('ul', { class: 'list-plain grid-cards' }, quizzes.map((q) =>
        h('li', { class: 'card quiz-card' },
          h('div', { class: 'row-between' }, quizStatus(q), h('span', { class: 'small muted' }, `${done.get(q.id) || 0} done`)),
          h('h2', {}, q.title),
          h('div', { class: 'meta' },
            h('span', {}, icon('calendar', { size: 16 }), `${fmtDate(q.opens_at)} – ${fmtDate(q.closes_at)}`),
            q.time_limit_minutes ? h('span', {}, icon('clock', { size: 16 }), `${q.time_limit_minutes} min`) : null,
            h('span', {}, icon('checkCircle', { size: 16 }),
              q.marks_mode === 'immediate' ? 'Marks shown straight away' : q.marks_released ? 'Marks released' : 'Marks after release')),
          h('div', { class: 'quiz-card-foot' },
            h('a', { class: 'btn btn-small btn-outline', href: `#/admin/quiz/${q.id}` }, icon('edit', { size: 16 }), 'Edit'),
            h('a', { class: 'btn btn-small', href: `#/admin/quiz/${q.id}/results` }, icon('chart', { size: 16 }), 'Results'))))));
}

// ---------------------------------------------------------------------
//  Paste from Excel / Google Sheets (tab-separated)
//  Columns: Question | A | B | C | D | Answer   (optional 7th: Marks)
// ---------------------------------------------------------------------
/** Splits tab-separated text into rows of cells. Handles "quoted" cells
 *  (Excel quotes cells that contain line breaks or quotes). */
export function parseTsv(text) {
  const rows = [];
  let row = [], cell = '', i = 0, quoted = false;
  const s = text.replace(/\r\n?/g, '\n');
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; i++; continue; }
    if (ch === '\t') { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += ch; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Turns pasted rows into questions, with a list of problems for each. */
export function rowsToQuestions(rows) {
  if (rows.length && /^question$/i.test((rows[0][0] || '').trim())) rows = rows.slice(1);   // header row
  return rows.map((cells) => {
    const [question = '', a = '', b = '', c = '', d = '', answerRaw = '', marksRaw = ''] = cells.map((x) => (x || '').trim());
    const answer = answerRaw.toUpperCase();
    const problems = [];
    const marks = marksRaw === '' ? 1 : Number(marksRaw);
    if (!question) problems.push('Question is empty');
    if (question.length > 1000) problems.push('Question is too long');
    if (!Number.isInteger(marks) || marks < 0 || marks > 100) problems.push('Marks must be a whole number 0–100');
    if (cells.length > 7) problems.push('Too many columns');
    let q;
    if (answer === 'TRUE' || answer === 'FALSE') {
      if (c || d) problems.push('True/False: leave C and D empty');
      q = { question_type: 'truefalse', question, option_a: 'True', option_b: 'False', option_c: '', option_d: '', correct: answer === 'TRUE' ? 'A' : 'B', marks };
    } else {
      if (!a || !b) problems.push('A and B are needed');
      if (!['A', 'B', 'C', 'D'].includes(answer)) problems.push('Answer must be A, B, C, D, True or False');
      else if (!{ A: a, B: b, C: c, D: d }[answer]) problems.push(`Answer is ${answer} but option ${answer} is empty`);
      if (d && !c) problems.push('Option D is filled but C is empty');
      if ([a, b, c, d].some((o) => o.length > 300)) problems.push('An option is too long');
      q = { question_type: 'mcq', question, option_a: a, option_b: b, option_c: c, option_d: d, correct: answer, marks };
    }
    return { q, problems, cells: [question, a, b, c, d, answerRaw] };
  });
}

/** Problems with one question in the editor (same rules as paste). */
function questionProblems(q) {
  const p = [];
  if (!q.question.trim()) p.push('question is empty');
  if (q.question_type === 'mcq') {
    if (!q.option_a.trim() || !q.option_b.trim()) p.push('options A and B are needed');
    if (!q[`option_${(q.correct || '').toLowerCase()}`]?.trim()) p.push('the correct answer points to an empty option');
    if (q.option_d.trim() && !q.option_c.trim()) p.push('D is filled but C is empty');
  } else if (!['A', 'B'].includes(q.correct)) p.push('choose True or False');
  if (!Number.isInteger(Number(q.marks)) || q.marks < 0 || q.marks > 100) p.push('marks must be 0–100');
  return p;
}

// ---------------------------------------------------------------------
//  Builder
// ---------------------------------------------------------------------
export async function builder({ id }, { go }) {
  const isNew = id === 'new';
  const quizId = isNew ? null : Number(id);

  const [quizRes, qRes, levelRes, badgeRes, attRes] = await Promise.all([
    isNew ? { data: null } : sb.from('quizzes').select('*').eq('id', quizId).single(),
    isNew ? { data: [] } : sb.from('quiz_questions').select('*, quiz_answer_keys(correct)').eq('quiz_id', quizId).order('position'),
    isNew ? { data: null } : sb.from('quiz_badge_levels').select('*').eq('quiz_id', quizId).order('min_percent'),
    sb.from('badges').select('*').order('id'),
    isNew ? { count: 0 } : sb.from('quiz_attempts').select('id', { count: 'exact', head: true }).eq('quiz_id', quizId),
  ]);
  const err = quizRes.error || qRes.error || levelRes.error || badgeRes.error;
  if (err) return notice('error', errText(err));

  const badges = badgeRes.data;
  const attemptCount = attRes.count || 0;
  const quiz = quizRes.data || {
    title: '', description: '', opens_at: new Date().toISOString(),
    closes_at: new Date(Date.now() + 7 * 86400e3).toISOString(), time_limit_minutes: null,
    published: false, marks_mode: 'immediate', marks_released: false, badges_enabled: true,
  };

  // Default badge levels for a new quiz: the 3 ready-made badges.
  const byKey = (k) => badges.find((b) => b.builtin_key === k)?.id;
  let levels = levelRes.data
    ? levelRes.data.map((l) => ({ min_percent: l.min_percent, badge_id: l.badge_id }))
    : [[0, 'good_job'], [80, 'nice_work'], [100, 'wonderful']]
      .filter(([, k]) => byKey(k)).map(([p, k]) => ({ min_percent: p, badge_id: byKey(k) }));

  let questions = qRes.data.map((q) => ({
    question_type: q.question_type, question: q.question, option_a: q.option_a, option_b: q.option_b,
    option_c: q.option_c || '', option_d: q.option_d || '', correct: q.quiz_answer_keys?.correct || 'A', marks: q.marks,
  }));
  let questionsChanged = false;

  // --- settings ---
  const title = field('Title', { value: quiz.title, required: true, maxlength: 200 });
  const desc = field('Description', { tag: 'textarea', rows: 3, value: quiz.description, maxlength: 2000 });
  const opens = field('Opens (Malaysia time)', { type: 'datetime-local', value: toLocalInput(quiz.opens_at), required: true });
  const closes = field('Closes (Malaysia time)', { type: 'datetime-local', value: toLocalInput(quiz.closes_at), required: true });
  const limit = field('Time limit in minutes (optional)', { type: 'number', min: 1, max: 600, value: quiz.time_limit_minutes ?? '' },
    'Leave empty for no time limit.');
  const published = h('input', { type: 'checkbox', id: 'qz-pub', checked: quiz.published });
  const modeNow = h('input', { type: 'radio', name: 'marks_mode', id: 'mm-now', value: 'immediate', checked: quiz.marks_mode === 'immediate' });
  const modeLater = h('input', { type: 'radio', name: 'marks_mode', id: 'mm-later', value: 'on_release', checked: quiz.marks_mode === 'on_release' });
  const badgesOn = h('input', { type: 'checkbox', id: 'qz-badges', checked: quiz.badges_enabled });

  // --- badge levels ---
  const levelsBox = h('div', { class: 'stack-sm' });
  const badgeOptions = (current) => badges
    .filter((b) => b.enabled || b.id === current)
    .map((b) => ({ value: b.id, label: b.enabled ? b.name : `${b.name} (off)` }));
  function drawLevels() {
    mount(levelsBox,
      levels.length === 0 ? h('p', { class: 'small' }, 'No levels: this quiz gives no badge.') : null,
      levels.map((lv, i) => {
        const pct = h('input', { type: 'number', min: 0, max: 100, value: lv.min_percent, id: `lv-p-${i}`, class: 'input-short' });
        pct.addEventListener('input', () => { lv.min_percent = Number(pct.value); });
        const sel = h('select', { id: `lv-b-${i}` }, select(badgeOptions(lv.badge_id), lv.badge_id));
        const preview = h('span', { class: 'level-preview' }, badgeSvg(badges.find((b) => b.id === lv.badge_id)?.design, { size: 36 }));
        sel.addEventListener('change', () => {
          lv.badge_id = Number(sel.value);
          mount(preview, badgeSvg(badges.find((b) => b.id === lv.badge_id)?.design, { size: 36 }));
        });
        return h('div', { class: 'level-row' },
          h('label', { for: `lv-p-${i}` }, 'Score at least'), pct, h('span', {}, '%'),
          h('label', { for: `lv-b-${i}` }, '→ badge'), sel, preview,
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove level ${i + 1}`,
            onclick: () => { levels.splice(i, 1); drawLevels(); } }, icon('trash', { size: 18 })));
      }),
      h('p', { class: 'hint' }, `0% means "completed the quiz". ${W.People} get one badge per quiz: the highest level they reach.`),
      h('button', { type: 'button', class: 'btn btn-small btn-outline', onclick: () => {
        const first = badges.find((b) => b.enabled);
        if (!first) { toast('Switch on or create a badge first.', 'error'); return; }
        levels.push({ min_percent: 50, badge_id: first.id });
        drawLevels();
      } }, icon('plus', { size: 16 }), 'Add level'));
  }
  drawLevels();

  // --- questions ---
  const questionsBox = h('div', { class: 'stack' });
  const questionCount = h('h2', {});
  function changed() { questionsChanged = true; }
  function drawQuestions() {
    mount(questionsBox,
      questions.length === 0 ? emptyState('quiz', 'No questions yet', 'Add them one by one, or paste many at once from Excel below.') : null,
      questions.map((q, i) => {
        // Problems are re-checked as you type, without redrawing (so focus stays put).
        const probEl = h('p', { class: 'problem', 'aria-live': 'polite' });
        const box = h('fieldset', { class: 'card question-edit' });
        const refreshProblem = () => {
          const problems = questionProblems(q);
          box.classList.toggle('has-problem', problems.length > 0);
          probEl.hidden = problems.length === 0;
          probEl.textContent = problems.length ? `⚠️ Problem: ${problems.join('; ')}` : '';
        };
        const inp = (key, label, attrs = {}) => {
          const f = field(label, { value: q[key] ?? '', ...attrs });
          f.input.addEventListener('input', () => { q[key] = f.input.value; changed(); refreshProblem(); });
          return f.wrap;
        };
        const type = h('select', { id: `q-type-${i}` }, select([{ value: 'mcq', label: 'Multiple choice (A–D)' }, { value: 'truefalse', label: 'True / False' }], q.question_type));
        type.addEventListener('change', () => {
          q.question_type = type.value;
          if (q.question_type === 'truefalse') Object.assign(q, { option_a: 'True', option_b: 'False', option_c: '', option_d: '', correct: 'A' });
          changed(); drawQuestions();
        });
        const answerOpts = q.question_type === 'truefalse'
          ? [{ value: 'A', label: 'True' }, { value: 'B', label: 'False' }]
          : ['A', 'B', 'C', 'D'].map((l) => ({ value: l, label: l }));
        const answer = h('select', { id: `q-ans-${i}` }, select(answerOpts, q.correct));
        answer.addEventListener('change', () => { q.correct = answer.value; changed(); refreshProblem(); });
        const marks = h('input', { type: 'number', min: 0, max: 100, value: q.marks, id: `q-marks-${i}`, class: 'input-short' });
        marks.addEventListener('input', () => { q.marks = Number(marks.value); changed(); refreshProblem(); });
        const move = (delta) => {
          const t = i + delta;
          if (t < 0 || t >= questions.length) return;
          [questions[i], questions[t]] = [questions[t], questions[i]];
          changed(); drawQuestions();
        };
        refreshProblem();
        mount(box,
          h('legend', {}, `Question ${i + 1}`),
          probEl,
          h('div', { class: 'field' }, h('label', { for: `q-type-${i}` }, 'Type'), type),
          inp('question', 'Question', { tag: 'textarea', rows: 2, maxlength: 1000 }),
          q.question_type === 'mcq'
            ? h('div', { class: 'grid-2' }, inp('option_a', 'A', { maxlength: 300 }), inp('option_b', 'B', { maxlength: 300 }),
              inp('option_c', 'C (optional)', { maxlength: 300 }), inp('option_d', 'D (optional)', { maxlength: 300 }))
            : null,
          h('div', { class: 'row-actions' },
            h('div', { class: 'field inline' }, h('label', { for: `q-ans-${i}` }, 'Correct answer'), answer),
            h('div', { class: 'field inline' }, h('label', { for: `q-marks-${i}` }, 'Marks'), marks)),
          h('div', { class: 'row-actions' },
            h('span', { class: 'order-btns' },
              h('button', { type: 'button', class: 'icon-btn', disabled: i === 0, 'aria-label': `Move question ${i + 1} up`, onclick: () => move(-1) }, icon('arrowUp', { size: 18 })),
              h('button', { type: 'button', class: 'icon-btn', disabled: i === questions.length - 1, 'aria-label': `Move question ${i + 1} down`, onclick: () => move(1) }, icon('arrowDown', { size: 18 }))),
            h('button', { type: 'button', class: 'btn btn-small btn-danger', onclick: () => { questions.splice(i, 1); changed(); drawQuestions(); } }, icon('trash', { size: 16 }), 'Remove')));
        return box;
      }),
      h('button', { type: 'button', class: 'btn btn-outline', onclick: () => {
        questions.push({ question_type: 'mcq', question: '', option_a: '', option_b: '', option_c: '', option_d: '', correct: 'A', marks: 1 });
        changed(); drawQuestions();
        const all = questionsBox.querySelectorAll('textarea');
        all[all.length - 1]?.focus();
      } }, icon('plus', { size: 18 }), 'Add question'));
    questionCount.textContent = `Questions (${questions.length})`;
  }
  drawQuestions();

  // --- paste from Excel ---
  const pasteArea = h('textarea', { id: 'paste', rows: 6, placeholder: 'Question\tA\tB\tC\tD\tAnswer' });
  const pastePreview = h('div', { 'aria-live': 'polite' });
  function checkPaste() {
    const parsed = rowsToQuestions(parseTsv(pasteArea.value));
    if (!parsed.length) { mount(pastePreview, notice('warn', 'Nothing to add. Copy rows from Excel/Google Sheets and paste them above.')); return; }
    const good = parsed.filter((r) => r.problems.length === 0);
    const bad = parsed.length - good.length;
    const addBtn = h('button', { type: 'button', class: 'btn', disabled: good.length === 0 }, `Add ${good.length} good question(s)`);
    addBtn.addEventListener('click', () => {
      questions.push(...good.map((r) => r.q));
      changed(); drawQuestions();
      pasteArea.value = '';
      mount(pastePreview, notice('ok', `${good.length} question(s) added below the others. Remember to Save.`));
    });
    mount(pastePreview,
      bad ? notice('warn', `${bad} row(s) have problems (highlighted) and will be skipped. Fix them in the sheet and paste again.`) : notice('ok', 'All rows look good.'),
      h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Pasted rows preview' },
        h('table', { class: 'table' },
          h('thead', {}, h('tr', {}, ['#', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Check'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, parsed.map((r, i) => h('tr', { class: r.problems.length ? 'row-problem' : '' },
            h('td', {}, String(i + 1)), r.cells.map((c) => h('td', {}, c)),
            h('td', {}, r.problems.length ? h('span', {}, '⚠️ ', r.problems.join('; ')) : h('span', {}, '✅ OK'))))))),
      addBtn);
  }

  // --- save ---
  const msg = h('div', { 'aria-live': 'polite' });
  const saveBtn = h('button', { class: 'btn', type: 'submit' }, 'Save quiz');
  const form = h('form', { class: 'stack', novalidate: true });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.replaceChildren();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const opensIso = fromLocalInput(opens.input.value), closesIso = fromLocalInput(closes.input.value);
    if (!opensIso || !closesIso || new Date(closesIso) <= new Date(opensIso)) {
      msg.replaceChildren(notice('error', 'The closing time must be after the opening time.')); return;
    }
    const bad = questions.map((q, i) => [i + 1, questionProblems(q)]).filter(([, p]) => p.length);
    if (bad.length) { msg.replaceChildren(notice('error', `Fix question(s) ${bad.map(([n]) => n).join(', ')} first.`)); return; }
    const pcts = levels.map((l) => l.min_percent);
    if (pcts.some((p) => !Number.isInteger(p) || p < 0 || p > 100) || new Set(pcts).size !== pcts.length) {
      msg.replaceChildren(notice('error', 'Badge levels must be different whole numbers from 0 to 100.')); return;
    }
    if (questionsChanged && attemptCount > 0 && !(await confirmBox(
      `${countPeople(attemptCount)} already took this quiz. Their saved marks and badges will NOT change, but they were marked against the old questions.`,
      { title: 'Save the new questions anyway?', ok: 'Save anyway' }))) return;

    busy(saveBtn, async () => {
      const row = {
        title: title.input.value.trim(), description: desc.input.value.trim(), opens_at: opensIso, closes_at: closesIso,
        time_limit_minutes: limit.input.value ? Number(limit.input.value) : null, published: published.checked,
        marks_mode: modeLater.checked ? 'on_release' : 'immediate', badges_enabled: badgesOn.checked,
      };
      let savedId = quizId;
      if (isNew) {
        const { data, error } = await sb.from('quizzes').insert(row).select('id').single();
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
        savedId = data.id;
      } else {
        const { error } = await sb.from('quizzes').update(row).eq('id', quizId);
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
      }
      // Badge levels: replace them (badges already earned are not touched).
      const del = await sb.from('quiz_badge_levels').delete().eq('quiz_id', savedId);
      const ins = levels.length
        ? await sb.from('quiz_badge_levels').insert(levels.map((l) => ({ quiz_id: savedId, ...l })))
        : { error: null };
      if (del.error || ins.error) { msg.replaceChildren(notice('error', errText(del.error || ins.error))); return; }
      // Questions + answer keys in one server call.
      if (isNew || questionsChanged) {
        const { error } = await sb.rpc('admin_save_quiz_questions', { p_quiz_id: savedId, p_questions: questions });
        if (error) { msg.replaceChildren(notice('error', errText(error))); return; }
      }
      toast('Quiz saved.', 'ok');
      go(`admin/quiz/${savedId}`);
    });
  });

  mount(form,
    h('section', { class: 'card form' },
      h('h2', {}, 'Settings'),
      title.wrap, desc.wrap, h('div', { class: 'grid-2' }, opens.wrap, closes.wrap), limit.wrap,
      h('label', { class: 'check', for: 'qz-pub' }, published, ` Published (active ${W.people} can see it while it is open)`),
      h('fieldset', { class: 'field' }, h('legend', {}, `Show marks to ${W.people}`),
        h('label', { class: 'check', for: 'mm-now' }, modeNow, ' Right after they submit'),
        h('label', { class: 'check', for: 'mm-later' }, modeLater, ' Only after I tap "Release marks"'),
        quiz.marks_mode === 'on_release' ? h('p', { class: 'small' }, quiz.marks_released ? '✅ Marks have been released.' : '⏳ Marks not released yet (see Results).') : null)),
    h('section', { class: 'card form' },
      h('h2', {}, 'Badges for this quiz'),
      h('label', { class: 'check', for: 'qz-badges' }, badgesOn, ' Give badges for this quiz'),
      levelsBox),
    h('section', { class: 'stack' },
      questionCount,
      attemptCount ? notice('warn', `${countPeople(attemptCount)} already started or took this quiz. Changing questions now will not change their marks.`) : null,
      questionsBox),
    h('section', { class: 'card form band-sky' },
      h('h2', {}, icon('file', { size: 20 }), ' Paste from Excel or Google Sheets'),
      h('p', {}, 'Copy rows with these columns, in this order: ', h('strong', {}, 'Question | A | B | C | D | Answer'),
        '. Answer is A, B, C or D, or True / False (leave C and D empty). An optional 7th column sets the marks.'),
      h('label', { for: 'paste' }, 'Paste rows here'), pasteArea,
      h('button', { type: 'button', class: 'btn btn-outline', onclick: checkPaste }, 'Check pasted rows'),
      pastePreview),
    h('div', { class: 'sticky-save' }, msg, saveBtn));

  return h('div', { class: 'stack' },
    pageHead(isNew ? 'New quiz' : `Edit: ${quiz.title}`, {
      back: { href: '#/admin/quizzes', label: 'All quizzes' },
      actions: isNew ? null : h('a', { class: 'btn btn-outline', href: `#/admin/quiz/${quizId}/results` }, icon('chart', { size: 18 }), 'Results'),
    }),
    form);
}

// ---------------------------------------------------------------------
//  Results
// ---------------------------------------------------------------------
export async function results({ id }, { go }) {
  const quizId = Number(id);
  const [quizRes, peopleRes, attRes, badgeRes] = await Promise.all([
    sb.from('quizzes').select('*').eq('id', quizId).single(),
    fetchAll('profiles', 'id, full_name, phone, status', (q) => q.eq('role', 'volunteer').order('full_name').order('id')),
    fetchAll('quiz_attempts', 'id, user_id, started_at, submitted_at, score, max_score', (q) => q.eq('quiz_id', quizId).order('id')),
    fetchAll('volunteer_badges', 'user_id, badges(name, design)', (q) => q.eq('quiz_id', quizId).order('id')),
  ]);
  const err = quizRes.error || peopleRes.error || attRes.error || badgeRes.error;
  if (err) return notice('error', errText(err));
  const quiz = quizRes.data;
  const attempts = new Map(attRes.data.map((a) => [a.user_id, a]));
  const badgeOf = new Map(badgeRes.data.map((b) => [b.user_id, b.badges]));
  // Everyone who is active, plus anyone else who has an attempt.
  const people = peopleRes.data.filter((p) => p.status === 'active' || attempts.has(p.id));

  const submitted = attRes.data.filter((a) => a.submitted_at);
  const activeCount = peopleRes.data.filter((p) => p.status === 'active').length;
  const activeDone = peopleRes.data.filter((p) => p.status === 'active' && attempts.get(p.id)?.submitted_at).length;
  const avgPct = submitted.length
    ? submitted.reduce((s, a) => s + (a.max_score ? a.score / a.max_score : 1), 0) / submitted.length * 100 : null;
  const avgMark = submitted.length ? submitted.reduce((s, a) => s + a.score, 0) / submitted.length : null;
  const maxScore = submitted[0]?.max_score ?? null;

  async function reset(p, btn) {
    if (!(await confirmBox(`${p.full_name}'s mark and the badge from this quiz are deleted, and they can take the quiz again.`,
      { title: 'Reset this attempt?', ok: 'Reset attempt', danger: true }))) return;
    await busy(btn, async () => {
      const { error } = await sb.from('quiz_attempts').delete().eq('id', attempts.get(p.id).id);
      if (error) { toast(errText(error), 'error'); return; }
      toast('Attempt reset.', 'ok');
      go(`admin/quiz/${quizId}/results`);
    });
  }

  async function release(btn) {
    if (!(await confirmBox(`${W.People} will see their marks and badges for this quiz.`, { title: 'Release marks now?', ok: 'Release marks' }))) return;
    await busy(btn, async () => {
      const { error } = await sb.from('quizzes').update({ marks_released: true }).eq('id', quizId);
      if (error) { toast(errText(error), 'error'); return; }
      toast('Marks released.', 'ok');
      go(`admin/quiz/${quizId}/results`);
    });
  }

  function exportCsv() {
    downloadCsv(`quiz-${quiz.title}-results.csv`, [
      ['Name', 'Phone', 'Status', 'Result', 'Mark', 'Out of', 'Percent', 'Submitted', 'Badge'],
      ...people.map((p) => {
        const a = attempts.get(p.id);
        const done = a?.submitted_at;
        return [p.full_name, p.phone, p.status, done ? 'Done' : a ? 'Started, not submitted' : 'Not yet',
          done ? a.score : '', done ? a.max_score : '', done && a.max_score ? Math.round(a.score / a.max_score * 100) : '',
          done ? fmtDateTime(a.submitted_at) : '', badgeOf.get(p.id)?.name || ''];
      })]);
  }

  const releaseBtn = quiz.marks_mode === 'on_release' && !quiz.marks_released
    ? h('button', { type: 'button', class: 'btn btn-dark' }, 'Release marks') : null;
  releaseBtn?.addEventListener('click', () => release(releaseBtn));

  return h('div', { class: 'stack' },
    pageHead(`Results: ${quiz.title}`, {
      back: { href: '#/admin/quizzes', label: 'All quizzes' },
      subtitle: `Open ${fmtDate(quiz.opens_at)} – ${fmtDate(quiz.closes_at)}`,
      actions: [
        h('a', { class: 'btn btn-outline', href: `#/admin/quiz/${quizId}` }, icon('edit', { size: 18 }), 'Edit quiz'),
        h('button', { type: 'button', class: 'btn btn-outline', onclick: exportCsv }, icon('download', { size: 18 }), 'Export CSV')],
    }),
    h('div', { class: 'stat-grid' },
      statTile('checkCircle', `Completion (${activeDone} of ${activeCount} active)`, `${activeCount ? Math.round(activeDone / activeCount * 100) : 0}%`, 'lime'),
      statTile('chart', avgMark === null ? 'Average mark' : `Average mark (${avgMark.toFixed(1)} / ${maxScore})`, avgPct === null ? '–' : `${Math.round(avgPct)}%`, 'sky'),
      statTile('users', 'Submitted', String(submitted.length), 'brand')),
    quiz.marks_mode === 'on_release'
      ? (quiz.marks_released ? notice('ok', `Marks released: ${W.people} can see their marks and badges.`)
        : notice('warn', h('span', {}, `Marks are hidden from ${W.people} until you release them.`), releaseBtn))
      : notice('info', `Marks are shown to ${W.people} straight after they submit.`),
    h('div', { class: 'table-wrap responsive', tabindex: '0', role: 'region', 'aria-label': 'Results' },
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, [W.Person, 'Result', 'Mark', 'Submitted', 'Badge', ''].map((t) => h('th', { scope: 'col' }, t || h('span', { class: 'sr-only' }, 'Actions'))))),
        h('tbody', {}, people.length === 0 ? h('tr', {}, h('td', { colspan: 6 }, emptyState('users', `No active ${W.people} yet`, ''))) : people.map((p) => {
          const a = attempts.get(p.id);
          const done = a?.submitted_at;
          const badge = badgeOf.get(p.id);
          let resetBtn = null;
          if (a) {
            resetBtn = h('button', { type: 'button', class: 'btn btn-small btn-outline', 'aria-label': `Reset attempt for ${p.full_name}` }, 'Reset attempt');
            resetBtn.addEventListener('click', () => reset(p, resetBtn));
          }
          return h('tr', {},
            h('th', { scope: 'row' }, h('div', { class: 'person' }, avatar(p.full_name, 'sm'),
              h('div', { class: 'person-text' }, h('strong', {}, p.full_name || '–'), p.status !== 'active' ? statusPill(p.status) : null))),
            h('td', { 'data-label': 'Result' }, done ? pill('pill pill-lime', '✅', 'Done')
              : a ? pill('pill pill-yellow', '⏳', 'Started') : pill('pill pill-yellow', '⏳', 'Not yet')),
            h('td', { class: 'num', 'data-label': 'Mark' }, done ? `${a.score} / ${a.max_score}` : '–'),
            h('td', { 'data-label': 'Submitted' }, done ? fmtDateTime(a.submitted_at) : a ? `Started ${fmtDateTime(a.started_at)}` : '–'),
            h('td', { 'data-label': 'Badge' }, badge ? h('span', { class: 'inline-badge' }, badgeSvg(badge.design, { size: 28 }), badge.name) : '–'),
            h('td', { class: 'cell-actions' }, resetBtn ? h('div', { class: 'row-actions end' }, resetBtn) : null));
        })))));
}
