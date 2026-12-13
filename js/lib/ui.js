// Componentes de interface reutilizáveis + hooks de dados.
import { html, useState, useEffect, useRef, useCallback } from './preact.js';
import { ICONS } from './icons.js';
import { clsx, initials, ROLES } from './util.js';
import { db } from '../data/index.js';

// ── ícones ───────────────────────────────────────────────────────────────────
export function Icon({ name, size = 20, class: cls, label, stroke = 2 }) {
  const inner = ICONS[name] || ICONS['circle-help'];
  return html`<svg class=${clsx('icon', cls)} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width=${stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden=${label ? undefined : 'true'}
    role=${label ? 'img' : undefined} aria-label=${label} dangerouslySetInnerHTML=${{ __html: inner }} />`;
}

// ── botões ───────────────────────────────────────────────────────────────────
export function Button({ variant = 'primary', icon, iconRight, size, loading, class: cls, children, type = 'button', ...rest }) {
  return html`<button type=${type} class=${clsx('btn', `btn-${variant}`, size && `btn-${size}`, cls)} aria-busy=${loading ? 'true' : undefined}
    ...${rest} disabled=${rest.disabled || loading}>
    ${loading ? html`<span class="spinner spinner-sm" aria-hidden="true"></span>` : icon && html`<${Icon} name=${icon} size=${size === 'sm' ? 16 : 18} />`}
    ${children && html`<span>${children}</span>`}
    ${iconRight && !loading && html`<${Icon} name=${iconRight} size=${size === 'sm' ? 16 : 18} />`}
  </button>`;
}

export function IconButton({ icon, label, variant = 'ghost', size = 20, class: cls, ...rest }) {
  return html`<button type="button" class=${clsx('btn-icon', `btn-icon-${variant}`, cls)} aria-label=${label} title=${label} ...${rest}>
    <${Icon} name=${icon} size=${size} /></button>`;
}

export function Badge({ tone = 'neutral', icon, children, class: cls, title }) {
  return html`<span class=${clsx('badge', `tone-${tone}`, cls)} title=${title}>${icon && html`<${Icon} name=${icon} size=${13} stroke=${2.4} />`}${children}</span>`;
}

