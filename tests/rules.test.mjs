// Testes das regras do Firestore e do Storage com o Emulator Suite.
// Rode com: npm run test:rules   (precisa de Java e do firebase-tools; veja o README)
import { test, before, after, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, documentId, setLogLevel,
} from 'firebase/firestore';

setLogLevel('silent'); // as negações esperadas (PERMISSION_DENIED) não precisam poluir a saída
import { ref, uploadBytes, getBytes } from 'firebase/storage';

let env;
const user = (uid, role, extra = {}) => ({ name: uid, email: `${uid}@x.test`, role, active: true, ...extra });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-osce',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (p, d) => setDoc(doc(db, p), d);
    await put('users/coord', user('coord', 'coordenador'));
    await put('users/a1', user('a1', 'avaliador'));
    await put('users/a2', user('a2', 'avaliador'));
    await put('users/aOff', user('aOff', 'avaliador', { active: false }));
    await put('users/m1', user('m1', 'modelo'));
    await put('users/s1', user('s1', 'discente'));
    await put('users/s2', user('s2', 'discente'));
    await put('users/s3', user('s3', 'discente'));
    await put('exams/E1', { title: 'Prova 1', status: 'em_andamento', studentIds: ['s1', 's2'] });
    await put('exams/E2', { title: 'Prova 2', status: 'encerrada', studentIds: ['s1'] });
    await put('stations/S1', { examId: 'E1', title: 'Cabine 1', evaluatorIds: ['a1', 'aOff'], modelIds: ['m1'] });
    await put('stations/S2', { examId: 'E1', title: 'Cabine 2', evaluatorIds: ['a2'], modelIds: [] });
    await put('stations/S3', { examId: 'E2', title: 'Cabine 3', evaluatorIds: ['a1'], modelIds: [] });
    await put('stations/S1/media/m', { type: 'image', name: 'ECG' });
    await put('stations/S1/private/checklist', { objectives: [] });
    await put('stations/S1/private/script', { qa: [] });
    await put('stations/S1/private/feedback', { text: 'resolução' });
    await put('evaluations/S1_s2', { examId: 'E1', stationId: 'S1', studentId: 's2', evaluatorId: 'a1', status: 'submitted', answers: {} });
    await put('results/E1_s1', { examId: 'E1', studentId: 's1', overall: 8 });
    await put('results/E1_s2', { examId: 'E1', studentId: 's2', overall: 7 });
  });
});
after(() => env?.cleanup());

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const evalDraft = (o = {}) => ({
  examId: 'E1', stationId: 'S1', studentId: 's1', evaluatorId: 'a1', status: 'draft', answers: {}, comment: '', points: 0, max: 3.5, score10: 0, ...o,
});

describe('usuários', () => {
  test('lê o próprio perfil, mas não o de outra pessoa', async () => {
    await assertSucceeds(getDoc(doc(as('s1'), 'users/s1')));
    await assertFails(getDoc(doc(as('s1'), 'users/s2')));
  });
  test('discente não lista usuários; coordenação lista', async () => {
    await assertFails(getDocs(collection(as('s1'), 'users')));
    await assertSucceeds(getDocs(collection(as('coord'), 'users')));
  });
  test('avaliador lista só discentes (consulta filtrada)', async () => {
    await assertSucceeds(getDocs(query(collection(as('a1'), 'users'), where('role', '==', 'discente'))));
    await assertFails(getDocs(collection(as('a1'), 'users')));
    await assertFails(getDoc(doc(as('a1'), 'users/a2')));
  });
  test('modelo não lê perfis de terceiros', async () => {
    await assertFails(getDocs(query(collection(as('m1'), 'users'), where('role', '==', 'discente'))));
  });
  test('cria o próprio perfil só como discente', async () => {
    const d = as('novo');
    await assertSucceeds(setDoc(doc(d, 'users/novo'), { name: 'Novo', email: 'n@x.test', role: 'discente', active: true, createdAt: 1 }));
    await assertFails(setDoc(doc(as('novo2'), 'users/novo2'), { name: 'X', email: 'x@x.test', role: 'coordenador', active: true }));
    await assertFails(setDoc(doc(as('novo3'), 'users/novo3'), { name: 'X', email: 'x@x.test', role: 'discente', active: true, admin: true }));
    await assertFails(setDoc(doc(as('novo4'), 'users/outro'), { name: 'X', email: 'x@x.test', role: 'discente', active: true }));
    await assertFails(setDoc(doc(anon(), 'users/anon'), { name: 'X', email: 'x@x.test', role: 'discente', active: true }));
  });
  test('edita nome, mas não papel nem situação', async () => {
    await assertSucceeds(updateDoc(doc(as('s1'), 'users/s1'), { name: 'Novo nome' }));
    await assertFails(updateDoc(doc(as('s1'), 'users/s1'), { role: 'coordenador' }));
    await assertFails(updateDoc(doc(as('a1'), 'users/a1'), { active: true, role: 'coordenador' }));
  });
  test('coordenação cria e altera papéis', async () => {
    await assertSucceeds(setDoc(doc(as('coord'), 'users/criado'), user('criado', 'avaliador')));
    await assertSucceeds(updateDoc(doc(as('coord'), 'users/s3'), { role: 'modelo' }));
    await assertSucceeds(updateDoc(doc(as('coord'), 'users/s3'), { role: 'discente' }));
  });
  test('conta desativada perde o acesso', async () => {
    await assertFails(getDocs(query(collection(as('aOff'), 'stations'), where('evaluatorIds', 'array-contains', 'aOff'))));
    await assertFails(getDoc(doc(as('aOff'), 'exams/E1')));
  });
});

