// Gráficos leves em HTML/SVG (sem biblioteca): histograma, anel de nota e linha de posição.
import { html } from '../lib/preact.js';
import { fmtScore } from '../lib/util.js';

/** Histograma de notas 0–10. `hist` = contagens por faixa; `mark` = nota a destacar. */
export function Histogram({ hist = [], mark, label = 'Distribuição das notas' }) {
  const max = Math.max(1, ...hist);
  const bins = hist.length || 10;
  const markBin = mark == null ? -1 : Math.min(bins - 1, Math.floor((mark / 10) * bins));
  const total = hist.reduce((a, b) => a + b, 0);
  return html`<figure style=${{ margin: 0 }} role="img" aria-label=${`${label}: ${hist.map((c, i) => `${i}–${i + 1}: ${c}`).join('; ')}`}>
    <div class="hist" aria-hidden="true">${hist.map((c, i) => html`<div key=${i} class=${`hist-col${i === markBin ? ' is-you' : ''}`}>
      ${i === markBin && html`<span class="hist-you">você</span>`}
      <span class="hist-count">${c || ''}</span>
      <div class="hist-bar" style=${{ height: `${(c / max) * 78}%` }}></div></div>`)}</div>
    <div class="hist-axis" aria-hidden="true">${hist.map((_, i) => html`<span key=${i}>${i}–${i + 1}</span>`)}</div>
    <figcaption class="small muted" style=${{ marginTop: '6px' }}>${total} ${total === 1 ? 'participante' : 'participantes'}</figcaption>
  </figure>`;
}

/** Anel de progresso com a nota no centro. */
export function Ring({ value, max = 10, size = 150, stroke = 14, label = 'nota final', color = 'var(--primary-text)' }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r;
  const frac = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  return html`<div class="ring" style=${{ width: `${size}px`, height: `${size}px` }} role="img" aria-label=${`${label}: ${fmtScore(value)} de ${max}`}>
    <svg width=${size} height=${size} aria-hidden="true">
      <circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke="rgba(120,110,190,.22)" stroke-width=${stroke} />
      <circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke=${color} stroke-width=${stroke} stroke-linecap="round"
        stroke-dasharray=${c} stroke-dashoffset=${c * (1 - frac)} style=${{ transition: 'stroke-dashoffset .8s ease' }} />
    </svg>
    <div class="ring-label"><b>${fmtScore(value)}</b><small>${label}</small></div>
  </div>`;
}

/** Faixa 0–10 mostrando mínimo–máximo da turma, a média e a nota do discente. */
export function MarkLine({ min, max, mean, mine }) {
  const pos = (v) => `${Math.max(0, Math.min(100, (v / 10) * 100))}%`;
  return html`<div>
    <div class="mark-line" role="img" aria-label=${`Faixa da turma ${fmtScore(min)} a ${fmtScore(max)}, média ${fmtScore(mean)}${mine != null ? `, você ${fmtScore(mine)}` : ''}`}>
      <span class="range" style=${{ left: pos(min), width: `${Math.max(0, ((max - min) / 10) * 100)}%` }}></span>
      <span class="dot avg" style=${{ left: pos(mean) }} title=${`Média ${fmtScore(mean)}`}></span>
      ${mine != null && html`<span class="dot you" style=${{ left: pos(mine) }} title=${`Você ${fmtScore(mine)}`}></span>`}
    </div>
    <div class="legend" aria-hidden="true">
      <span><i style=${{ background: 'var(--lav-bg)', border: '1px solid var(--lav-accent)' }}></i>Faixa da turma</span>
      <span><i style=${{ background: 'var(--text-2)', borderRadius: '50%' }}></i>Média</span>
      ${mine != null && html`<span><i style=${{ background: 'var(--primary-text)', borderRadius: '50%' }}></i>Você</span>`}
    </div></div>`;
}
