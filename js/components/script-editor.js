// Roteiro do modelo (paciente simulado) e resolução do caso (texto + vídeos).
import { html, useState } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import { Icon, IconButton, Button, Badge, Field, Input, Textarea, Segmented, Loading, ErrorState, SaveStatus, Empty, useAsync, useAutosave, toast } from '../lib/ui.js';
import { FileDrop } from './media-editor.js';
import { VideoBox } from './video.js';
import { Rich } from './rich.js';
import { uid, videoSource } from '../lib/util.js';
import { fmtBytes, MAX_UPLOAD } from '../lib/media.js';

// ── roteiro do modelo ────────────────────────────────────────────────────────
export function ScriptEditor({ station }) {
  const path = `stations/${station.id}/private/script`;
  const load = useAsync(() => db.get(path), [path]);
  if (load.loading) return html`<${Loading} />`;
  if (load.error) return html`<${ErrorState} error=${load.error} onRetry=${load.reload} />`;
  const d = load.data || {};
  return html`<${ScriptForm} path=${path} initial=${{ persona: d.persona || { name: '', age: '', role: '', summary: '' }, behavior: d.behavior || '', categories: d.categories || [] }} />`;
}

function ScriptForm({ path, initial }) {
  const [s, setS] = useState(initial);
  const auto = useAutosave((v) => db.set(path, v), 800);
  const edit = (fn) => { const n = structuredClone(s); fn(n); setS(n); auto.save(n); };
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  const qaCount = s.categories.reduce((a, c) => a + c.qa.length, 0);

  return html`<div class="stack">
    <div class="row-between"><div class="row"><${Badge} tone="peach" icon="messages-square">${qaCount} ${qaCount === 1 ? 'pergunta' : 'perguntas'}<//>
      <span class="muted small">O modelo vê só este roteiro — nunca o checklist.</span></div><${SaveStatus} status=${auto.status} /></div>

    <div class="card stack-sm"><h3>Personagem</h3>
      <div class="form-grid">
        <${Field} label="Nome"><${Input} value=${s.persona.name} onInput=${(e) => edit((n) => { n.persona.name = e.target.value; })} /><//>
        <div class="form-grid"><${Field} label="Idade"><${Input} value=${s.persona.age} onInput=${(e) => edit((n) => { n.persona.age = e.target.value; })} placeholder="16 anos" /><//>
          <${Field} label="Papel no caso"><${Input} value=${s.persona.role} onInput=${(e) => edit((n) => { n.persona.role = e.target.value; })} placeholder="Neta do paciente" /><//></div>
        <${Field} class="span-2" label="Resumo do personagem"><${Textarea} rows=${2} value=${s.persona.summary} onInput=${(e) => edit((n) => { n.persona.summary = e.target.value; })} placeholder="Estado emocional, postura, aparência…" /><//>
        <${Field} class="span-2" label="Como atuar" hint="Instruções de comportamento: o que revelar espontaneamente, o que só dizer se perguntado."><${Textarea} rows=${3} value=${s.behavior} onInput=${(e) => edit((n) => { n.behavior = e.target.value; })} /><//>
      </div></div>

    ${s.categories.length === 0 && html`<div class="card"><${Empty} compact icon="messages-square" title="Nenhuma pergunta ainda" text="Organize as perguntas possíveis por assunto (história da doença, antecedentes, hábitos…)." /></div>`}
    ${s.categories.map((c, ci) => html`<section key=${c.id} class="qa-cat" aria-label=${`Assunto ${c.title || ci + 1}`}>
      <div class="row" style=${{ flexWrap: 'nowrap', marginBottom: '12px' }}>
        <${Input} class="grow" value=${c.title} aria-label="Nome do assunto" placeholder="Assunto" onInput=${(e) => edit((n) => { n.categories[ci].title = e.target.value; })} />
        <${IconButton} icon="arrow-up" label="Mover assunto para cima" disabled=${ci === 0} onClick=${() => edit((n) => move(n.categories, ci, -1))} />
        <${IconButton} icon="arrow-down" label="Mover assunto para baixo" disabled=${ci === s.categories.length - 1} onClick=${() => edit((n) => move(n.categories, ci, 1))} />
        <${IconButton} icon="trash-2" label="Excluir assunto" variant="danger" onClick=${() => edit((n) => { n.categories.splice(ci, 1); })} />
      </div>
      ${c.qa.map((x, qi) => html`<div key=${x.id} class="qa-row">
        <${Field} label=${qi === 0 ? 'Pergunta possível' : undefined}><${Textarea} rows=${2} aria-label="Pergunta possível" value=${x.q} onInput=${(e) => edit((n) => { n.categories[ci].qa[qi].q = e.target.value; })} /><//>
        <${Field} label=${qi === 0 ? 'Resposta do modelo' : undefined}><${Textarea} rows=${2} aria-label="Resposta do modelo" value=${x.a} onInput=${(e) => edit((n) => { n.categories[ci].qa[qi].a = e.target.value; })} placeholder="O que o modelo responde" /><//>
        <div class="row" style=${{ gap: 0, marginTop: qi === 0 ? '26px' : 0 }}>
          <${IconButton} icon="arrow-up" label="Mover pergunta para cima" size=${17} disabled=${qi === 0} onClick=${() => edit((n) => move(n.categories[ci].qa, qi, -1))} />
          <${IconButton} icon="arrow-down" label="Mover pergunta para baixo" size=${17} disabled=${qi === c.qa.length - 1} onClick=${() => edit((n) => move(n.categories[ci].qa, qi, 1))} />
          <${IconButton} icon="x" label="Excluir pergunta" variant="danger" size=${17} onClick=${() => edit((n) => { n.categories[ci].qa.splice(qi, 1); })} /></div>
      </div>`)}
      <${Button} variant="soft" size="sm" icon="plus" onClick=${() => edit((n) => { n.categories[ci].qa.push({ id: uid('q'), q: '', a: '' }); })}>Adicionar pergunta<//>
    </section>`)}
    <div><${Button} variant="soft" icon="square-plus" onClick=${() => edit((n) => { n.categories.push({ id: uid('c'), title: '', qa: [{ id: uid('q'), q: '', a: '' }] }); })}>Adicionar assunto<//></div>
  </div>`;
}

