// Editor de cabine (coordenador): caso e equipe · checklist · documentos · roteiro do modelo · resolução.
import { html, useState } from '../lib/preact.js';
import { db } from '../data/index.js';
import {
  Icon, IconButton, Button, Badge, Avatar, Field, Input, Textarea, Select, Loading, ErrorState, Empty, PageHeader, Tabs, TabPanel,
  SaveStatus, useDoc, useCol, useAutosave,
} from '../lib/ui.js';
import { ChecklistEditor } from '../components/checklist-editor.js';
import { MediaEditor } from '../components/media-editor.js';
import { ScriptEditor, FeedbackEditor } from '../components/script-editor.js';
import { navigate } from '../lib/session.js';
import { sortBy } from '../lib/util.js';

const TABS = [
  { id: 'caso', label: 'Caso e equipe', icon: 'file-text' },
  { id: 'checklist', label: 'Checklist', icon: 'list-checks' },
  { id: 'docs', label: 'Documentos', icon: 'image' },
  { id: 'roteiro', label: 'Roteiro do modelo', icon: 'drama' },
  { id: 'resolucao', label: 'Resolução', icon: 'notebook-text' },
];

export function StationEditor({ params, query }) {
  const { id: examId, sid } = params;
  const station = useDoc(`stations/${sid}`);
  const exam = useDoc(`exams/${examId}`);
  const media = useCol(`stations/${sid}/media`);
  const tab = TABS.some((t) => t.id === query.aba) ? query.aba : 'caso';
  const setTab = (t) => navigate(`/provas/${examId}/cabines/${sid}?aba=${t}`, { replace: true });

  if (station.error) return html`<${ErrorState} error=${station.error} />`;
  if (station.loading || exam.loading) return html`<${Loading} />`;
  if (!station.data) return html`<${Empty} icon="map-pin" title="Cabine não encontrada" action=${html`<${Button} onClick=${() => navigate(`/provas/${examId}`)}>Voltar à prova<//>`} />`;
  const s = station.data;
  const mediaList = sortBy(media.data || [], 'order');
  const tabs = TABS.map((t) => (t.id === 'docs' ? { ...t, badge: mediaList.length } : t.id === 'checklist' ? { ...t, badge: s.itemsCount || 0 } : t));

  return html`<div>
    <${PageHeader} title=${s.title || 'Cabine sem título'} icon="door-open" back=${`/provas/${examId}?aba=cabines`} backLabel=${exam.data?.title || 'Prova'}
      subtitle=${`${s.room || 'Cabine'} · ${s.theme || 'sem tema definido'}`}
      actions=${html`<${Button} variant="soft" icon="clipboard-check" onClick=${() => navigate(`/avaliar/${sid}`)}>Testar como avaliador<//>
        <${Button} variant="soft" icon="drama" onClick=${() => navigate(`/roteiro/${sid}`)}>Ver como modelo<//>`} />
    <${Tabs} tabs=${tabs} value=${tab} onChange=${setTab} label="Seções da cabine" />
    <${TabPanel} id=${tab}>
      ${tab === 'caso' && html`<${CaseTab} station=${s} />`}
      ${tab === 'checklist' && html`<${ChecklistEditor} station=${s} media=${mediaList} />`}
      ${tab === 'docs' && html`<${MediaEditor} station=${s} />`}
      ${tab === 'roteiro' && html`<${ScriptEditor} station=${s} />`}
      ${tab === 'resolucao' && html`<${FeedbackEditor} station=${s} />`}
    <//>
  </div>`;
}

function PersonPicker({ label, role, tone, users, value, onChange, hint }) {
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  const selected = value.map((id) => byId[id]).filter(Boolean);
  const free = users.filter((u) => !value.includes(u.id) && u.active !== false);
  return html`<div class="stack-sm">
    <span class="field-label">${label}</span>
    <div class="chip-select">
      ${selected.length === 0 && html`<span class="muted small">Ninguém designado.</span>`}
      ${selected.map((u) => html`<span key=${u.id} class="chip" style=${{ paddingLeft: '5px' }}><${Avatar} name=${u.name} role=${role} size=${22} />${u.name}
        <button type="button" aria-label=${`Remover ${u.name}`} onClick=${() => onChange(value.filter((x) => x !== u.id))} style=${{ all: 'unset', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><${Icon} name="x" size=${14} /></button></span>`)}
    </div>
    <${Select} class="input-sm" aria-label=${`Adicionar ${label.toLowerCase()}`} value="" onChange=${(e) => e.target.value && onChange([...value, e.target.value])}>
      <option value="">${free.length ? 'Adicionar pessoa…' : 'Todos já foram adicionados'}</option>${free.map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}<//>
    ${hint && html`<span class="field-hint">${hint}</span>`}
  </div>`;
}

function CaseTab({ station }) {
  const [s, setS] = useState({
    title: station.title || '', theme: station.theme || '', specialty: station.specialty || '', room: station.room || '',
    durationMin: station.durationMin || 7, weight: station.weight || 1, caseText: station.caseText || '', instructions: station.instructions || '',
  });
  const [titleErr, setTitleErr] = useState('');
  const evaluators = useCol('users', { where: [['role', '==', 'avaliador']] });
  const models = useCol('users', { where: [['role', '==', 'modelo']] });
  const auto = useAutosave((v) => db.set(`stations/${station.id}`, { ...v, updatedAt: Date.now() }, { merge: true }), 700);

  const edit = (patch) => {
    const n = { ...s, ...patch };
    setS(n);
    if (!n.title.trim()) { setTitleErr('Dê um título à cabine.'); return; }
    setTitleErr('');
    auto.save({ ...n, durationMin: Number(n.durationMin) || 7, weight: Number(n.weight) > 0 ? Number(n.weight) : 1 });
  };
  const assign = (field) => (ids) => db.set(`stations/${station.id}`, { [field]: ids, updatedAt: Date.now() }, { merge: true });

  return html`<div class="grid grid-2" style=${{ alignItems: 'start' }}>
    <div class="stack">
      <div class="card stack-sm">
        <div class="row-between"><h3>Identificação</h3><${SaveStatus} status=${auto.status} /></div>
        <${Field} label="Título da cabine" required error=${titleErr}><${Input} value=${s.title} onInput=${(e) => edit({ title: e.target.value })} placeholder="Ex.: Taquicardia ventricular com pulso" /><//>
        <div class="form-grid">
          <${Field} label="Foco / tema" hint="Aparece nos cartões e no resultado do discente."><${Input} value=${s.theme} onInput=${(e) => edit({ theme: e.target.value })} placeholder="Ex.: Emergência • Arritmias" /><//>
          <${Field} label="Especialidade"><${Input} value=${s.specialty} onInput=${(e) => edit({ specialty: e.target.value })} placeholder="Ex.: Cardiologia" /><//>
          <${Field} label="Cabine / sala"><${Input} value=${s.room} onInput=${(e) => edit({ room: e.target.value })} placeholder="Ex.: Cabine 3" /><//>
          <div class="form-grid">
            <${Field} label="Tempo (min)"><${Input} type="number" min="1" max="60" value=${s.durationMin} onInput=${(e) => edit({ durationMin: e.target.value })} /><//>
            <${Field} label="Peso na nota"><${Input} type="number" min="0.5" step="0.5" value=${s.weight} onInput=${(e) => edit({ weight: e.target.value })} /><//></div>
        </div>
      </div>
      <div class="card stack-sm"><h3>Equipe da cabine</h3>
        <p class="muted small" style=${{ margin: 0 }}>Cada pessoa só enxerga as cabines em que foi designada.</p>
        <${PersonPicker} label="Avaliadores" role="avaliador" users=${evaluators.data || []} value=${station.evaluatorIds || []} onChange=${assign('evaluatorIds')} hint="Marcam o checklist e apresentam os documentos." />
        <${PersonPicker} label="Modelos (pacientes simulados)" role="modelo" users=${models.data || []} value=${station.modelIds || []} onChange=${assign('modelIds')} hint="Veem apenas o roteiro de perguntas e respostas." />
      </div>
    </div>
    <div class="card stack-sm">
      <h3>Texto para o candidato</h3>
      <${Field} label="Caso clínico" hint="Mostrado ao avaliador e nos resultados do discente."><${Textarea} rows=${11} value=${s.caseText} onInput=${(e) => edit({ caseText: e.target.value })} placeholder="Você está de plantão na emergência…" /><//>
      <${Field} label="Instruções (tempo, o que pode ou não fazer)"><${Textarea} rows=${5} value=${s.instructions} onInput=${(e) => edit({ instructions: e.target.value })} placeholder="O tempo total da estação é de 7 minutos…" /><//>
    </div>
  </div>`;
}
