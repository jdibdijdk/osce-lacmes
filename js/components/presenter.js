// Apresentador de documentos: abre UM documento em tela cheia, sem mostrar os demais.
// Usado pelo avaliador (para mostrar o exame ao discente) e pelo coordenador (pré-visualização).
import { html, useState, useEffect, useRef } from '../lib/preact.js';
import { Icon, useFileUrl } from '../lib/ui.js';
import { labFlag, labRef } from '../lib/lab.js';
import { fmtMMSS } from '../lib/util.js';

let current = null;
const subs = new Set();
export function present(media) { current = media; subs.forEach((f) => f()); }
export function closePresenter() { current = null; subs.forEach((f) => f()); }

export function PresenterHost() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => subs.delete(f); }, []);
  if (!current) return null;
  return html`<${Presenter} media=${current} />`;
}

function Presenter({ media }) {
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
    <div class="presenter-stage"><${MediaView} media=${media} /></div>
  </div>`;
}

/** Renderiza qualquer tipo de documento (também usado em pré-visualizações). */
export function MediaView({ media }) {
  switch (media.type) {
    case 'image': return html`<${ImageViewer} media=${media} />`;
    case 'audio': return html`<${AudioPlayer} media=${media} />`;
    case 'video': return html`<${VideoViewer} media=${media} />`;
    case 'pdf': return html`<${PdfViewer} media=${media} />`;
    case 'lab': return html`<${LabReport} lab=${media.lab || { rows: [] }} />`;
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

// ── exame laboratorial simulado ──────────────────────────────────────────────
export function LabReport({ lab }) {
  const rows = (lab.rows || []).filter((r) => r.name?.trim() || r.value);
  const p = lab.patient || {};
  return html`<article class="lab-paper" aria-label=${lab.title || 'Exame laboratorial'}>
    <div class="lab-top">
      <div><div class="lab-brand"><${Icon} name="flask-conical" size=${22} />Laboratório de Análises Clínicas</div><div style=${{ fontSize: '.78rem', color: '#8886a0', marginTop: '2px' }}>Laudo simulado — uso educacional</div></div>
      <div style=${{ textAlign: 'right' }}><h1>${lab.title || 'Exame'}</h1>${lab.material && html`<div style=${{ fontSize: '.84rem', color: '#6c6a82' }}>Material: ${lab.material}</div>`}</div>
    </div>
    <div class="lab-pt">
      ${p.name && html`<div>Paciente: <b>${p.name}</b></div>`}
      ${(p.age || p.sex) && html`<div>Idade/Sexo: <b>${[p.age, p.sex].filter(Boolean).join(' · ')}</b></div>`}
      ${lab.collected && html`<div>Coleta: <b>${lab.collected}</b></div>`}
      ${lab.requester && html`<div>Solicitante: <b>${lab.requester}</b></div>`}
    </div>
    <table class="lab-table">
      <thead><tr><th>Exame</th><th>Resultado</th><th>Unidade</th><th>Valores de referência</th></tr></thead>
      <tbody>${rows.map((r) => { const f = labFlag(r); return html`<tr key=${r.id} class=${f ? `is-${f}` : ''}>
        <td>${r.name}</td>
        <td class="v">${r.value}${f && html`<span class="lab-flag" aria-label=${{ H: 'acima do valor de referência', L: 'abaixo do valor de referência', A: 'alterado' }[f]}>${{ H: '↑', L: '↓', A: '!' }[f]}</span>`}</td>
        <td>${r.unit}</td><td class="r">${labRef(r)}</td></tr>`; })}</tbody>
    </table>
    ${lab.notes && html`<p style=${{ marginTop: '14px', fontSize: '.9rem' }}><b>Observações:</b> ${lab.notes}</p>`}
    <div class="lab-foot"><span>Documento fictício para fins didáticos — OSCE</span><span>↑ acima · ↓ abaixo do valor de referência</span></div>
  </article>`;
}

// ── monitor de sinais vitais ─────────────────────────────────────────────────
function wavePath(hr, wide) {
  const beats = Math.max(1, Math.round(((Number(hr) || 70) / 60) * 2.4));
  const w = 600; const step = w / beats; const base = 62;
  let d = `M0 ${base}`;
  for (let i = 0; i < beats; i += 1) {
    const x = i * step;
    if (wide) {
      const q = step * 0.5;
      d += ` C${x + q * 0.25} ${base - 78}, ${x + q * 0.75} ${base - 78}, ${x + q} ${base} C${x + q * 1.2} ${base + 34}, ${x + q * 1.7} ${base + 34}, ${x + step} ${base}`;
    } else {
      d += ` L${x + step * 0.1} ${base} q${step * 0.05} -10 ${step * 0.1} 0 L${x + step * 0.32} ${base} l${step * 0.02} 8 l${step * 0.03} -62 l${step * 0.03} 78 l${step * 0.02} -24 L${x + step * 0.5} ${base} q${step * 0.1} -20 ${step * 0.2} 0 L${x + step} ${base}`;
    }
  }
  return d;
}

export function VitalsMonitor({ v }) {
  const wide = /tv|ventric|qrs largo|fibrila/i.test(v.rhythm || '');
  const path = wavePath(v.fc, wide);
  return html`<div class="monitor" role="group" aria-label="Monitor multiparamétrico">
    ${v.wave !== false && html`<div class="monitor-wave" aria-hidden="true"><svg viewBox="0 0 1200 110" preserveAspectRatio="none">
      <g fill="none" stroke="#4dff91" stroke-width="2.4" stroke-linejoin="round"><path d=${path} /><path d=${path} transform="translate(600 0)" /></g></svg></div>`}
    <div class="monitor-grid">
      <div class="vital v-hr"><small>FC</small><b>${v.fc || '—'}</b><span>bpm</span></div>
      <div class="vital v-bp"><small>PA</small><b>${v.pas && v.pad ? `${v.pas}/${v.pad}` : '—'}</b><span>mmHg</span></div>
      <div class="vital v-spo2"><small>SpO₂</small><b>${v.spo2 || '—'}</b><span>%</span></div>
      <div class="vital v-rr"><small>FR</small><b>${v.fr || '—'}</b><span>irpm</span></div>
      <div class="vital v-t"><small>Temp.</small><b>${v.temp || '—'}</b><span>°C</span></div>
      ${v.glic ? html`<div class="vital v-glu"><small>Glicemia</small><b>${v.glic}</b><span>mg/dL</span></div>` : html`<div class="vital" aria-hidden="true"></div>`}
    </div>
    ${v.rhythm && html`<div class="monitor-foot"><span>Ritmo: ${v.rhythm}</span><span>Monitor simulado</span></div>`}
  </div>`;
}

function TextSheet({ t }) {
  return html`<article class="text-sheet">${t.title && html`<h1>${t.title}</h1>`}<p>${t.body}</p></article>`;
}
