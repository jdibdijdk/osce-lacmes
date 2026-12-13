// Resultados de uma prova (coordenador): tabela de notas, estatísticas por cabine, publicação e exportação.
import { html, useState, useMemo } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import { Icon, Button, Badge, Select, Switch, Empty, Stat, Loading, ErrorState, useAsync, toast, confirmDialog } from '../lib/ui.js';
import { EvaluationReview } from '../components/review.js';
import { Histogram } from '../components/charts.js';
import { analyzeExam } from '../lib/results.js';
import { layout } from '../lib/scoring.js';
import { publishResults, unpublishResults } from '../lib/exams.js';
import { fmtScore, fmtDateTime, plural, sortBy, download, csvRow, norm } from '../lib/util.js';

const tone = (s) => (s == null ? 'neutral' : s >= 7 ? 'mint' : s >= 5 ? 'butter' : 'rose');

export function ExamResults({ exam, stations, evals, roster }) {
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(stations[0]?.id || '');
  const cls = useAsync(async () => {
    const out = {};
    for (const s of stations) out[s.id] = (await db.get(`stations/${s.id}/private/checklist`)) || { objectives: [] };
    return out;
  }, [stations.map((s) => `${s.id}:${s.itemsCount}`).join(',')]);

  const students = useMemo(() => roster.map((u) => ({ id: u.id, name: u.name, matricula: u.matricula || '' })), [roster]);
  const analysis = useMemo(() => (cls.data ? analyzeExam({ exam, stations, checklists: cls.data, evaluations: evals, students }) : null), [cls.data, evals, students, stations, exam]);

  if (cls.error) return html`<${ErrorState} error=${cls.error} />`;
  if (cls.loading || !analysis) return html`<${Loading} />`;
  if (!stations.length || !roster.length) {
    return html`<div class="card"><${Empty} icon="chart-column" title="Ainda não há o que mostrar" text="Os resultados aparecem quando a prova tem cabines, participantes e avaliações enviadas." /></div>`;
  }

  const submitted = evals.filter((e) => e.status === 'submitted').length;
  const drafts = evals.filter((e) => e.status === 'draft').length;
  const expected = stations.length * roster.length;
  const ov = analysis.overall.stats;
  const ranked = sortBy(students, (s) => -(analysis.perStudent[s.id].overall ?? -1), (s) => norm(s.name));
  const rankOf = (s) => (analysis.perStudent[s.id].overall == null ? null : ranked.filter((x) => (analysis.perStudent[x.id].overall ?? -1) > analysis.perStudent[s.id].overall + 1e-9).length + 1);

  async function publish() {
    const missing = expected - submitted;
    const ok = await confirmDialog({
      title: exam.published ? 'Atualizar os resultados publicados?' : 'Publicar os resultados?', icon: 'trophy', confirmLabel: exam.published ? 'Atualizar publicação' : 'Publicar resultados',
      message: `${plural(students.length, 'discente passa', 'discentes passam')} a ver nota, estatísticas da turma, checklist completo e a resolução dos casos.${missing ? ` Atenção: faltam ${plural(missing, 'avaliação', 'avaliações')} — cabines sem avaliação ficam de fora da nota final.` : ''}${drafts ? ` Há ${plural(drafts, 'avaliação em andamento', 'avaliações em andamento')} que não serão contadas.` : ''}`,
    });
    if (!ok) return;
    setBusy(true);
    try { const r = await publishResults(exam.id); toast(`Resultados publicados para ${plural(r.students, 'discente', 'discentes')}.`); } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
    setBusy(false);
  }
  async function unpublish() {
    const ok = await confirmDialog({ title: 'Retirar a publicação?', icon: 'eye-off', tone: 'danger', confirmLabel: 'Retirar publicação', message: 'Os discentes deixam de ver notas e resolução. Você pode publicar de novo quando quiser.' });
    if (!ok) return;
    setBusy(true);
    try { await unpublishResults(exam.id); toast('Publicação retirada.'); } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
    setBusy(false);
  }
  async function toggleRank(v) { await db.set(`exams/${exam.id}`, { showRank: v }, { merge: true }); }

  function exportCsv() {
    const lines = [csvRow(['Discente', 'Matrícula', ...stations.map((s) => s.title), 'Nota final', 'Posição'])];
    for (const s of ranked) {
      const p = analysis.perStudent[s.id];
      lines.push(csvRow([s.name, s.matricula, ...stations.map((st) => (p.perStation[st.id] ? fmtScore(p.perStation[st.id].score10) : '')), p.overall == null ? '' : fmtScore(p.overall), rankOf(s) ?? '']));
    }
    download(`resultados-${norm(exam.title).replace(/\W+/g, '-')}.csv`, lines.join('\n'));
  }

  const st = stations.find((s) => s.id === sel) || stations[0];
  const sa = analysis.perStation[st.id];
  const cl = cls.data[st.id];
  const items = layout(cl).filter((r) => r.type === 'item');

  return html`<div class="stack">
    <div class="grid grid-stats">
      <${Stat} icon="circle-check" tone="mint" label="Avaliações enviadas" value=${`${submitted}/${expected}`} sub=${drafts ? `${drafts} em andamento` : undefined} />
      <${Stat} icon="chart-column" tone="lav" label="Média geral" value=${fmtScore(ov.mean)} sub=${`mediana ${fmtScore(ov.median)}`} />
      <${Stat} icon="trending-up" tone="sky" label="Maior · menor nota" value=${`${fmtScore(ov.max)} · ${fmtScore(ov.min)}`} />
      <${Stat} icon="trophy" tone=${exam.published ? 'peach' : 'neutral'} label="Publicação" value=${exam.published ? 'Publicada' : 'Não publicada'} sub=${exam.published ? fmtDateTime(exam.publishedAt) : 'discentes ainda não veem'} />
    </div>

    <div class="card row-between">
      <div class="stack-sm" style=${{ maxWidth: '60ch' }}>
        <strong>${exam.published ? 'Resultados publicados' : 'Publicar para os discentes'}</strong>
        <span class="muted small">Cada discente vê a própria nota por cabine, as estatísticas da turma, o checklist completo e a resolução do caso (texto e vídeos).</span>
        <${Switch} checked=${exam.showRank !== false} onChange=${toggleRank} label="Mostrar posição na turma" hint="Desligue para mostrar só a nota e a média da turma. Vale na próxima publicação." />
      </div>
      <div class="row">
        <${Button} variant="ghost" icon="download" onClick=${exportCsv}>Exportar CSV<//>
        ${exam.published && html`<${Button} variant="ghost" icon="eye-off" loading=${busy} onClick=${unpublish}>Retirar publicação<//>`}
        <${Button} icon="trophy" loading=${busy} onClick=${publish}>${exam.published ? 'Atualizar publicação' : 'Publicar resultados'}<//>
      </div>
    </div>

    <div class="table-wrap"><table class="table">
      <thead><tr><th>Discente</th>${stations.map((s, i) => html`<th key=${s.id} class="num-cell" title=${s.title}>${i + 1}. ${s.title.length > 18 ? `${s.title.slice(0, 17)}…` : s.title}</th>`)}<th class="num-cell">Final</th><th class="num-cell">Pos.</th></tr></thead>
      <tbody>${ranked.map((s) => { const p = analysis.perStudent[s.id]; return html`<tr key=${s.id}>
        <td><b>${s.name}</b>${s.matricula && html`<div class="small muted">${s.matricula}</div>`}</td>
        ${stations.map((st2) => {
    const cell = p.perStation[st2.id]; const draft = evals.find((e) => e.stationId === st2.id && e.studentId === s.id && e.status === 'draft');
    return html`<td key=${st2.id} class="num-cell">${cell
      ? html`<button class=${`cell-btn tone-${tone(cell.score10)}`} onClick=${() => setReview(evals.find((e) => e.id === cell.evalId))} aria-label=${`Ver avaliação de ${s.name} em ${st2.title}: nota ${fmtScore(cell.score10)}`}>${fmtScore(cell.score10)}</button>`
      : draft ? html`<button class="cell-btn tone-butter" onClick=${() => setReview(draft)} aria-label="Ver avaliação em andamento">em andamento</button>` : html`<span class="muted">—</span>`}</td>`;
  })}
        <td class="num-cell">${p.overall == null ? html`<span class="muted">—</span>` : html`<${Badge} tone=${tone(p.overall)}>${fmtScore(p.overall)}<//>`}${p.done > 0 && p.done < p.total && html`<div class="small muted">${p.done}/${p.total} cabines</div>`}</td>
        <td class="num-cell">${rankOf(s) ?? '—'}</td></tr>`; })}</tbody></table></div>

    <div class="card stack">
      <div class="row-between"><h2 style=${{ fontSize: '1rem' }}>Estatísticas por cabine</h2>
        <${Select} class="input-sm" style=${{ width: 'auto', maxWidth: '320px' }} aria-label="Escolher cabine" value=${st.id} onChange=${(e) => setSel(e.target.value)}
          options=${stations.map((s, i) => ({ value: s.id, label: `${i + 1}. ${s.title}` }))} /></div>
      ${sa.n === 0 ? html`<${Empty} compact icon="chart-column" title="Sem avaliações enviadas nesta cabine" />` : html`
      <div class="grid grid-2" style=${{ alignItems: 'start' }}>
        <div><div class="row" style=${{ marginBottom: '10px' }}>
            <${Badge} tone="lav">Média ${fmtScore(sa.stats.mean)}<//><${Badge}>Mediana ${fmtScore(sa.stats.median)}<//><${Badge}>Desvio ${fmtScore(sa.stats.sd)}<//><${Badge} tone="mint">Maior ${fmtScore(sa.stats.max)}<//><${Badge} tone="rose">Menor ${fmtScore(sa.stats.min)}<//></div>
          <${Histogram} hist=${sa.hist} /></div>
        <div><span class="mini-label">Desempenho por item (adequado · parcial · inadequado)</span>
          ${items.map((r) => { const x = sa.itemStats[r.entry.id]; const n = x.n || 1; return html`<div key=${r.entry.id} class="bar-row" style=${{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1.4fr) auto' }}>
            <span class="truncate" title=${r.entry.text}>${r.number}. ${r.entry.text}</span>
            <div class="stackbar"><span class="a" style=${{ width: `${(x.a / n) * 100}%` }}></span><span class="p" style=${{ width: `${(x.p / n) * 100}%` }}></span><span class="i" style=${{ width: `${(x.i / n) * 100}%` }}></span></div>
            <span class="small muted num">${Math.round((x.a / n) * 100)}%</span></div>`; })}</div>
      </div>`}
    </div>
    ${review && html`<${EvaluationReview} evaluation=${review} isCoord onClose=${() => setReview(null)} />`}
  </div>`;
}
