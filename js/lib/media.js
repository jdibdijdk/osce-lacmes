// Tipos de documento (mídia) de uma cabine e como cada um aparece para o avaliador.

export const MEDIA_TYPES = {
  image: { label: 'Imagem / GIF', icon: 'image', tone: 'neutral', accept: 'image/*' },
  audio: { label: 'Áudio', icon: 'audio-lines', tone: 'neutral', accept: 'audio/*' },
  video: { label: 'Vídeo', icon: 'film', tone: 'neutral', accept: 'video/*' },
  pdf: { label: 'PDF', icon: 'file-text', tone: 'neutral', accept: 'application/pdf' },
  lab: { label: 'Exame laboratorial', icon: 'flask-conical', tone: 'neutral', accept: '' },
  vitals: { label: 'Monitor de sinais vitais', icon: 'activity', tone: 'neutral', accept: '' },
  text: { label: 'Texto / resultado', icon: 'notebook-text', tone: 'neutral', accept: '' },
};

export const typeMeta = (m) => MEDIA_TYPES[m?.type] || MEDIA_TYPES.text;

/** Nome mostrado ao avaliador: "nomeado" (nome do documento) ou só o nome do exame. */
export function evalLabel(m) {
  const exam = m.examName?.trim(); const name = m.name?.trim();
  return (m.showAs === 'name' ? (name || exam) : (exam || name)) || typeMeta(m).label;
}

/** Descobre o tipo a partir do arquivo enviado. */
export function typeFromFile(file) {
  const t = file.type || '';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('video/')) return 'video';
  if (t === 'application/pdf') return 'pdf';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov'].includes(ext)) return 'video';
  if (ext === 'pdf') return 'pdf';
  return null;
}

export const isGif = (m) => /\.gif($|\?)/i.test(m?.file?.name || m?.file?.url || '');
export const fmtBytes = (n = 0) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const MAX_UPLOAD = 50 * 1024 * 1024;
