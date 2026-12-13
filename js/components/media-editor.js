// Documentos da cabine: imagens, GIFs, áudios, vídeos, PDFs, exames laboratoriais, sinais vitais e texto.
import { html, useState, useRef } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import {
  Icon, IconButton, Button, Badge, Field, Input, Textarea, Select, Switch, Segmented, Modal, Empty, Loading, ErrorState,
  useCol, useFileUrl, toast, confirmDialog,
} from '../lib/ui.js';
import { MEDIA_TYPES, typeMeta, evalLabel, typeFromFile, fmtBytes, MAX_UPLOAD, isGif } from '../lib/media.js';
import { LAB_TEMPLATES, newLabFromTemplate, labFlag } from '../lib/lab.js';
import { present, LabReport, VitalsMonitor } from './presenter.js';
import { sortBy, uid, clsx } from '../lib/util.js';

// ── lista ────────────────────────────────────────────────────────────────────
export function MediaEditor({ station }) {
  const col = useCol(`stations/${station.id}/media`);
  const [form, setForm] = useState(null); // { media?, type? }
  const [adding, setAdding] = useState(false);
  if (col.error) return html`<${ErrorState} error=${col.error} />`;
  if (col.loading) return html`<${Loading} />`;
  const list = sortBy(col.data, 'order');

  async function move(i, d) {
    const a = list[i]; const b = list[i + d];
    if (!b) return;
    await db.batch([{ op: 'set', path: `stations/${station.id}/media/${a.id}`, data: { ...a, order: b.order }, merge: true }, { op: 'set', path: `stations/${station.id}/media/${b.id}`, data: { ...b, order: a.order }, merge: true }]);
  }
  async function remove(m) {
    const ok = await confirmDialog({ title: `Excluir “${m.name || m.examName || typeMeta(m).label}”?`, icon: 'trash-2', tone: 'danger', confirmLabel: 'Excluir documento',
      message: 'O arquivo é apagado e o documento sai dos gatilhos do checklist. Não dá para desfazer.' });
    if (!ok) return;
    try {
      const cl = await db.get(`stations/${station.id}/private/checklist`);
      if (cl) {
        const objectives = cl.objectives.map((o) => ({ ...o, entries: o.entries.map((e) => (e.kind === 'banner' ? { ...e, mediaIds: (e.mediaIds || []).filter((x) => x !== m.id) } : e)) }));
        await db.set(`stations/${station.id}/private/checklist`, { ...cl, objectives });
      }
      await db.del(`stations/${station.id}/media/${m.id}`);
      if (m.file?.path) await db.files.remove(m.file.path);
      toast('Documento excluído.');
    } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
  }

  return html`<div>
    <div class="row-between" style=${{ marginBottom: '16px' }}>
      <p class="muted" style=${{ margin: 0, maxWidth: '62ch' }}>Tudo o que o avaliador pode apresentar ao discente nesta cabine. Ao clicar, só o documento escolhido abre em tela cheia.</p>
      <${Button} icon="plus" onClick=${() => setAdding(true)}>Adicionar documento<//>
    </div>
    ${list.length === 0 ? html`<div class="card"><${Empty} icon="image" title="Nenhum documento ainda" text="Envie imagens, áudios e vídeos, ou crie um exame laboratorial sem precisar de PDF."
      action=${html`<${Button} icon="plus" onClick=${() => setAdding(true)}>Adicionar documento<//>`} /></div>`
    : html`<div class="grid grid-auto">${list.map((m, i) => html`<${MediaCard} key=${m.id} m=${m} onEdit=${() => setForm({ media: m })} onRemove=${() => remove(m)} onUp=${i > 0 && (() => move(i, -1))} onDown=${i < list.length - 1 && (() => move(i, 1))} />`)}</div>`}
    ${adding && html`<${AddModal} onClose=${() => setAdding(false)} onPick=${(type) => { setAdding(false); setForm({ type }); }} />`}
    ${form && html`<${MediaForm} station=${station} media=${form.media} type=${form.type} count=${list.length} onClose=${() => setForm(null)} />`}
  </div>`;
}

