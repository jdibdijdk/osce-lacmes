// Provas: lista, formulário, detalhe com abas (resumo, cabines, participantes, resultados).
import { html, useState, useMemo } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import {
  Icon, IconButton, Button, Badge, Avatar, Field, Input, Textarea, Select, Check, Segmented, Modal, Empty, Loading, ErrorState, PageHeader,
  Section, Stat, Tabs, TabPanel, useDoc, useCol, toast, confirmDialog,
} from '../lib/ui.js';
import { ExamResults } from './exam-results.js';
import { createStation, deleteExamCascade, deleteStationCascade, duplicateExam } from '../lib/exams.js';
import { navigate } from '../lib/session.js';
import { fmtDate, fmtDateLong, fmtDateShort, EXAM_STATUS, sortBy, norm, plural, todayYmd, fmtPts } from '../lib/util.js';

// ── lista ────────────────────────────────────────────────────────────────────
export function ExamList({ profile }) {
  const exams = useCol('exams');
  const stations = useCol('stations');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [creating, setCreating] = useState(false);
  if (exams.error) return html`<${ErrorState} error=${exams.error} />`;
  if (exams.loading || stations.loading) return html`<${Loading} />`;

  const list = sortBy(exams.data, (e) => e.date || '').reverse()
    .filter((e) => (status === 'all' || e.status === status) && (!q || norm(`${e.title} ${e.theme} ${e.location}`).includes(norm(q))));

  return html`<div>
    <${PageHeader} title="Provas" icon="clipboard-list" subtitle="Cada prova reúne cabines, participantes e resultados."
      actions=${html`<${Button} icon="plus" onClick=${() => setCreating(true)}>Nova prova<//>`} />
    <div class="toolbar">
      <div class="searchbox"><${Icon} name="search" size=${18} /><input class="input" type="search" placeholder="Buscar por título, tema ou local" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar provas" /></div>
      <${Segmented} label="Filtrar por situação" value=${status} onChange=${setStatus} size="sm"
        options=${[{ value: 'all', label: 'Todas' }, ...Object.entries(EXAM_STATUS).map(([value, m]) => ({ value, label: m.label }))]} />
    </div>
    ${list.length === 0 ? html`<div class="card"><${Empty} icon="clipboard-list" title=${exams.data.length ? 'Nenhuma prova encontrada' : 'Crie sua primeira prova'}
      text=${exams.data.length ? 'Ajuste a busca ou o filtro de situação.' : 'Uma prova tem data, local e várias cabines com caso, checklist e documentos.'}
      action=${!exams.data.length && html`<${Button} icon="plus" onClick=${() => setCreating(true)}>Nova prova<//>`} /></div>`
    : html`<div class="grid grid-auto">${list.map((e) => {
      const st = EXAM_STATUS[e.status] || EXAM_STATUS.rascunho; const d = fmtDateShort(e.date).split(' ');
      const nStations = stations.data.filter((s) => s.examId === e.id).length;
      return html`<a key=${e.id} class="card card-link exam-card" href=${`#/provas/${e.id}`}>
        <div class="row-between" style=${{ alignItems: 'flex-start' }}>
          <div class=${`date-chip tone-${st.tone === 'neutral' ? 'neutral' : st.tone}`}><b>${d[0]}</b><span>${d[1] || ''}</span></div>
          <div class="row" style=${{ gap: '6px', justifyContent: 'flex-end' }}><${Badge} tone=${st.tone} icon=${st.icon}>${st.label}<//>${e.published && html`<${Badge} tone="lav" icon="trophy">Publicada<//>`}</div>
        </div>
        <div><h3>${e.title}</h3>${e.theme && html`<p class="muted small" style=${{ margin: '2px 0 0' }}>${e.theme}</p>`}</div>
        <div class="meta-list">
          <span class="meta-item"><${Icon} name="map-pin" size=${15} />${e.location || 'Local a definir'}</span>
          <span class="meta-item"><${Icon} name="clock" size=${15} />${fmtDate(e.date)}${e.startTime ? ` · ${e.startTime}${e.endTime ? `–${e.endTime}` : ''}` : ''}</span>
          <span class="meta-item"><${Icon} name="door-open" size=${15} />${plural(nStations, 'cabine', 'cabines')} · ${plural((e.studentIds || []).length, 'participante', 'participantes')}</span>
        </div></a>`;
    })}</div>`}
    ${creating && html`<${ExamForm} profile=${profile} onClose=${() => setCreating(false)} />`}
  </div>`;
}

// ── formulário (criar/editar) ────────────────────────────────────────────────
function ExamForm({ exam, profile, onClose }) {
  const [f, setF] = useState({
    title: exam?.title || '', theme: exam?.theme || '', date: exam?.date || todayYmd(), startTime: exam?.startTime || '08:00', endTime: exam?.endTime || '',
    location: exam?.location || '', description: exam?.description || '', stationDurationMin: exam?.stationDurationMin || 7,
  });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const v = {};
    if (!f.title.trim()) v.title = 'Dê um título à prova.';
    if (!f.date) v.date = 'Informe a data.';
    if (f.endTime && f.startTime && f.endTime <= f.startTime) v.endTime = 'O término precisa ser depois do início.';
    setErr(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const data = { ...f, title: f.title.trim(), stationDurationMin: Number(f.stationDurationMin) || 7, updatedAt: Date.now() };
      if (exam) { await db.set(`exams/${exam.id}`, data, { merge: true }); toast('Prova atualizada.'); onClose(); }
      else {
        const id = await db.add('exams', { ...data, status: 'rascunho', studentIds: [], published: false, showRank: true, createdBy: profile.id, createdAt: Date.now() });
        toast('Prova criada. Agora adicione as cabines.'); onClose(); navigate(`/provas/${id}?aba=cabines`);
      }
    } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); setBusy(false); }
  }

  return html`<${Modal} title=${exam ? 'Editar prova' : 'Nova prova'} icon="clipboard-list" onClose=${onClose}
    footer=${html`<${Button} variant="ghost" onClick=${onClose}>Cancelar<//><${Button} type="submit" form="exam-form" loading=${busy} icon="save">${exam ? 'Salvar alterações' : 'Criar prova'}<//>`}>
    <form id="exam-form" class="form-grid" onSubmit=${submit} noValidate>
      <${Field} class="span-2" label="Título da prova" required error=${err.title}><${Input} value=${f.title} onInput=${set('title')} placeholder="Ex.: OSCE — Emergências clínicas 2026.2" /><//>
      <${Field} class="span-2" label="Foco / tema"><${Input} value=${f.theme} onInput=${set('theme')} placeholder="Ex.: Atendimento inicial em emergências" /><//>
      <${Field} label="Data" required error=${err.date}><${Input} type="date" value=${f.date} onInput=${set('date')} /><//>
      <div class="form-grid"><${Field} label="Início"><${Input} type="time" value=${f.startTime} onInput=${set('startTime')} /><//><${Field} label="Término" error=${err.endTime}><${Input} type="time" value=${f.endTime} onInput=${set('endTime')} /><//></div>
      <${Field} class="span-2" label="Espaço físico" hint="Onde a prova acontece."><${Input} value=${f.location} onInput=${set('location')} placeholder="Ex.: Centro de Simulação Realística — Bloco B" /><//>
      <${Field} label="Tempo padrão por cabine (min)"><${Input} type="number" min="1" max="60" value=${f.stationDurationMin} onInput=${set('stationDurationMin')} /><//>
      <${Field} class="span-2" label="Descrição (opcional)"><${Textarea} rows=${3} value=${f.description} onInput=${set('description')} /><//>
    </form>
  <//>`;
}

