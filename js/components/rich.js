// Texto simples com parágrafos, listas ("- item") e **negrito** — sem HTML cru (seguro contra XSS).
import { html } from '../lib/preact.js';
import { parseRich } from '../lib/util.js';

const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? html`<strong>${p.slice(2, -2)}</strong>` : p));

export function Rich({ text }) {
  const blocks = parseRich(text || '');
  return html`<div class="rich">${blocks.map((b) => (b.type === 'ul'
    ? html`<ul>${b.items.map((i) => html`<li>${inline(i)}</li>`)}</ul>`
    : html`<p>${inline(b.text)}</p>`))}</div>`;
}
