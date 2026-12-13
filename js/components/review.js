// Modal para ver (e, para a coordenação, corrigir/reabrir) uma avaliação enviada.
import { html, useState, useMemo } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import { Modal, Button, Icon, Badge, Loading, ErrorState, Field, Textarea, useDoc, useAsync, toast, confirmDialog } from '../lib/ui.js';
import { ChecklistView } from './checklist.js';
import { printSheet } from './sheet.js';
import { scoreChecklist } from '../lib/scoring.js';
import { fmtScore, fmtPts, fmtDateTime } from '../lib/util.js';

export function EvaluationReview({ evaluation, onClose, isCoord }) {
  const cl = useDoc(`stations/${evaluation.stationId}/private/checklist`);
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState(evaluation.answers || {});
  const [comment, setComment] = useState(evaluation.comment || '');
  const [busy, setBusy] = useState(false);
  const score = useMemo(() => (cl.data ? scoreChecklist(cl.data, answers) : null), [cl.data, answers]);
  const path = `evaluations/${evaluation.id}`;

  async function printFilled() {
    const [exam, station] = await Promise.all([db.get(`exams/${evaluation.examId}`).catch(() => null), db.get(`stations/${evaluation.stationId}`).catch(() => null)]);
    printSheet({ exam, station: station || { title: evaluation.stationTitle }, student: { name: evaluation.studentName }, evaluator: { name: evaluation.evaluatorName }, checklist: cl.data, answers, comment });
  }
  async function save() {
    setBusy(true);
    try {
      await db.set(path, { ...evaluation, answers, comment, points: score.points, max: score.max, score10: score.score10, updatedAt: Date.now() });
      toast('Avaliação corrigida.');
      setEditing(false); onClose(true);
    } catch (e) { toast(await errMsg(e), { tone: 'bad' }); } finally { setBusy(false); }
  }
  async function reopen() {
    const ok = await confirmDialog({
      title: 'Reabrir esta avaliação?', icon: 'lock-open', tone: 'primary', confirmLabel: 'Reabrir avaliação',
      message: `A nota deixa de contar nas estatísticas até o avaliador enviar de novo. ${evaluation.evaluatorName || 'O avaliador'} poderá editar o checklist.`,
    });
    if (!ok) return;
    try { await db.set(path, { ...evaluation, status: 'draft', updatedAt: Date.now() }); toast('Avaliação reaberta para o avaliador.'); onClose(true); }
    catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
  }
  async function remove() {
    const ok = await confirmDialog({
      title: 'Excluir esta avaliação?', icon: 'trash-2', tone: 'danger', confirmLabel: 'Excluir avaliação',
      message: `${evaluation.studentName} ficará sem nota nesta cabine até ser avaliado de novo. Não dá para desfazer.`,
    });
    if (!ok) return;
    try { await db.del(path); toast('Avaliação excluída.'); onClose(true); } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
  }

  return html`<${Modal} size="xl" title=${evaluation.studentName} icon="clipboard-check" onClose=${() => onClose(false)}
    footer=${isCoord && html`${editing
      ? html`<${Button} variant="ghost" onClick=${() => { setEditing(false); setAnswers(evaluation.answers || {}); setComment(evaluation.comment || ''); }}>Cancelar edição<//><${Button} loading=${busy} icon="save" onClick=${save}>Salvar correção<//>`
      : html`<${Button} variant="danger" icon="trash-2" onClick=${remove}>Excluir<//><${Button} variant="ghost" icon="lock-open" onClick=${reopen}>Reabrir para o avaliador<//><${Button} variant="soft" icon="pencil" onClick=${() => setEditing(true)}>Corrigir marcações<//>`}`}>
    <div class="row" style=${{ marginBottom: '14px', gap: '14px' }}>
      <${Badge} tone="lav">${evaluation.stationTitle}<//>
      <span class="muted small">Avaliador: ${evaluation.evaluatorName || '—'}, enviada em ${fmtDateTime(evaluation.submittedAt)}</span>
      ${cl.data && html`<${Button} variant="soft" size="sm" icon="printer" onClick=${printFilled}>Imprimir ficha<//>`}
      ${score && html`<strong class="num" style=${{ marginLeft: 'auto' }}>Nota ${fmtScore(score.score10)} <span class="muted small">(${fmtPts(score.points)}/${fmtPts(score.max)} pt)</span></strong>`}
    </div>
    ${cl.loading ? html`<${Loading} />` : cl.error ? html`<${ErrorState} error=${cl.error} />` : html`
      <${ChecklistView} checklist=${cl.data} answers=${answers} mode=${editing ? 'live' : 'review'} compact=${editing} onChange=${(id, v) => setAnswers({ ...answers, [id]: v })} />
      <div style=${{ marginTop: '14px' }}>${editing
    ? html`<${Field} label="Comentário do avaliador"><${Textarea} value=${comment} onInput=${(e) => setComment(e.target.value)} /><//>`
    : comment && html`<div class="form-info"><${Icon} name="message-square-quote" size=${18} /><span>${comment}</span></div>`}</div>`}
  <//>`;
}
