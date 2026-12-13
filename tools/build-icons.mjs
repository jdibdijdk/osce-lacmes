// Gera js/lib/icons.js com os ícones Lucide (licença ISC) usados no app.
// Para usar um ícone novo: adicione o nome abaixo e rode `node tools/build-icons.mjs`.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, 'node_modules/lucide-static/icons');

const NAMES = `
layout-dashboard clipboard-list clipboard-check clipboard-pen-line users user user-plus user-round user-check
user-cog settings log-out log-in sun moon menu x plus pencil trash-2 copy save check circle-check circle-x
circle-alert triangle-alert info search chevron-left chevron-right chevron-down chevron-up arrow-left
arrow-right arrow-up arrow-down grip-vertical eye eye-off lock lock-open calendar calendar-days clock timer
map-pin building-2 door-open stethoscope heart-pulse activity file-text image music audio-lines volume-2
volume-x headphones video film play pause rotate-ccw rotate-cw maximize minimize upload download link
external-link flask-conical test-tube microscope monitor gauge notebook-text message-square-quote
messages-square mic award trophy chart-column chart-no-axes-column trending-up percent target list-checks
square-check circle-dot circle-slash flag bookmark graduation-cap school shield-check key-round mail send
refresh-cw history filter sliders-horizontal layers layout-grid list folder-open paperclip clapperboard
file-audio file-video file-image file-spreadsheet hourglass bell sparkles notebook-pen badge-check hospital
siren syringe pill thermometer droplets wind brain circle-help book-open lightbulb rocket circle-play
zoom-in zoom-out repeat drama id-card scan-line file-down file-up table-2 maximize-2 minimize-2 undo-2
trash arrow-up-down corner-down-right list-plus square-plus text-cursor-input type quote lasso-select
shuffle hand eraser a-large-small languages palette printer
`.trim().split(/\s+/);

const out = {};
const missing = [];
for (const name of [...new Set(NAMES)]) {
  const file = resolve(dir, `${name}.svg`);
  if (!existsSync(file)) { missing.push(name); continue; }
  const svg = readFileSync(file, 'utf8');
  const inner = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[\s\S]*?>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  out[name] = inner;
}
if (missing.length) { console.error('Ícones não encontrados:', missing.join(', ')); process.exitCode = 1; }

const body = Object.entries(out).map(([k, v]) => `  '${k}': '${v.replace(/'/g, "\\'")}',`).join('\n');
writeFileSync(
  resolve(root, 'js/lib/icons.js'),
  `// ARQUIVO GERADO por tools/build-icons.mjs — não edite à mão.\n// Ícones: Lucide (https://lucide.dev), licença ISC.\nexport const ICONS = {\n${body}\n};\n`,
);
console.log(Object.keys(out).length, 'ícones gerados');
