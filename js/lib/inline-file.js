// Alternativa ao Firebase Storage: guarda o arquivo dentro do próprio documento do Firestore (data URL).
// Só é usada quando o Storage não está ativado no projeto. O limite de um documento é 1 MiB; em base64
// o arquivo cresce ~33 %, por isso o teto aqui é bem menor que isso. Imagens são reduzidas sozinhas.

export const INLINE_MAX = 650 * 1024; // bytes do arquivo (antes do base64)
const MAX_SIDE = 1600;               // maior lado da imagem depois de reduzida (px)

const readAsDataURL = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error || new Error('Não foi possível ler o arquivo.'));
  r.readAsDataURL(blob);
});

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
    for (const q of [0.88, 0.78, 0.68, 0.58]) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', q);
      if (blob && blob.size <= limit) { bmp.close?.(); return blob; }
    }
    scale *= 0.75;
  }
  bmp.close?.();
  return null;
}

export class InlineTooLarge extends Error {
  constructor(msg) { super(msg); this.code = 'app/inline-too-large'; }
}

/**
 * Converte o arquivo em { url (data URL), path: null, name, size, contentType, inline: true }.
 * Lança InlineTooLarge, com texto pronto para o usuário, quando não cabe ou o tipo não é aceito.
 */
export async function toInlineFile(file) {
  const type = file.type || '';
  const asking = 'Ative o Firebase Storage (console → Storage → Começar) ou use um arquivo menor.';
  if (!/^(image|audio|video)\//.test(type)) {
    throw new InlineTooLarge(`O Firebase Storage não está ativado neste projeto e só imagens, áudios e vídeos curtos podem ser guardados sem ele. ${asking}`);
  }
  let blob = file; let name = file.name;
  const reducible = type.startsWith('image/') && type !== 'image/gif' && type !== 'image/svg+xml';
  if (reducible) {
    const small = await shrinkImage(file, INLINE_MAX);
    if (small && (small.size < file.size || file.size > INLINE_MAX)) { blob = small; name = `${file.name.replace(/\.[^.]+$/, '')}.jpg`; }
  }
  if (blob.size > INLINE_MAX) {
    const kb = Math.round(blob.size / 1024);
    throw new InlineTooLarge(`O Firebase Storage não está ativado e este arquivo (${kb} KB) é grande demais para ser guardado sem ele (limite ${Math.round(INLINE_MAX / 1024)} KB). ${asking}`);
  }
  return { url: await readAsDataURL(blob), path: null, name, size: blob.size, contentType: blob.type || type, inline: true };
}
