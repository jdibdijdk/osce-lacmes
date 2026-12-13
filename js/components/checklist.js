// Checklist clicável do avaliador (modo "live") e versão somente leitura (modo "review").
import { html } from '../lib/preact.js';
import { Icon, Badge } from '../lib/ui.js';
import { LEVELS, LEVEL_META, layout, autoLevel, pointsFor } from '../lib/scoring.js';
import { evalLabel, typeMeta } from '../lib/media.js';
import { fmtPts, clsx } from '../lib/util.js';

const levelsOf = (item) => (item.partial === false ? ['a', 'i'] : LEVELS);

/**
 * @param checklist   { objectives: [...] }
 * @param answers     { [itemId]: { level, done:[] } }
 * @param onChange    (itemId, { level, done }) => void      (modo live)
 * @param mediaById   { [id]: media }  — para os botões de abertura rápida nos "gatilhos"
 * @param onOpenMedia (media) => void
 * @param missingIds  ids destacados como "sem marcação"
 * @param mode        'live' | 'review'
 * @param compact     esconde as descrições dos níveis (live)
 * @param stats       { [itemId]: {a,p,i,n} } — percentuais da turma (review)
 */
export function ChecklistView({ checklist, answers = {}, onChange, mediaById = {}, onOpenMedia, missingIds = [], mode = 'live', compact, stats }) {
  const rows = layout(checklist);
  if (!rows.some((r) => r.type === 'item')) return null;
  return html`<div class=${clsx('checklist', compact && 'compact')}>
    ${rows.map((r) => {
    if (r.type === 'objective') {
      return html`<div class="cl-obj" key=${`o${r.obj.id}`}><span class="cl-obj-num">${r.index}</span><h2>${r.obj.title || 'Ação esperada'}</h2></div>`;
    }
    if (r.type === 'banner') {
      const medias = (r.entry.mediaIds || []).map((id) => mediaById[id]).filter(Boolean);
      return html`<div class="cl-banner" key=${r.entry.id}>
        <${Icon} name="corner-down-right" size=${18} />
        <div class="grow">${r.entry.text}${r.entry.action && html` <span aria-hidden="true">⇒</span> ${r.entry.action}`}</div>
        ${onOpenMedia && medias.map((m) => html`<button key=${m.id} class="btn btn-sm" onClick=${() => onOpenMedia(m)}><${Icon} name=${typeMeta(m).icon} size=${16} />Abrir ${evalLabel(m)}</button>`)}
      </div>`;
    }
    return mode === 'review'
      ? html`<${ReviewItem} key=${r.entry.id} row=${r} answer=${answers[r.entry.id]} stat=${stats?.[r.entry.id]} />`
      : html`<${LiveItem} key=${r.entry.id} row=${r} answer=${answers[r.entry.id]} onChange=${onChange} missing=${missingIds.includes(r.entry.id)} />`;
  })}
  </div>`;
}

function LiveItem({ row, answer, onChange, missing }) {
  const { entry: item, number, depth } = row;
  const level = answer?.level || '';
  const done = answer?.done || [];

  const setLevel = (lv) => onChange(item.id, { level: level === lv ? '' : lv, done });
  const toggleSub = (sid) => {
    const next = done.includes(sid) ? done.filter((x) => x !== sid) : [...done, sid];
    onChange(item.id, { level: autoLevel(item, next.length) || level, done: next });
  };

  return html`<article class=${clsx('cl-item', depth && 'is-sub', missing && 'is-missing')} data-level=${level} id=${`item-${item.id}`} aria-label=${`Item ${number}: ${item.text}`}>
    <div class="cl-head">
      <span class="cl-num">${number}</span>
      <div class="cl-text">${item.text}${item.detail && html`<div class="small muted" style=${{ marginTop: '2px' }}>${item.detail}</div>`}</div>
      <span class="cl-pts">${fmtPts(item.pts?.a)} pt</span>
    </div>
    ${item.subtasks?.length > 0 && html`<div class="cl-subtasks" role="group" aria-label=${`Itens a verificar no item ${number}`}>
      ${item.subtasks.map((s, i) => html`<button key=${s.id} type="button" class="sub-chip" aria-pressed=${done.includes(s.id)} onClick=${() => toggleSub(s.id)}>
        <span class="box"><${Icon} name="check" size=${14} stroke=${3.2} /></span><span>${item.subtasks.length > 1 ? `(${i + 1}) ` : ''}${s.text}</span></button>`)}
    </div>`}
    <div class=${clsx('cl-levels', item.partial === false && 'two')} role="group" aria-label=${`Desempenho no item ${number}`}>
      ${levelsOf(item).map((lv) => {
    const m = LEVEL_META[lv];
    return html`<button key=${lv} type="button" class=${`lvl tone-${m.tone}`} aria-pressed=${level === lv} onClick=${() => setLevel(lv)}>
          <span class="lvl-top"><${Icon} name=${m.icon} size=${17} />${m.label}<span class="lvl-pts">${fmtPts(pointsFor(item, lv))}</span></span>
          ${item.desc?.[lv] && html`<span class="lvl-desc">${item.desc[lv]}</span>`}
        </button>`;
  })}
    </div>
  </article>`;
}

