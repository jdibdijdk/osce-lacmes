// Sessão (login + perfil), tema claro/escuro e roteador por hash.
import { useState, useEffect } from './preact.js';
import { db, errMsg } from '../data/index.js';

// ── sessão ───────────────────────────────────────────────────────────────────
const state = { ready: false, user: null, profile: null, error: null };
const subs = new Set();
let registering = false;
let unwatchProfile = null;

function set(patch) { Object.assign(state, patch); subs.forEach((f) => f()); }

export function useSession() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); f(); /* recupera mudanças ocorridas antes de assinar */ return () => subs.delete(f); }, []);
  return state;
}

async function loadProfile(user) {
  unwatchProfile?.(); unwatchProfile = null;
  try {
    let profile = await db.get(`users/${user.uid}`);
    if (!profile) { // primeiro acesso de uma conta sem perfil → discente
      const data = { name: user.displayName || user.email.split('@')[0], email: user.email, role: 'discente', active: true, createdAt: Date.now() };
      await db.set(`users/${user.uid}`, data);
      profile = { id: user.uid, ...data };
    }
    if (profile.active === false) {
      await db.auth.signOut();
      set({ ready: true, user: null, profile: null, error: 'Esta conta foi desativada. Fale com a coordenação.' });
      return;
    }
    set({ ready: true, user, profile, error: null });
    // acompanha mudanças no perfil (ex.: coordenação alterou o papel) sem precisar recarregar
    unwatchProfile = db.watch(`users/${user.uid}`, (p) => { if (p) set({ profile: p }); });
  } catch (e) {
    set({ ready: true, user, profile: null, error: await errMsg(e) });
  }
}

export function startSession() {
  db.auth.onChange((user) => {
    if (registering) return;
    if (!user) { unwatchProfile?.(); set({ ready: true, user: null, profile: null }); return; }
    loadProfile(user);
  });
}

export async function signIn(email, password) {
  set({ error: null });
  return db.auth.signIn(email.trim(), password);
}

/** Cadastro de discente (auto-cadastro). O papel é sempre "discente"; a coordenação pode promover depois. */
export async function registerStudent({ name, email, password, matricula }) {
  registering = true;
  try {
    const user = await db.auth.signUp(email.trim(), password, name.trim());
    const data = { name: name.trim(), email: user.email, role: 'discente', active: true, matricula: matricula?.trim() || '', createdAt: Date.now() };
    await db.set(`users/${user.uid}`, data);
    registering = false;
    await loadProfile(user);
  } finally {
    registering = false;
  }
}

export const signOut = () => db.auth.signOut();

// ── tema ─────────────────────────────────────────────────────────────────────
const THEME_KEY = 'osce:theme';
const themeSubs = new Set();
export const getTheme = () => localStorage.getItem(THEME_KEY) || 'auto';
export function resolvedTheme() {
  const t = getTheme();
  return t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
}
export function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', resolvedTheme() === 'dark' ? '#15141d' : '#f6f5fb');
}
export function setTheme(t) { localStorage.setItem(THEME_KEY, t); applyTheme(); themeSubs.forEach((f) => f()); }
export function useTheme() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); themeSubs.add(f); return () => themeSubs.delete(f); }, []);
  return { theme: getTheme(), resolved: resolvedTheme(), setTheme, toggle: () => setTheme(resolvedTheme() === 'dark' ? 'light' : 'dark') };
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getTheme() === 'auto') { applyTheme(); themeSubs.forEach((f) => f()); } });

// ── roteador (hash) ──────────────────────────────────────────────────────────
export const currentPath = () => location.hash.replace(/^#/, '') || '/';
export function navigate(path, { replace = false } = {}) {
  if (replace) location.replace(`#${path}`); else location.hash = path;
}
export function useHashPath() {
  const [p, setP] = useState(currentPath());
  useEffect(() => {
    const f = () => { setP(currentPath()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return p;
}

/** routes: [{ path:'/provas/:id', ... }] → { route, params, query } */
export function matchRoute(routes, fullPath) {
  const [path, qs = ''] = fullPath.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  for (const route of routes) {
    const keys = [];
    const rx = new RegExp(`^${route.path.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
    const m = path.match(rx);
    if (m) return { route, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), query };
  }
  return { route: null, params: {}, query };
}
