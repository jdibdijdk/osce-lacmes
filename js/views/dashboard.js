// Painel do coordenador: visão geral, próximas provas e pendências.
import { html } from '../lib/preact.js';
import { Icon, Badge, Button, Loading, ErrorState, Empty, Section, PageHeader, useCol } from '../lib/ui.js';
import { navigate } from '../lib/session.js';
import { fmtDateShort, fmtDate, EXAM_STATUS, sortBy, todayYmd, plural } from '../lib/util.js';

export function CoordDashboard() {
  const exams = useCol('exams');
  const stations = useCol('stations');
  const users = useCol('users');
  const err = exams.error || stations.error || users.error;
  if (err) return html`<${ErrorState} error=${err} />`;
  if (exams.loading || stations.loading || users.loading) return html`<${Loading} />`;

  const today = todayYmd();
  const upcoming = sortBy(exams.data.filter((e) => e.status !== 'encerrada' && e.status !== 'rascunho' && e.date >= today), 'date').slice(0, 4);

  const todo = [];
  for (const e of exams.data) {
    const st = stations.data.filter((s) => s.examId === e.id);
    if (e.status !== 'encerrada') {
      const noEval = st.filter((s) => !(s.evaluatorIds || []).length).length;
      const noList = st.filter((s) => !(s.itemsCount > 0)).length;
      if (noEval) todo.push({ text: `${e.title}: ${plural(noEval, 'cabine sem avaliador', 'cabines sem avaliador')}`, to: `/provas/${e.id}?aba=cabines`, tone: 'butter' });
      if (noList) todo.push({ text: `${e.title}: ${plural(noList, 'cabine sem checklist', 'cabines sem checklist')}`, to: `/provas/${e.id}?aba=cabines`, tone: 'butter' });
    }
    if (e.status === 'encerrada' && !e.published) todo.push({ text: `${e.title}: resultados ainda não publicados`, to: `/provas/${e.id}?aba=resultados`, tone: 'lav' });
  }

  return html`<div>
    <${PageHeader} title="Painel" actions=${html`<${Button} icon="plus" onClick=${() => navigate('/provas')}>Nova prova<//>`} />

    <div class="grid grid-2" style=${{ alignItems: 'start' }}>
      <${Section} title="Próximas provas">
        ${upcoming.length === 0 ? html`<div class="card"><${Empty} compact icon="calendar" title="Nenhuma prova agendada" action=${html`<${Button} variant="soft" size="sm" onClick=${() => navigate('/provas')}>Ver provas<//>`} /></div>`
    : html`<div class="list">${upcoming.map((e) => { const d = fmtDateShort(e.date).split(' '); const st = EXAM_STATUS[e.status]; return html`<a key=${e.id} class="list-row" href=${`#/provas/${e.id}`}>
          <div class="date-chip"><b>${d[0]}</b><span>${d[1]}</span></div>
          <div class="grow"><b>${e.title}</b><div class="small muted truncate">${[e.location || 'Local a definir', e.startTime].filter(Boolean).join(', ')}</div></div>
          <${Badge} tone=${st.tone}>${st.label}<//></a>`; })}</div>`}
      <//>
      <${Section} title="Pendências">
        ${todo.length === 0 ? html`<div class="card"><${Empty} compact icon="circle-check" title="Nenhuma pendência" /></div>`
    : html`<div class="checklist-ready">${todo.map((t, i) => html`<div key=${i} class="ready-item is-warn"><${Icon} name="triangle-alert" size=${17} /><span>${t.text}</span><a href=${`#${t.to}`}>Abrir</a></div>`)}</div>`}
      <//>
    </div>
  </div>`;
}
