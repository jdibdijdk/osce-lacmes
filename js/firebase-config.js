// ─────────────────────────────────────────────────────────────────────────────
//  CONFIGURAÇÃO DO FIREBASE
//
//  1. Console do Firebase → Configurações do projeto → "Seus aplicativos" → Web (</>)
//  2. Copie o objeto `firebaseConfig` e cole abaixo, no lugar de `null`.
//
//  Enquanto este valor for `null`, o site roda em MODO DEMONSTRAÇÃO
//  (dados fictícios salvos só no navegador — ótimo para conhecer o sistema).
//
//  Cole SOMENTE o objeto (as chaves e o que há dentro), depois de `export const firebaseConfig =`.
//  Não cole as linhas `import { initializeApp } …` nem `initializeApp(…)` do console: o site já
//  inicia o Firebase sozinho, e essas linhas (ou um segundo `const`) impedem o site de abrir.
//
//  Exemplo:
//  export const firebaseConfig = {
//    apiKey: 'AIza...',
//    authDomain: 'meu-projeto.firebaseapp.com',
//    projectId: 'meu-projeto',
//    storageBucket: 'meu-projeto.firebasestorage.app',
//    messagingSenderId: '1234567890',
//    appId: '1:1234567890:web:abcdef',
//  };
// ─────────────────────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: 'AIzaSyDe7sQ0IsHr0loGHhR-Wvdj60VDZqUgavo',
  authDomain: 'osce-1896a.firebaseapp.com',
  projectId: 'osce-1896a',
  storageBucket: 'osce-1896a.firebasestorage.app',
  messagingSenderId: '66563407061',
  appId: '1:66563407061:web:57697cdb5183a3da4cf65c',
};

// Arquivos (imagens, áudios, vídeos curtos e PDFs de até 8 MB) são guardados no próprio Firestore.
// Deixe `false` se você não ativou o Firebase Storage. Se ativar, publique storage.rules e troque para `true`.
export const useStorage = false;
