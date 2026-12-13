// Consolida avaliações de uma prova: notas por cabine, nota final, ranking e estatísticas.
// O mesmo código gera o painel do coordenador, a publicação para discentes e os dados de demonstração.
import { describe, histogram, rankOf, round2, scoreChecklist, itemRows } from './scoring.js';

/**
 * @param {{exam, stations:Array, checklists:Object, evaluations:Array, students:Array}} input
 * Só avaliações com status "submitted" entram nas contas.
 */
export function analyzeExam({ exam, stations, checklists, evaluations, students }) {
  const subs = evaluations.filter((e) => e.status === 'submitted');
  const stationIds = stations.map((s) => s.id);
  const weight = Object.fromEntries(stations.map((s) => [s.id, Number(s.weight) > 0 ? Number(s.weight) : 1]));

  const perStudent = {};
  for (const st of students) perStudent[st.id] = { perStation: {}, overall: null, done: 0, total: stationIds.length };

  const perStation = {};
  for (const s of stations) {
    const cl = checklists[s.id];
    const scores = {};
    const itemStats = {};
    for (const { entry } of itemRows(cl)) itemStats[entry.id] = { a: 0, p: 0, i: 0, n: 0 };
    for (const ev of subs.filter((e) => e.stationId === s.id)) {
      if (!perStudent[ev.studentId]) continue;
      const sc = scoreChecklist(cl, ev.answers);
      scores[ev.studentId] = sc.score10;
      perStudent[ev.studentId].perStation[s.id] = { points: sc.points, max: sc.max, score10: sc.score10, evalId: ev.id };
      for (const { entry } of itemRows(cl)) {
        const lv = ev.answers?.[entry.id]?.level;
        itemStats[entry.id].n += 1;
        if (lv) itemStats[entry.id][lv] += 1;
      }
    }
    const values = Object.values(scores);
    perStation[s.id] = { n: values.length, stats: describe(values), hist: histogram(values), scores, itemStats };
  }

  const overallScores = {};
  for (const st of students) {
    const ps = perStudent[st.id];
    const done = Object.entries(ps.perStation);
    ps.done = done.length;
    if (done.length) {
      const wsum = done.reduce((a, [sid]) => a + weight[sid], 0);
      ps.overall = round2(done.reduce((a, [sid, v]) => a + v.score10 * weight[sid], 0) / wsum);
      overallScores[st.id] = ps.overall;
    }
  }
  const ov = Object.values(overallScores);
  return {
    stationIds, perStudent, perStation,
    overall: { n: ov.length, stats: describe(ov), hist: histogram(ov), scores: overallScores },
  };
}

/** Documento results/{examId}_{studentId}: tudo que o discente vê depois da publicação. */
export function buildResultDoc({ exam, stations, checklists, feedbacks, evaluations, analysis, student, publishedAt }) {
  const ps = analysis.perStudent[student.id];
  const overallValues = Object.values(analysis.overall.scores);
  const r = ps.overall != null ? rankOf(overallValues, ps.overall) : null;
  return {
    examId: exam.id,
    studentId: student.id,
    studentName: student.name,
    examTitle: exam.title,
    examTheme: exam.theme || '',
    examDate: exam.date || '',
    publishedAt,
    showRank: exam.showRank !== false,
    overall: {
      score10: ps.overall,
      done: ps.done,
      total: ps.total,
      stats: analysis.overall.stats,
      hist: analysis.overall.hist,
      rank: r?.rank ?? null,
      n: analysis.overall.n,
      beat: r?.beat ?? null,
    },
    stations: stations.map((s) => {
      const mine = ps.perStation[s.id] || null;
      const st = analysis.perStation[s.id];
      const ev = evaluations.find((e) => e.stationId === s.id && e.studentId === student.id && e.status === 'submitted');
      const rr = mine ? rankOf(Object.values(st.scores), mine.score10) : null;
      const fb = feedbacks[s.id] || {};
      return {
        stationId: s.id,
        order: s.order ?? 0,
        title: s.title,
        theme: s.theme || '',
        room: s.room || '',
        weight: Number(s.weight) > 0 ? Number(s.weight) : 1,
        caseText: s.caseText || '',
        mine, // {points,max,score10} ou null se ainda sem avaliação
        stats: st.stats,
        hist: st.hist,
        n: st.n,
        rank: rr?.rank ?? null,
        beat: rr?.beat ?? null,
        itemStats: st.itemStats,
        checklist: checklists[s.id] || { objectives: [] },
        answers: ev?.answers || {},
        comment: ev?.comment || '',
        evaluatorName: ev?.evaluatorName || '',
        feedback: {
          solutionText: fb.solutionText || '',
          professor: fb.professor || '',
          solutionVideo: fb.solutionVideo || null,
          demoVideo: fb.demoVideo || null,
        },
      };
    }),
  };
}
