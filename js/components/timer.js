// Cronômetro regressivo da estação, com aviso sonoro no último minuto e no fim.
import { html, useState, useEffect, useRef } from '../lib/preact.js';
import { Icon, IconButton } from '../lib/ui.js';
import { fmtMMSS } from '../lib/util.js';

let audioCtx;
function beep(freq = 880, ms = 180, times = 1) {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i += 1) {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.frequency.value = freq; o.type = 'sine';
      const t0 = audioCtx.currentTime + i * (ms / 1000 + 0.12);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
      o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0 + ms / 1000 + 0.05);
    }
  } catch { /* sem áudio: ignora */ }
  navigator.vibrate?.(times > 1 ? [150, 80, 150] : 400);
}

/** @param minutes duração da estação · @param resetKey muda → zera o cronômetro (novo discente) */
export function StationTimer({ minutes = 7, resetKey, autoStart }) {
  const total = Math.round(minutes * 60);
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  const target = useRef(0);
  const warned = useRef(false);

  useEffect(() => { setRunning(!!autoStart); setLeft(total); warned.current = false; if (autoStart) target.current = Date.now() + total * 1000; }, [resetKey, total]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!running) return undefined;
    target.current = Date.now() + left * 1000;
    const id = setInterval(() => {
      const rem = Math.max(0, Math.ceil((target.current - Date.now()) / 1000));
      setLeft(rem);
      if (rem === 60 && !warned.current && total > 90) { warned.current = true; beep(660, 160, 2); }
      if (rem === 0) { clearInterval(id); setRunning(false); beep(520, 700, 2); }
    }, 250);
    return () => clearInterval(id);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const state = left === 0 ? 'over' : left <= 60 && left < total ? 'warn' : '';
  const toggle = () => { if (left === 0) { setLeft(total); warned.current = false; setRunning(true); } else setRunning(!running); };
  return html`<div class=${`timer${state ? ` is-${state}` : ''}`} role="timer" aria-label="Cronômetro da estação">
    <${Icon} name="timer" size=${20} />
    <span class="timer-time" aria-live="off">${fmtMMSS(left)}</span>
    <${IconButton} icon=${running ? 'pause' : 'play'} label=${running ? 'Pausar cronômetro' : left === 0 ? 'Reiniciar cronômetro' : 'Iniciar cronômetro'} onClick=${toggle} />
    <${IconButton} icon="rotate-ccw" label="Zerar cronômetro" onClick=${() => { setRunning(false); setLeft(total); warned.current = false; }} />
  </div>`;
}