// ── detalhe ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'resumo', label: 'Resumo', icon: 'layout-dashboard' },
  { id: 'cabines', label: 'Cabines', icon: 'door-open' },
  { id: 'participantes', label: 'Participantes', icon: 'users' },
  { id: 'resultados', label: 'Resultados', icon: 'chart-column' },
];

export function ExamDetail({ params, query, profile }) {
  const id = params.id;
  const exam = useDoc(`exams/${id}`);
  const stations = useCol('stations', { where: [['examId', '==', id]] });
  const evals = useCol('evaluations', { where: [['examId', '==', id]] });
  const users = useCol('users');
  const [editing, setEditing] = useState(false);
  const tab = TABS.some((t) => t.id === query.aba) ? query.aba : 'resumo';
  const setTab = (t) => navigate(`/provas/${id}?aba=${t}`, { replace: true });

  const err = exam.error || stations.error || evals.error || users.error;
  if (err) return html`<${ErrorState} error=${err} />`;
  if (exam.loading || stations.loading || evals.loading || users.loading) return html`<${Loading} />`;
  if (!exam.data) return html`<${Empty} icon="clipboard-list" title="Prova não encontrada" text="Ela pode ter sido excluída." action=${html`<${Button} onClick=${() => navigate('/provas')}>Ver todas as provas<//>`} />`;
  const e = exam.data; const st = EXAM_STATUS[e.status] || EXAM_STATUS.rascunho;
  const stationList = sortBy(stations.data, 'order');
  const roster = (e.studentIds || []).map((sid) => users.data.find((u) => u.id === sid)).filter(Boolean);
  const submitted = evals.data.filter((x) => x.status === 'submitted');

  async function remove() {
    const ok = await confirmDialog({ title: `Excluir a prova “${e.title}”?`, icon: 'trash-2', tone: 'danger', confirmLabel: 'Excluir prova e dados',
      message: `Serão apagados ${plural(stationList.length, 'cabine', 'cabines')}, ${plural(evals.data.length, 'avaliação', 'avaliações')} e os resultados publicados. Não dá para desfazer.` });
    if (!ok) return;
    try { await deleteExamCascade(id); toast('Prova excluída.'); navigate('/provas'); } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); }
  }
  async function duplicate() {
    try { const nid = await duplicateExam(id); toast('Prova duplicada como rascunho.'); navigate(`/provas/${nid}`); } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); }
  }

  return html`<div>
    <${PageHeader} title=${e.title} icon="clipboard-list" back="/provas" backLabel="Todas as provas"
      badge=${html`<${Badge} tone=${st.tone} icon=${st.icon}>${st.label}<//>${e.published && html`<${Badge} tone="lav" icon="trophy">Publicada<//>`}`}
      subtitle=${[fmtDateLong(e.date), e.startTime && `${e.startTime}${e.endTime ? `–${e.endTime}` : ''}`, e.location].filter(Boolean).join(' · ')}
      actions=${html`<${Button} variant="soft" icon="pencil" onClick=${() => setEditing(true)}>Editar<//>
        <${IconButton} icon="copy" label="Duplicar prova" variant="ghost" onClick=${duplicate} />
        <${IconButton} icon="trash-2" label="Excluir prova" variant="danger" onClick=${remove} />`} />
    <${Tabs} tabs=${TABS.map((t) => (t.id === 'cabines' ? { ...t, badge: stationList.length } : t.id === 'participantes' ? { ...t, badge: roster.length } : t))} value=${tab} onChange=${setTab} label="Seções da prova" />
    <${TabPanel} id=${tab}>
      ${tab === 'resumo' && html`<${Summary} exam=${e} stations=${stationList} roster=${roster} submitted=${submitted.length} setTab=${setTab} />`}
      ${tab === 'cabines' && html`<${Stations} exam=${e} stations=${stationList} users=${users.data} />`}
      ${tab === 'participantes' && html`<${Participants} exam=${e} roster=${roster} users=${users.data} stations=${stationList} evals=${evals.data} />`}
      ${tab === 'resultados' && html`<${ExamResults} exam=${e} stations=${stationList} evals=${evals.data} roster=${roster} />`}
    <//>
    ${editing && html`<${ExamForm} exam=${e} profile=${profile} onClose=${() => setEditing(false)} />`}
  </div>`;
}

function Summary({ exam, stations, roster, submitted, setTab }) {
  const expected = stations.length * roster.length;
  const checks = [
    { ok: stations.length > 0, text: 'A prova tem cabines', tab: 'cabines' },
    { ok: stations.length > 0 && stations.every((s) => (s.evaluatorIds || []).length), text: 'Toda cabine tem avaliador designado', tab: 'cabines' },
    { ok: stations.length > 0 && stations.every((s) => (s.itemsCount || 0) > 0), text: 'Toda cabine tem checklist com itens', tab: 'cabines' },
    { ok: stations.length > 0 && stations.every((s) => (s.modelIds || []).length), text: 'Toda cabine tem modelo designado', tab: 'cabines', soft: true },
    { ok: roster.length > 0, text: 'A prova tem participantes', tab: 'participantes' },
  ];
  async function setStatus(status) {
    try { await db.set(`exams/${exam.id}`, { status, updatedAt: Date.now() }, { merge: true }); toast(`Situação: ${EXAM_STATUS[status].label}.`); } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); }
  }
  return html`<div class="stack">
    <div class="grid grid-stats">
      <${Stat} icon="door-open" tone="mint" label="Cabines" value=${stations.length} />
      <${Stat} icon="users" tone="sky" label="Participantes" value=${roster.length} />
      <${Stat} icon="circle-check" tone="lav" label="Avaliações enviadas" value=${`${submitted}/${expected}`} />
      <${Stat} icon="trophy" tone=${exam.published ? 'peach' : 'neutral'} label="Resultados" value=${exam.published ? 'Publicados' : 'Não publicados'} />
    </div>
    <div class="grid grid-2" style=${{ alignItems: 'start' }}>
      <div class="card stack-sm"><h2 style=${{ fontSize: '1rem' }}>Pronta para a prova?</h2>
        <div class="checklist-ready">${checks.map((c) => html`<div key=${c.text} class=${`ready-item ${c.ok ? 'is-ok' : 'is-warn'}`}>
          <${Icon} name=${c.ok ? 'circle-check' : 'triangle-alert'} size=${19} /><span>${c.text}${c.soft && !c.ok ? ' (opcional)' : ''}</span>
          ${!c.ok && html`<a href=${`#/provas/${exam.id}?aba=${c.tab}`}>Resolver</a>`}</div>`)}</div></div>
      <div class="card stack-sm"><h2 style=${{ fontSize: '1rem' }}>Situação da prova</h2>
        <${Field} label="Situação" hint="Avaliadores e modelos só veem provas que não estão em rascunho."><${Select} value=${exam.status} onChange=${(e) => setStatus(e.target.value)}
          options=${Object.entries(EXAM_STATUS).map(([value, m]) => ({ value, label: m.label }))} /><//>
        ${exam.description && html`<div><span class="mini-label">Descrição</span><p style=${{ margin: 0, whiteSpace: 'pre-wrap' }}>${exam.description}</p></div>`}
        ${exam.theme && html`<div><span class="mini-label">Foco</span><p style=${{ margin: 0 }}>${exam.theme}</p></div>`}</div>
    </div>
  </div>`;
}

// ── cabines ──────────────────────────────────────────────────────────────────
function Stations({ exam, stations, users }) {
  const [creating, setCreating] = useState(false);
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));

  async function move(i, d) {
    const a = stations[i]; const b = stations[i + d];
    if (!b) return;
    await db.batch([{ op: 'set', path: `stations/${a.id}`, data: { order: b.order }, merge: true }, { op: 'set', path: `stations/${b.id}`, data: { order: a.order }, merge: true }]);
  }
  async function remove(s) {
    const ok = await confirmDialog({ title: `Excluir a cabine “${s.title}”?`, icon: 'trash-2', tone: 'danger', confirmLabel: 'Excluir cabine',
      message: 'O caso, o checklist, os documentos e as avaliações já feitas nesta cabine serão apagados. Não dá para desfazer.' });
    if (!ok) return;
    try { await deleteStationCascade(s); toast('Cabine excluída.'); } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); }
  }

  return html`<div>
    <div class="row-between" style=${{ marginBottom: '16px' }}>
      <p class="muted" style=${{ margin: 0 }}>Cada cabine tem seu caso, checklist, documentos e equipe. Avaliador e modelo só enxergam a cabine em que foram designados.</p>
      <${Button} icon="plus" onClick=${() => setCreating(true)}>Nova cabine<//></div>
    ${stations.length === 0 ? html`<div class="card"><${Empty} icon="door-open" title="Nenhuma cabine ainda" text="Crie a primeira cabine e escreva o caso clínico, o checklist e os documentos."
      action=${html`<${Button} icon="plus" onClick=${() => setCreating(true)}>Nova cabine<//>`} /></div>`
    : html`<div class="grid grid-auto">${stations.map((s, i) => {
      const ev = (s.evaluatorIds || []).map((x) => byId[x]).filter(Boolean); const md = (s.modelIds || []).map((x) => byId[x]).filter(Boolean);
      return html`<article key=${s.id} class="card station-card">
        <div class="row" style=${{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <span class="station-num tone-lav">${i + 1}</span>
          <div class="grow"><h3>${s.title || 'Sem título'}</h3><div class="small muted">${s.theme || 'Sem tema definido'}</div></div>
        </div>
        <div class="tags"><${Badge} tone="lav" icon="door-open">${s.room || 'Cabine'}<//><${Badge} tone="sky" icon="timer">${s.durationMin || 7} min<//>
          <${Badge} tone=${s.itemsCount ? 'mint' : 'butter'} icon="list-checks">${s.itemsCount ? `${s.itemsCount} itens · ${fmtPts(s.maxPoints)} pt` : 'Sem checklist'}<//></div>
        <div class="meta-list">
          <span class="meta-item"><${Icon} name="clipboard-check" size=${15} />${ev.length ? ev.map((u) => u.name).join(', ') : html`<em>Sem avaliador</em>`}</span>
          <span class="meta-item"><${Icon} name="drama" size=${15} />${md.length ? md.map((u) => u.name).join(', ') : html`<em>Sem modelo</em>`}</span></div>
        <div class="row" style=${{ marginTop: 'auto', gap: '4px' }}>
          <${Button} size="sm" icon="pencil" onClick=${() => navigate(`/provas/${exam.id}/cabines/${s.id}`)}>Editar cabine<//><span class="grow"></span>
          <${IconButton} icon="arrow-up" label="Mover cabine para cima" size=${17} disabled=${i === 0} onClick=${() => move(i, -1)} />
          <${IconButton} icon="arrow-down" label="Mover cabine para baixo" size=${17} disabled=${i === stations.length - 1} onClick=${() => move(i, 1)} />
          <${IconButton} icon="trash-2" label="Excluir cabine" variant="danger" size=${17} onClick=${() => remove(s)} />
        </div></article>`;
    })}</div>`}
    ${creating && html`<${NewStation} exam=${exam} order=${stations.length + 1} onClose=${() => setCreating(false)} />`}
  </div>`;
}

function NewStation({ exam, order, onClose }) {
  const [f, setF] = useState({ title: '', theme: '', room: `Cabine ${order}`, durationMin: exam.stationDurationMin || 7 });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!f.title.trim()) return setErr('Dê um título à cabine.');
    setBusy(true);
    try { const id = await createStation(exam.id, { ...f, title: f.title.trim(), durationMin: Number(f.durationMin) || 7 }, order); onClose(); navigate(`/provas/${exam.id}/cabines/${id}`); }
    catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); setBusy(false); }
  }
  return html`<${Modal} title="Nova cabine" icon="door-open" size="sm" onClose=${onClose}
    footer=${html`<${Button} variant="ghost" onClick=${onClose}>Cancelar<//><${Button} type="submit" form="station-form" loading=${busy} icon="plus">Criar cabine<//>`}>
    <form id="station-form" class="stack" onSubmit=${submit} noValidate>
      <${Field} label="Título da cabine" required error=${err}><${Input} value=${f.title} onInput=${(e) => setF({ ...f, title: e.target.value })} placeholder="Ex.: Dor torácica" /><//>
      <${Field} label="Foco / tema"><${Input} value=${f.theme} onInput=${(e) => setF({ ...f, theme: e.target.value })} /><//>
      <div class="form-grid"><${Field} label="Cabine / sala"><${Input} value=${f.room} onInput=${(e) => setF({ ...f, room: e.target.value })} /><//>
        <${Field} label="Tempo (min)"><${Input} type="number" min="1" max="60" value=${f.durationMin} onInput=${(e) => setF({ ...f, durationMin: e.target.value })} /><//></div>
    </form>
  <//>`;
}

// ── participantes ────────────────────────────────────────────────────────────
function Participants({ exam, roster, users, stations, evals }) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const subs = evals.filter((e) => e.status === 'submitted');
  const rows = sortBy(roster, (u) => norm(u.name)).filter((u) => !q || norm(`${u.name} ${u.matricula || ''}`).includes(norm(q)));

  async function remove(u) {
    const ok = await confirmDialog({ title: `Remover ${u.name} da prova?`, icon: 'user-round', tone: 'danger', confirmLabel: 'Remover da prova',
      message: 'As avaliações já enviadas continuam salvas, mas deixam de contar nos resultados.' });
    if (!ok) return;
    await db.set(`exams/${exam.id}`, { studentIds: (exam.studentIds || []).filter((x) => x !== u.id), updatedAt: Date.now() }, { merge: true });
    toast(`${u.name} foi removido da prova.`);
  }

  return html`<div>
    <div class="toolbar">
      <div class="searchbox"><${Icon} name="search" size=${18} /><input class="input" type="search" placeholder="Buscar por nome ou matrícula" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar participante" /></div>
      <span class="grow"></span><${Button} icon="user-plus" onClick=${() => setAdding(true)}>Adicionar discentes<//>
    </div>
    ${roster.length === 0 ? html`<div class="card"><${Empty} icon="users" title="Nenhum participante" text="Adicione os discentes que farão a prova. Eles precisam ter conta no sistema (peça para criarem a conta ou cadastre em Pessoas)."
      action=${html`<${Button} icon="user-plus" onClick=${() => setAdding(true)}>Adicionar discentes<//>`} /></div>`
    : rows.length === 0 ? html`<${Empty} compact icon="search" title="Ninguém encontrado" />`
    : html`<div class="table-wrap"><table class="table"><thead><tr><th>Discente</th><th>Matrícula</th><th style=${{ minWidth: '200px' }}>Cabines avaliadas</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
      ${rows.map((u) => { const n = subs.filter((e) => e.studentId === u.id).length; return html`<tr key=${u.id}>
        <td><div class="row" style=${{ flexWrap: 'nowrap' }}><${Avatar} name=${u.name} role="discente" size=${32} /><b>${u.name}</b></div></td>
        <td class="muted">${u.matricula || '—'}</td>
        <td><div class="row" style=${{ flexWrap: 'nowrap' }}><div class="progress grow"><span style=${{ width: `${stations.length ? (n / stations.length) * 100 : 0}%` }}></span></div><span class="small num muted">${n}/${stations.length}</span></div></td>
        <td style=${{ textAlign: 'right' }}><${IconButton} icon="x" label=${`Remover ${u.name} da prova`} variant="danger" size=${17} onClick=${() => remove(u)} /></td></tr>`; })}</tbody></table></div>`}
    ${adding && html`<${AddStudents} exam=${exam} users=${users} onClose=${() => setAdding(false)} />`}
  </div>`;
}