export function Thumb({ m, onClick }) {
  const url = useFileUrl(m.type === 'image' ? m.file : null);
  const meta = typeMeta(m);
  return html`<button class="media-thumb" onClick=${onClick} aria-label=${`Abrir “${m.name || m.examName}” em tela cheia`}>
    ${m.type === 'image' && url ? html`<img src=${url} alt="" loading="lazy" />` : html`<${Icon} name=${meta.icon} size=${44} stroke=${1.5} />`}
    <${Badge} tone=${meta.tone} class="type-badge">${m.type === 'image' && isGif(m) ? 'GIF' : meta.label}<//>
    <span class="play-over"><${Icon} name="maximize" size=${34} /></span></button>`;
}

function MediaCard({ m, onEdit, onRemove, onUp, onDown }) {
  return html`<article class="card media-card">
    <${Thumb} m=${m} onClick=${() => present(m)} />
    <div class="media-body">
      <h3>${m.name || m.examName || 'Sem nome'}</h3>
      <div class="eval-label"><${Icon} name="eye" size=${16} /><span>Avaliador vê: <strong>${evalLabel(m)}</strong> <span class="muted">(${m.showAs === 'name' ? 'nome do documento' : 'só o nome do exame'})</span></span></div>
      ${m.trigger && html`<div class="small muted row" style=${{ gap: '6px', flexWrap: 'nowrap' }}><${Icon} name="corner-down-right" size=${14} />${m.trigger}</div>`}
      ${(m.start || m.end) && html`<div class="small muted">Trecho: ${m.start || 0}s${m.end ? ` – ${m.end}s` : ' até o fim'}${m.loop ? ' · em loop' : ''}</div>`}
      <div class="row" style=${{ marginTop: 'auto', gap: '4px' }}>
        <${Button} variant="soft" size="sm" icon="pencil" onClick=${onEdit}>Editar<//><span class="grow"></span>
        <${IconButton} icon="arrow-up" label="Mover para antes" size=${17} disabled=${!onUp} onClick=${onUp} />
        <${IconButton} icon="arrow-down" label="Mover para depois" size=${17} disabled=${!onDown} onClick=${onDown} />
        <${IconButton} icon="trash-2" label="Excluir documento" variant="danger" size=${17} onClick=${onRemove} />
      </div>
    </div>
  </article>`;
}

function AddModal({ onClose, onPick }) {
  const opts = [
    { type: 'file', icon: 'upload', tone: 'sky', title: 'Arquivo', text: 'Imagem, GIF, áudio, vídeo ou PDF do seu computador.' },
    { type: 'lab', icon: 'flask-conical', tone: 'mint', title: 'Exame laboratorial', text: 'Monte hemograma, gasometria etc. com valores e sinais ↑↓ — sem PDF.' },
    { type: 'vitals', icon: 'activity', tone: 'butter', title: 'Sinais vitais', text: 'FC, PA, SpO₂, FR e temperatura, só os valores.' },
    { type: 'text', icon: 'notebook-text', tone: 'neutral', title: 'Texto / resultado', text: 'Exame físico, laudo ou qualquer resultado em texto.' },
  ];
  return html`<${Modal} title="Adicionar documento" icon="plus" onClose=${onClose} size="md">
    <div class="add-menu">${opts.map((o) => html`<button key=${o.type} class=${`add-opt tone-${o.tone}`} onClick=${() => onPick(o.type)}>
      <span class="ico"><${Icon} name=${o.icon} size=${22} /></span><span><strong>${o.title}</strong><small>${o.text}</small></span></button>`)}</div>
  <//>`;
}

