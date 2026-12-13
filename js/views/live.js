// Avaliação ao vivo (avaliador) — também usada pelo coordenador em modo de teste.
import { html, useState, useEffect, useMemo, useRef } from '../lib/preact.js';
import { db } from '../data/index.js';
import {
  Icon, Button, Badge, Avatar, Loading, ErrorState, Empty, Input, Textarea, Field, Check, Segmented, PageHeader, SaveStatus,
  useDoc, useCol, useAsync, useAutosave, useLocalState, confirmDialog, toast, Modal,
} from '../lib/ui.js';
import { ChecklistView } from '../components/checklist.js';
import { StationTimer } from '../components/timer.js';
import { present, setPresenterContext } from '../components/presenter.js';
import { SheetTable, printSheet } from '../components/sheet.js';
import { scoreChecklist, maxPoints } from '../lib/scoring.js';
import { evalLabel, typeMeta } from '../lib/media.js';
import { fmtPts, fmtScore, norm, sortBy, fmtDate } from '../lib/util.js';
import { errMsg } from '../data/index.js';

export function LiveEvaluation({ params, profile }) {
  const sid = params.sid;
  const preview = profile.role === 'coordenador';
  const station = useDoc(`stations/${sid}`);
  const checklist = useDoc(`stations/${sid}/private/checklist`);
  const media = useCol(`stations/${sid}/media`);
  const examId = station.data?.examId;
  const exam = useDoc(examId ? `exams/${examId}` : null);
  const evals = useCol(preview ? null : 'evaluations', { where: [['stationId', '==', sid]] });
  // As regras só deixam o avaliador ler perfis de discentes → consulta por papel e filtra os da prova.
  const roster = useAsync(async () => {
    if (preview || !exam.data) return [];
    const ids = new Set(exam.data.studentIds || []);
    return (await db.list('users', { where: [['role', '==', 'discente']] })).filter((u) => ids.has(u.id));
  }, [exam.data?.studentIds?.join(',') || '', preview]);
  const [activeId, setActiveId] = useLocalState(`osce:active:${sid}`, null);

  const loading = station.loading || checklist.loading || media.loading || exam.loading || evals.loading || roster.loading;
  const error = station.error || checklist.error || media.error || exam.error || evals.error || roster.error;
  if (error) return html`<${ErrorState} error=${error} />`;
  if (loading) return html`<${Loading} />`;
  if (!station.data) return html`<${Empty} icon="map-pin" title="Cabine não encontrada" text="Ela pode ter sido removida pela coordenação." />`;
  if (!preview && !(station.data.evaluatorIds || []).includes(profile.id)) {
    return html`<${Empty} icon="lock" title="Você não está designado para esta cabine" text="Peça à coordenação para incluir você como avaliador." />`;
  }
  if (!preview && exam.data?.status === 'encerrada') {
    return html`<${Empty} icon="lock" title="Esta prova está encerrada" text="Não é possível iniciar ou alterar avaliações. Se algo precisar de correção, peça à coordenação para reabrir a ficha." />`;
  }
  if (!checklist.data?.objectives?.some((o) => o.entries?.some((e) => e.kind !== 'banner'))) {
    return html`<${Empty} icon="list-checks" title="O checklist desta cabine ainda está vazio" text="A coordenação precisa montar o checklist antes da avaliação."
      action=${preview && html`<${Button} onClick=${() => { location.hash = `/provas/${examId}/cabines/${sid}?aba=checklist`; }}>Editar checklist<//>`} />`;
  }

  const mediaList = sortBy(media.data || [], 'order');
  const students = sortBy(roster.data || [], (s) => norm(s.name));
  const student = preview ? { id: 'teste', name: 'Discente de teste', matricula: '' } : students.find((s) => s.id === activeId);

  if (!student || (preview && !activeId)) {
    return html`<${Picker} station=${station.data} exam=${exam.data} students=${students} evals=${evals.data || []} preview=${preview}
      onPick=${(id) => setActiveId(id)} backTo=${preview ? `/provas/${examId}/cabines/${sid}` : '/'} />`;
  }
  return html`<${Sheet} key=${student.id} station=${station.data} exam=${exam.data} checklist=${checklist.data} media=${mediaList} student=${student}
    existing=${(evals.data || []).find((e) => e.studentId === student.id)} preview=${preview} profile=${profile}
    onExit=${() => setActiveId(null)} />`;
}