describe('provas', () => {
  test('discente lê só as provas em que está inscrito', async () => {
    await assertSucceeds(getDocs(query(collection(as('s1'), 'exams'), where('studentIds', 'array-contains', 's1'))));
    await assertSucceeds(getDoc(doc(as('s1'), 'exams/E1')));
    await assertFails(getDoc(doc(as('s3'), 'exams/E1')));
    await assertFails(getDocs(query(collection(as('s3'), 'exams'), where('studentIds', 'array-contains', 's1'))));
    await assertFails(getDocs(collection(as('s1'), 'exams')));
  });
  test('avaliador e modelo leem provas (inclusive por lista de ids)', async () => {
    await assertSucceeds(getDocs(query(collection(as('a1'), 'exams'), where(documentId(), 'in', ['E1', 'E2']))));
    await assertSucceeds(getDoc(doc(as('m1'), 'exams/E1')));
  });
  test('só a coordenação escreve', async () => {
    await assertFails(setDoc(doc(as('a1'), 'exams/X'), { title: 'x', studentIds: [] }));
    await assertFails(updateDoc(doc(as('s1'), 'exams/E1'), { title: 'x' }));
    await assertSucceeds(setDoc(doc(as('coord'), 'exams/X'), { title: 'x', status: 'rascunho', studentIds: [] }));
  });
});

