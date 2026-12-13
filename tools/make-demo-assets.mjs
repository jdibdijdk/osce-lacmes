// Gera os arquivos de mídia fictícios do modo demonstração (assets/demo):
//   • ecg-tv.svg       — traçado de taquicardia ventricular monomórfica (didático, desenhado por código)
//   • respiracao.wav   — áudio sintético de respiração difícil
//   • sibilos.wav      — áudio sintético de sibilos expiratórios
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../assets/demo');
mkdirSync(out, { recursive: true });

// ── ECG ──────────────────────────────────────────────────────────────────────
function ecg() {
  const W = 1000; const H = 560; const mm = 5; // 1 mm = 5 px
  const rate = 176; const rr = 60 / rate; // s
  const pxPerSec = 25 * mm; // 25 mm/s
  const beat = (t) => { // t em s dentro do ciclo → mV (VT: QRS largo + T discordante)
    const qrs = 0.17; const tw = 0.15;
    if (t < qrs) return Math.sin((Math.PI * t) / qrs) * (0.9 + 0.25 * Math.sin((2 * Math.PI * t) / qrs));
    if (t < qrs + tw) return -0.32 * Math.sin((Math.PI * (t - qrs)) / tw);
    return 0;
  };
  const lead = (label, y0, amp, offset = 0) => {
    const pts = [];
    for (let x = 50; x <= W - 20; x += 1) {
      const t = (x - 50) / pxPerSec + offset;
      const v = beat(((t % rr) + rr) % rr) * amp;
      pts.push(`${x},${(y0 - v * 3 * mm).toFixed(1)}`);
    }
    return `<text x="58" y="${y0 - 46}" font-size="15" font-weight="700" fill="#222">${label}</text>
    <polyline fill="none" stroke="#1b1b1b" stroke-width="1.7" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
  };
  let grid = '';
  for (let x = 0; x <= W; x += mm) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#f3b6b6" stroke-width="${x % (5 * mm) === 0 ? 1.1 : 0.4}"/>`;
  for (let y = 0; y <= H; y += mm) grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#f3b6b6" stroke-width="${y % (5 * mm) === 0 ? 1.1 : 0.4}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#fff4f4"/>${grid}
  <text x="20" y="28" font-size="14" font-family="Arial" fill="#333">ECG de 12 derivações (ritmo) — 25 mm/s · 10 mm/mV</text>
  <text x="${W - 20}" y="28" font-size="14" font-family="Arial" text-anchor="end" fill="#333">FC 176 bpm</text>
  <g font-family="Arial">
    ${lead('DII', 170, 1.0)}
    ${lead('V1', 340, -0.8, 0.05)}
    ${lead('V5', 500, 0.9, 0.02)}
  </g>
  <text x="20" y="${H - 6}" font-size="11" font-family="Arial" fill="#666">Documento fictício para fins didáticos</text>
</svg>`;
}
writeFileSync(resolve(out, 'ecg-tv.svg'), ecg());

// ── Áudio ────────────────────────────────────────────────────────────────────
function wav(name, seconds, fn, sr = 11025) {
  const n = Math.floor(seconds * sr);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let lp = 0; let lp2 = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const nz = rnd();
    lp += 0.25 * (nz - lp); lp2 += 0.08 * (lp - lp2);
    const v = fn(t, lp, lp2, nz);
    buf.writeInt16LE(Math.max(-1, Math.min(1, v)) * 30000, 44 + i * 2);
  }
  writeFileSync(resolve(out, name), buf);
}
// respiração agônica: inspirações curtas e ruidosas, com pausas
wav('respiracao.wav', 9, (t, lp, lp2) => {
  const c = t % 3.0;
  const env = c < 0.9 ? Math.sin((Math.PI * c) / 0.9) ** 2 : 0;
  return (lp * 1.2 + lp2 * 1.4) * env * 0.8;
});
// sibilos: expiração prolongada com tom musical
wav('sibilos.wav', 9, (t, lp, lp2) => {
  const c = t % 3.0;
  const insp = c < 0.8 ? Math.sin((Math.PI * c) / 0.8) ** 2 : 0;
  const exp = c >= 0.9 && c < 2.6 ? Math.sin((Math.PI * (c - 0.9)) / 1.7) ** 1.5 : 0;
  const tone = Math.sin(2 * Math.PI * (520 + 60 * Math.sin(t * 2.1)) * t) * 0.35 + Math.sin(2 * Math.PI * 780 * t) * 0.18;
  return (lp * 0.9 + lp2) * insp * 0.5 + (lp2 * 0.8 + tone) * exp * 0.6;
});
console.log('Arquivos de demonstração gerados em', out);