export function Avatar({ name, role, size = 36, tone }) {
  const t = tone || ROLES[role]?.tone || 'lav';
  return html`<span class=${clsx('avatar', `tone-${t}`)} style=${{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.36)}px` }} aria-hidden="true">${initials(name)}</span>`;
}

// ── estados ──────────────────────────────────────────────────────────────────
export function Loading({ label = 'Carregando…', inline }) {
  return html`<div class=${clsx('loading', inline && 'loading-inline')} role="status"><span class="spinner" aria-hidden="true"></span><span>${label}</span></div>`;
}

export function Empty({ icon = 'folder-open', title, text, action, compact }) {
  return html`<div class=${clsx('empty', compact && 'empty-compact')}>
    <span class="empty-icon"><${Icon} name=${icon} size=${compact ? 26 : 34} /></span>
    <h3>${title}</h3>
    ${text && html`<p>${text}</p>`}
    ${action && html`<div class="empty-action">${action}</div>`}
  </div>`;
}

export function ErrorState({ error, onRetry, title = 'Não foi possível carregar' }) {
  const msg = typeof error === 'string' ? error : error?.code === 'permission-denied'
    ? 'Você não tem permissão para ver este conteúdo.' : (error?.message || 'Tente novamente em instantes.');
  return html`<div class="empty empty-error" role="alert">
    <span class="empty-icon"><${Icon} name="triangle-alert" size=${30} /></span>
    <h3>${title}</h3><p>${msg}</p>
    ${onRetry && html`<div class="empty-action"><${Button} variant="soft" icon="refresh-cw" onClick=${onRetry}>Tentar de novo<//></div>`}
  </div>`;
}

// ── layout de página ─────────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, icon, actions, back, backLabel = 'Voltar', badge }) {
  return html`<header class="page-head">
    ${back && html`<a class="back-link" href=${`#${back}`}><${Icon} name="arrow-left" size=${16} />${backLabel}</a>`}
    <div class="page-head-row">
      <div class="page-head-title">
        ${icon && html`<span class="page-head-icon"><${Icon} name=${icon} size=${24} /></span>`}
        <div><h1>${title}${badge}</h1>${subtitle && html`<p class="muted">${subtitle}</p>`}</div>
      </div>
      ${actions && html`<div class="page-head-actions">${actions}</div>`}
    </div>
  </header>`;
}

export function Section({ title, icon, actions, children, class: cls, hint }) {
  return html`<section class=${clsx('section', cls)}>
    ${(title || actions) && html`<div class="section-head">
      <h2>${icon && html`<${Icon} name=${icon} size=${18} />`}${title}${hint && html`<span class="hint">${hint}</span>`}</h2>
      ${actions && html`<div class="section-actions">${actions}</div>`}
    </div>`}
    ${children}
  </section>`;
}

export function Stat({ icon, label, value, tone = 'lav', sub }) {
  return html`<div class="stat"><span class=${clsx('stat-icon', `tone-${tone}`)}><${Icon} name=${icon} size=${20} /></span>
    <div><div class="stat-value">${value}</div><div class="stat-label">${label}</div>${sub && html`<div class="stat-sub">${sub}</div>`}</div></div>`;
}

// ── abas (padrão WAI-ARIA) ───────────────────────────────────────────────────
export function Tabs({ tabs, value, onChange, label = 'Seções' }) {
  const onKey = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    let n = null;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
    if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = tabs.length - 1;
    if (n !== null) { e.preventDefault(); onChange(tabs[n].id); document.getElementById(`tab-${tabs[n].id}`)?.focus(); }
  };
  return html`<div class="tabs" role="tablist" aria-label=${label} onKeyDown=${onKey}>
    ${tabs.map((t) => html`<button key=${t.id} role="tab" id=${`tab-${t.id}`} aria-selected=${t.id === value} aria-controls=${`panel-${t.id}`}
      tabindex=${t.id === value ? 0 : -1} class=${clsx('tab', t.id === value && 'is-active')} onClick=${() => onChange(t.id)}>
      ${t.icon && html`<${Icon} name=${t.icon} size=${17} />`}<span>${t.label}</span>${t.badge != null && html`<span class="tab-badge">${t.badge}</span>`}
    </button>`)}
  </div>`;
}
export const TabPanel = ({ id, children }) => html`<div role="tabpanel" id=${`panel-${id}`} aria-labelledby=${`tab-${id}`} class="tab-panel">${children}</div>`;

export function Segmented({ options, value, onChange, label, size }) {
  return html`<div class=${clsx('segmented', size && `segmented-${size}`)} role="radiogroup" aria-label=${label}>
    ${options.map((o) => html`<button type="button" key=${o.value} role="radio" aria-checked=${o.value === value} class=${clsx('seg', o.value === value && 'is-active')} onClick=${() => onChange(o.value)}>
      ${o.icon && html`<${Icon} name=${o.icon} size=${16} />`}<span>${o.label}</span></button>`)}
  </div>`;
}

// ── formulários ──────────────────────────────────────────────────────────────
export function Field({ label, hint, error, required, children, class: cls }) {
  return html`<label class=${clsx('field', error && 'has-error', cls)}>
    ${label && html`<span class="field-label">${label}${required && html`<span class="req" aria-hidden="true"> *</span>`}</span>`}
    ${children}
    ${hint && !error && html`<span class="field-hint">${hint}</span>`}
    ${error && html`<span class="field-error" role="alert"><${Icon} name="circle-alert" size=${14} />${error}</span>`}
  </label>`;
}
export const Input = ({ class: cls, ...rest }) => html`<input class=${clsx('input', cls)} ...${rest} />`;
export const Textarea = ({ class: cls, rows = 3, ...rest }) => html`<textarea class=${clsx('input textarea', cls)} rows=${rows} ...${rest}></textarea>`;
export const Select = ({ class: cls, options, children, ...rest }) => html`<select class=${clsx('input select', cls)} ...${rest}>
  ${options ? options.map((o) => html`<option key=${o.value} value=${o.value}>${o.label}</option>`) : children}</select>`;

export function Switch({ checked, onChange, label, hint }) {
  return html`<label class="switch-row">
    <span class="switch"><input type="checkbox" role="switch" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} /><span class="switch-track"></span></span>
    <span class="switch-text"><span>${label}</span>${hint && html`<small class="muted">${hint}</small>`}</span>
  </label>`;
}

export function Check({ checked, onChange, children, class: cls, ...rest }) {
  return html`<label class=${clsx('check', cls)}><input type="checkbox" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} ...${rest} />
    <span class="check-box"><${Icon} name="check" size=${14} stroke=${3.2} /></span><span class="check-text">${children}</span></label>`;
}

// ── modal (elemento <dialog> nativo: foco preso, Esc fecha) ──────────────────
export function Modal({ title, icon, onClose, children, footer, size = 'md', dismissible = true }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    const prev = document.activeElement;
    if (!d.open) d.showModal();
    return () => { if (d.open) d.close(); if (prev && document.contains(prev)) prev.focus?.(); };
  }, []);
  return html`<dialog ref=${ref} class=${clsx('modal', `modal-${size}`)} aria-labelledby="modal-title"
    onCancel=${(e) => { e.preventDefault(); if (dismissible) onClose?.(); }}
    onMouseDown=${(e) => { if (e.target === ref.current && dismissible) onClose?.(); }}>
    <div class="modal-card">
      <header class="modal-head">
        <h2 id="modal-title">${icon && html`<${Icon} name=${icon} size=${20} />`}${title}</h2>
        ${dismissible && html`<${IconButton} icon="x" label="Fechar" onClick=${onClose} />`}
      </header>
      <div class="modal-body">${children}</div>
      ${footer && html`<footer class="modal-foot">${footer}</footer>`}
    </div>
  </dialog>`;
}

// ── confirmação (promessa) ───────────────────────────────────────────────────
let confirmReq = null;
const confirmSubs = new Set();
export function confirmDialog(opts) {
  return new Promise((resolve) => { confirmReq = { ...opts, resolve }; confirmSubs.forEach((f) => f()); });
}
export function ConfirmHost() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); confirmSubs.add(f); return () => confirmSubs.delete(f); }, []);
  if (!confirmReq) return null;
  const { title, message, body, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', tone = 'primary', icon, resolve } = confirmReq;
  const close = (v) => { confirmReq = null; confirmSubs.forEach((f) => f()); resolve(v); };
  return html`<${Modal} title=${title} icon=${icon} size="sm" onClose=${() => close(false)}
    footer=${html`<${Button} variant="ghost" onClick=${() => close(false)}>${cancelLabel}<//>
      <${Button} variant=${tone} onClick=${() => close(true)}>${confirmLabel}<//>`}>
    ${message && html`<p>${message}</p>`}${body}
  <//>`;
}

