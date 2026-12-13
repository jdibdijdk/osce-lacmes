// Apresentador de documentos: abre UM documento em tela cheia, sem mostrar os demais.
// Usado pelo avaliador (para mostrar o exame ao discente) e pelo coordenador (pré-visualização).
import { html, useState, useEffect, useRef } from '../lib/preact.js';
import { Icon, useFileUrl } from '../lib/ui.js';
import { labFlag, labRef } from '../lib/lab.js';
import { fmtMMSS } from '../lib/util.js';

let current = null;
let context = {};
const subs = new Set();
/** Quem está sendo avaliado agora: aparece como solicitante nos laudos. */
export function setPresenterContext(ctx) { context = ctx || {}; }
/** Abre UM documento em tela cheia; guarda o horário em que foi solicitado. */
export function present(media) { current = { media, requestedAt: Date.now(), requester: context.requester }; subs.forEach((f) => f()); }
export function closePresenter() { current = null; subs.forEach((f) => f()); }

export function PresenterHost() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => subs.delete(f); }, []);
  if (!current) return null;
  return html`<${Presenter} item=${current} />`;
}

function Presenter({ item }) {
  const ref = useRef();
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const el = ref.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.requestFullscreen?.().catch(() => { /* sem permissão: segue em modo "overlay" */ });
    const onFs = () => { if (!document.fullscreenElement) closePresenter(); };
    const onKey = (e) => { if (e.key === 'Escape') closePresenter(); };
    let t;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 2600); };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousemove', wake);
    window.addEventListener('touchstart', wake);
    wake();
    el.querySelector('.presenter-close')?.focus();
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('touchstart', wake);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  return html`<div class=${`presenter${idle ? ' is-idle' : ''}`} ref=${ref} role="dialog" aria-modal="true" aria-label="Documento em tela cheia">
    <button class="presenter-close" aria-label="Fechar documento" onClick=${closePresenter}><${Icon} name="x" size=${24} /></button>
    <div class="presenter-stage"><${MediaView} media=${item.media} ctx=${item} /></div>
  </div>`;
}

/** Renderiza qualquer tipo de documento (também usado em pré-visualizações). */
export function MediaView({ media, ctx }) {
  switch (media.type) {
    case 'image': return html`<${ImageViewer} media=${media} />`;
    case 'audio': return html`<${AudioPlayer} media=${media} />`;
    case 'video': return html`<${VideoViewer} media=${media} />`;
    case 'pdf': return html`<${PdfViewer} media=${media} />`;
    case 'lab': return html`<${LabReport} lab=${media.lab || { rows: [] }} ctx=${ctx} />`;
    case 'vitals': return html`<${VitalsMonitor} v=${media.vitals || {}} />`;
    case 'text': return html`<${TextSheet} t=${media.text || {}} />`;
    default: return html`<p>Tipo de documento desconhecido.</p>`;
  }
}

function ImageViewer({ media }) {
  const src = useFileUrl(media.file);
  const [zoom, setZoom] = useState(false);
  if (!src) return html`<span class="spinner"></span>`;
  return html`<img class=${`presenter-img${zoom ? ' is-zoom' : ''}`} src=${src} alt=${media.examName || media.name || 'Documento'} onClick=${() => setZoom(!zoom)} draggable="false" />`;
}

function PdfViewer({ media }) {
  const src = useFileUrl(media.file);
  return src ? html`<iframe class="presenter-frame" src=${src} title="Documento PDF"></iframe>` : html`<span class="spinner"></span>`;
}

function VideoViewer({ media }) {
  const src = useFileUrl(media.file);
  if (!src) return html`<span class="spinner"></span>`;
  const frag = media.start || media.end ? `#t=${media.start || 0}${media.end ? `,${media.end}` : ''}` : '';
  return html`<video class="presenter-video" src=${src + frag} controls autoplay playsinline loop=${!!media.loop} style=${{ maxHeight: '92vh' }}></video>`;
}

