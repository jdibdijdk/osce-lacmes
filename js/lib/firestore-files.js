// Arquivos guardados só no Firestore (sem Firebase Storage).
//  • até INLINE_MAX: vão dentro do próprio documento do documento/mídia, como data URL;
//  • maiores (até FS_MAX): são cortados em pedaços de ~920 KB (base64) em stations/{cabine}/files/{id}/parts/{n},
//    porque um documento do Firestore tem no máximo 1 MiB.
// Imagens (exceto GIF e SVG) são reduzidas sozinhas para caber, o que também deixa a abertura mais rápida.

export const INLINE_MAX = 650 * 1024;       // bytes de arquivo que cabem dentro de um documento
export const CHUNK_RAW = 690000;            // bytes por pedaço (múltiplo de 3 → base64 sem sobras; ~920 mil caracteres)
export const FS_MAX = 8 * 1024 * 1024;      // limite por arquivo sem o Storage
const MAX_SIDE = 1800;                      // maior lado da imagem depois de reduzida (px)

export class FileTooLarge extends Error {
  constructor(msg) { super(msg); this.code = 'app/file-too-large'; }
}

const fmt = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export const blobToDataURL = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error || new Error('Não foi possível ler o arquivo.'));
  r.readAsDataURL(blob);
});
export const blobToBase64 = async (blob) => (await blobToDataURL(blob)).split(',')[1] || '';

/** Junta pedaços base64 (já em ordem) num Blob. */
export async function base64PartsToBlob(parts, type) {
  const buffers = [];
  for (const d of parts) buffers.push(await (await fetch(`data:application/octet-stream;base64,${d}`)).arrayBuffer());
  return new Blob(buffers, { type: type || 'application/octet-stream' });
}

const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/** Reduz uma imagem (JPEG/PNG/WebP) até caber em `limit` bytes. Devolve null se não conseguir. */
async function shrinkImage(file, limit) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return null; }
  let scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  for (let i = 0; i < 6; i += 1) {
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // PNG transparente vira fundo branco no JPEG
    ctx.drawImage(bmp, 0, 0, w, h);
    for (const q of [0.9, 0.8, 0.7, 0.6]) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', q);
      if (blob && blob.size <= limit) { bmp.close?.(); return blob; }
    }
    scale *= 0.75;
  }
  bmp.close?.();
  return null;
}

/** Prepara o arquivo para o Firestore: reduz imagens e confere o limite. Devolve { blob, name, contentType }. */
export async function prepareFile(file) {
  const type = file.type || '';
  let blob = file; let name = file.name;
  if (type.startsWith('image/') && type !== 'image/gif' && type !== 'image/svg+xml') {
    const small = await shrinkImage(file, INLINE_MAX) || (file.size > INLINE_MAX ? await shrinkImage(file, 2.5 * 1024 * 1024) : null);
    if (small && (small.size < file.size || file.size > INLINE_MAX)) { blob = small; name = `${file.name.replace(/\.[^.]+$/, '')}.jpg`; }
  }
  if (blob.size > FS_MAX) {
    throw new FileTooLarge(`Arquivo muito grande (${fmt(blob.size)}). O limite é ${fmt(FS_MAX)}. Comprima o arquivo${/^video\//.test(type) ? ' ou use um link do YouTube/Vimeo' : ''} e tente de novo.`);
  }
  return { blob, name, contentType: blob.type || type };
}
