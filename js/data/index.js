// Escolhe a implementação da camada de dados:
//   • firebase-config.js preenchido → Firebase real
//   • vazio (ou ?demo na URL)       → modo demonstração (dados locais no navegador)
//   • ?emulator na URL               → Firebase Emulator Suite (apenas para desenvolvimento)
import * as cfg from '../firebase-config.js';
import { createLocalStore } from './local.js';

const params = new URLSearchParams(location.search);
const { firebaseConfig } = cfg;
// Arquivos vão para o Firestore. Só use o Firebase Storage se ele estiver ativado e `useStorage = true` no firebase-config.js.
const useStorage = cfg.useStorage === true;

/** Objeto único usado por todo o app. É preenchido por initStore(). */
export const db = {};

export async function initStore() {
  let store;
  if (params.has('emulator')) {
    const { createFirebaseStore } = await import('./firebase.js');
    store = createFirebaseStore(
      { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-osce', storageBucket: 'demo-osce.appspot.com', appId: 'demo' },
      { emulator: true, useStorage: params.has('storage') },
    );
  } else if (firebaseConfig?.apiKey && !params.has('demo')) {
    const { createFirebaseStore } = await import('./firebase.js');
    store = createFirebaseStore(firebaseConfig, { useStorage });
  } else {
    store = createLocalStore();
  }
  Object.assign(db, store);
  return db;
}

/** Texto amigável para qualquer erro vindo da camada de dados. */
export async function errMsg(e) {
  if (!e) return 'Algo deu errado. Tente de novo.';
  if (db.mode !== 'demo') {
    try {
      const { firebaseErrorMessage } = await import('./firebase.js');
      const m = firebaseErrorMessage(e);
      if (m) return m;
    } catch { /* segue */ }
  }
  return e.message || 'Algo deu errado. Tente de novo.';
}
