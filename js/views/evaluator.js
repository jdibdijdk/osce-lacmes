// Avaliador e modelo: lista das cabines designadas + histórico do avaliador.
import { html, useState } from '../lib/preact.js';
import { db } from '../data/index.js';
import { Icon, Badge, Button, Loading, ErrorState, Empty, Section, Stat, PageHeader, useCol, useAsync } from '../lib/ui.js';
import { EvaluationReview } from '../components/review.js';
import { fmtDateShort, fmtDate, fmtScore, fmtDateTime, EXAM_STATUS, sortBy, todayYmd, plural } from '../lib/util.js';

function useAssigned(profile, field) {
  const stations = useCol('stations', { where: [[field, 'array-contains', profile.id]] });
  const ids = [...new Set((stations.data || []).map((s) => s.examId))];
  const exams = useAsync(() => (ids.length ? db.getMany('exams', ids) : []), [ids.join(',')]);
  return { stations, exams, loading: stations.loading || exams.loading, error: stations.error || exams.error };
}

function groupByTime(stations, exams) {
  const byId = Object.fromEntries((exams || []).map((e) => [e.id, e]));
  const today = todayYmd();
  const g = { now: [], next: [], past: [] };
  for (const s of stations) {
    const e = byId[s.examId];
    if (!e || e.status === 'rascunho') continue;
    const item = { s, e };
    if (e.status === 'encerrada' || e.date < today) g.past.push(item);
    else if (e.status === 'em_andamento' || e.date === today) g.now.push(item);
    else g.next.push(item);
  }
  const ord = (a, b) => (a.e.date + a.s.order).localeCompare(b.e.date + b.s.order);
  g.now.sort(ord); g.next.sort(ord); g.past.sort((a, b) => ord(b, a));
  return g;
}