describe('cabines e conteúdo restrito', () => {
  test('avaliador vê só as cabines dele', async () => {
    await assertSucceeds(getDocs(query(collection(as('a1'), 'stations'), where('evaluatorIds', 'array-contains', 'a1'))));
    await assertFails(getDocs(query(collection(as('a1'), 'stations'), where('evaluatorIds', 'array-contains', 'a2'))));
    await assertFails(getDoc(doc(as('a1'), 'stations/S2')));
    await assertFails(getDocs(collection(as('a1'), 'stations')));
  });
  test('modelo vê só a cabine dele', async () => {
    await assertSucceeds(getDocs(query(collection(as('m1'), 'stations'), where('modelIds', 'array-contains', 'm1'))));
    await assertFails(getDoc(doc(as('m1'), 'stations/S2')));
  });
  test('discente não lê cabines', async () => {
    await assertFails(getDoc(doc(as('s1'), 'stations/S1')));
  });
  test('documentos: coordenação e avaliador da cabine', async () => {
    await assertSucceeds(getDocs(collection(as('a1'), 'stations/S1/media')));
    await assertFails(getDocs(collection(as('a2'), 'stations/S1/media')));
    await assertFails(getDocs(collection(as('m1'), 'stations/S1/media')));
    await assertFails(getDocs(collection(as('s1'), 'stations/S1/media')));
    await assertSucceeds(getDocs(collection(as('coord'), 'stations/S1/media')));
  });
  test('arquivos em partes (sem Storage): coordenação grava; avaliador da cabine lê; demais não', async () => {
    const part = { i: 0, d: 'QUJD' };
    await assertSucceeds(setDoc(doc(as('coord'), 'stations/S1/files/f1/parts/000'), part));
    await assertSucceeds(getDoc(doc(as('a1'), 'stations/S1/files/f1/parts/000')));
    await assertSucceeds(getDocs(collection(as('a1'), 'stations/S1/files/f1/parts')));
    await assertFails(getDoc(doc(as('a2'), 'stations/S1/files/f1/parts/000')));
    await assertFails(getDoc(doc(as('m1'), 'stations/S1/files/f1/parts/000')));
    await assertFails(getDoc(doc(as('s1'), 'stations/S1/files/f1/parts/000')));
    await assertFails(setDoc(doc(as('a1'), 'stations/S1/files/f1/parts/001'), part));
    await assertFails(setDoc(doc(as('coord'), 'stations/S1/files/f1/parts/002'), { i: 2, d: 'x'.repeat(950001) }));
    await assertFails(setDoc(doc(as('coord'), 'stations/S1/files/f1/parts/003'), { i: 3, d: 'QUJD', extra: 1 }));
    await assertSucceeds(deleteDoc(doc(as('coord'), 'stations/S1/files/f1/parts/000')));
    await assertFails(deleteDoc(doc(as('a1'), 'stations/S1/files/f1/parts/000')));
  });
  test('checklist só para avaliador da cabine; roteiro só para o modelo; resolução só coordenação', async () => {
    await assertSucceeds(getDoc(doc(as('a1'), 'stations/S1/private/checklist')));
    await assertFails(getDoc(doc(as('a2'), 'stations/S1/private/checklist')));
    await assertFails(getDoc(doc(as('m1'), 'stations/S1/private/checklist')));
    await assertSucceeds(getDoc(doc(as('m1'), 'stations/S1/private/script')));
    await assertFails(getDoc(doc(as('a1'), 'stations/S1/private/script')));
    await assertFails(getDoc(doc(as('a1'), 'stations/S1/private/feedback')));
    await assertFails(getDoc(doc(as('m1'), 'stations/S1/private/feedback')));
    await assertFails(getDoc(doc(as('s1'), 'stations/S1/private/feedback')));
    for (const d of ['checklist', 'script', 'feedback']) await assertSucceeds(getDoc(doc(as('coord'), `stations/S1/private/${d}`)));
  });
  test('só a coordenação edita cabines e conteúdo', async () => {
    await assertFails(updateDoc(doc(as('a1'), 'stations/S1'), { title: 'x' }));
    await assertFails(setDoc(doc(as('a1'), 'stations/S1/private/checklist'), { objectives: [] }));
    await assertFails(setDoc(doc(as('m1'), 'stations/S1/private/script'), { qa: [] }));
    await assertSucceeds(setDoc(doc(as('coord'), 'stations/S1/private/script'), { qa: [] }));
  });
});

