// Player de vídeo: YouTube/Vimeo (iframe) ou arquivo enviado (<video>).
import { html } from '../lib/preact.js';
import { Icon, useFileUrl } from '../lib/ui.js';
import { videoSource } from '../lib/util.js';

function FileVideo({ file }) {
  const src = useFileUrl(file);
  return src ? html`<video src=${src} controls playsinline preload="metadata"></video>` : html`<span class="spinner"></span>`;
}

export function VideoBox({ video, emptyText = 'Vídeo ainda não disponível.' }) {
  const s = videoSource(video);
  if (!s) return html`<div class="video-empty"><div><${Icon} name="film" size=${30} /><p style=${{ margin: '6px 0 0' }}>${emptyText}</p></div></div>`;
  return html`<div class="video-box">${s.kind === 'iframe'
    ? html`<iframe src=${s.src} title="Vídeo" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
    : html`<${FileVideo} file=${s.file} />`}</div>`;
}