function AssignedCard({ s, e, cta, to, progress }) {
  const d = fmtDateShort(e.date).split(' ');
  return html`<a class="card card-link station-card" href=${`#${to}`}>
    <div class="row" style=${{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <div class="date-chip tone-mint"><b>${d[0]}</b><span>${d[1] || ''}</span></div>
      <div class="grow"><div class="small muted truncate">${e.title}</div><h3>${s.title}</h3></div>
    </div>
    <div class="tags"><${Badge} tone="lav" icon="door-open">${s.room || 'Cabine'}<//><${Badge} tone="sky" icon="timer">${s.durationMin || 7} min<//>
      <${Badge} tone=${EXAM_STATUS[e.status]?.tone} icon=${EXAM_STATUS[e.status]?.icon}>${EXAM_STATUS[e.status]?.label}<//></div>
    <div class="meta-list"><span class="meta-item"><${Icon} name="map-pin" size=${15} />${e.location || 'Local a definir'}</span>
      <span class="meta-item"><${Icon} name="clock" size=${15} />${fmtDate(e.date)}${e.startTime ? ` · ${e.startTime}` : ''}</span></div>
    ${progress && html`<div><div class="row-between small muted" style=${{ marginBottom: '4px' }}><span>Avaliados por você</span><span class="num">${progress.done}/${progress.total}</span></div>
      <div class="progress"><span style=${{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}></span></div></div>`}
    <span class="btn btn-primary btn-sm" style=${{ alignSelf: 'flex-start', marginTop: 'auto' }}>${cta}<${Icon} name="arrow-right" size=${16} /></span>
  </a>`;
}

function Groups({ g, render, emptyText }) {
  const empty = !g.now.length && !g.next.length && !g.past.length;
  if (empty) return html`<div class="card"><${Empty} icon="clipboard-list" title="Nenhuma cabine designada" text=${emptyText} /></div>`;
  return html`<div>
    ${g.now.length > 0 && html`<${Section} title="Hoje e em andamento" icon="play"><div class="grid grid-auto">${g.now.map(render)}</div><//>`}
    ${g.next.length > 0 && html`<${Section} title="Próximas provas" icon="calendar-days"><div class="grid grid-auto">${g.next.map(render)}</div><//>`}
    ${g.past.length > 0 && html`<${Section} title="Anteriores" icon="history"><div class="grid grid-auto">${g.past.map(render)}</div><//>`}
  </div>`;
}

// ── avaliador ────────────────────────────────────────────────────────────────
export function EvaluatorHome({ profile }) {
  const a = useAssigned(profile, 'evaluatorIds');
  const mine = useCol('evaluations', { where: [['evaluatorId', '==', profile.id]] });
  if (a.error || mine.error) return html`<${ErrorState} error=${a.error || mine.error} />`;
  if (a.loading || mine.loading) return html`<${Loading} />`;
  const g = groupByTime(a.stations.data, a.exams.data);
  const doneBy = (sid) => mine.data.filter((e) => e.stationId === sid && e.status === 'submitted').length;
  const total = mine.data.filter((e) => e.status === 'submitted').length;

  return html`<div>
    <div class="hello"><div><h1>Olá, ${profile.name.split(' ').slice(0, 2).join(' ')}</h1><p>Escolha uma cabine para começar a avaliar. O checklist, o cronômetro e os documentos ficam na mesma tela.</p></div>
      <${Icon} name="clipboard-check" size=${56} stroke=${1.4} /></div>
    <div class="grid grid-stats" style=${{ marginBottom: '26px' }}>
      <${Stat} icon="clipboard-list" tone="mint" label="Cabines designadas" value=${a.stations.data.length} />
      <${Stat} icon="circle-check" tone="lav" label="Avaliações enviadas" value=${total} />
    </div>
    <${Groups} g=${g} emptyText="Quando a coordenação designar você a uma cabine, ela aparece aqui."
      render=${({ s, e }) => html`<${AssignedCard} key=${s.id} s=${s} e=${e} to=${`/avaliar/${s.id}`} cta=${e.status === 'encerrada' ? 'Ver cabine' : 'Abrir cabine'}
        progress=${{ done: doneBy(s.id), total: (e.studentIds || []).length }} />`} />
  </div>`;
}

export function EvaluatorHistory({ profile }) {
  const mine = useCol('evaluations', { where: [['evaluatorId', '==', profile.id]] });
  const [open, setOpen] = useState(null);
  if (mine.error) return html`<${ErrorState} error=${mine.error} />`;
  if (mine.loading) return html`<${Loading} />`;
  const rows = sortBy(mine.data.filter((e) => e.status === 'submitted'), (e) => -(e.submittedAt || 0));
  return html`<div>
    <${PageHeader} title="Histórico" icon="history" subtitle=${`${plural(rows.length, 'avaliação enviada', 'avaliações enviadas')} por você`} />
    ${rows.length === 0 ? html`<div class="card"><${Empty} icon="history" title="Nada enviado ainda" text="As avaliações que você enviar aparecem aqui, com a nota de cada discente." /></div>`
    : html`<div class="table-wrap"><table class="table"><thead><tr><th>Discente</th><th>Cabine</th><th>Enviada em</th><th class="num-cell">Nota</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
      ${rows.map((e) => html`<tr key=${e.id}><td><b>${e.studentName}</b></td><td>${e.stationTitle}</td><td class="muted">${fmtDateTime(e.submittedAt)}</td>
        <td class="num-cell"><span class="badge tone-lav num">${fmtScore(e.score10)}</span></td>
        <td style=${{ textAlign: 'right' }}><${Button} variant="ghost" size="sm" icon="eye" onClick=${() => setOpen(e)}>Ver checklist<//></td></tr>`)}</tbody></table></div>`}
    ${open && html`<${EvaluationReview} evaluation=${open} onClose=${() => setOpen(null)} />`}
  </div>`;
}

// ── modelo ───────────────────────────────────────────────────────────────────
export function ModelHome({ profile }) {
  const a = useAssigned(profile, 'modelIds');
  if (a.error) return html`<${ErrorState} error=${a.error} />`;
  if (a.loading) return html`<${Loading} />`;
  const g = groupByTime(a.stations.data, a.exams.data);
  return html`<div>
    <div class="hello"><div><h1>Olá, ${profile.name.split(' ')[0]}</h1><p>Aqui você encontra o roteiro do paciente simulado de cada cabine: quem você é, como se comportar e as respostas para as perguntas possíveis.</p></div>
      <${Icon} name="drama" size=${56} stroke=${1.4} /></div>
    <${Groups} g=${g} emptyText="Quando a coordenação designar você a uma cabine como modelo, o roteiro aparece aqui."
      render=${({ s, e }) => html`<${AssignedCard} key=${s.id} s=${s} e=${e} to=${`/roteiro/${s.id}`} cta="Abrir roteiro" />`} />
  </div>`;
}