// ── resolução do caso ────────────────────────────────────────────────────────
export function FeedbackEditor({ station }) {
  const path = `stations/${station.id}/private/feedback`;
  const load = useAsync(() => db.get(path), [path]);
  if (load.loading) return html`<${Loading} />`;
  if (load.error) return html`<${ErrorState} error=${load.error} onRetry=${load.reload} />`;
  const d = load.data || {};
  return html`<${FeedbackForm} station=${station} path=${path} initial=${{ professor: d.professor || '', solutionText: d.solutionText || '', solutionVideo: d.solutionVideo || null, demoVideo: d.demoVideo || null }} />`;
}

function FeedbackForm({ station, path, initial }) {
  const [s, setS] = useState(initial);
  const auto = useAutosave((v) => db.set(path, v), 800);
  const edit = (patch) => { const n = { ...s, ...patch }; setS(n); auto.save(n); };
  return html`<div class="stack">
    <div class="row-between"><span class="muted" style=${{ maxWidth: '62ch' }}>Conteúdo que o discente vê junto com a nota, depois que você publicar os resultados da prova.</span><${SaveStatus} status=${auto.status} /></div>
    <div class="grid grid-2" style=${{ alignItems: 'start' }}>
      <div class="card stack-sm"><h3>Resolução comentada</h3>
        <${Field} label="Professor(a) responsável"><${Input} value=${s.professor} onInput=${(e) => edit({ professor: e.target.value })} /><//>
        <${Field} label="Texto da resolução" hint="Use uma linha em branco para separar parágrafos, “- ” para listas e **negrito** para destacar."><${Textarea} rows=${14} value=${s.solutionText} onInput=${(e) => edit({ solutionText: e.target.value })} /><//>
      </div>
      <div class="stack">
        <div class="card stack-sm"><h3>Prévia do texto</h3>${s.solutionText ? html`<${Rich} text=${s.solutionText} />` : html`<p class="muted" style=${{ margin: 0 }}>Escreva à esquerda para ver a prévia.</p>`}</div>
      </div>
    </div>
    <div class="grid grid-2" style=${{ alignItems: 'start' }}>
      <${VideoField} station=${station} kind="solution" title="Vídeo da resolução do caso" hint="Professor comentando o caso." value=${s.solutionVideo} onChange=${(v) => edit({ solutionVideo: v })} />
      <${VideoField} station=${station} kind="demo" title="Vídeo: como a estação deve ser realizada" hint="Demonstração do atendimento ideal." value=${s.demoVideo} onChange=${(v) => edit({ demoVideo: v })} />
    </div>
  </div>`;
}