// ── formulário ───────────────────────────────────────────────────────────────
export function FileDrop({ accept, onFile, busy, progress, hint }) {
  const [over, setOver] = useState(false);
  return html`<label class=${clsx('drop', over && 'is-over')} onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)}
    onDrop=${(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}>
    <input type="file" accept=${accept} onChange=${(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    ${busy ? html`<div class="upload-progress"><span class="spinner spinner-sm"></span><div class="progress"><span style=${{ width: `${Math.round(progress * 100)}%` }}></span></div><span class="small num">${Math.round(progress * 100)}%</span></div>`
    : html`<${Icon} name="upload" size=${26} /><div><strong>Clique para escolher</strong> ou arraste o arquivo aqui</div><div class="small">${hint}</div>`}
  </label>`;
}

function MediaForm({ station, media, type: newType, count, onClose }) {
  const isNew = !media;
  const mediaId = useRef(media?.id || db.newId()).current;
  const [d, setD] = useState(() => media ? structuredClone(media) : {
    type: newType === 'file' ? null : newType, name: '', examName: '', showAs: 'exam', trigger: '', file: null, start: '', end: '', loop: false,
    ...(newType === 'lab' ? { lab: newLabFromTemplate(LAB_TEMPLATES[0], () => uid('r')), examName: LAB_TEMPLATES[0].name } : {}),
    ...(newType === 'vitals' ? { vitals: { fc: '', pas: '', pad: '', fr: '', spo2: '', temp: '', glic: '' }, examName: 'Sinais vitais' } : {}),
    ...(newType === 'text' ? { text: { title: '', body: '' }, examName: 'Exame físico' } : {}),
  });
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState({ busy: false, progress: 0 });
  const [errors, setErrors] = useState({});
  const uploaded = useRef(null); // arquivo novo enviado nesta sessão (para limpar se cancelar)
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const meta = d.type ? MEDIA_TYPES[d.type] : null;
  const label = evalLabel(d);

  async function onFile(file) {
    const t = typeFromFile(file);
    if (!t) return toast('Tipo de arquivo não suportado. Use imagem, GIF, áudio, vídeo ou PDF.', { tone: 'warn' });
    if (d.type && d.type !== t && !isNew) return toast(`Este documento é ${MEDIA_TYPES[d.type].label.toLowerCase()}. Escolha um arquivo do mesmo tipo ou crie outro documento.`, { tone: 'warn' });
    const limit = db.files.maxSize || MAX_UPLOAD; // fotos grandes são reduzidas antes de conferir o limite
    if (file.size > limit && !(db.files.viaFirestore && t === 'image')) return toast(`Arquivo muito grande (${fmtBytes(file.size)}). O limite é ${fmtBytes(limit)}.`, { tone: 'warn' });
    setUpload({ busy: true, progress: 0 });
    try {
      const safe = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60);
      const path = `osce/${station.examId}/${station.id}/${mediaId}-${Date.now()}-${safe}`;
      const ref = await db.files.upload(path, file, (p) => setUpload({ busy: true, progress: p }));
      if (uploaded.current) db.files.remove(uploaded.current.path);
      uploaded.current = ref;
      set({ type: t, file: ref, name: d.name || file.name.replace(/\.[^.]+$/, ''), examName: d.examName || '' });
      setErrors((e) => ({ ...e, file: undefined }));
    } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
    setUpload({ busy: false, progress: 0 });
  }

  async function save() {
    const err = {};
    if (!d.name.trim() && !d.examName.trim()) err.name = 'Informe o nome do documento ou o nome do exame.';
    if (['image', 'audio', 'video', 'pdf'].includes(d.type) || !d.type) { if (!d.file) err.file = 'Envie o arquivo.'; }
    if (d.showAs === 'exam' && !d.examName.trim()) err.examName = 'Informe o nome do exame (ou escolha mostrar o nome do documento).';
    if (d.end && d.start && Number(d.end) <= Number(d.start)) err.end = 'O fim precisa ser depois do início.';
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      const { id, ...rest } = d; // eslint-disable-line no-unused-vars
      const data = { ...rest, order: media?.order ?? count + 1, start: d.start === '' ? null : Number(d.start), end: d.end === '' ? null : Number(d.end) };
      await db.set(`stations/${station.id}/media/${mediaId}`, data);
      if (media?.file?.path && uploaded.current && media.file.path !== uploaded.current.path) await db.files.remove(media.file.path);
      uploaded.current = null;
      toast(isNew ? 'Documento adicionado.' : 'Documento atualizado.');
      onClose();
    } catch (e) { toast(await errMsg(e), { tone: 'bad' }); setBusy(false); }
  }
  const cancel = () => { if (uploaded.current) db.files.remove(uploaded.current.path); onClose(); };

  const pending = !d.type; // arquivo ainda não escolhido
  return html`<${Modal} title=${isNew ? `Novo documento${meta ? ` — ${meta.label}` : ''}` : `Editar documento`} icon=${meta?.icon || 'upload'} size="xl" onClose=${cancel} dismissible=${!busy && !upload.busy}
    footer=${html`<${Button} variant="ghost" icon="maximize" disabled=${pending} onClick=${() => present({ ...d, id: mediaId })}>Pré-visualizar em tela cheia<//>
      <span class="grow"></span><${Button} variant="ghost" onClick=${cancel}>Cancelar<//><${Button} loading=${busy} icon="save" onClick=${save}>${isNew ? 'Adicionar documento' : 'Salvar alterações'}<//>`}>
    <div class="stack">
      <div class="form-grid">
        <${Field} label="Nome do documento" error=${errors.name}><${Input} value=${d.name} onInput=${(e) => set({ name: e.target.value })} /><//>
        <${Field} label="Nome do exame" error=${errors.examName}><${Input} value=${d.examName} onInput=${(e) => set({ examName: e.target.value })} /><//>
        <div class="span-2 stack-sm">
          <span class="field-label">O que o avaliador vê na lista de documentos</span>
          <${Segmented} label="Rótulo para o avaliador" value=${d.showAs} onChange=${(v) => set({ showAs: v })} options=${[{ value: 'exam', label: 'Apenas o nome do exame', icon: 'flask-conical' }, { value: 'name', label: 'O nome do documento', icon: 'file-text' }]} />
          <div class="eval-label"><${Icon} name="eye" size=${16} />Prévia do rótulo: <strong>${label}</strong></div>
        </div>
        <${Field} label="Quando entregar (gatilho)" class="span-2" hint="Aparece embaixo do nome, só para o avaliador."><${Input} value=${d.trigger} onInput=${(e) => set({ trigger: e.target.value })} /><//>
      </div>

      ${(pending || ['image', 'audio', 'video', 'pdf'].includes(d.type)) && html`<div class="stack-sm">
        <span class="field-label">Arquivo</span>
        ${d.file && html`<div class="eval-label"><${Icon} name=${meta?.icon || 'file-text'} size=${16} /><span class="grow truncate">${d.file.name}</span><span class="muted">${fmtBytes(d.file.size)}</span></div>`}
        <${FileDrop} accept="image/*,audio/*,video/*,application/pdf" busy=${upload.busy} progress=${upload.progress} onFile=${onFile}
          hint=${db.files.viaFirestore ? `Imagens (reduzidas sozinhas), áudio (MP3, WAV), vídeo curto (MP4, WebM) ou PDF · até ${fmtBytes(db.files.maxSize)}` : `Imagens (JPG, PNG, WebP, GIF), áudio (MP3, WAV), vídeo (MP4, WebM) ou PDF · até ${fmtBytes(MAX_UPLOAD)}`} />
        ${errors.file && html`<span class="field-error"><${Icon} name="circle-alert" size=${14} />${errors.file}</span>`}
      </div>`}

      ${['audio', 'video'].includes(d.type) && html`<div class="card card-flat stack-sm">
        <strong>Delimitação do trecho</strong>
        <div class="form-grid">
          <${Field} label="Início (segundos)" hint="Vazio = desde o começo"><${Input} type="number" min="0" step="0.5" value=${d.start ?? ''} onInput=${(e) => set({ start: e.target.value })} /><//>
          <${Field} label="Fim (segundos)" error=${errors.end} hint="Vazio = até o fim"><${Input} type="number" min="0" step="0.5" value=${d.end ?? ''} onInput=${(e) => set({ end: e.target.value })} /><//>
        </div>
        <${Switch} checked=${d.loop} onChange=${(v) => set({ loop: v })} label="Repetir em loop" hint="Útil para sons curtos, como respiração ou bulhas." />
      </div>`}

      ${d.type === 'lab' && html`<${LabEditor} lab=${d.lab} onChange=${(lab) => set({ lab })} onTitle=${(t) => !d.examName && set({ examName: t })} />`}
      ${d.type === 'vitals' && html`<${VitalsEditor} v=${d.vitals} onChange=${(vitals) => set({ vitals })} />`}
      ${d.type === 'text' && html`<div class="stack-sm">
        <${Field} label="Título (opcional)"><${Input} value=${d.text.title} onInput=${(e) => set({ text: { ...d.text, title: e.target.value } })} /><//>
        <${Field} label="Texto"><${Textarea} rows=${8} value=${d.text.body} onInput=${(e) => set({ text: { ...d.text, body: e.target.value } })} /><//></div>`}
    </div>
  <//>`;
}

