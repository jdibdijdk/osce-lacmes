// Operações de coordenação que mexem em vários documentos: criar, duplicar, excluir e publicar.
import { db } from '../data/index.js';
import { analyzeExam, buildResultDoc } from './results.js';
import { itemRows, maxPoints } from './scoring.js';
import { sortBy, uid } from './util.js';

export const emptyChecklist = () => ({ objectives: [{ id: uid('o'), title: '', entries: [] }] });

export async function createStation(examId, { title, theme = '', room = '', durationMin = 7 }, order) {
  const id = await db.add('stations', {
    examId, order, title, theme, specialty: '', room: room || `Cabine ${order}`, durationMin, weight: 1, caseText: '', instructions: '',
    evaluatorIds: [], modelIds: [], itemsCount: 0, maxPoints: 0, createdAt: Date.now(), updatedAt: Date.now(),
  });
  await db.set(`stations/${id}/private/checklist`, emptyChecklist());
  return id;
}

/** Mantém itemsCount/maxPoints (mostrados nos cartões) em dia com o checklist. */
export function stationSummaryPatch(checklist) {
  return { itemsCount: itemRows(checklist).length, maxPoints: maxPoints(checklist), updatedAt: Date.now() };
}

async function stationDocPaths(sid) {
  const media = await db.list(`stations/${sid}/media`);
  const paths = [`stations/${sid}/private/checklist`, `stations/${sid}/private/script`, `stations/${sid}/private/feedback`, ...media.map((m) => `stations/${sid}/media/${m.id}`)];
  const files = media.map((m) => m.file?.path).filter(Boolean);
  const fb = await db.get(`stations/${sid}/private/feedback`);
  for (const v of [fb?.solutionVideo, fb?.demoVideo]) if (v?.path) files.push(v.path);
  return { paths, files };
}

export async function deleteStationCascade(station) {
  const { paths, files } = await stationDocPaths(station.id);
  const evals = await db.list('evaluations', { where: [['stationId', '==', station.id]] });
  await db.batch([
    ...evals.map((e) => ({ op: 'del', path: `evaluations/${e.id}` })),
    ...paths.map((p) => ({ op: 'del', path: p })),
    { op: 'del', path: `stations/${station.id}` },
  ]);
  await Promise.all(files.map((f) => db.files.remove(f)));
}

export async function deleteExamCascade(examId) {
  const stations = await db.list('stations', { where: [['examId', '==', examId]] });
  for (const s of stations) await deleteStationCascade(s);
  const results = await db.list('results', { where: [['examId', '==', examId]] });
  const evals = await db.list('evaluations', { where: [['examId', '==', examId]] });
  await db.batch([
    ...results.map((r) => ({ op: 'del', path: `results/${r.id}` })),
    ...evals.map((e) => ({ op: 'del', path: `evaluations/${e.id}` })),
    { op: 'del', path: `exams/${examId}` },
  ]);
}

/** Copia a prova com cabines, checklists, roteiros, resolução e documentos (sem avaliações, sem participantes). */
export async function duplicateExam(examId) {
  const exam = await db.get(`exams/${examId}`);
  const { id, ...examData } = exam; // eslint-disable-line no-unused-vars
  const newId = await db.add('exams', {
    ...examData, title: `${exam.title} (cópia)`, status: 'rascunho', studentIds: [], published: false, publishedAt: null, createdAt: Date.now(), updatedAt: Date.now(),
  });
  const stations = sortBy(await db.list('stations', { where: [['examId', '==', examId]] }), 'order');
  for (const s of stations) {
    const { id: oldSid, ...sd } = s; // eslint-disable-line no-unused-vars
    const sid = await db.add('stations', { ...sd, examId: newId, createdAt: Date.now(), updatedAt: Date.now() });
    const media = await db.list(`stations/${oldSid}/media`);
    const idMap = {};
    const ops = [];
    for (const m of media) {
      const { id: oldMid, ...md } = m; // eslint-disable-line no-unused-vars
      const nid = db.newId(); idMap[oldMid] = nid;
      ops.push({ op: 'set', path: `stations/${sid}/media/${nid}`, data: md });
    }
    let cl = await db.get(`stations/${oldSid}/private/checklist`);
    if (cl) {
      const { id: a, ...clData } = cl; // eslint-disable-line no-unused-vars
      clData.objectives = clData.objectives.map((o) => ({ ...o, entries: o.entries.map((e) => (e.kind === 'banner' ? { ...e, mediaIds: (e.mediaIds || []).map((x) => idMap[x]).filter(Boolean) } : e)) }));
      ops.push({ op: 'set', path: `stations/${sid}/private/checklist`, data: clData });
    }
    for (const k of ['script', 'feedback']) {
      const d = await db.get(`stations/${oldSid}/private/${k}`);
      if (d) { const { id: b, ...dd } = d; ops.push({ op: 'set', path: `stations/${sid}/private/${k}`, data: dd }); } // eslint-disable-line no-unused-vars
    }
    await db.batch(ops);
  }
  return newId;
}

// ── publicação de resultados ─────────────────────────────────────────────────
async function loadExamBundle(examId) {
  const exam = await db.get(`exams/${examId}`);
  const stations = sortBy(await db.list('stations', { where: [['examId', '==', examId]] }), 'order');
  const checklists = {}; const feedbacks = {};
  for (const s of stations) {
    checklists[s.id] = (await db.get(`stations/${s.id}/private/checklist`)) || { objectives: [] };
    feedbacks[s.id] = (await db.get(`stations/${s.id}/private/feedback`)) || {};
  }
  const evaluations = await db.list('evaluations', { where: [['examId', '==', examId]] });
  const users = exam.studentIds?.length ? await db.getMany('users', exam.studentIds) : [];
  const students = sortBy(users.map((u) => ({ id: u.id, name: u.name, matricula: u.matricula || '' })), 'name');
  return { exam, stations, checklists, feedbacks, evaluations, students };
}

export async function publishResults(examId) {
  const b = await loadExamBundle(examId);
  const analysis = analyzeExam(b);
  const publishedAt = Date.now();
  const existing = await db.list('results', { where: [['examId', '==', examId]] });
  const keep = new Set(b.students.map((s) => `${examId}_${s.id}`));
  const ops = [
    ...existing.filter((r) => !keep.has(r.id)).map((r) => ({ op: 'del', path: `results/${r.id}` })),
    ...b.students.map((student) => ({ op: 'set', path: `results/${examId}_${student.id}`, data: buildResultDoc({ ...b, analysis, student, publishedAt }) })),
    { op: 'set', path: `exams/${examId}`, data: { published: true, publishedAt, updatedAt: publishedAt }, merge: true },
  ];
  await db.batch(ops);
  const missing = b.students.filter((s) => analysis.perStudent[s.id].done < b.stations.length).length;
  return { students: b.students.length, missing };
}

export async function unpublishResults(examId) {
  const existing = await db.list('results', { where: [['examId', '==', examId]] });
  await db.batch([
    ...existing.map((r) => ({ op: 'del', path: `results/${r.id}` })),
    { op: 'set', path: `exams/${examId}`, data: { published: false, publishedAt: null, updatedAt: Date.now() }, merge: true },
  ]);
}