function AddStudents({ exam, users, onClose }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const inExam = new Set(exam.studentIds || []);
  const pool = sortBy(users.filter((u) => u.role === 'discente' && u.active !== false && !inExam.has(u.id)), (u) => norm(u.name));
  const shown = pool.filter((u) => !q || norm(`${u.name} ${u.matricula || ''} ${u.email}`).includes(norm(q)));
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  async function add() {
    await db.set(`exams/${exam.id}`, { studentIds: [...(exam.studentIds || []), ...sel], updatedAt: Date.now() }, { merge: true });
    toast(`${plural(sel.length, 'discente adicionado', 'discentes adicionados')}.`); onClose();
  }
  return html`<${Modal} title="Adicionar discentes" icon="user-plus" onClose=${onClose}
    footer=${html`<${Button} variant="ghost" onClick=${onClose}>Cancelar<//><${Button} icon="plus" disabled=${!sel.length} onClick=${add}>Adicionar ${sel.length ? `(${sel.length})` : ''}<//>`}>
    ${pool.length === 0 ? html`<${Empty} compact icon="users" title="Todos os discentes já estão na prova" text="Para incluir outras pessoas, cadastre-as primeiro em Pessoas ou peça que criem a conta." />` : html`<div class="stack-sm">
      <div class="row"><div class="searchbox grow"><${Icon} name="search" size=${18} /><input class="input" type="search" placeholder="Buscar" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar discente" /></div>
        <${Button} variant="ghost" size="sm" onClick=${() => setSel([...new Set([...sel, ...shown.map((u) => u.id)])])}>Selecionar todos os ${shown.length}<//>
        ${sel.length > 0 && html`<${Button} variant="ghost" size="sm" onClick=${() => setSel([])}>Limpar<//>`}</div>
      <div class="pick-list">${shown.map((u) => html`<label key=${u.id} class="pick-row"><${Check} checked=${sel.includes(u.id)} onChange=${() => toggle(u.id)} aria-label=${u.name}><span class="sr-only">${u.name}</span><//>
        <${Avatar} name=${u.name} role="discente" size=${30} /><span class="grow"><b>${u.name}</b><div class="small muted">${u.matricula ? `Matrícula ${u.matricula} · ` : ''}${u.email}</div></span></label>`)}</div></div>`}
  <//>`;
}
