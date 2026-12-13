// Construtor do checklist: ações esperadas → itens (com microtarefas e 3 níveis) → subitens e gatilhos de documentos.
import { html, useState, useMemo } from '../lib/preact.js';
import { db } from '../data/index.js';
import { Icon, IconButton, Button, Badge, Field, Input, Textarea, Switch, Loading, ErrorState, SaveStatus, Empty, useAsync, useAutosave, confirmDialog } from '../lib/ui.js';
import { printSheet } from './sheet.js';
import { layout, LEVEL_META, maxPoints, itemRows } from '../lib/scoring.js';
import { evalLabel, typeMeta } from '../lib/media.js';
import { stationSummaryPatch, emptyChecklist } from '../lib/exams.js';
import { uid, fmtPts, clsx } from '../lib/util.js';

const newItem = (sub = false) => ({
  id: uid('i'), kind: 'item', sub, text: '', detail: '', subtasks: [], thresholds: null, partial: true,
  pts: { a: 0.5, p: 0.25, i: 0 }, desc: { a: '', p: '', i: '' },
});
const newBanner = () => ({ id: uid('b'), kind: 'banner', text: 'SE SOLICITAR O EXAME', action: 'ENTREGAR O DOCUMENTO', mediaIds: [] });

export function ChecklistEditor({ station, media }) {
  const path = `stations/${station.id}/private/checklist`;
  const load = useAsync(() => db.get(path), [path]);
  if (load.loading) return html`<${Loading} />`;
  if (load.error) return html`<${ErrorState} error=${load.error} onRetry=${load.reload} />`;
  return html`<${Editor} station=${station} media=${media} initial=${load.data && load.data.objectives ? { objectives: load.data.objectives } : emptyChecklist()} path=${path} />`;
}

function Editor({ station, media, initial, path }) {
  const [cl, setCl] = useState(initial);
  const auto = useAutosave(async (next) => {
    await db.set(path, next);
    await db.set(`stations/${station.id}`, stationSummaryPatch(next), { merge: true });
  }, 800);
  const numbers = useMemo(() => Object.fromEntries(layout(cl).filter((r) => r.type === 'item').map((r) => [r.entry.id, r.number])), [cl]);

  const edit = (fn) => { const next = structuredClone(cl); fn(next); setCl(next); auto.save(next); };
  const total = itemRows(cl).length;
  const printBlank = async () => printSheet({ exam: await db.get(`exams/${station.examId}`).catch(() => null), station, checklist: cl, blank: true });

  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

  async function removeObjective(oi) {
    const o = cl.objectives[oi];
    if (o.entries.length) {
      const ok = await confirmDialog({ title: `Excluir a ação esperada “${o.title || oi + 1}”?`, icon: 'trash-2', tone: 'danger', confirmLabel: 'Excluir ação esperada',
        message: `Os ${o.entries.length} itens e gatilhos dela também serão excluídos. Não dá para desfazer.` });
      if (!ok) return;
    }
    edit((c) => { c.objectives.splice(oi, 1); });
  }

  return html`<div>
    <div class="row-between" style=${{ marginBottom: '16px' }}>
      <div class="row"><${Badge} tone="lav" icon="list-checks">${total} ${total === 1 ? 'item' : 'itens'}<//><${Badge} tone="mint" icon="target">${fmtPts(maxPoints(cl))} pontos<//>
        <span class="muted small">Nota da cabine = pontos obtidos ÷ pontos possíveis × 10</span></div>
      <div class="row"><${Button} variant="soft" size="sm" icon="printer" disabled=${!total} onClick=${printBlank}>Imprimir ficha em branco<//>
        <${SaveStatus} status=${auto.status} /></div>
    </div>

    ${cl.objectives.map((o, oi) => html`<section key=${o.id} class="ed-obj" aria-label=${`Ação esperada ${oi + 1}`}>
      <div class="ed-obj-head">
        <span class="ed-obj-num">${oi + 1}</span>
        <${Input} class="grow" placeholder="Ação esperada" value=${o.title} aria-label=${`Título da ação esperada ${oi + 1}`} onInput=${(e) => edit((c) => { c.objectives[oi].title = e.target.value; })} />
        <${IconButton} icon="arrow-up" label="Mover ação para cima" disabled=${oi === 0} onClick=${() => edit((c) => move(c.objectives, oi, -1))} />
        <${IconButton} icon="arrow-down" label="Mover ação para baixo" disabled=${oi === cl.objectives.length - 1} onClick=${() => edit((c) => move(c.objectives, oi, 1))} />
        <${IconButton} icon="trash-2" label="Excluir ação esperada" variant="danger" onClick=${() => removeObjective(oi)} />
      </div>

      ${o.entries.length === 0 && html`<${Empty} compact icon="list-plus" title="Nenhum item ainda" text="Adicione itens de desempenho. Cada item tem os níveis Adequado, Parcialmente e Inadequado." />`}
      ${o.entries.map((e, ei) => e.kind === 'banner'
    ? html`<${BannerCard} key=${e.id} e=${e} media=${media}
          onChange=${(patch) => edit((c) => { Object.assign(c.objectives[oi].entries[ei], patch); })}
          tools=${html`<${Tools} onUp=${ei > 0 && (() => edit((c) => move(c.objectives[oi].entries, ei, -1)))} onDown=${ei < o.entries.length - 1 && (() => edit((c) => move(c.objectives[oi].entries, ei, 1)))}
            onDelete=${() => edit((c) => { c.objectives[oi].entries.splice(ei, 1); })} />`} />`
    : html`<${ItemCard} key=${e.id} e=${e} number=${numbers[e.id]}
          onChange=${(patch) => edit((c) => { Object.assign(c.objectives[oi].entries[ei], patch); })}
          tools=${html`<${Tools} onUp=${ei > 0 && (() => edit((c) => move(c.objectives[oi].entries, ei, -1)))} onDown=${ei < o.entries.length - 1 && (() => edit((c) => move(c.objectives[oi].entries, ei, 1)))}
            onDuplicate=${() => edit((c) => { const copy = structuredClone(e); copy.id = uid('i'); copy.subtasks = (copy.subtasks || []).map((s) => ({ ...s, id: uid('s') })); c.objectives[oi].entries.splice(ei + 1, 0, copy); })}
            onDelete=${() => edit((c) => { c.objectives[oi].entries.splice(ei, 1); })} />`} />`)}

      <div class="row" style=${{ marginTop: '8px' }}>
        <${Button} variant="soft" size="sm" icon="plus" onClick=${() => edit((c) => { c.objectives[oi].entries.push(newItem(false)); })}>Adicionar item<//>
        <${Button} variant="ghost" size="sm" icon="corner-down-right" onClick=${() => edit((c) => { c.objectives[oi].entries.push(newItem(true)); })}>Adicionar subitem<//>
        <${Button} variant="ghost" size="sm" icon="paperclip" onClick=${() => edit((c) => { c.objectives[oi].entries.push(newBanner()); })}>Adicionar gatilho de documento<//>
      </div>
    </section>`)}

    <${Button} variant="soft" icon="square-plus" onClick=${() => edit((c) => { c.objectives.push({ id: uid('o'), title: '', entries: [] }); })}>Adicionar ação esperada<//>
  </div>`;
}

