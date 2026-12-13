// Gera UM ÚNICO arquivo HTML (osce-lacmes.html) com tudo embutido: CSS, JavaScript, fontes,
// ícones, Firebase SDK e os arquivos de exemplo. Abre com duplo clique (modo demonstração)
// e também funciona com Firebase: edite `window.OSCE_FIREBASE_CONFIG` no começo do arquivo.
// Uso: npm run build:single
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...a) => resolve(root, ...a);

// 1) JavaScript do app (firebase-config.js vira uma leitura de window.OSCE_FIREBASE_CONFIG)
const configShim = {
  name: 'config-shim',
  setup(b) {
    b.onResolve({ filter: /firebase-config\.js$/ }, () => ({ path: 'config-shim', namespace: 'shim' }));
    b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({
      contents: 'export const firebaseConfig = globalThis.OSCE_FIREBASE_CONFIG || null; export const useStorage = globalThis.OSCE_USE_STORAGE === true;', loader: 'js',
    }));
  },
};
const js = await build({
  entryPoints: [p('js/main.js')], bundle: true, write: false, format: 'esm', minify: true,
  target: 'es2022', platform: 'browser', legalComments: 'none', logLevel: 'warning', plugins: [configShim],
});

// 2) CSS com as fontes Poppins em base64
const css = await build({
  entryPoints: [p('css/styles.css')], bundle: true, write: false, minify: true,
  loader: { '.woff2': 'dataurl', '.svg': 'dataurl' }, logLevel: 'warning',
});

// 3) Arquivos de exemplo (ECG e áudios) — o modo demonstração os procura por "assets/demo/…"
const mime = { '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.png': 'image/png' };
const assets = {};
for (const f of readdirSync(p('assets/demo'))) {
  assets[`assets/demo/${f}`] = `data:${mime[extname(f)]};base64,${readFileSync(p('assets/demo', f)).toString('base64')}`;
}

// 4) Monta o HTML
const safe = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
const favicon = `data:image/svg+xml;base64,${readFileSync(p('assets/favicon.svg')).toString('base64')}`;
const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>OSCE · LACMES</title>
  <meta name="description" content="Gerenciador de provas OSCE: cabines, checklists, exames e resultados.">
  <meta name="theme-color" content="#f6f5fb">
  <link rel="icon" href="${favicon}" type="image/svg+xml">
  <style>${safe(css.outputFiles[0].text)}</style>
  <script>
    // Aplica o tema salvo antes da primeira pintura (evita "piscar" claro → escuro).
    (function () {
      var t = localStorage.getItem('osce:theme') || 'auto';
      var dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    })();
  </script>
  <script>
    // ─────────────────────────────────────────────────────────────────────────────
    //  CONFIGURAÇÃO DO FIREBASE (opcional)
    //  Deixe \`null\` para usar o MODO DEMONSTRAÇÃO (dados fictícios salvos só neste navegador).
    //  Para usar o Firebase, troque \`null\` pelo objeto do console do Firebase, por exemplo:
    //  window.OSCE_FIREBASE_CONFIG = { apiKey: 'AIza…', authDomain: '…firebaseapp.com', projectId: '…',
    //    storageBucket: '…firebasestorage.app', messagingSenderId: '…', appId: '…' };
    //  Com Firebase, hospede este arquivo em https (ex.: Firebase Hosting) em vez de abrir do disco.
    // ─────────────────────────────────────────────────────────────────────────────
    window.OSCE_FIREBASE_CONFIG = null;
  </script>
  <script>window.__OSCE_ASSETS__ = ${safe(JSON.stringify(assets))};</script>
</head>
<body>
  <div id="app"><div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Carregando…</span></div></div>
  <noscript><p style="padding:2rem;font-family:sans-serif">Este sistema precisa de JavaScript para funcionar.</p></noscript>
  <script type="module">${safe(js.outputFiles[0].text)}</script>
</body>
</html>
`;
writeFileSync(p('osce-lacmes.html'), html);
console.log('osce-lacmes.html', (statSync(p('osce-lacmes.html')).size / 1024).toFixed(0) + ' KB');
