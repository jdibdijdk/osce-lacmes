// Regras de pontuação do checklist OSCE e estatísticas descritivas.
//
// Estrutura do checklist (stations/{id}/private/checklist):
// {
//   objectives: [{
//     id, title,                                   // "Ação esperada"
//     entries: [
//       { id, kind:'item', sub:false, text, detail,
//         subtasks:[{id,text}],                    // microtarefas clicáveis (opcional)
//         thresholds:{a:3,p:1},                    // nº mínimo de microtarefas p/ Adequado / Parcial
//         partial:true,                            // existe nível "Parcialmente"?
//         pts:{a:0.5,p:0.25,i:0},
//         desc:{a:'…',p:'…',i:'…'} },
//       { id, kind:'banner', text:'SE SOLICITAR O ECG', action:'ENTREGAR O ANEXO 01', mediaIds:[…] },
//     ] }]
// }
// Respostas (evaluations/{id}.answers): { [itemId]: { level:'a'|'p'|'i', done:[subtaskId…] } }

export const LEVELS = ['a', 'p', 'i'];
export const LEVEL_META = {
  a: { key: 'a', label: 'Adequado', short: 'Adequado', icon: 'circle-check', tone: 'lv-a' },
  p: { key: 'p', label: 'Parcialmente', short: 'Parcial', icon: 'circle-dot', tone: 'lv-p' },
  i: { key: 'i', label: 'Inadequado', short: 'Inadequado', icon: 'circle-x', tone: 'lv-i' },
};

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Linhas planas para renderizar o checklist, já numeradas (1, 2 … 5.1, 5.2). */
export function layout(checklist) {
  const rows = [];
  let n = 0; let sub = 0; let parent = 0;
  (checklist?.objectives || []).forEach((obj, oi) => {
    rows.push({ type: 'objective', obj, index: oi + 1 });
    (obj.entries || []).forEach((entry) => {
      if (entry.kind === 'banner') { rows.push({ type: 'banner', obj, entry }); return; }
      if (entry.sub && parent) { sub += 1; rows.push({ type: 'item', obj, entry, number: `${parent}.${sub}`, depth: 1 }); }
      else { n += 1; sub = 0; parent = n; rows.push({ type: 'item', obj, entry, number: String(n), depth: 0 }); }
    });
  });
  return rows;
}

export const itemRows = (checklist) => layout(checklist).filter((r) => r.type === 'item');

export function maxPoints(checklist) {
  return round2(itemRows(checklist).reduce((s, r) => s + (Number(r.entry.pts?.a) || 0), 0));
}

/** Nível sugerido a partir das microtarefas marcadas. */
export function autoLevel(item, doneCount) {
  const total = item.subtasks?.length || 0;
  if (!total) return null;
  const a = item.thresholds?.a ?? total;
  const p = item.thresholds?.p ?? 1;
  if (doneCount >= a) return 'a';
  if (item.partial !== false && doneCount >= p) return 'p';
  return 'i';
}

export function pointsFor(item, level) {
  if (!level) return 0;
  return Number(item.pts?.[level]) || 0;
}

/** Pontuação de uma avaliação. Itens sem marcação valem 0 e entram em `unanswered`. */
export function scoreChecklist(checklist, answers = {}) {
  let points = 0; let max = 0; let unanswered = 0;
  const counts = { a: 0, p: 0, i: 0 };
  const unansweredIds = [];
  for (const { entry } of itemRows(checklist)) {
    max += Number(entry.pts?.a) || 0;
    const lv = answers[entry.id]?.level;
    if (lv && LEVEL_META[lv]) { points += pointsFor(entry, lv); counts[lv] += 1; }
    else { unanswered += 1; unansweredIds.push(entry.id); }
  }
  points = round2(points); max = round2(max);
  return { points, max, score10: max > 0 ? round2((points / max) * 10) : 0, counts, unanswered, unansweredIds };
}

// ── estatística ──────────────────────────────────────────────────────────────
export function describe(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const n = v.length;
  if (!n) return { n: 0, mean: 0, median: 0, sd: 0, min: 0, max: 0 };
  const mean = v.reduce((s, x) => s + x, 0) / n;
  const median = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / n);
  return { n, mean: round2(mean), median: round2(median), sd: round2(sd), min: round2(v[0]), max: round2(v[n - 1]) };
}

/** Histograma de notas 0–10 em `bins` faixas (o 10 entra na última). */
export function histogram(values, bins = 10, lo = 0, hi = 10) {
  const out = new Array(bins).fill(0);
  for (const x of values) {
    if (!Number.isFinite(x)) continue;
    const i = Math.min(bins - 1, Math.max(0, Math.floor(((x - lo) / (hi - lo)) * bins)));
    out[i] += 1;
  }
  return out;
}

/** Posição (empates compartilham a mesma posição) e percentual de colegas superados. */
export function rankOf(values, value) {
  const n = values.length;
  const higher = values.filter((x) => x > value + 1e-9).length;
  const lower = values.filter((x) => x < value - 1e-9).length;
  return { rank: higher + 1, n, beat: n > 1 ? Math.round((lower / (n - 1)) * 100) : 100 };
}
