// Área do discente: provas, nota por cabine, estatísticas da turma, checklist completo e resolução.
import { html, useState, useMemo } from '../lib/preact.js';
import {
  Icon, Badge, Button, Loading, ErrorState, Empty, PageHeader, Section, Tabs, TabPanel, useCol, useDoc,
} from '../lib/ui.js';
import { ChecklistView } from '../components/checklist.js';
import { Histogram, Ring, MarkLine } from '../components/charts.js';
import { VideoBox } from '../components/video.js';
import { Rich } from '../components/rich.js';
import { layout } from '../lib/scoring.js';
import { fmtScore, fmtPts, fmtDate, fmtDateShort, fmtDateLong, EXAM_STATUS, sortBy, clsx } from '../lib/util.js';

const scoreTone = (s) => (s == null ? 'neutral' : s >= 7 ? 'mint' : s >= 5 ? 'butter' : 'rose');

// ── lista de provas ──────────────────────────────────────────────────────────
export function StudentHome({ profile }) {
  const exams = useCol('exams', { where: [['studentIds', 'array-contains', profile.id]] });
  const results = useCol('results', { where: [['studentId', '==', profile.id]] });
  if (exams.error || results.error) return html`<${ErrorState} error=${exams.error || results.error} />`;
  if (exams.loading || results.loading) return html`<${Loading} />`;

  const byExam = Object.fromEntries(results.data.map((r) => [r.examId, r]));
  const published = sortBy(results.data, (r) => r.examDate || '').reverse();
  const pending = sortBy(exams.data.filter((e) => !byExam[e.id] && e.status !== 'rascunho'), 'date');
  const first = profile.name.split(' ')[0];

  return html`<div>
    <div class="hello"><div><h1>Olá, ${first}!</h1><p>Aqui você acompanha suas provas práticas e, depois da publicação, vê sua nota, as estatísticas da turma e a resolução de cada caso.</p></div>
      <${Icon} name="graduation-cap" size=${56} stroke=${1.4} /></div>

    <${Section} title="Resultados disponíveis" icon="trophy">
      ${published.length === 0 ? html`<div class="card"><${Empty} compact icon="hourglass" title="Nenhum resultado publicado ainda" text="Quando a coordenação publicar as notas de uma prova, ela aparece aqui." /></div>`
    : html`<div class="grid grid-auto">${published.map((r) => html`<a key=${r.id} class="card card-link exam-card" href=${`#/resultado/${r.examId}`}>
        <div class="row-between" style=${{ alignItems: 'flex-start' }}>
          <div class="date-chip tone-lav"><b>${fmtDateShort(r.examDate).split(' ')[0]}</b><span>${fmtDateShort(r.examDate).split(' ')[1] || ''}</span></div>
          <div class=${`res-score tone-${scoreTone(r.overall?.score10)}`}><b>${fmtScore(r.overall?.score10)}</b><small>nota final</small></div>
        </div>
        <div><h3>${r.examTitle}</h3><p class="muted small" style=${{ margin: '2px 0 0' }}>${r.examTheme}</p></div>
        <div class="meta-list">
          ${r.showRank !== false && r.overall?.rank && html`<span class="meta-item"><${Icon} name="award" size=${16} />${r.overall.rank}º de ${r.overall.n} participantes</span>`}
          <span class="meta-item"><${Icon} name="chart-column" size=${16} />Média da turma: ${fmtScore(r.overall?.stats?.mean)}</span>
        </div>
        <span class="btn btn-soft btn-sm" style=${{ alignSelf: 'flex-start', marginTop: 'auto' }}>Ver detalhes <${Icon} name="arrow-right" size=${16} /></span>
      </a>`)}</div>`}
    <//>

    <${Section} title="Próximas provas" icon="calendar-days">
      ${pending.length === 0 ? html`<div class="card"><${Empty} compact icon="calendar" title="Nenhuma prova agendada" text="Quando você for incluído em uma prova, data e local aparecem aqui." /></div>`
    : html`<div class="grid grid-auto">${pending.map((e) => html`<div key=${e.id} class="card upcoming">
        <div class="date-chip tone-sky"><b>${fmtDateShort(e.date).split(' ')[0]}</b><span>${fmtDateShort(e.date).split(' ')[1] || ''}</span></div>
        <div class="grow"><h3>${e.title}</h3>
          <div class="meta-list" style=${{ marginTop: '6px' }}>
            <span class="meta-item"><${Icon} name="clock" size=${15} />${e.startTime || '—'}${e.endTime ? ` às ${e.endTime}` : ''}</span>
            <span class="meta-item"><${Icon} name="map-pin" size=${15} />${e.location || 'Local a definir'}</span></div></div>
        <${Badge} tone=${EXAM_STATUS[e.status]?.tone} icon=${EXAM_STATUS[e.status]?.icon}>${EXAM_STATUS[e.status]?.label}<//>
      </div>`)}</div>`}
    <//>
  </div>`;
}

// ── resultado de uma prova ───────────────────────────────────────────────────
export function StudentResult({ params, profile }) {
  const res = useDoc(`results/${params.examId}_${profile.id}`);
  if (res.error) return html`<${ErrorState} error=${res.error} />`;
  if (res.loading) return html`<${Loading} />`;
  const r = res.data;
  if (!r) return html`<div><${PageHeader} title="Resultado" back="/" backLabel="Minhas provas" />
    <${Empty} icon="hourglass" title="Resultado ainda não publicado" text="A coordenação libera as notas quando todas as cabines forem avaliadas." /></div>`;
  const ov = r.overall;
  const showRank = r.showRank !== false && ov.rank;

  return html`<div>
    <${PageHeader} title=${r.examTitle} subtitle=${`${fmtDateLong(r.examDate)}${r.examTheme ? ` · ${r.examTheme}` : ''}`} back="/" backLabel="Minhas provas" />
    ${ov.done < ov.total && html`<div class="form-info" style=${{ marginBottom: '18px' }}><${Icon} name="info" size=${18} /><span>Sua nota final considera ${ov.done} de ${ov.total} cabines com avaliação enviada.</span></div>`}

    <div class="result-hero">
      <${Ring} value=${ov.score10} size=${168} stroke=${15} />
      <div>
        <h1>Sua nota final</h1>
        <p style=${{ margin: '2px 0 0', opacity: 0.85 }}>Média ponderada das notas por cabine (0 a 10).</p>
        <div class="result-kpis">
          ${showRank && html`<div class="kpi"><b>${ov.rank}º <small>de ${ov.n}</small></b><small>Sua posição</small></div>`}
          ${showRank && ov.beat != null && html`<div class="kpi"><b>${ov.beat}%</b><small>da turma superada</small></div>`}
          <div class="kpi"><b>${fmtScore(ov.stats.mean)}</b><small>Média da turma</small></div>
          <div class="kpi"><b>${fmtScore(ov.stats.max)}</b><small>Maior nota</small></div>
        </div>
      </div>
    </div>

    <div class="grid grid-2" style=${{ marginBottom: '28px' }}>
      <div class="card"><h2 style=${{ marginBottom: '12px', fontSize: '1rem' }}>Distribuição das notas finais</h2><${Histogram} hist=${ov.hist} mark=${ov.score10} /></div>
      <div class="card stack"><h2 style=${{ fontSize: '1rem' }}>Notas por cabine</h2>
        ${sortBy(r.stations, 'order').map((s) => html`<div key=${s.stationId} class="bar-row" style=${{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,2fr) auto' }}>
          <span class="truncate" title=${s.title}>${s.title}</span>
          <${MarkLine} min=${s.stats.min} max=${s.stats.max} mean=${s.stats.mean} mine=${s.mine?.score10} />
          <b class="num">${fmtScore(s.mine?.score10)}</b></div>`)}
      </div>
    </div>

    <${Section} title="Detalhes por cabine" icon="list-checks" hint="abra cada cabine para ver o checklist completo, a resolução e as estatísticas">
      ${sortBy(r.stations, 'order').map((s, i) => html`<${StationResult} key=${s.stationId} s=${s} index=${i + 1} defaultOpen=${i === 0} showRank=${showRank} />`)}
    <//>
  </div>`;
}

function StationResult({ s, index, defaultOpen, showRank }) {
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState('checklist');
  const mine = s.mine;
  const tone = scoreTone(mine?.score10);
  const tabs = [
    { id: 'checklist', label: 'Meu checklist', icon: 'list-checks' },
    { id: 'stats', label: 'Estatísticas', icon: 'chart-column' },
    { id: 'solution', label: 'Resolução do caso', icon: 'notebook-text' },
    { id: 'demo', label: 'Como fazer (vídeo)', icon: 'film' },
  ];
  const hardest = useMemo(() => layout(s.checklist).filter((r) => r.type === 'item').map((r) => {
    const st = s.itemStats?.[r.entry.id]; const n = st?.n || 0;
    return { row: r, miss: n ? (st.i + st.p * 0.5) / n : 0, st };
  }).filter((x) => x.st?.n).sort((a, b) => b.miss - a.miss).slice(0, 3), [s]);

  return html`<article class="res-station">
    <div class="res-head">
      <span class=${`station-num tone-${tone}`}>${index}</span>
      <div class="grow"><h3>${s.title}</h3><div class="small muted">${[s.room, s.theme].filter(Boolean).join(' · ')}</div></div>
      <div class="muted small" style=${{ textAlign: 'right' }}>Média da turma<br /><b class="num" style=${{ color: 'var(--text)' }}>${fmtScore(s.stats.mean)}</b></div>
      <div class=${`res-score tone-${tone}`}><b>${mine ? fmtScore(mine.score10) : '—'}</b><small>${mine ? `${fmtPts(mine.points)} / ${fmtPts(mine.max)} pt` : 'sem avaliação'}</small></div>
      <button class="btn btn-ghost btn-sm" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} name=${open ? 'chevron-up' : 'chevron-down'} size=${16} />${open ? 'Recolher' : 'Abrir'}</button>
    </div>
    ${open && html`<div class="res-body">
      <div style=${{ margin: '16px 0 0' }}><${Tabs} tabs=${tabs} value=${tab} onChange=${setTab} label=${`Detalhes da cabine ${s.title}`} /></div>
      <${TabPanel} id=${tab}>
        ${tab === 'checklist' && html`<div>
          ${!mine ? html`<${Empty} compact icon="clipboard-list" title="Sem avaliação nesta cabine" />` : html`
          ${s.comment && html`<div class="form-info" style=${{ marginBottom: '14px' }}><${Icon} name="message-square-quote" size=${18} /><span><strong>Comentário do avaliador${s.evaluatorName ? ` (${s.evaluatorName})` : ''}:</strong> ${s.comment}</span></div>`}
          <${ChecklistView} checklist=${s.checklist} answers=${s.answers} mode="review" stats=${s.itemStats} />`}</div>`}
        ${tab === 'stats' && html`<div class="cmp-grid">
          <div class="card card-flat stack"><h3>Sua nota na cabine</h3>
            <${MarkLine} min=${s.stats.min} max=${s.stats.max} mean=${s.stats.mean} mine=${mine?.score10} />
            <div class="grid grid-2" style=${{ gap: '10px' }}>
              <div class="kpi" style=${{ background: 'var(--surface-2)' }}><b>${fmtScore(mine?.score10)}</b><small>Você</small></div>
              <div class="kpi" style=${{ background: 'var(--surface-2)' }}><b>${fmtScore(s.stats.mean)}</b><small>Média</small></div>
              <div class="kpi" style=${{ background: 'var(--surface-2)' }}><b>${fmtScore(s.stats.median)}</b><small>Mediana</small></div>
              <div class="kpi" style=${{ background: 'var(--surface-2)' }}><b>${fmtScore(s.stats.max)}</b><small>Maior nota</small></div></div>
            ${showRank && s.rank && html`<p class="muted" style=${{ margin: 0 }}>Você ficou em <strong>${s.rank}º lugar de ${s.n}</strong>${s.beat != null ? ` e superou ${s.beat}% da turma` : ''} nesta cabine.</p>`}</div>
          <div class="card card-flat"><h3 style=${{ marginBottom: '10px' }}>Distribuição da turma</h3><${Histogram} hist=${s.hist} mark=${mine?.score10} /></div>
          <div class="card card-flat stack" style=${{ gridColumn: '1 / -1' }}><h3>Onde a turma mais teve dificuldade</h3>
            ${hardest.map((h) => html`<div key=${h.row.entry.id} class="bar-row"><span>${h.row.number}. ${h.row.entry.text}</span>
              <div class="stackbar"><span class="a" style=${{ width: `${(h.st.a / h.st.n) * 100}%` }}></span><span class="p" style=${{ width: `${(h.st.p / h.st.n) * 100}%` }}></span><span class="i" style=${{ width: `${(h.st.i / h.st.n) * 100}%` }}></span></div>
              <span class="small muted">${Math.round((h.st.a / h.st.n) * 100)}% adequado</span></div>`)}
            <div class="legend"><span><i style=${{ background: 'var(--mint-accent)' }}></i>Adequado</span><span><i style=${{ background: 'var(--butter-accent)' }}></i>Parcial</span><span><i style=${{ background: 'var(--rose-accent)' }}></i>Inadequado</span></div></div>
        </div>`}
        ${tab === 'solution' && html`<div class="stack">
          ${s.caseText && html`<div class="card card-flat"><h3 style=${{ marginBottom: '8px' }}>Caso clínico</h3><p class="case-text" style=${{ margin: 0 }}>${s.caseText}</p></div>`}
          <div class="grid grid-2" style=${{ alignItems: 'start' }}>
            <div class="card card-flat"><h3 style=${{ marginBottom: '8px' }}>Resolução comentada</h3>
              ${s.feedback.solutionText ? html`<${Rich} text=${s.feedback.solutionText} />` : html`<p class="muted">A resolução em texto ainda não foi publicada.</p>`}
              ${s.feedback.professor && html`<p class="small muted" style=${{ margin: '10px 0 0' }}><${Icon} name="user" size=${14} /> ${s.feedback.professor}</p>`}</div>
            <div><${VideoBox} video=${s.feedback.solutionVideo} emptyText="A resolução em vídeo ainda não foi publicada." /></div>
          </div></div>`}
        ${tab === 'demo' && html`<div style=${{ maxWidth: '780px' }}><${VideoBox} video=${s.feedback.demoVideo} emptyText="O vídeo de como a estação deve ser realizada ainda não foi publicado." /></div>`}
      <//>
    </div>`}
  </article>`;
}