// ── escolha do discente ──────────────────────────────────────────────────────
function Picker({ station, exam, students, evals, preview, onPick, backTo }) {
  const [q, setQ] = useState('');
  const byStudent = Object.fromEntries(evals.map((e) => [e.studentId, e]));
  const status = (s) => byStudent[s.id]?.status === 'submitted' ? 'done' : byStudent[s.id] ? 'draft' : 'pending';
  const nextUp = students.find((s) => status(s) === 'draft') || students.find((s) => status(s) === 'pending');
  const done = students.filter((s) => status(s) === 'done').length;
  const list = students.filter((s) => !q || norm(`${s.name} ${s.matricula || ''}`).includes(norm(q)));

  return html`<div class="big-pick">
    <${PageHeader} title=${station.title} subtitle=${[station.room || 'Cabine', exam?.title, fmtDate(exam?.date)].filter(Boolean).join(', ')} back=${backTo} backLabel=${preview ? 'Voltar ao editor' : 'Minhas cabines'} />
    ${preview ? html`<div class="card stack">
        <${Badge} tone="neutral" icon="flask-conical">Modo de teste<//>
        <p style=${{ margin: 0 }}>Você vê a cabine como o avaliador. Nada é salvo.</p>
        <${Button} size="lg" icon="play" onClick=${() => onPick('teste')}>Começar teste<//></div>`
    : students.length === 0 ? html`<${Empty} icon="users" title="Nenhum discente nesta prova" text="Adicione participantes na aba Participantes da prova." />`
      : html`
      <div class="card stack">
        <div class="row-between"><strong>Progresso da cabine</strong><span class="muted num">${done} de ${students.length} avaliados</span></div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax=${students.length} aria-valuenow=${done}><span style=${{ width: `${students.length ? (done / students.length) * 100 : 0}%` }}></span></div>
        ${nextUp ? html`<div class="queue-row is-next" style=${{ cursor: 'default' }}>
          <${Avatar} name=${nextUp.name} role="discente" size=${46} />
          <div class="grow"><div class="small muted">${status(nextUp) === 'draft' ? 'Avaliação em andamento' : 'Próximo discente'}</div><b>${nextUp.name}</b>${nextUp.matricula && html`<div class="small muted">Matrícula ${nextUp.matricula}</div>`}</div>
          <${Button} icon="play" onClick=${() => onPick(nextUp.id)}>${status(nextUp) === 'draft' ? 'Continuar' : 'Iniciar avaliação'}<//>
        </div>` : html`<div class="form-info"><${Icon} name="circle-check" size=${18} /><span>Todos os discentes desta prova já foram avaliados nesta cabine.</span></div>`}
      </div>
      <div>
        <div class="toolbar"><div class="searchbox"><${Icon} name="search" size=${18} /><${Input} type="search" placeholder="Buscar por nome ou matrícula" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar discente" /></div></div>
        <div class="stack-sm">${list.map((s) => {
          const st = status(s); const ev = byStudent[s.id];
          return html`<button key=${s.id} class="queue-row" disabled=${st === 'done'} onClick=${() => onPick(s.id)} style=${{ opacity: st === 'done' ? 0.75 : 1 }}>
            <${Avatar} name=${s.name} role="discente" size=${38} />
            <div class="grow"><b>${s.name}</b>${s.matricula && html`<div class="small muted">Matrícula ${s.matricula}</div>`}</div>
            ${st === 'done' ? html`<${Badge} tone="mint" icon="circle-check">Enviado · ${fmtScore(ev.score10)}<//>`
              : st === 'draft' ? html`<${Badge} tone="butter" icon="clock">Em andamento<//>` : html`<${Badge}>Pendente<//>`}
          </button>`;
        })}
        ${list.length === 0 && html`<${Empty} compact icon="search" title="Ninguém encontrado" text="Tente outro nome ou matrícula." />`}</div>
      </div>`}
  </div>`;
}

// ── ficha de avaliação ───────────────────────────────────────────────────────
function Sheet({ station, exam, checklist, media, student, existing, preview, profile, onExit }) {
  const [answers, setAnswers] = useState(existing?.answers || {});
  const [comment, setComment] = useState(existing?.comment || '');
  const [compact, setCompact] = useLocalState('osce:compact', false);
  const [view, setView] = useLocalState('osce:view', 'cards');
  const [sheet, setSheet] = useState(false);
  const [missing, setMissing] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(existing?.startedAt || Date.now());
  const mediaById = useMemo(() => Object.fromEntries(media.map((m) => [m.id, m])), [media]);
  const score = useMemo(() => scoreChecklist(checklist, answers), [checklist, answers]);
  const max = maxPoints(checklist);

  const persist = ({ answers: a, comment: c }) => {
    const sc = scoreChecklist(checklist, a);
    return db.set(`evaluations/${station.id}_${student.id}`, {
      examId: station.examId, stationId: station.id, studentId: student.id, studentName: student.name, stationTitle: station.title,
      evaluatorId: profile.id, evaluatorName: profile.name, status: 'draft', answers: a, comment: c,
      points: sc.points, max: sc.max, score10: sc.score10, startedAt: started.current, updatedAt: Date.now(),
    });
  };
  const auto = useAutosave(persist, 600);
  // o discente avaliado aparece como solicitante nos laudos abertos durante a avaliação
  useEffect(() => { setPresenterContext({ requester: student.name }); return () => setPresenterContext({}); }, [student.name]);
  const print = () => printSheet({ exam, station, student: preview ? null : student, evaluator: profile, checklist, answers, comment, blank: false });
  // cria o rascunho ao abrir, para a cabine mostrar "em andamento"
  useEffect(() => { if (!preview && !existing) persist({ answers, comment }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (itemId, value) => {
    const next = { ...answers, [itemId]: value };
    if (!value.level) delete next[itemId].level;
    setAnswers(next); setMissing((m) => m.filter((x) => x !== itemId));
    if (!preview) auto.save({ answers: next, comment });
  };
  const changeComment = (v) => { setComment(v); if (!preview) auto.save({ answers, comment: v }); };

  async function submit() {
    const sc = scoreChecklist(checklist, answers);
    setMissing(sc.unansweredIds);
    if (sc.unansweredIds[0]) document.getElementById(`item-${sc.unansweredIds[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const ok = await confirmDialog({
      title: sc.unanswered ? `Enviar com ${sc.unanswered} ${sc.unanswered === 1 ? 'item' : 'itens'} sem marcação?` : 'Enviar avaliação?',
      icon: 'send',
      message: sc.unanswered
        ? `Itens sem marcação valem 0 ponto. Depois do envio só a coordenação pode reabrir. Parcial: ${fmtPts(sc.points)} de ${fmtPts(sc.max)} pontos.`
        : `${student.name} fez ${fmtPts(sc.points)} de ${fmtPts(sc.max)} pontos (nota ${fmtScore(sc.score10)}). Depois do envio só a coordenação pode reabrir.`,
      confirmLabel: 'Enviar avaliação',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await auto.flush();
      await db.set(`evaluations/${station.id}_${student.id}`, {
        examId: station.examId, stationId: station.id, studentId: student.id, studentName: student.name, stationTitle: station.title,
        evaluatorId: profile.id, evaluatorName: profile.name, status: 'submitted', answers, comment,
        points: sc.points, max: sc.max, score10: sc.score10, startedAt: started.current, submittedAt: Date.now(), updatedAt: Date.now(),
      });
      setResult(sc);
    } catch (e) {
      toast(await errMsg(e), { tone: 'bad' });
    } finally { setBusy(false); }
  }

  if (result) {
    return html`<div class="big-pick"><div class="card done-score">
      <span class="empty-icon" style=${{ color: 'var(--primary-text)' }}><${Icon} name="circle-check" size=${30} /></span>
      <h2>Avaliação enviada</h2><p class="muted" style=${{ margin: 0 }}>${student.name}</p>
      <div class="big num">${fmtScore(result.score10)}</div>
      <div class="muted">${fmtPts(result.points)} de ${fmtPts(result.max)} pontos</div>
      <div class="row" style=${{ justifyContent: 'center', marginTop: '14px' }}><${Button} size="lg" icon="user-plus" onClick=${onExit}>Avaliar próximo discente<//></div>
    </div></div>`;
  }

  return html`<div>
    <div class="live-bar">
      <div class="grow" style=${{ minWidth: '200px' }}>
        <div class="small muted truncate">${station.room || 'Cabine'} · ${exam?.title}</div>
        <h1 class="truncate">${station.title}</h1>
      </div>
      <div class="live-who"><${Avatar} name=${student.name} role="discente" size=${34} /><div style=${{ lineHeight: 1.25 }}><b style=${{ fontSize: '.88rem' }}>${student.name}</b>${student.matricula && html`<div class="small muted">${student.matricula}</div>`}</div></div>
      <${StationTimer} minutes=${station.durationMin || exam?.stationDurationMin || 7} resetKey=${student.id} />
      <div class="live-score" aria-live="polite"><span>${fmtScore(score.score10)}</span><small>${fmtPts(score.points)}/${fmtPts(max)} pt</small></div>
      <${Button} icon="send" loading=${busy} onClick=${preview ? () => toast('Modo de teste: nada é enviado.', { tone: 'info' }) : submit}><span class="hide-sm">Enviar avaliação</span><span class="only-sm">Enviar</span><//>
    </div>

    <div class="row-between" style=${{ marginBottom: '14px' }}>
      <div class="row"><button class="btn btn-ghost btn-sm" onClick=${onExit}><${Icon} name="arrow-left" size=${16} />${preview ? 'Sair do teste' : 'Trocar discente'}</button>
        ${preview ? html`<${Badge} tone="butter" icon="flask-conical">Modo de teste — nada é salvo<//>` : html`<${SaveStatus} status=${auto.status} />`}</div>
      <div class="row">
        ${view === 'cards' && html`<${Check} checked=${!compact} onChange=${(v) => setCompact(!v)}>Mostrar descrições dos níveis<//>`}
        <${Segmented} label="Forma de exibir o checklist" size="sm" value=${view} onChange=${setView}
          options=${[{ value: 'cards', label: 'Cartões', icon: 'layout-grid' }, { value: 'table', label: 'Ficha', icon: 'table-2' }]} />
        <${Button} variant="soft" size="sm" icon="printer" onClick=${print}>Imprimir ficha<//>
      </div>
    </div>

    <div class="live-grid">
      <div>
        ${view === 'table'
    ? html`<${SheetTable} checklist=${checklist} answers=${answers} onChange=${change} mediaById=${mediaById} onOpenMedia=${present} missingIds=${missing} />`
    : html`<${ChecklistView} checklist=${checklist} answers=${answers} onChange=${change} mediaById=${mediaById} onOpenMedia=${present} missingIds=${missing} compact=${compact} />`}
        <div class="card" style=${{ marginTop: '18px' }}>
          <${Field} label="Observações sobre o desempenho (opcional)" hint=${preview ? '' : 'O discente vê este comentário quando a coordenação publicar os resultados.'}>
            <${Textarea} rows=${3} value=${comment} onInput=${(e) => changeComment(e.target.value)} /><//>
        </div>
      </div>

      <aside class="live-side" aria-label="Documentos e caso">
        <${DocsPanel} media=${media} />
        <${CasePanel} station=${station} />
      </aside>
    </div>

    <button type="button" class="docs-fab" onClick=${() => setSheet(true)} aria-haspopup="dialog">
      <${Icon} name="monitor" size=${20} /><span>Documentos</span><span class="docs-fab-n">${media.length}</span>
    </button>
    ${sheet && html`<${Modal} title="Documentos e caso" icon="monitor" size="sm" onClose=${() => setSheet(false)}>
      <div class="stack">
        <${DocsPanel} media=${media} onPick=${(m) => { setSheet(false); setTimeout(() => present(m), 60); }} bare />
        <${CasePanel} station=${station} bare />
      </div>
    <//>`}
  </div>`;
}

function DocsPanel({ media, onPick, bare }) {
  const pick = onPick || present;
  return html`<div class=${bare ? '' : 'panel'}>
    <div class="panel-head"><${Icon} name="monitor" size=${18} />Documentos para apresentar<${Badge} class="grow-badge">${media.length}<//></div>
    ${media.length === 0 ? html`<${Empty} compact icon="image" title="Sem documentos" text="Esta cabine não tem exames ou imagens." />`
    : html`<div class="doc-list">${media.map((m) => html`<button key=${m.id} class=${`doc-btn tone-${typeMeta(m).tone}`} onClick=${() => pick(m)}>
      <span class="ico"><${Icon} name=${typeMeta(m).icon} size=${20} /></span>
      <span class="grow"><b>${evalLabel(m)}</b>${m.trigger && html`<small>${m.trigger}</small>`}</span><${Icon} name="maximize" size=${16} /></button>`)}</div>`}
  </div>`;
}

function CasePanel({ station, bare }) {
  return html`<div class=${bare ? '' : 'panel'}>
    <div class="panel-head"><${Icon} name="file-text" size=${18} />Caso clínico</div>
    <div class="panel-body"><p class="case-text">${station.caseText}</p>
      ${station.instructions && html`<hr class="divider" /><p class="small muted case-text" style=${{ margin: 0 }}>${station.instructions}</p>`}</div>
  </div>`;
}