function AudioPlayer({ media }) {
  const src = useFileUrl(media.file);
  const a = useRef();
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [loop, setLoop] = useState(!!media.loop);
  const start = Number(media.start) || 0;
  const endCfg = Number(media.end) || 0;

  const segEnd = () => (endCfg > start ? endCfg : (a.current?.duration || 0));

  const onMeta = () => {
    const el = a.current;
    el.currentTime = start;
    setDur(Math.max(0, segEnd() - start));
    el.play().catch(() => setPlaying(false));
  };
  const onTime = () => {
    const el = a.current;
    const end = segEnd();
    if (end && el.currentTime >= end - 0.03) {
      if (loop) { el.currentTime = start; el.play(); } else { el.pause(); el.currentTime = start; setPos(0); return; }
    }
    setPos(Math.max(0, el.currentTime - start));
  };
  const toggle = () => { const el = a.current; if (el.paused) el.play(); else el.pause(); };
  const seek = (e) => { a.current.currentTime = start + Number(e.target.value); setPos(Number(e.target.value)); };
  const restart = () => { a.current.currentTime = start; a.current.play(); };

  return html`<div class=${`audio-card${playing ? ' is-playing' : ''}`}>
    <audio ref=${a} src=${src || undefined} preload="auto" onLoadedMetadata=${onMeta} onTimeUpdate=${onTime}
      onPlay=${() => setPlaying(true)} onPause=${() => setPlaying(false)} onEnded=${() => { setPlaying(false); setPos(0); }}></audio>
    <div class="audio-bars" aria-hidden="true">${Array.from({ length: 21 }, (_, i) => html`<i key=${i} style=${{ animationDelay: `${(i % 7) * 0.12}s`, animationDuration: `${0.7 + (i % 5) * 0.13}s` }}></i>`)}</div>
    <div class="audio-ctrl">
      <button aria-label="Recomeçar" onClick=${restart}><${Icon} name="rotate-ccw" size=${20} /></button>
      <button class="audio-play" aria-label=${playing ? 'Pausar' : 'Tocar'} onClick=${toggle}><${Icon} name=${playing ? 'pause' : 'play'} size=${40} stroke=${2.4} /></button>
      <button aria-pressed=${loop} aria-label="Repetir" onClick=${() => setLoop(!loop)}><${Icon} name="repeat" size=${20} /></button>
    </div>
    <input class="audio-seek" type="range" min="0" max=${dur || 0} step="0.05" value=${pos} onInput=${seek} aria-label="Posição do áudio" />
    <div class="audio-time"><span>${fmtMMSS(pos)}</span><span>${fmtMMSS(dur)}</span></div>
  </div>`;
}

// ── exame laboratorial (laudo) ───────────────────────────────────────────────
const two = (n) => String(n).padStart(2, '0');

export function LabReport({ lab, ctx }) {
  const rows = (lab.rows || []).filter((r) => r.name?.trim() || r.value);
  const p = lab.patient || {};
  const d = new Date(ctx?.requestedAt || Date.now());
  const date = d.toLocaleDateString('pt-BR');
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const order = `${String(d.getFullYear()).slice(2)}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}`;
  const requester = ctx?.requester || 'Nome do discente';
  const idSex = [p.age, p.sex].filter(Boolean).join(' / ');
  const cell = (label, value) => value ? html`<div><dt>${label}</dt><dd>${value}</dd></div>` : null;
  return html`<article class="lab-paper" aria-label=${lab.title || 'Exame laboratorial'}>
    <header class="lab-top">
      <div class="lab-brand"><span class="lab-logo"><${Icon} name="flask-conical" size=${22} /></span>
        <div><b>${lab.lab || 'Laboratório de Análises Clínicas'}</b><small>Laudo de exame</small></div></div>
      <div class="lab-order"><span>Pedido</span><b>${order}</b></div>
    </header>
    <dl class="lab-id">
      ${cell('Paciente', p.name)}${cell('Idade / Sexo', idSex)}
      ${cell('Solicitante', requester)}${cell('Data e hora da solicitação', `${date} às ${time}`)}
      ${cell('Material', lab.material)}${cell('Coleta', lab.collected)}
    </dl>
    <h1 class="lab-title">${lab.title || 'Exame'}</h1>
    <table class="lab-table">
      <thead><tr><th>Exame</th><th>Resultado</th><th>Unidade</th><th>Valores de referência</th></tr></thead>
      <tbody>${rows.map((r) => { const f = labFlag(r); return html`<tr key=${r.id} class=${f ? `is-${f}` : ''}>
        <td>${r.name}</td>
        <td class="v">${r.value}${f && html`<span class="lab-flag" aria-label=${{ H: 'acima do valor de referência', L: 'abaixo do valor de referência', A: 'alterado' }[f]}>${{ H: '↑', L: '↓', A: '!' }[f]}</span>`}</td>
        <td>${r.unit}</td><td class="r">${labRef(r)}</td></tr>`; })}</tbody>
    </table>
    ${lab.notes && html`<p class="lab-notes"><b>Observações:</b> ${lab.notes}</p>`}
    <footer class="lab-foot">
      <span>${lab.responsible ? `Responsável técnico: ${lab.responsible}` : ''}</span>
      <span>↑ acima · ↓ abaixo do valor de referência</span>
    </footer>
  </article>`;
}

// ── monitor de sinais vitais (só os parâmetros, sem traçado) ─────────────────
export function VitalsMonitor({ v }) {
  return html`<div class="monitor" role="group" aria-label="Sinais vitais">
    <div class="monitor-grid">
      <div class="vital v-hr"><small>FC</small><b>${v.fc || '—'}</b><span>bpm</span></div>
      <div class="vital v-bp"><small>PA</small><b>${v.pas && v.pad ? `${v.pas}/${v.pad}` : '—'}</b><span>mmHg</span></div>
      <div class="vital v-spo2"><small>SpO₂</small><b>${v.spo2 || '—'}</b><span>%</span></div>
      <div class="vital v-rr"><small>FR</small><b>${v.fr || '—'}</b><span>irpm</span></div>
      <div class="vital v-t"><small>Temperatura</small><b>${v.temp || '—'}</b><span>°C</span></div>
      ${v.glic ? html`<div class="vital v-glu"><small>Glicemia</small><b>${v.glic}</b><span>mg/dL</span></div>` : null}
    </div>
  </div>`;
}

function TextSheet({ t }) {
  return html`<article class="text-sheet">${t.title && html`<h1>${t.title}</h1>`}<p>${t.body}</p></article>`;
}