function VideoField({ station, kind, title, hint, value, onChange }) {
  // Sem Firebase Storage os arquivos ficam em partes do Firestore que o discente não pode ler; então o vídeo vai por link.
  const linkOnly = !!db.files.viaFirestore;
  const [mode, setMode] = useState(!linkOnly && value?.path ? 'file' : 'link');
  const [up, setUp] = useState({ busy: false, progress: 0 });
  async function onFile(file) {
    if (!file.type.startsWith('video/')) return toast('Escolha um arquivo de vídeo (MP4 ou WebM).', { tone: 'warn' });
    if (file.size > MAX_UPLOAD * 4) return toast(`Vídeo muito grande (${fmtBytes(file.size)}). Para arquivos grandes, use um link do YouTube.`, { tone: 'warn' });
    setUp({ busy: true, progress: 0 });
    try {
      const safe = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60);
      const ref = await db.files.upload(`osce/${station.examId}/${station.id}/feedback-${kind}-${Date.now()}-${safe}`, file, (p) => setUp({ busy: true, progress: p }));
      if (value?.path) db.files.remove(value.path);
      onChange(ref);
    } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
    setUp({ busy: false, progress: 0 });
  }
  const clear = () => { if (value?.path) db.files.remove(value.path); onChange(null); };
  return html`<div class="card stack-sm"><h3>${title}</h3><span class="muted small">${hint}</span>
    ${!linkOnly && html`<${Segmented} size="sm" label="Origem do vídeo" value=${mode} onChange=${setMode} options=${[{ value: 'link', label: 'Link (YouTube/Vimeo)', icon: 'link' }, { value: 'file', label: 'Enviar arquivo', icon: 'upload' }]} />`}
    ${mode === 'link'
    ? html`<${Field} label="Endereço do vídeo" hint="Cole o link do YouTube ou Vimeo (pode ser “não listado”)."><${Input} type="url" value=${value && !value.path ? value.url : ''} placeholder="https://www.youtube.com/watch?v=…"
        onInput=${(e) => onChange(e.target.value.trim() ? { url: e.target.value.trim() } : null)} /><//>
      ${value && !value.path && value.url && !videoSource(value) ? '' : ''}`
    : html`<${FileDrop} accept="video/*" busy=${up.busy} progress=${up.progress} onFile=${onFile} hint=${`MP4 ou WebM · até ${fmtBytes(MAX_UPLOAD * 4)}`} />
      ${value?.path && html`<div class="eval-label"><${Icon} name="film" size=${16} /><span class="grow truncate">${value.name}</span><span class="muted">${fmtBytes(value.size)}</span></div>`}`}
    <${VideoBox} video=${value} emptyText="Sem vídeo. Os discentes verão “ainda não disponível”." />
    ${value && html`<div><${Button} variant="ghost" size="sm" icon="trash-2" onClick=${clear}>Remover vídeo<//></div>`}
  </div>`;
}
