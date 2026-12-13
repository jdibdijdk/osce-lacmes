// Modo demonstração: mesma interface do Firebase, mas tudo fica no navegador
// (localStorage para documentos, IndexedDB para arquivos enviados).
import { buildSeed } from './seed.js';

const DB_KEY = 'osce:demo:db:v2';
const ACC_KEY = 'osce:demo:accounts:v2';
const SES_KEY = 'osce:demo:session:v2';

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const segs = (p) => p.split('/').filter(Boolean);
const parentOf = (p) => segs(p).slice(0, -1).join('/');
const idOf = (p) => segs(p).at(-1);

function autoId() {
  const a = new Uint8Array(15);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

function matches(row, [field, op, value]) {
  const v = field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), row);
  switch (op) {
    case '==': return v === value;
    case '!=': return v !== value;
    case 'in': return value.includes(v);
    case 'array-contains': return Array.isArray(v) && v.includes(value);
    case '>': return v > value;
    case '>=': return v >= value;
    case '<': return v < value;
    case '<=': return v <= value;
    default: return false;
  }
}

// ── armazenamento de arquivos (IndexedDB) ────────────────────────────────────
let idbPromise;
function idb() {
  idbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('osce-demo-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbPromise;
}
const idbDo = async (mode, fn) => {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode);
    const r = fn(tx.objectStore('files'));
    tx.oncomplete = () => resolve(r?.result);
    tx.onerror = () => reject(tx.error);
  });
};

