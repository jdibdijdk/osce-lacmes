// Funções utilitárias pequenas e sem dependência de UI.

export const clsx = (...a) => a.flat().filter(Boolean).join(' ');

export function uid(prefix = '') {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return prefix + [...a].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

export function debounce(fn, ms = 600) {
  let t;
  const d = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  d.flush = (...args) => { clearTimeout(t); return fn(...args); };
  d.cancel = () => clearTimeout(t);
  return d;
}

// ── formatação (pt-BR) ───────────────────────────────────────────────────────
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export const fmtScore = (n) => (n == null || Number.isNaN(n) ? '—' : nf1.format(n));
export const fmtPts = (n) => (n == null ? '—' : nf2.format(n));
export const fmtInt = (n) => (n == null ? '—' : String(Math.round(n)));

export function parseYmd(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const fmtDate = (s) => { const d = parseYmd(s); return d ? d.toLocaleDateString('pt-BR') : '—'; };
export const fmtDateLong = (s) => {
  const d = parseYmd(s);
  return d ? d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
};
export const fmtDateShort = (s) => {
  const d = parseYmd(s);
  return d ? `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}` : '—';
};
export const fmtDateTime = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const fmtMMSS = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const initials = (name = '') => name.replace(/^(dr|dra|prof|profa)\.?\s+/i, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
export const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const sortBy = (arr, ...keys) => [...arr].sort((a, b) => {
  for (const k of keys) {
    const f = typeof k === 'function' ? k : (x) => x[k];
    const av = f(a); const bv = f(b);
    if (av < bv) return -1;
    if (av > bv) return 1;
  }
  return 0;
});

export function download(filename, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob(['﻿' + text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const csvRow = (cells) => cells.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';');

// ── papéis ───────────────────────────────────────────────────────────────────
export const ROLES = {
  coordenador: { label: 'Coordenador', icon: 'shield-check', tone: 'lav' },
  avaliador: { label: 'Avaliador', icon: 'clipboard-check', tone: 'neutral' },
  modelo: { label: 'Modelo', icon: 'drama', tone: 'neutral' },
  discente: { label: 'Discente', icon: 'graduation-cap', tone: 'neutral' },
};

export const EXAM_STATUS = {
  rascunho: { label: 'Rascunho', tone: 'neutral', icon: 'pencil' },
  agendada: { label: 'Agendada', tone: 'neutral', icon: 'calendar-days' },
  em_andamento: { label: 'Em andamento', tone: 'lav', icon: 'play' },
  encerrada: { label: 'Encerrada', tone: 'neutral', icon: 'check' },
};

/** Texto simples → blocos (parágrafos, listas com "- ", **negrito**). Retorna array de nós descritivos. */
export function parseRich(text = '') {
  const blocks = [];
  let list = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (/^\s*[-•]\s+/.test(line)) {
      if (!list) { list = { type: 'ul', items: [] }; blocks.push(list); }
      list.items.push(line.replace(/^\s*[-•]\s+/, ''));
    } else if (!line.trim()) { list = null; } else { list = null; blocks.push({ type: 'p', text: line }); }
  }
  return blocks;
}

/** Link de vídeo → tipo de player. */
export function videoSource(v) {
  if (!v) return null;
  const url = v.url || '';
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vm[1]}` };
  return { kind: 'file', file: v };
}