describe('avaliações', () => {
  test('avaliador cria e atualiza rascunho da própria cabine', async () => {
    const d = as('a1');
    await assertSucceeds(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft()));
    await assertSucceeds(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft({ answers: { i1: { level: 'a' } } })));
  });
  test('envia (draft → submitted) e depois não consegue alterar', async () => {
    const d = as('a1');
    await assertSucceeds(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft({ status: 'submitted', submittedAt: 1 })));
    await assertFails(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft({ status: 'draft' })));
    await assertFails(updateDoc(doc(d, 'evaluations/S1_s2'), { comment: 'mudei' }));
    await assertSucceeds(updateDoc(doc(as('coord'), 'evaluations/S1_s2'), { comment: 'revisado' }));
  });
  test('bloqueia cabine alheia, discente fora da prova, id errado, avaliador falso e prova encerrada', async () => {
    const d = as('a1');
    await assertFails(setDoc(doc(d, 'evaluations/S2_s1'), evalDraft({ stationId: 'S2' })));
    await assertFails(setDoc(doc(d, 'evaluations/S1_s3'), evalDraft({ studentId: 's3' })));
    await assertFails(setDoc(doc(d, 'evaluations/qualquer'), evalDraft()));
    await assertFails(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft({ evaluatorId: 'a2' })));
    await assertFails(setDoc(doc(d, 'evaluations/S3_s1'), evalDraft({ stationId: 'S3', examId: 'E2' })));
    await assertFails(setDoc(doc(d, 'evaluations/S1_s1'), evalDraft({ examId: 'E2' })));
    await assertFails(setDoc(doc(as('s1'), 'evaluations/S1_s1'), evalDraft({ evaluatorId: 's1' })));
    await assertFails(setDoc(doc(as('aOff'), 'evaluations/S1_s1'), evalDraft({ evaluatorId: 'aOff' })));
  });
  test('consultas de avaliação por cabine e por avaliador', async () => {
    await assertSucceeds(getDocs(query(collection(as('a1'), 'evaluations'), where('stationId', '==', 'S1'))));
    await assertFails(getDocs(query(collection(as('a1'), 'evaluations'), where('stationId', '==', 'S2'))));
    await assertSucceeds(getDocs(query(collection(as('a1'), 'evaluations'), where('evaluatorId', '==', 'a1'))));
    await assertFails(getDocs(query(collection(as('a1'), 'evaluations'), where('evaluatorId', '==', 'a2'))));
    await assertFails(getDocs(collection(as('a1'), 'evaluations')));
    await assertFails(getDocs(query(collection(as('s1'), 'evaluations'), where('studentId', '==', 's1'))));
    await assertSucceeds(getDocs(query(collection(as('coord'), 'evaluations'), where('examId', '==', 'E1'))));
  });
  test('ler uma avaliação que ainda não existe não dá erro para o avaliador da cabine', async () => {
    await assertSucceeds(getDoc(doc(as('a1'), 'evaluations/S1_naoexiste')));
    await assertFails(getDoc(doc(as('a2'), 'evaluations/S1_s2')));
  });
  test('coordenação apaga', async () => {
    await assertSucceeds(deleteDoc(doc(as('coord'), 'evaluations/S1_s1')));
    await assertFails(deleteDoc(doc(as('a1'), 'evaluations/S1_s2')));
  });
});

describe('resultados publicados', () => {
  test('discente lê só o próprio resultado', async () => {
    await assertSucceeds(getDocs(query(collection(as('s1'), 'results'), where('studentId', '==', 's1'))));
    await assertSucceeds(getDoc(doc(as('s1'), 'results/E1_s1')));
    await assertFails(getDoc(doc(as('s1'), 'results/E1_s2')));
    await assertFails(getDocs(query(collection(as('s2'), 'results'), where('studentId', '==', 's1'))));
    await assertFails(getDocs(collection(as('s1'), 'results')));
  });
  test('avaliador não lê resultados; só a coordenação escreve', async () => {
    await assertFails(getDoc(doc(as('a1'), 'results/E1_s1')));
    await assertFails(setDoc(doc(as('s1'), 'results/E1_s1'), { studentId: 's1', overall: 10 }));
    await assertSucceeds(setDoc(doc(as('coord'), 'results/E1_s1'), { examId: 'E1', studentId: 's1', overall: 9 }));
    await assertSucceeds(getDocs(query(collection(as('coord'), 'results'), where('examId', '==', 'E1'))));
  });
});

describe('storage', () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  const st = (uid) => (uid ? env.authenticatedContext(uid).storage() : env.unauthenticatedContext().storage());
  test('coordenação envia; discente e avaliador não', async () => {
    await assertSucceeds(uploadBytes(ref(st('coord'), 'osce/E1/S1/a.png'), png, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(st('s1'), 'osce/E1/S1/b.png'), png, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(st('a1'), 'osce/E1/S1/c.png'), png, { contentType: 'image/png' }));
    await assertFails(uploadBytes(ref(st(null), 'osce/E1/S1/d.png'), png, { contentType: 'image/png' }));
  });
  test('só tipos de mídia aceitos', async () => {
    await assertSucceeds(uploadBytes(ref(st('coord'), 'osce/E1/S1/a.wav'), png, { contentType: 'audio/wav' }));
    await assertFails(uploadBytes(ref(st('coord'), 'osce/E1/S1/x.html'), png, { contentType: 'text/html' }));
    await assertFails(uploadBytes(ref(st('coord'), 'fora/x.png'), png, { contentType: 'image/png' }));
  });
  test('qualquer pessoa autenticada lê; anônimo não', async () => {
    await assertSucceeds(getBytes(ref(st('s1'), 'osce/E1/S1/a.png')));
    await assertFails(getBytes(ref(st(null), 'osce/E1/S1/a.png')));
  });
});