function ReviewItem({ row, answer, stat }) {
  const { entry: item, number, depth } = row;
  const level = answer?.level || '';
  const m = LEVEL_META[level];
  const done = answer?.done || [];
  const pct = stat && stat.n ? Math.round((stat[level] || 0) / stat.n * 100) : null;
  return html`<article class=${clsx('cl-item', depth && 'is-sub')} data-level=${level} aria-label=${`Item ${number}`}>
    <div class="cl-head" style=${{ marginBottom: item.subtasks?.length || stat ? '10px' : 0 }}>
      <span class="cl-num">${number}</span>
      <div class="cl-text">${item.text}
        ${m ? html`<div class="small muted" style=${{ marginTop: '2px' }}>${item.desc?.[level] || m.label}</div>` : html`<div class="small muted" style=${{ marginTop: '2px' }}>Sem marcação</div>`}</div>
      <div style=${{ textAlign: 'right' }}>
        ${m ? html`<span class=${`lvl-tag tone-${m.tone}`} style=${{ display: 'inline-flex', gap: '6px', alignItems: 'center', padding: '4px 11px', borderRadius: '999px', background: 'var(--t-bg)', color: 'var(--t-ink)', fontWeight: 600, fontSize: '.8rem' }}><${Icon} name=${m.icon} size=${15} />${m.label}</span>` : html`<${Badge}>Não marcado<//>`}
        <div class="cl-pts" style=${{ marginTop: '4px' }}>${fmtPts(pointsFor(item, level))} / ${fmtPts(item.pts?.a)} pt</div>
      </div>
    </div>
    ${item.subtasks?.length > 0 && html`<div class="cl-subtasks">${item.subtasks.map((s) => html`<div key=${s.id} class="sub-chip" data-done=${done.includes(s.id)} style=${{ cursor: 'default' }}>
      <span class="box"><${Icon} name="check" size=${14} stroke=${3.2} /></span><span>${s.text}<span class="sr-only">${done.includes(s.id) ? ' — feito' : ' — não feito'}</span></span></div>`)}</div>`}
    ${stat && stat.n > 0 && html`<div class="row" style=${{ gap: '14px', flexWrap: 'nowrap' }}>
      <div class="stackbar grow" role="img" aria-label=${`Turma: ${Math.round(stat.a / stat.n * 100)}% adequado, ${Math.round(stat.p / stat.n * 100)}% parcial, ${Math.round(stat.i / stat.n * 100)}% inadequado`}>
        <span class="a" style=${{ width: `${stat.a / stat.n * 100}%` }}></span><span class="p" style=${{ width: `${stat.p / stat.n * 100}%` }}></span><span class="i" style=${{ width: `${stat.i / stat.n * 100}%` }}></span></div>
      <span class="small muted" style=${{ whiteSpace: 'nowrap' }}>${pct}% da turma teve o mesmo nível</span>
    </div>`}
  </article>`;
}