function Tools({ onUp, onDown, onDuplicate, onDelete }) {
  return html`<div class="ed-entry-tools">
    <${IconButton} icon="arrow-up" label="Mover para cima" size=${17} disabled=${!onUp} onClick=${onUp} />
    <${IconButton} icon="arrow-down" label="Mover para baixo" size=${17} disabled=${!onDown} onClick=${onDown} />
    ${onDuplicate && html`<${IconButton} icon="copy" label="Duplicar item" size=${17} onClick=${onDuplicate} />`}
    <${IconButton} icon="trash-2" label="Excluir" variant="danger" size=${17} onClick=${onDelete} />
  </div>`;
}

function BannerCard({ e, media, onChange, tools }) {
  const toggle = (id) => onChange({ mediaIds: e.mediaIds.includes(id) ? e.mediaIds.filter((x) => x !== id) : [...e.mediaIds, id] });
  return html`<div class="ed-entry is-banner">
    <div class="ed-entry-head"><${Icon} name="paperclip" size=${18} /><strong>Gatilho de documento</strong>${tools}</div>
    <div class="form-grid">
      <${Field} label="Quando (condição)"><${Input} value=${e.text} onInput=${(ev) => onChange({ text: ev.target.value })} placeholder="SE SOLICITAR O ELETROCARDIOGRAMA" /><//>
      <${Field} label="Ação do avaliador"><${Input} value=${e.action} onInput=${(ev) => onChange({ action: ev.target.value })} placeholder="ENTREGAR O ANEXO 01" /><//>
    </div>
    <div style=${{ marginTop: '10px' }}><span class="mini-label">Documentos com abertura rápida no checklist</span>
      ${media.length === 0 ? html`<span class="small">Cadastre documentos na aba “Documentos” para vinculá-los aqui.</span>`
    : html`<div class="chip-select">${media.map((m) => html`<button key=${m.id} type="button" class="chip" aria-pressed=${e.mediaIds.includes(m.id)} onClick=${() => toggle(m.id)}>
          <${Icon} name=${typeMeta(m).icon} size=${14} />${evalLabel(m)}</button>`)}</div>`}</div>
  </div>`;
}