// ── avisos (toasts) ──────────────────────────────────────────────────────────
let toastList = [];
const toastSubs = new Set();
export function toast(message, { tone = 'ok', duration = 4200, action } = {}) {
  const id = Math.random().toString(36).slice(2);
  toastList = [...toastList, { id, message, tone, action }];
  toastSubs.forEach((f) => f());
  if (duration) setTimeout(() => dismissToast(id), duration);
  return id;
}
function dismissToast(id) { toastList = toastList.filter((t) => t.id !== id); toastSubs.forEach((f) => f()); }
export function Toaster() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); toastSubs.add(f); return () => toastSubs.delete(f); }, []);
  const icons = { ok: 'circle-check', warn: 'triangle-alert', bad: 'circle-alert', info: 'info' };
  return html`<div class="toasts" role="status" aria-live="polite">
    ${toastList.map((t) => html`<div key=${t.id} class=${clsx('toast', `tone-${t.tone}`)}>
      <${Icon} name=${icons[t.tone] || 'info'} size=${18} /><span>${t.message}</span>
      ${t.action && html`<button class="toast-action" onClick=${() => { t.action.onClick(); dismissToast(t.id); }}>${t.action.label}</button>`}
      <button class="toast-x" aria-label="Dispensar aviso" onClick=${() => dismissToast(t.id)}><${Icon} name="x" size=${14} /></button>
    </div>`)}
  </div>`;
}

