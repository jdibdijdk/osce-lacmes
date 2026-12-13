// Painel do coordenador: visão geral, próximas provas e pendências.
import { html } from '../lib/preact.js';
import { Icon, Badge, Button, Loading, ErrorState, Empty, Section, Stat, useCol } from '../lib/ui.js';
import { navigate } from '../lib/session.js';
import { fmtDateShort, fmtDate, EXAM_STATUS, sortBy, todayYmd, plural } from '../lib/util.js';

export function CoordDashboard({ profile }) {
  const exams = useCol('exams');
  const stations = useCol('stations');
  const users = useCol('users');
  const err = exams.error || stations.error || users.error;
  if (err) return html`<${ErrorState} error=${err} />`;
  if (exams.loading || stations.loading || users.loading) return html`<${Loading} />`;

  const today = todayYmd();
  const upcoming = sortBy(exams.data.filter((e) => e.status !== 'encerrada' && e.status !== 'rascunho' && e.date >= today), 'date').slice(0, 4);
  const drafts = exams.data.filter((e) => e.status === 'rascunho');
  const count = (role) => users.data.filter((u) => u.role === role && u.active !== false).length;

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
    <div class="hello"><div><h1>Olá, ${profile.name.split(' ').slice(0, 2).join(' ')}</h1><p>Monte provas, designe as equipes e acompanhe as avaliações em um só lugar.</p></div>
      <div class="row"><${Button} icon="plus" onClick=${() => navigate('/provas')}>Nova prova<//></div></div>

    <div class="grid grid-stats" style=${{ marginBottom: '28px' }}>
      <${Stat} icon="clipboard-list" tone="lav" label="Provas" value=${exams.data.length} sub=${drafts.length ? `${drafts.length} em rascunho` : undefined} />
      <${Stat} icon="door-open" tone="mint" label="Cabines" value=${stations.data.length} />
      <${Stat} icon="clipboard-check" tone="peach" label="Avaliadores · modelos" value=${`${count('avaliador')} · ${count('modelo')}`} />
      <${Stat} icon="graduation-cap" tone="sky" label="Discentes" value=${count('discente')} />
    </div>

    <div class="grid grid-2" style=${{ alignItems: 'start' }}>
      <${Section} title="Próximas provas" icon="calendar-days">
        ${upcoming.length === 0 ? html`<div class="card"><${Empty} compact icon="calendar" title="Nenhuma prova agendada" text="Crie uma prova e mude a situação para “Agendada”." /></div>`
    : html`<div class="stack-sm">${upcoming.map((e) => { const d = fmtDateShort(e.date).split(' '); const st = EXAM_STATUS[e.status]; return html`<a key=${e.id} class="card card-tight card-link row" style=${{ flexWrap: 'nowrap', gap: '14px' }} href=${`#/provas/${e.id}`}>
          <div class="date-chip tone-mint"><b>${d[0]}</b><span>${d[1]}</span></div>
          <div class="grow"><b>${e.title}</b><div class="small muted">${e.location || 'Local a definir'}${e.startTime ? ` · ${e.startTime}` : ''}</div></div>
          <${Badge} tone=${st.tone} icon=${st.icon}>${st.label}<//></a>`; })}</div>`}
      <//>
      <${Section} title="Pendências" icon="triangle-alert">
        ${todo.length === 0 ? html`<div class="card"><${Empty} compact icon="circle-check" title="Tudo em dia" text="Nenhuma pendência nas suas provas." /></div>`
    : html`<div class="checklist-ready">${todo.map((t, i) => html`<div key=${i} class="ready-item is-warn"><${Icon} name="triangle-alert" size=${19} /><span>${t.text}</span><a href=${`#${t.to}`}>Abrir</a></div>`)}</div>`}
      <//>
    </div>
  </div>`;
}