function ItemCard({ e, number, onChange, tools }) {
  const subs = e.subtasks || [];
  const setSub = (i, text) => onChange({ subtasks: subs.map((s, j) => (j === i ? { ...s, text } : s)) });
  const addSub = () => { const next = [...subs, { id: uid('s'), text: '' }]; onChange({ subtasks: next, thresholds: e.thresholds || { a: next.length, p: 1 } }); };
  const delSub = (i) => { const next = subs.filter((_, j) => j !== i); onChange({ subtasks: next, thresholds: next.length ? { a: Math.min(e.thresholds?.a ?? next.length, next.length), p: Math.min(e.thresholds?.p ?? 1, next.length) } : null }); };
  const th = e.thresholds || { a: subs.length, p: 1 };
  const setPts = (k, v) => onChange({ pts: { ...e.pts, [k]: v === '' ? 0 : Number(v) } });
  const setDesc = (k, v) => onChange({ desc: { ...e.desc, [k]: v } });

  return html`<div class=${clsx('ed-entry', e.sub && 'is-sub')}>
    <div class="ed-entry-head">
      <${Badge} tone=${e.sub ? 'sky' : 'lav'}>${e.sub ? 'Subitem' : 'Item'} ${number}<//>
      <label class="check small"><input type="checkbox" checked=${!!e.sub} onChange=${(ev) => onChange({ sub: ev.target.checked })} /><span class="check-box"><${Icon} name="check" size=${14} stroke=${3.2} /></span><span class="check-text">é subitem do item anterior</span></label>
      ${tools}
    </div>
    <div class="stack-sm">
      <${Field} label="Item de desempenho"><${Input} value=${e.text} onInput=${(ev) => onChange({ text: ev.target.value })} /><//>
      <${Field} label="Detalhes para o avaliador (opcional)"><${Input} value=${e.detail || ''} onInput=${(ev) => onChange({ detail: ev.target.value })} /><//>
    </div>

    <div style=${{ marginTop: '12px' }}>
      <span class="mini-label">Itens a verificar (microtarefas clicáveis — opcional)</span>
      ${subs.map((s, i) => html`<div key=${s.id} class="ed-sub-row"><span class="muted small" style=${{ width: '24px' }}>(${i + 1})</span>
        <${Input} class="input-sm grow" value=${s.text} aria-label=${`Microtarefa ${i + 1}`} onInput=${(ev) => setSub(i, ev.target.value)} />
        <${IconButton} icon="x" label="Remover microtarefa" size=${16} onClick=${() => delSub(i)} /></div>`)}
      <div class="row">
        <${Button} variant="ghost" size="sm" icon="plus" onClick=${addSub}>Adicionar item a verificar<//>
        ${subs.length > 0 && html`<span class="small muted row" style=${{ gap: '6px' }}>Adequado com
          <input class="input input-sm" style=${{ width: '64px' }} type="number" min="1" max=${subs.length} value=${th.a} aria-label="Mínimo de itens para Adequado" onInput=${(ev) => onChange({ thresholds: { ...th, a: Number(ev.target.value) || 1 } })} />
          ou mais · Parcial com
          <input class="input input-sm" style=${{ width: '64px' }} type="number" min="1" max=${subs.length} value=${th.p} aria-label="Mínimo de itens para Parcial" onInput=${(ev) => onChange({ thresholds: { ...th, p: Number(ev.target.value) || 1 } })} />
          ou mais (de ${subs.length})</span>`}
      </div>
    </div>

    <div class="ed-levels">
      ${['a', 'p', 'i'].map((lv) => {
    const m = LEVEL_META[lv]; const off = lv === 'p' && e.partial === false;
    return html`<div key=${lv} class=${`ed-level tone-${m.tone}`} style=${off ? { filter: 'saturate(.4)', borderStyle: 'dashed', borderColor: 'var(--t-accent)' } : undefined}>
          <div class="row-between"><strong class="row" style=${{ gap: '6px' }}><${Icon} name=${m.icon} size=${16} />${m.label}</strong>
            ${lv === 'p' && html`<label class="check small"><input type="checkbox" checked=${e.partial !== false} onChange=${(ev) => onChange({ partial: ev.target.checked })} aria-label="Usar o nível parcial" /><span class="check-box"><${Icon} name="check" size=${14} stroke=${3.2} /></span><span class="check-text">usar</span></label>`}</div>
          <${Field} label="Pontos"><input class="input input-sm" type="number" min="0" step="0.05" disabled=${off} value=${e.pts?.[lv] ?? 0} onInput=${(ev) => setPts(lv, ev.target.value)} /><//>
          <${Field} label="Descrição do nível"><textarea class="input input-sm textarea" rows="3" disabled=${off} value=${e.desc?.[lv] || ''} onInput=${(ev) => setDesc(lv, ev.target.value)}></textarea><//>
        </div>`;
  })}
    </div>
  </div>`;
}
