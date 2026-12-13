// Ficha em tabela, como a ficha de papel: item à esquerda e os três níveis lado a lado.
// Serve para marcar na tela (avaliador) e para imprimir (em branco ou preenchida).
import { html, render } from '../lib/preact.js';
import { Icon } from '../lib/ui.js';
import { LEVELS, LEVEL_META, layout, autoLevel, pointsFor, scoreChecklist, maxPoints } from '../lib/scoring.js';
import { evalLabel, typeMeta } from '../lib/media.js';
import { fmtPts, fmtScore, fmtDate, fmtDateTime, clsx } from '../lib/util.js';

const HEAD = { a: 'Adequado', p: 'Parcialmente', i: 'Inadequado' };

/**
 * @param checklist  { objectives }
 * @param answers    { [itemId]: { level, done } }
 * @param onChange   (itemId, { level, done }) => void — sem isso a tabela é só leitura (impressão)
 */
export function SheetTable({ checklist, answers = {}, onChange, mediaById = {}, onOpenMedia, missingIds = [] }) {
  const rows = layout(checklist);
  const live = !!onChange;
  return html`<div class="fx-wrap"><table class="fx">
    <caption class="sr-only">Ficha de avaliação: cada item com os níveis Adequado, Parcialmente e Inadequado lado a lado</caption>
    <thead><tr><th scope="col" class="fx-h-item">Itens de desempenho</th>
      ${LEVELS.map((lv) => html`<th scope="col" key=${lv} class="fx-h-lv">${HEAD[lv]}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => {
    if (r.type === 'objective') {
      return html`<tr class="fx-obj" key=${`o${r.obj.id}`}><th scope="colgroup" colspan="4"><span class="fx-obj-num">${r.index}</span>${r.obj.title || 'Ação esperada'}</th></tr>`;
    }
    if (r.type === 'banner') {
      const medias = (r.entry.mediaIds || []).map((id) => mediaById[id]).filter(Boolean);
      return html`<tr class="fx-banner" key=${r.entry.id}><td colspan="4"><div class="fx-banner-in"><span class="grow">${r.entry.text}${r.entry.action && html` ⇒ ${r.entry.action}`}</span>
        ${live && onOpenMedia && medias.map((m) => html`<button key=${m.id} type="button" class="btn btn-sm no-print" onClick=${() => onOpenMedia(m)}><${Icon} name=${typeMeta(m).icon} size=${16} />Abrir ${evalLabel(m)}</button>`)}</div></td></tr>`;
    }
    return html`<${SheetRow} key=${r.entry.id} row=${r} answer=${answers[r.entry.id]} onChange=${onChange} missing=${missingIds.includes(r.entry.id)} />`;
  })}</tbody>
  </table></div>`;
}

function SheetRow({ row, answer, onChange, missing }) {
  const { entry: item, number, depth } = row;
  const level = answer?.level || '';
  const done = answer?.done || [];
  const live = !!onChange;
  const setLevel = (lv) => onChange(item.id, { level: level === lv ? '' : lv, done });
  const toggleSub = (sid) => {
    const next = done.includes(sid) ? done.filter((x) => x !== sid) : [...done, sid];
    onChange(item.id, { level: autoLevel(item, next.length) || level, done: next });
  };
  const off = (lv) => lv === 'p' && item.partial === false;

  return html`<tr class=${clsx('fx-item', depth && 'is-sub', missing && 'is-missing')} data-level=${level} id=${live ? `item-${item.id}` : undefined}>
    <th scope="row" class="fx-text">
      <div class="fx-line"><span class="fx-num">${number}</span><span>${item.text}</span></div>
      ${item.detail && html`<div class="fx-detail">${item.detail}</div>`}
      ${item.subtasks?.length > 0 && html`<ul class="fx-subs" aria-label=${`Itens a verificar no item ${number}`}>${item.subtasks.map((s, i) => {
    const on = done.includes(s.id);
    const inner = html`<span class="fx-box"><${Icon} name="check" size=${12} stroke=${3.4} /></span><span>${item.subtasks.length > 1 ? `(${i + 1}) ` : ''}${s.text}</span>`;
    return html`<li key=${s.id}>${live
      ? html`<button type="button" class="fx-sub" aria-pressed=${on} onClick=${() => toggleSub(s.id)}>${inner}</button>`
      : html`<span class="fx-sub" data-done=${on}>${inner}</span>`}</li>`;
  })}</ul>`}
    </th>
    ${LEVELS.map((lv) => {
    if (off(lv)) return html`<td key=${lv} class="fx-lv fx-off"><span class="sr-only">Nível não usado neste item</span><span aria-hidden="true">—</span></td>`;
    const m = LEVEL_META[lv];
    const inner = (prefix) => html`${prefix && html`<span class="sr-only">${prefix}</span>`}<span class="fx-cell-top"><span class="fx-box"><${Icon} name="check" size=${13} stroke=${3.4} /></span><span class="fx-pts">${fmtPts(pointsFor(item, lv))} pt</span></span>
        ${item.desc?.[lv] && html`<span class="fx-desc">${item.desc[lv]}</span>`}`;
    return html`<td key=${lv} class="fx-lv">${live
      ? html`<button type="button" class=${`fx-cell tone-${m.tone}`} aria-pressed=${level === lv} onClick=${() => setLevel(lv)}>${inner(`Item ${number}: ${m.label}. `)}</button>`
      : html`<div class=${`fx-cell tone-${m.tone}`} data-on=${level === lv}>${inner()}</div>`}</td>`;
  })}
  </tr>`;
}

// ── impressão ────────────────────────────────────────────────────────────────
function PrintSheet({ exam, station, student, evaluator, checklist, answers, comment, blank }) {
  const sc = blank ? null : scoreChecklist(checklist, answers || {});
  const max = maxPoints(checklist);
  const line = (label, value, w) => html`<div class="ps-field" style=${w ? { flex: w } : undefined}><span>${label}</span><b>${value || ''}</b></div>`;
  return html`<div class="print-sheet">
    <header class="ps-head">
      <div><h1>${exam?.title || 'OSCE'}</h1>
        <div class="ps-sub">${[station.room, station.title].filter(Boolean).join(' — ')}${station.theme ? ` (${station.theme})` : ''}</div></div>
      <div class="ps-meta">${exam?.date && html`<div>Data: <b>${fmtDate(exam.date)}</b></div>`}${exam?.location && html`<div>Local: <b>${exam.location}</b></div>`}</div>
    </header>
    <div class="ps-ids">
      ${line('Discente', blank ? '' : student?.name, 3)}${line('Matrícula', blank ? '' : student?.matricula, 1.2)}
      ${line('Avaliador', blank ? '' : evaluator?.name, 2.4)}${line('Horário', '', 1)}
    </div>
    <${SheetTable} checklist=${checklist} answers=${blank ? {} : answers} />
    <div class="ps-foot">
      <div class="ps-total"><span>Pontos</span><b>${blank ? '' : fmtPts(sc.points)}</b><span>de ${fmtPts(max)}</span><span class="ps-sep"></span><span>Nota</span><b>${blank ? '' : fmtScore(sc.score10)}</b></div>
      <div class="ps-obs"><span>Observações</span><div>${blank ? '' : comment || ''}</div></div>
      <div class="ps-sign"><span>Assinatura do avaliador</span></div>
    </div>
    ${!blank && html`<div class="ps-stamp">Impressa em ${fmtDateTime(Date.now())}</div>`}
  </div>`;
}

/** Abre a janela de impressão só com a ficha (em branco ou preenchida), sem o resto da página. */
export function printSheet(props) {
  let root = document.getElementById('print-root');
  if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
  render(html`<${PrintSheet} ...${props} />`, root);
  document.body.classList.add('is-printing');
  const done = () => { window.removeEventListener('afterprint', done); document.body.classList.remove('is-printing'); render(null, root); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
}
