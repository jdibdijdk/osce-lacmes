// Implementação da camada de dados sobre o Firebase (Auth + Firestore + Storage).
// Mesma interface de js/data/local.js — o resto do app não sabe qual está em uso.
import * as F from '../../vendor/firebase.js';
import { toInlineFile } from '../lib/inline-file.js';

const EMU = { host: '127.0.0.1', auth: 9099, firestore: 8080, storage: 9199 };

// Códigos que o SDK devolve quando o Storage nunca foi ativado no projeto (bucket inexistente).
const STORAGE_MISSING = new Set(['storage/unknown', 'storage/bucket-not-found', 'storage/project-not-found', 'storage/retry-limit-exceeded']);

const clean = (v) => JSON.parse(JSON.stringify(v));
const withId = (snap) => (snap.exists() ? { id: snap.id, ...snap.data() } : null);

export function createFirebaseStore(config, { emulator = false } = {}) {
  const app = F.initializeApp(config);
  const auth = F.getAuth(app);
  let fdb;
  try {
    fdb = F.initializeFirestore(app, emulator ? {} : {
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
    });
  } catch {
    fdb = F.initializeFirestore(app, { localCache: F.memoryLocalCache() });
  }
  const storage = F.getStorage(app);
  if (emulator) {
    F.connectAuthEmulator(auth, `http://${EMU.host}:${EMU.auth}`, { disableWarnings: true });
    F.connectFirestoreEmulator(fdb, EMU.host, EMU.firestore);
    F.connectStorageEmulator(storage, EMU.host, EMU.storage);
  }

  const toUser = (u) => (u ? { uid: u.uid, email: u.email, displayName: u.displayName || '' } : null);
  const buildQuery = (colPath, opts = {}) => {
    const parts = (opts.where || []).map(([f, op, v]) => F.where(f, op, v));
    if (opts.limit) parts.push(F.limit(opts.limit));
    return F.query(F.collection(fdb, colPath), ...parts);
  };
  const sortLocal = (rows, orderBy) => {
    if (!orderBy) return rows;
    const [f, dir = 'asc'] = orderBy;
    return rows.sort((a, b) => ((a[f] ?? 0) > (b[f] ?? 0) ? 1 : -1) * (dir === 'desc' ? -1 : 1));
  };

  return {
    mode: 'firebase',
    emulator,
    newId: () => F.doc(F.collection(fdb, 'ids')).id,

    auth: {
      onChange: (cb) => F.onAuthStateChanged(auth, (u) => cb(toUser(u))),
      current: () => toUser(auth.currentUser),
      async signIn(email, password) {
        const c = await F.signInWithEmailAndPassword(auth, email, password);
        return toUser(c.user);
      },
      async signUp(email, password, name) {
        const c = await F.createUserWithEmailAndPassword(auth, email, password);
        if (name) await F.updateProfile(c.user, { displayName: name });
        return toUser(c.user);
      },
      // Cria a conta de outra pessoa SEM trocar a sessão de quem está logado (usa um app secundário).
      async createUser(email, password, name) {
        const secondary = F.initializeApp(config, `secondary-${Date.now()}`);
        const a2 = F.getAuth(secondary);
        if (emulator) F.connectAuthEmulator(a2, `http://${EMU.host}:${EMU.auth}`, { disableWarnings: true });
        try {
          const c = await F.createUserWithEmailAndPassword(a2, email, password);
          if (name) await F.updateProfile(c.user, { displayName: name });
          const { uid } = c.user;
          await F.signOut(a2);
          return uid;
        } finally {
          await F.deleteApp(secondary);
        }
      },
      signOut: () => F.signOut(auth),
      sendReset: (email) => F.sendPasswordResetEmail(auth, email),
    },

    async get(path) {
      return withId(await F.getDoc(F.doc(fdb, path)));
    },
    async list(colPath, opts = {}) {
      const snap = await F.getDocs(buildQuery(colPath, opts));
      return sortLocal(snap.docs.map(withId), opts.orderBy);
    },
    async getMany(colPath, ids) {
      const out = [];
      const uniq = [...new Set(ids)];
      for (let i = 0; i < uniq.length; i += 30) {
        const chunk = uniq.slice(i, i + 30);
        const snap = await F.getDocs(F.query(F.collection(fdb, colPath), F.where(F.documentId(), 'in', chunk)));
        snap.docs.forEach((d) => out.push(withId(d)));
      }
      return out;
    },
    watch(path, cb, onError) {
      return F.onSnapshot(F.doc(fdb, path), (s) => cb(withId(s)), (e) => onError?.(e));
    },
    watchCol(colPath, opts, cb, onError) {
      return F.onSnapshot(buildQuery(colPath, opts), (s) => cb(sortLocal(s.docs.map(withId), opts?.orderBy)), (e) => onError?.(e));
    },
    async set(path, data, { merge = false } = {}) {
      const { id, ...rest } = data; // eslint-disable-line no-unused-vars
      await F.setDoc(F.doc(fdb, path), clean(rest), { merge });
    },
    async add(colPath, data) {
      const ref = F.doc(F.collection(fdb, colPath));
      const { id, ...rest } = data; // eslint-disable-line no-unused-vars
      await F.setDoc(ref, clean(rest));
      return ref.id;
    },
    del: (path) => F.deleteDoc(F.doc(fdb, path)),
    async batch(ops) {
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(fdb);
        for (const o of ops.slice(i, i + 400)) {
          const ref = F.doc(fdb, o.path);
          if (o.op === 'del') b.delete(ref);
          else { const { id, ...rest } = o.data; b.set(ref, clean(rest), { merge: !!o.merge }); } // eslint-disable-line no-unused-vars
        }
        await b.commit();
      }
    },

    files: {
      async upload(path, file, onProgress) {
        try {
          return await new Promise((resolve, reject) => {
            const r = F.ref(storage, path);
            const task = F.uploadBytesResumable(r, file, { contentType: file.type || undefined });
            task.on('state_changed',
              (s) => onProgress?.(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0),
              reject,
              async () => resolve({
                url: await F.getDownloadURL(r), path, name: file.name, size: file.size, contentType: file.type || '',
              }));
          });
        } catch (e) {
          if (!STORAGE_MISSING.has(e?.code)) throw e;
          // Storage não ativado: guarda o arquivo (reduzido, se for imagem) dentro do próprio documento.
          const inline = await toInlineFile(file);
          onProgress?.(1);
          return inline;
        }
      },
      async remove(path) { if (!path) return; try { await F.deleteObject(F.ref(storage, path)); } catch { /* já removido */ } },
      url: (f) => f?.url || '',
    },
  };
}

export function firebaseErrorMessage(e) {
  const c = e?.code || '';
  const map = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Esse e-mail não parece válido.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem conexão com a internet. Verifique a rede e tente de novo.',
    'auth/operation-not-allowed': 'Login por e-mail/senha não está habilitado no Firebase (Authentication → Sign-in method).',
    'permission-denied': 'Você não tem permissão para esta ação.',
    'unavailable': 'Serviço indisponível no momento. Verifique a conexão.',
    'storage/unauthorized': 'Sem permissão para enviar arquivos. Publique as regras do Storage (storage.rules) e confira se a sua conta é de coordenador.',
    'storage/unauthenticated': 'Entre de novo para enviar arquivos.',
    'storage/object-not-found': 'Arquivo não encontrado no Storage.',
    'storage/canceled': 'Envio cancelado.',
    'storage/quota-exceeded': 'Cota de armazenamento do Firebase excedida.',
  };
  return map[c] || null;
}