// ── hooks de dados ───────────────────────────────────────────────────────────
export function useAsync(fn, deps = []) {
  const [s, setS] = useState({ loading: true, data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setS((x) => ({ ...x, loading: true, error: null }));
    Promise.resolve().then(fn).then(
      (data) => alive && setS({ loading: false, data, error: null }),
      (error) => { console.error(error); alive && setS({ loading: false, data: null, error }); },
    );
    return () => { alive = false; };
  }, [...deps, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Documento em tempo real. path=null → ocioso. */
export function useDoc(path) {
  const [s, setS] = useState({ loading: !!path, data: null, error: null });
  useEffect(() => {
    if (!path) { setS({ loading: false, data: null, error: null }); return undefined; }
    setS((x) => ({ ...x, loading: true, error: null }));
    return db.watch(path, (data) => setS({ loading: false, data, error: null }), (error) => { console.error(error); setS({ loading: false, data: null, error }); });
  }, [path]);
  return s;
}

/** Coleção em tempo real. opts: { where:[[campo,op,valor]], limit }. path=null → ocioso. */
export function useCol(path, opts) {
  const key = JSON.stringify([path, opts || null]);
  const [s, setS] = useState({ loading: !!path, data: null, error: null });
  useEffect(() => {
    if (!path) { setS({ loading: false, data: [], error: null }); return undefined; }
    setS((x) => ({ ...x, loading: true, error: null }));
    return db.watchCol(path, opts || {}, (data) => setS({ loading: false, data, error: null }), (error) => { console.error(error); setS({ loading: false, data: null, error }); });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}

/** URL utilizável de um arquivo (no modo demo precisa resolver o blob do IndexedDB). */
export function useFileUrl(file) {
  const first = file ? db.files.url(file) : '';
  const [u, setU] = useState(typeof first === 'string' ? first : '');
  useEffect(() => {
    let alive = true;
    if (!file) { setU(''); return undefined; }
    Promise.resolve(db.files.url(file)).then((x) => alive && setU(x || ''));
    return () => { alive = false; };
  }, [file?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  return u;
}

/** Autosave com debounce: chame `save(valor)` a cada mudança; `status` = idle | saving | saved | error. */
export function useAutosave(saveFn, delay = 900) {
  const [status, setStatus] = useState('idle');
  const timer = useRef();
  const latest = useRef();
  const fnRef = useRef(saveFn);
  fnRef.current = saveFn;
  const run = useCallback(async () => {
    const v = latest.current;
    latest.current = undefined;
    setStatus('saving');
    try { await fnRef.current(v); setStatus('saved'); } catch (e) { console.error(e); setStatus('error'); }
  }, []);
  const save = useCallback((value) => {
    latest.current = value; setStatus('pending');
    clearTimeout(timer.current);
    timer.current = setTimeout(run, delay);
  }, [run, delay]);
  const flush = useCallback(() => { if (latest.current !== undefined) { clearTimeout(timer.current); return run(); } return null; }, [run]);
  useEffect(() => () => { clearTimeout(timer.current); if (latest.current !== undefined) run(); }, [run]);
  return { save, flush, status };
}

export function SaveStatus({ status }) {
  const m = {
    idle: null,
    pending: { t: 'Alterações pendentes…', i: 'clock', c: 'muted' },
    saving: { t: 'Salvando…', i: 'refresh-cw', c: 'muted' },
    saved: { t: 'Tudo salvo', i: 'circle-check', c: 'ok' },
    error: { t: 'Não foi possível salvar', i: 'triangle-alert', c: 'bad' },
  }[status];
  if (!m) return null;
  return html`<span class=${clsx('save-status', `is-${m.c}`)} role="status"><${Icon} name=${m.i} size=${15} />${m.t}</span>`;
}

export function useLocalState(key, initial) {
  const [v, setV] = useState(() => { try { const r = sessionStorage.getItem(key); return r != null ? JSON.parse(r) : initial; } catch { return initial; } });
  const set = useCallback((x) => { setV(x); try { sessionStorage.setItem(key, JSON.stringify(x)); } catch { /* ignora */ } }, [key]);
  return [v, set];
}

/** Dispara ações por tecla enquanto montado. */
export function useKey(key, fn, deps = []) {
  useEffect(() => {
    const f = (e) => { if (e.key === key && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) fn(e); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
