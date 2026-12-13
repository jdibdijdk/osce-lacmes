// Gera os arquivos em /vendor e /assets/fonts a partir do node_modules.
// Rode `npm install && npm run build` apenas se quiser atualizar as versões.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const p = (...a) => resolve(root, ...a);
mkdirSync(p('vendor'), { recursive: true });
mkdirSync(p('assets/fonts'), { recursive: true });

// Preact + htm + hooks (um único módulo ESM, ~10 KB)
copyFileSync(p('node_modules/htm/preact/standalone.module.js'), p('vendor/preact-htm.js'));

// SDK modular do Firebase (app, auth, firestore, storage) em um único módulo ESM
await build({
  entryPoints: [p('tools/firebase-entry.mjs')],
  outfile: p('vendor/firebase.js'),
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2020',
  platform: 'browser',
  legalComments: 'none',
  logLevel: 'warning',
});

// Fonte Poppins (self-host: sem chamadas ao Google Fonts → melhor para LGPD e offline)
for (const w of [300, 400, 500, 600, 700]) {
  copyFileSync(
    p(`node_modules/@fontsource/poppins/files/poppins-latin-${w}-normal.woff2`),
    p(`assets/fonts/poppins-${w}.woff2`),
  );
}

for (const f of ['vendor/preact-htm.js', 'vendor/firebase.js']) {
  console.log(f.padEnd(24), (statSync(p(f)).size / 1024).toFixed(0) + ' KB');
}