export function createLocalStore() {
  let docs = {};
  let accounts = {};
  const watchers = new Set();
  const authListeners = new Set();
  const urlCache = new Map();

  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) { docs = JSON.parse(raw); accounts = JSON.parse(localStorage.getItem(ACC_KEY) || '{}'); return; }
    } catch { /* recria */ }
    reset(false);
  }
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(docs)); localStorage.setItem(ACC_KEY, JSON.stringify(accounts)); }
    catch (e) { console.warn('Armazenamento local cheio', e); }
  }
  function reset(notifyAll = true) {
    const seed = buildSeed();
    docs = seed.docs; accounts = seed.accounts;
    persist();
    if (notifyAll) notify();
  }

  // Começa do zero: mantém só a conta do coordenador de demonstração.
  function startEmpty() {
    const seed = buildSeed();
    const path = Object.keys(seed.docs).find((k) => k.startsWith('users/') && seed.docs[k].role === 'coordenador');
    const uid = path ? idOf(path) : null;
    docs = path ? { [path]: seed.docs[path] } : {};
    accounts = Object.fromEntries(Object.entries(seed.accounts).filter(([, a]) => a.uid === uid));
    persist();
    notify();
  }

  let pending = false;
  function notify() {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; watchers.forEach((w) => w()); }, 0);
  }

  const docData = (p) => (docs[p] ? { id: idOf(p), ...clone(docs[p]) } : null);
  function listCol(colPath, opts = {}) {
    const prefix = colPath + '/';
    let rows = Object.keys(docs)
      .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
      .map(docData);
    for (const w of opts.where || []) rows = rows.filter((r) => matches(r, w));
    if (opts.orderBy) {
      const [f, dir = 'asc'] = opts.orderBy;
      rows.sort((a, b) => ((a[f] ?? 0) > (b[f] ?? 0) ? 1 : -1) * (dir === 'desc' ? -1 : 1));
    }
    return opts.limit ? rows.slice(0, opts.limit) : rows;
  }

  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) { try { docs = JSON.parse(e.newValue || '{}'); notify(); } catch { /* ignora */ } }
    if (e.key === SES_KEY) emitAuth();
  });

  const sessionUser = () => {
    const uid = localStorage.getItem(SES_KEY);
    if (!uid) return null;
    const acc = Object.values(accounts).find((a) => a.uid === uid);
    return acc ? { uid, email: acc.email, displayName: acc.name || '' } : null;
  };
  const emitAuth = () => { const u = sessionUser(); authListeners.forEach((cb) => cb(u)); };

  load();

  const store = {
    mode: 'demo',
    newId: autoId,
    resetDemo: () => reset(true),
    clearDemo: () => startEmpty(),
    hasAccount: (email) => !!accounts[String(email).trim().toLowerCase()],

    auth: {
      onChange(cb) {
        authListeners.add(cb);
        setTimeout(() => cb(sessionUser()), 0);
        return () => authListeners.delete(cb);
      },
      current: sessionUser,
      async signIn(email, password) {
        const acc = accounts[email.trim().toLowerCase()];
        if (!acc || acc.password !== password) throw Object.assign(new Error('E-mail ou senha incorretos.'), { code: 'auth/invalid-credential' });
        localStorage.setItem(SES_KEY, acc.uid); emitAuth();
        return sessionUser();
      },
      async signUp(email, password, name) {
        const key = email.trim().toLowerCase();
        if (accounts[key]) throw Object.assign(new Error('Já existe uma conta com esse e-mail.'), { code: 'auth/email-already-in-use' });
        if (password.length < 6) throw Object.assign(new Error('A senha precisa ter pelo menos 6 caracteres.'), { code: 'auth/weak-password' });
        const uid = autoId();
        accounts[key] = { uid, email: key, password, name }; persist();
        localStorage.setItem(SES_KEY, uid); emitAuth();
        return sessionUser();
      },
      async createUser(email, password, name) {
        const key = email.trim().toLowerCase();
        if (accounts[key]) throw Object.assign(new Error('Já existe uma conta com esse e-mail.'), { code: 'auth/email-already-in-use' });
        if (password.length < 6) throw Object.assign(new Error('A senha precisa ter pelo menos 6 caracteres.'), { code: 'auth/weak-password' });
        const uid = autoId();
        accounts[key] = { uid, email: key, password, name }; persist();
        return uid;
      },
      async signOut() { localStorage.removeItem(SES_KEY); emitAuth(); },
      async sendReset() { /* demonstração: não envia e-mail */ },
    },

    async get(path) { return docData(path); },
    async list(colPath, opts) { return listCol(colPath, opts); },
    async getMany(colPath, ids) { return ids.map((id) => docData(`${colPath}/${id}`)).filter(Boolean); },
    watch(path, cb) {
      let last;
      const run = () => { const d = docData(path); const s = JSON.stringify(d); if (s !== last) { last = s; cb(d); } };
      watchers.add(run); run();
      return () => watchers.delete(run);
    },
    watchCol(colPath, opts, cb) {
      let last;
      const run = () => { const d = listCol(colPath, opts); const s = JSON.stringify(d); if (s !== last) { last = s; cb(d); } };
      watchers.add(run); run();
      return () => watchers.delete(run);
    },
    async set(path, data, { merge = false } = {}) {
      const { id, ...rest } = clone(data); // eslint-disable-line no-unused-vars
      docs[path] = merge && docs[path] ? { ...docs[path], ...rest } : rest;
      persist(); notify();
    },
    async add(colPath, data) {
      const id = autoId();
      await store.set(`${colPath}/${id}`, data);
      return id;
    },
    async del(path) {
      delete docs[path];
      persist(); notify();
    },
    async batch(ops) {
      for (const o of ops) {
        if (o.op === 'del') delete docs[o.path];
        else {
          const { id, ...rest } = clone(o.data); // eslint-disable-line no-unused-vars
          docs[o.path] = o.merge && docs[o.path] ? { ...docs[o.path], ...rest } : rest;
        }
      }
      persist(); notify();
    },

    files: {
      async upload(path, file, onProgress) {
        onProgress?.(0.3);
        await idbDo('readwrite', (s) => s.put(file, path));
        onProgress?.(1);
        return { url: `idb://${path}`, path, name: file.name, size: file.size, contentType: file.type || '' };
      },
      async remove(path) { if (path) await idbDo('readwrite', (s) => s.delete(path)); urlCache.delete(`idb://${path}`); },
      // `idb://` precisa virar um blob: URL; qualquer outra URL passa direto.
      url(f) {
        const u = f?.url || '';
        // Versão de arquivo único (osce-lacmes.html): os exemplos vêm embutidos na própria página.
        if (globalThis.__OSCE_ASSETS__?.[u]) return globalThis.__OSCE_ASSETS__[u];
        if (!u.startsWith('idb://')) return u;
        if (urlCache.has(u)) return urlCache.get(u);
        return idbDo('readonly', (s) => s.get(u.slice(6))).then((blob) => {
          const obj = blob ? URL.createObjectURL(blob) : '';
          urlCache.set(u, obj);
          return obj;
        });
      },
    },
  };
  return store;
}