// ── exame laboratorial ───────────────────────────────────────────────────────
function LabEditor({ lab, onChange, onTitle }) {
  const set = (patch) => onChange({ ...lab, ...patch });
  const setRow = (i, patch) => set({ rows: lab.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const applyTemplate = async (id) => {
    const tpl = LAB_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    if (lab.rows.some((r) => r.name) && !(await confirmDialog({ title: `Trocar para “${tpl.name}”?`, message: 'Os resultados digitados atualmente serão substituídos pelos valores normais do modelo.', confirmLabel: 'Trocar modelo', icon: 'flask-conical' }))) return;
    onChange({ ...newLabFromTemplate(tpl, () => uid('r')), lab: lab.lab, patient: lab.patient, collected: lab.collected, responsible: lab.responsible, notes: lab.notes });
    onTitle?.(tpl.name);
  };
  const p = lab.patient || {};
  return html`<div class="stack">
    <div class="card card-flat stack-sm">
      <div class="row-between"><strong>Exame laboratorial</strong>
        <${Select} class="input-sm" style=${{ width: 'auto', maxWidth: '260px' }} aria-label="Carregar modelo de exame" value="" onChange=${(e) => applyTemplate(e.target.value)}>
          <option value="">Carregar modelo…</option>${LAB_TEMPLATES.map((t) => html`<option key=${t.id} value=${t.id}>${t.name}</option>`)}<//></div>
      <div class="form-grid">
        <${Field} label="Título do laudo"><${Input} value=${lab.title} onInput=${(e) => set({ title: e.target.value })} /><//>
        <${Field} label="Material"><${Input} value=${lab.material} onInput=${(e) => set({ material: e.target.value })} /><//>
        <${Field} label="Paciente"><${Input} value=${p.name} onInput=${(e) => set({ patient: { ...p, name: e.target.value } })} /><//>
        <div class="form-grid"><${Field} label="Idade"><${Input} value=${p.age} onInput=${(e) => set({ patient: { ...p, age: e.target.value } })} placeholder="72 anos" /><//>
          <${Field} label="Sexo"><${Input} value=${p.sex} onInput=${(e) => set({ patient: { ...p, sex: e.target.value } })} placeholder="M" /><//></div>
        <${Field} label="Laboratório" hint="Nome no cabeçalho do laudo."><${Input} value=${lab.lab} onInput=${(e) => set({ lab: e.target.value })} placeholder="Laboratório de Análises Clínicas" /><//>
        <${Field} label="Responsável técnico (opcional)"><${Input} value=${lab.responsible} onInput=${(e) => set({ responsible: e.target.value })} /><//>
        <${Field} label="Coleta (opcional)"><${Input} value=${lab.collected} onInput=${(e) => set({ collected: e.target.value })} /><//>
        <p class="field-hint span-2" style=${{ margin: 0 }}>O solicitante é o nome do discente avaliado e a data e hora da solicitação são as do momento em que o avaliador abre o exame.</p>
      </div>
      <div style=${{ overflowX: 'auto' }}><table class="lab-edit-table">
        <thead><tr><th>Exame</th><th>Resultado</th><th>Unidade</th><th>Mín.</th><th>Máx.</th><th>Sinal</th><th></th></tr></thead>
        <tbody>${lab.rows.map((r, i) => html`<tr key=${r.id}>
          <td><${Input} class="input-sm" style=${{ minWidth: '170px' }} value=${r.name} aria-label="Nome do exame" onInput=${(e) => setRow(i, { name: e.target.value })} /></td>
          <td><${Input} class="input-sm" style=${{ width: '110px', fontWeight: 600 }} value=${r.value} aria-label=${`Resultado de ${r.name}`} onInput=${(e) => setRow(i, { value: e.target.value })} /></td>
          <td><${Input} class="input-sm" style=${{ width: '90px' }} value=${r.unit} aria-label="Unidade" onInput=${(e) => setRow(i, { unit: e.target.value })} /></td>
          <td><${Input} class="input-sm" style=${{ width: '74px' }} value=${r.min} aria-label="Mínimo de referência" onInput=${(e) => setRow(i, { min: e.target.value })} /></td>
          <td><${Input} class="input-sm" style=${{ width: '74px' }} value=${r.max} aria-label="Máximo de referência" onInput=${(e) => setRow(i, { max: e.target.value })} /></td>
          <td><${Select} class="input-sm" style=${{ width: '112px' }} aria-label="Sinal" value=${r.flag || ''} onChange=${(e) => setRow(i, { flag: e.target.value })}>
            <option value="">Auto${labFlag({ ...r, flag: '' }) ? ` (${{ H: '↑', L: '↓' }[labFlag({ ...r, flag: '' })]})` : ''}</option><option value="H">↑ Alto</option><option value="L">↓ Baixo</option><option value="A">! Alterado</option><option value="N">Normal</option><//></td>
          <td><${IconButton} icon="x" label="Remover linha" size=${16} onClick=${() => set({ rows: lab.rows.filter((_, j) => j !== i) })} /></td></tr>`)}</tbody></table></div>
      <div><${Button} variant="ghost" size="sm" icon="plus" onClick=${() => set({ rows: [...lab.rows, { id: uid('r'), name: '', value: '', unit: '', min: '', max: '' }] })}>Adicionar linha<//></div>
      <${Field} label="Observações do laudo (opcional)"><${Input} value=${lab.notes} onInput=${(e) => set({ notes: e.target.value })} /><//>
    </div>
    <details open><summary class="mini-label" style=${{ cursor: 'pointer' }}>Prévia do laudo</summary><div class="preview-box"><${LabReport} lab=${lab} /></div></details>
  </div>`;
}

function VitalsEditor({ v, onChange }) {
  const f = (k, label, ph, unit) => html`<${Field} label=${unit ? `${label} (${unit})` : label}><${Input} value=${v[k] ?? ''} placeholder=${ph} onInput=${(e) => onChange({ ...v, [k]: e.target.value })} /><//>`;
  return html`<div class="stack">
    <div class="card card-flat stack-sm"><strong>Sinais vitais</strong>
      <div class="form-grid" style=${{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        ${f('fc', 'FC', '176', 'bpm')}${f('pas', 'PA sistólica', '88', 'mmHg')}${f('pad', 'PA diastólica', '56', 'mmHg')}
        ${f('spo2', 'SpO₂', '90', '%')}${f('fr', 'FR', '26', 'irpm')}${f('temp', 'Temperatura', '36,5', '°C')}
        ${f('glic', 'Glicemia (opcional)', '', 'mg/dL')}
      </div>
    </div>
    <div class="preview-box" style=${{ background: '#000' }}><${VitalsMonitor} v=${v} /></div>
  </div>`;
}
