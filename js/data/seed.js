// Dados fictícios do modo demonstração. Nada aqui vai para o Firebase.
// Inclui o caso "Taquicardia ventricular com pulso" (checklist igual ao modelo em papel)
// e uma prova já publicada para mostrar o que o discente enxerga.
import { autoLevel, itemRows, scoreChecklist } from '../lib/scoring.js';
import { analyzeExam, buildResultDoc } from '../lib/results.js';

export const DEMO_PASSWORD = 'demo123';
export const DEMO_LOGINS = [
  { role: 'coordenador', email: 'coord@demo.osce', label: 'Coordenação', hint: 'Cria provas, cabines e publica notas' },
  { role: 'avaliador', email: 'avaliador1@demo.osce', label: 'Avaliador', hint: 'Marca o checklist e apresenta exames' },
  { role: 'modelo', email: 'modelo1@demo.osce', label: 'Modelo', hint: 'Vê só o roteiro do paciente simulado' },
  { role: 'discente', email: 'aluno01@demo.osce', label: 'Discente', hint: 'Vê nota, estatísticas e resolução' },
];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

// ── modelos de cabine ────────────────────────────────────────────────────────
const sub = (id, text) => ({ id, text });
const P = { a: 0.5, p: 0.25, i: 0 };

const SPEC_TV = {
  key: 'tv',
  title: 'Taquicardia ventricular com pulso',
  theme: 'Emergência • Arritmias',
  specialty: 'Emergência',
  durationMin: 7,
  caseText: 'Você está de plantão na emergência, e atendeu seu João pela manhã, paciente de 72 anos, obeso, com sensação de tontura e mal-estar. Ele está na sala de espera, aguardando o atendimento. Você estava indo para o almoço, quando a neta de seu João te puxa pelo braço dizendo que ele havia desmaiado e que estava respirando “estranho”. Ela gritava o tempo todo: “Dr., ele está morrendo… Dr., ele está morrendo”.',
  instructions: 'O tempo total da estação é de 7 minutos.\n\nO paciente não deve ser encostado sem permissão; ao necessitar de exame físico, SOLICITE ao examinador.',
  checklist: [{
    id: 'o1', title: 'REALIZAR O ATENDIMENTO.',
    entries: [
      { id: 'c1', kind: 'item', text: 'Avalia o nível de consciência', pts: P, partial: true, thresholds: { a: 3, p: 1 },
        subtasks: [sub('s1', 'Chama o paciente em voz alta / pergunta o nome'), sub('s2', 'Estimula o paciente (toque nos ombros)'), sub('s3', 'Avalia orientação (tempo e espaço)'), sub('s4', 'Avalia pupilas ou escala de Glasgow')],
        desc: { a: 'Pergunta 3 ou 4 itens.', p: 'Pergunta sobre 1 ou 2 itens.', i: 'Não investiga item algum.' } },
      { id: 'c2', kind: 'item', text: 'Leva o paciente para sala de emergência', pts: P, partial: false,
        desc: { a: 'Leva o paciente para sala de emergência.', p: '', i: 'Não realiza o item de desempenho.' } },
      { id: 'c3', kind: 'item', text: 'Chama por ajuda (e solicita “carrinho de parada”)', pts: P, partial: true, thresholds: { a: 2, p: 1 },
        subtasks: [sub('s1', 'Chama por ajuda'), sub('s2', 'Solicita o carrinho de parada')],
        desc: { a: 'Chama por ajuda e solicita carrinho de parada.', p: 'Apenas chama por ajuda OU solicita carrinho de parada.', i: 'Não realiza o item de desempenho.' } },
      { id: 'c4', kind: 'item', text: 'Checa respiração e pulso por 5–10 segundos', pts: P, partial: true, thresholds: { a: 3, p: 1 },
        subtasks: [sub('s1', 'Checa a respiração'), sub('s2', 'Checa o pulso (carotídeo)'), sub('s3', 'Mantém o tempo de 5 a 10 segundos')],
        desc: { a: 'Checa respiração e pulso simultaneamente por 5–10 segundos.', p: 'Checa apenas um dos dois ou fora do tempo.', i: 'Não realiza o item de desempenho.' } },
      { id: 'c5', kind: 'item', text: 'Realiza ou verbaliza a realização do MOVE (monitoramento, oxigênio, veia e exames)', pts: P, partial: true, thresholds: { a: 4, p: 1 },
        subtasks: [sub('s1', 'Monitor cardíaco, oximetria de pulso, aferição de PA, FC, FR e temperatura'), sub('s2', 'Oferta de oxigenoterapia conforme necessidade do paciente'), sub('s3', 'Punção de acesso venoso periférico'), sub('s4', 'Solicitação de ECG e exames')],
        desc: { a: 'Verbaliza ou realiza o monitoramento, inicia oxigenação e realiza acesso venoso calibroso, além da solicitação de exames (ECG).', p: 'Realiza parcialmente o item proposto.', i: 'Não realiza o item de desempenho.' } },
      { id: 'b1', kind: 'banner', text: 'SE SOLICITAR O ELETROCARDIOGRAMA', action: 'ENTREGAR O ANEXO 01 DO CASO 01', mediaKeys: ['ecg'] },
      { id: 'c51', kind: 'item', sub: true, text: 'Identifica o ritmo: TV monomórfica com pulso', pts: P, partial: true,
        desc: { a: 'Identifica corretamente o item proposto.', p: 'Identifica parcialmente o item proposto.', i: 'Não identifica corretamente o item proposto.' } },
      { id: 'c52', kind: 'item', sub: true, text: 'Identifica necessidade de cardioversão sincronizada com 100 J', pts: P, partial: true,
        desc: { a: 'Realiza corretamente o item proposto.', p: 'Identifica a necessidade de cardioversão, mas não sincroniza ou não identifica a voltagem correta.', i: 'Não identifica corretamente o item proposto.' } },
    ],
  }],
  media: [
    { key: 'ecg', type: 'image', name: 'Anexo 01 do caso', examName: 'Eletrocardiograma', showAs: 'name', trigger: 'Se solicitar o eletrocardiograma',
      file: { url: 'assets/demo/ecg-tv.svg', contentType: 'image/svg+xml', name: 'ecg-tv.svg' } },
    { key: 'vit', type: 'vitals', name: 'Monitor multiparamétrico', examName: 'Sinais vitais', showAs: 'exam', trigger: 'Se aferir sinais vitais ou monitorizar',
      vitals: { fc: '176', pas: '88', pad: '56', fr: '26', spo2: '90', temp: '36,3', rhythm: 'Taquicardia regular de QRS largo', glic: '184', wave: true } },
    { key: 'aud', type: 'audio', name: 'Respiração do paciente', examName: 'Ausculta respiratória', showAs: 'exam', trigger: 'Se auscultar o tórax',
      file: { url: 'assets/demo/respiracao.wav', contentType: 'audio/wav', name: 'respiracao.wav' }, loop: true },
    { key: 'fis', type: 'text', name: 'Exame físico', examName: 'Exame físico', showAs: 'exam', trigger: 'Se solicitar exame físico',
      text: { title: 'Exame físico', body: 'Regular estado geral, pálido, sudoreico, torporoso (Glasgow 13).\nPulso carotídeo presente, rápido e regular. Pulsos periféricos finos.\nPA 88 × 56 mmHg. Extremidades frias, enchimento capilar 4 s.\nAusculta pulmonar: murmúrio vesicular presente bilateralmente, sem ruídos adventícios.\nAbdome e neurológico sem outras alterações.' } },
    { key: 'lab', type: 'lab', name: 'Eletrólitos e função renal', examName: 'Eletrólitos e função renal', showAs: 'exam', trigger: 'Se solicitar exames laboratoriais',
      lab: { title: 'Função renal e eletrólitos', material: 'Soro', patient: { name: 'João S.', age: '72 anos', sex: 'M' }, collected: 'Hoje, 11:42', requester: 'Plantão da emergência', notes: '',
        rows: [
          { id: 'r1', name: 'Ureia', value: '52', unit: 'mg/dL', min: '15', max: '45' }, { id: 'r2', name: 'Creatinina', value: '1,4', unit: 'mg/dL', min: '0,6', max: '1,3' },
          { id: 'r3', name: 'Sódio', value: '138', unit: 'mEq/L', min: '135', max: '145' }, { id: 'r4', name: 'Potássio', value: '3,2', unit: 'mEq/L', min: '3,5', max: '5,0' },
          { id: 'r5', name: 'Magnésio', value: '1,4', unit: 'mg/dL', min: '1,6', max: '2,6' }, { id: 'r6', name: 'Glicemia', value: '184', unit: 'mg/dL', min: '70', max: '99', ref: '70 a 99 (jejum)' } ] } },
  ],
  script: {
    persona: { name: 'Júlia', age: '16 anos', role: 'Neta do paciente (acompanhante)', summary: 'Está muito assustada. Chegou correndo, gritando por ajuda e puxando o médico pelo braço.' },
    behavior: 'Comece gritando: “Dr., ele está morrendo… Dr., ele está morrendo!”. Colabore com qualquer pedido de ajuda. Se o candidato pedir que você saia da sala, obedeça chorando. Só dê informações quando perguntarem — e responda de forma curta, atropelada.',
    categories: [
      { id: 'q1', title: 'O que aconteceu', qa: [
        { id: 'a1', q: 'O que aconteceu?', a: 'Ele estava sentado esperando, falou que estava tonto e caiu! Está respirando estranho, parece que está sufocando!' },
        { id: 'a2', q: 'Há quanto tempo ele desmaiou?', a: 'Agora mesmo! Uns dois minutos, no máximo!' },
        { id: 'a3', q: 'Ele bateu a cabeça ou teve convulsão?', a: 'Não bateu a cabeça, a gente segurou. Não tremeu nem nada.' } ] },
      { id: 'q2', title: 'Antes do desmaio', qa: [
        { id: 'a4', q: 'Ele reclamou de alguma coisa antes?', a: 'Disse que o coração estava “disparado” e que estava passando mal desde cedo.' },
        { id: 'a5', q: 'Teve dor no peito ou falta de ar?', a: 'Ele falou de um aperto, mas não sei se era no peito.' } ] },
      { id: 'q3', title: 'Antecedentes e medicações', qa: [
        { id: 'a6', q: 'Ele tem alguma doença?', a: 'Pressão alta, diabetes e já colocou um stent no coração, faz uns três anos.' },
        { id: 'a7', q: 'Quais remédios ele toma?', a: 'Losartana, metformina, AAS e um da gordura. Não sei se tomou hoje.' },
        { id: 'a8', q: 'Alergia a algum remédio?', a: 'Nenhuma que eu saiba.' },
        { id: 'a9', q: 'Ele fuma ou bebe?', a: 'Fumou muito, mas parou há uns dez anos.' } ] },
    ],
  },
  feedback: {
    professor: 'Prof. Dr. Henrique Salles',
    solutionText: '**Diagnóstico:** taquicardia ventricular monomórfica **com pulso**, instável (hipotensão, rebaixamento do nível de consciência).\n\n**Condução esperada:**\n- Avaliar consciência e responsividade; chamar ajuda e pedir o carrinho de parada/desfibrilador.\n- Levar à sala de emergência e checar respiração e pulso por 5–10 s.\n- MOVE: monitorizar, oferecer O₂ se SatO₂ < 94%, acesso venoso calibroso, ECG de 12 derivações e exames.\n- ECG: ritmo regular de QRS largo, FC > 150 bpm → TV monomórfica.\n- Instabilidade hemodinâmica → **cardioversão elétrica sincronizada com 100 J**, com sedação se possível.\n\n**Erros comuns:** desfibrilar sem sincronismo, iniciar amiodarona em paciente instável e esquecer de corrigir potássio e magnésio.',
  },
};

const SPEC_SCA = {
  key: 'sca',
  title: 'Dor torácica — síndrome coronariana aguda',
  theme: 'Cardiologia • Dor torácica',
  specialty: 'Cardiologia',
  durationMin: 7,
  caseText: 'Dona Maria, 58 anos, hipertensa e dislipidêmica, chega ao pronto-atendimento com dor no peito há 40 minutos, iniciada em repouso. Você é o(a) médico(a) responsável. Realize a anamnese direcionada, solicite os exames necessários e inicie a conduta inicial.',
  instructions: 'O tempo total da estação é de 7 minutos.\n\nPara exame físico ou resultados de exames, SOLICITE ao examinador.',
  checklist: [
    { id: 'o1', title: 'REALIZAR ANAMNESE DIRIGIDA.', entries: [
      { id: 'a1', kind: 'item', text: 'Caracteriza a dor torácica', pts: { a: 1, p: 0.5, i: 0 }, partial: true, thresholds: { a: 5, p: 2 },
        subtasks: [sub('s1', 'Início e duração'), sub('s2', 'Localização'), sub('s3', 'Tipo (aperto, opressão, queimação)'), sub('s4', 'Irradiação'), sub('s5', 'Intensidade'), sub('s6', 'Fatores de melhora ou piora')],
        desc: { a: 'Pergunta 5 ou 6 itens.', p: 'Pergunta de 2 a 4 itens.', i: 'Pergunta 0 ou 1 item.' } },
      { id: 'a2', kind: 'item', text: 'Investiga sintomas associados', pts: { a: 1, p: 0.5, i: 0 }, partial: true, thresholds: { a: 3, p: 1 },
        subtasks: [sub('s1', 'Náuseas ou vômitos'), sub('s2', 'Sudorese'), sub('s3', 'Dispneia'), sub('s4', 'Síncope ou pré-síncope')],
        desc: { a: 'Pergunta 3 ou 4 sintomas.', p: 'Pergunta 1 ou 2 sintomas.', i: 'Não investiga.' } },
      { id: 'a3', kind: 'item', text: 'Investiga fatores de risco e antecedentes', pts: { a: 1, p: 0.5, i: 0 }, partial: true, thresholds: { a: 4, p: 2 },
        subtasks: [sub('s1', 'Hipertensão e diabetes'), sub('s2', 'Tabagismo'), sub('s3', 'Dislipidemia'), sub('s4', 'História familiar precoce'), sub('s5', 'Medicações em uso e alergias')],
        desc: { a: 'Investiga 4 ou mais itens.', p: 'Investiga 2 ou 3 itens.', i: 'Investiga 0 ou 1 item.' } },
    ] },
    { id: 'o2', title: 'CONDUZIR O CASO.', entries: [
      { id: 'a4', kind: 'item', text: 'Solicita ECG em até 10 minutos da chegada', pts: { a: 1, p: 0.5, i: 0 }, partial: false,
        desc: { a: 'Solicita o ECG precocemente.', p: '', i: 'Não solicita ou solicita tardiamente.' } },
      { id: 'b1', kind: 'banner', text: 'SE SOLICITAR O ECG', action: 'ENTREGAR O ANEXO 01', mediaKeys: ['ecg'] },
      { id: 'a41', kind: 'item', sub: true, text: 'Identifica supra de ST em parede inferior (IAMCSST)', pts: { a: 1, p: 0.5, i: 0 }, partial: true,
        desc: { a: 'Identifica supra de ST e a parede acometida.', p: 'Identifica supra de ST, mas não a parede.', i: 'Não identifica.' } },
      { id: 'a5', kind: 'item', text: 'Prescreve a terapia inicial', pts: { a: 1, p: 0.5, i: 0 }, partial: true, thresholds: { a: 3, p: 1 },
        subtasks: [sub('s1', 'AAS 200–300 mg mastigado'), sub('s2', 'Segundo antiagregante (ticagrelor/clopidogrel)'), sub('s3', 'Anticoagulação (heparina)'), sub('s4', 'Analgesia / O₂ se SatO₂ < 90%')],
        desc: { a: 'Prescreve 3 ou mais itens.', p: 'Prescreve 1 ou 2 itens.', i: 'Não prescreve.' } },
      { id: 'a6', kind: 'item', text: 'Indica reperfusão (ICP primária ou trombolítico)', pts: { a: 1, p: 0.5, i: 0 }, partial: true,
        desc: { a: 'Indica reperfusão e o prazo adequado.', p: 'Indica reperfusão sem prazo.', i: 'Não indica.' } },
      { id: 'b2', kind: 'banner', text: 'SE SOLICITAR TROPONINA', action: 'ENTREGAR O ANEXO 02', mediaKeys: ['lab'] },
    ] },
    { id: 'o3', title: 'COMUNICAR-SE COM A PACIENTE.', entries: [
      { id: 'a7', kind: 'item', text: 'Comunica diagnóstico e conduta com clareza e empatia', pts: { a: 1, p: 0.5, i: 0 }, partial: true, thresholds: { a: 4, p: 2 },
        subtasks: [sub('s1', 'Apresenta-se e confirma o nome'), sub('s2', 'Usa linguagem acessível'), sub('s3', 'Explica o diagnóstico e o plano'), sub('s4', 'Pergunta se há dúvidas')],
        desc: { a: 'Realiza 4 itens.', p: 'Realiza 2 ou 3 itens.', i: 'Realiza 0 ou 1 item.' } },
    ] },
  ],
  media: [
    { key: 'ecg', type: 'text', name: 'Anexo 01 — ECG', examName: 'Eletrocardiograma', showAs: 'name', trigger: 'Se solicitar o ECG',
      text: { title: 'Laudo do ECG', body: 'Ritmo sinusal, FC 92 bpm.\nSupradesnivelamento do segmento ST em DII, DIII e aVF, com infradesnivelamento especular em DI e aVL.\nOndas Q incipientes em DIII.' } },
    { key: 'lab', type: 'lab', name: 'Marcadores cardíacos', examName: 'Troponina e marcadores', showAs: 'exam', trigger: 'Se solicitar troponina',
      lab: { title: 'Marcadores cardíacos', material: 'Soro', patient: { name: 'Maria L.', age: '58 anos', sex: 'F' }, collected: 'Hoje, 09:15', requester: 'Pronto-atendimento', notes: 'Coleta com 45 min do início da dor.',
        rows: [
          { id: 'r1', name: 'Troponina I ultrassensível', value: '0,38', unit: 'ng/mL', min: '', max: '0,04' }, { id: 'r2', name: 'CK-MB (massa)', value: '7,2', unit: 'ng/mL', min: '', max: '5' },
          { id: 'r3', name: 'CPK total', value: '180', unit: 'U/L', min: '30', max: '200' } ] } },
    { key: 'vit', type: 'vitals', name: 'Sinais vitais', examName: 'Sinais vitais', showAs: 'exam', trigger: 'Se aferir sinais vitais',
      vitals: { fc: '92', pas: '150', pad: '90', fr: '20', spo2: '96', temp: '36,6', rhythm: 'Sinusal', glic: '', wave: true } },
  ],
  script: {
    persona: { name: 'Maria', age: '58 anos', role: 'Paciente — professora aposentada', summary: 'Ansiosa, com medo de estar infartando. Fala com clareza, mas coloca a mão no peito com frequência.' },
    behavior: 'Mostre desconforto (mão no peito, respiração um pouco curta). Responda apenas ao que for perguntado. Se o candidato explicar bem o diagnóstico, demonstre alívio; se usar termos técnicos, peça para explicar de novo.',
    categories: [
      { id: 'q1', title: 'Característica da dor', qa: [
        { id: 'a1', q: 'Quando começou a dor?', a: 'Faz uns quarenta minutos. Eu estava sentada vendo televisão.' },
        { id: 'a2', q: 'Onde dói?', a: 'No meio do peito, atrás do osso.' },
        { id: 'a3', q: 'Como é a dor?', a: 'Um aperto forte, como se tivesse uma pedra em cima do peito.' },
        { id: 'a4', q: 'A dor vai para algum lugar?', a: 'Vai para o braço esquerdo e para a mandíbula.' },
        { id: 'a5', q: 'De 0 a 10, qual a intensidade?', a: 'Uns oito.' },
        { id: 'a6', q: 'Melhora ou piora com algo?', a: 'Não melhora com nada. Tomei um antiácido e não adiantou.' } ] },
      { id: 'q2', title: 'Sintomas associados', qa: [
        { id: 'a7', q: 'Sentiu enjoo, suor ou falta de ar?', a: 'Estou suando frio e senti enjoo. Um pouco de falta de ar também.' },
        { id: 'a8', q: 'Chegou a desmaiar?', a: 'Não, mas senti a vista escurecer por um instante.' } ] },
      { id: 'q3', title: 'Antecedentes e hábitos', qa: [
        { id: 'a9', q: 'Tem pressão alta ou diabetes?', a: 'Pressão alta há 15 anos. Diabetes, não.' },
        { id: 'a10', q: 'Fuma?', a: 'Fumei dos 20 aos 45 anos, parei.' },
        { id: 'a11', q: 'Casos de problema do coração na família?', a: 'Meu pai morreu de infarto aos 52 anos.' },
        { id: 'a12', q: 'Quais remédios usa?', a: 'Losartana e sinvastatina. Sem alergias.' } ] },
    ],
  },
  feedback: {
    professor: 'Profa. Dra. Marina Azevedo',
    solutionText: '**Diagnóstico:** infarto agudo do miocárdio com supradesnivelamento de ST (parede inferior).\n\n**Pontos-chave:**\n- Dor típica (aperto retroesternal com irradiação), sintomas autonômicos e fatores de risco (HAS, ex-tabagista, história familiar precoce).\n- ECG em até **10 minutos** da chegada; troponina não deve atrasar a reperfusão.\n- Terapia inicial: AAS 200–300 mg, segundo antiagregante, anticoagulação e analgesia se necessário.\n- Reperfusão: **ICP primária** em até 90 min (ou trombolítico em até 30 min se ICP indisponível).',
  },
};

const SPEC_ASMA = {
  key: 'asma',
  title: 'Crise asmática grave',
  theme: 'Pneumologia • Dispneia',
  specialty: 'Pneumologia',
  durationMin: 7,
  caseText: 'Larissa, 19 anos, com história de asma desde a infância, chega ao pronto-socorro com falta de ar intensa e tosse há 6 horas, sem melhora após várias doses da “bombinha”. Realize o atendimento inicial.',
  instructions: 'O tempo total da estação é de 7 minutos.\n\nPara exame físico ou resultados de exames, SOLICITE ao examinador.',
  checklist: [{
    id: 'o1', title: 'ATENDER A CRISE ASMÁTICA.',
    entries: [
      { id: 'r1', kind: 'item', text: 'Avalia gravidade e vias aéreas (ABC)', pts: P, partial: true, thresholds: { a: 3, p: 1 },
        subtasks: [sub('s1', 'Avalia fala (frases curtas?)'), sub('s2', 'Avalia uso de musculatura acessória'), sub('s3', 'Avalia nível de consciência'), sub('s4', 'Ausculta o tórax')],
        desc: { a: 'Avalia 3 ou 4 itens.', p: 'Avalia 1 ou 2 itens.', i: 'Não avalia.' } },
      { id: 'r2', kind: 'item', text: 'Monitoriza e oferece oxigênio', pts: P, partial: true, thresholds: { a: 2, p: 1 },
        subtasks: [sub('s1', 'Monitorização e oximetria'), sub('s2', 'O₂ suplementar (alvo SatO₂ ≥ 93%)')],
        desc: { a: 'Realiza os dois itens.', p: 'Realiza um dos itens.', i: 'Não realiza.' } },
      { id: 'b1', kind: 'banner', text: 'SE AUSCULTAR O TÓRAX', action: 'REPRODUZIR O ÁUDIO', mediaKeys: ['aud'] },
      { id: 'r3', kind: 'item', text: 'Prescreve broncodilatador de curta ação', pts: P, partial: true,
        desc: { a: 'Prescreve salbutamol inalatório (± ipratrópio) em dose e intervalo corretos.', p: 'Prescreve, mas com dose ou intervalo inadequados.', i: 'Não prescreve.' } },
      { id: 'r4', kind: 'item', text: 'Prescreve corticoide sistêmico precocemente', pts: P, partial: false,
        desc: { a: 'Prescreve prednisona VO ou hidrocortisona/metilprednisolona EV.', p: '', i: 'Não prescreve.' } },
      { id: 'b2', kind: 'banner', text: 'SE SOLICITAR GASOMETRIA', action: 'ENTREGAR O ANEXO 01', mediaKeys: ['lab'] },
      { id: 'r5', kind: 'item', sub: true, text: 'Interpreta a gasometria (fadiga respiratória iminente)', pts: P, partial: true,
        desc: { a: 'Identifica pCO₂ “normal” como sinal de gravidade.', p: 'Descreve os valores sem interpretar.', i: 'Não interpreta.' } },
    ],
  }],
  media: [
    { key: 'aud', type: 'audio', name: 'Ausculta pulmonar', examName: 'Ausculta pulmonar', showAs: 'exam', trigger: 'Se auscultar o tórax',
      file: { url: 'assets/demo/sibilos.wav', contentType: 'audio/wav', name: 'sibilos.wav' }, loop: true },
    { key: 'lab', type: 'lab', name: 'Gasometria arterial', examName: 'Gasometria arterial', showAs: 'exam', trigger: 'Se solicitar gasometria',
      lab: { title: 'Gasometria arterial', material: 'Sangue arterial', patient: { name: 'Larissa M.', age: '19 anos', sex: 'F' }, collected: 'Hoje, 14:05', requester: 'Pronto-socorro', notes: 'FiO₂ 21% (ar ambiente).',
        rows: [
          { id: 'r1', name: 'pH', value: '7,38', unit: '', min: '7,35', max: '7,45' }, { id: 'r2', name: 'pCO₂', value: '44', unit: 'mmHg', min: '35', max: '45' },
          { id: 'r3', name: 'pO₂', value: '58', unit: 'mmHg', min: '80', max: '100' }, { id: 'r4', name: 'HCO₃⁻', value: '24', unit: 'mEq/L', min: '22', max: '26' },
          { id: 'r5', name: 'SatO₂', value: '90', unit: '%', min: '95', max: '100' } ] } },
    { key: 'vit', type: 'vitals', name: 'Sinais vitais', examName: 'Sinais vitais', showAs: 'exam', trigger: 'Se aferir sinais vitais',
      vitals: { fc: '128', pas: '118', pad: '74', fr: '34', spo2: '90', temp: '36,8', rhythm: 'Sinusal', glic: '', wave: true } },
  ],
  script: {
    persona: { name: 'Larissa', age: '19 anos', role: 'Paciente — estudante universitária', summary: 'Fala com muita dificuldade, em frases curtas, sentada inclinada para frente.' },
    behavior: 'Fale em frases de 3 a 4 palavras, com pausas para respirar. Mostre cansaço crescente. Se for medicada, diga que está melhorando só depois de 1–2 minutos.',
    categories: [
      { id: 'q1', title: 'Início do quadro', qa: [
        { id: 'a1', q: 'Quando começou a falta de ar?', a: 'Seis horas… depois de uma gripe.' },
        { id: 'a2', q: 'O que você usou?', a: 'A bombinha… umas oito vezes. Não passou.' },
        { id: 'a3', q: 'Já internou por asma?', a: 'Duas vezes. Nunca UTI.' } ] },
      { id: 'q2', title: 'Antecedentes e hábitos', qa: [
        { id: 'a4', q: 'Que remédio de manutenção usa?', a: 'Só a bombinha de alívio… a de corticoide larguei.' },
        { id: 'a5', q: 'Alergia a algum medicamento?', a: 'Nenhuma.' },
        { id: 'a6', q: 'Fuma?', a: 'Não. Moro com gatos.' } ] },
    ],
  },
  feedback: {
    professor: 'Prof. Dr. Otávio Brandão',
    solutionText: '**Diagnóstico:** exacerbação grave de asma.\n\n**Conduta:**\n- Avaliar gravidade rapidamente (fala entrecortada, FR e FC elevadas, uso de musculatura acessória).\n- O₂ para manter SatO₂ ≥ 93% e monitorização contínua.\n- Salbutamol inalatório a cada 20 min na 1ª hora (± ipratrópio) e **corticoide sistêmico precoce**.\n- Atenção: pCO₂ “normal” em crise grave indica **fadiga respiratória** — avaliar intubação e UTI.',
  },
};

const NAMES = ['Ana Beatriz Souza', 'Bruno Carvalho Lima', 'Camila Ferreira Dias', 'Daniel Nogueira Reis', 'Eduarda Pinheiro Costa', 'Felipe Araújo Santos',
  'Gabriela Monteiro Alves', 'Henrique Tavares Rocha', 'Isabela Corrêa Neves', 'João Pedro Barbosa', 'Karina Ribeiro Matos', 'Lucas Andrade Freitas'];
const COMMENTS = ['Boa condução do caso, comunicação clara.', 'Faltou verbalizar a energia da cardioversão.', 'Organizou bem a sequência, mas demorou para pedir ajuda.',
  'Excelente postura; revisar critérios de instabilidade.', 'Esqueceu de checar o pulso antes de iniciar as manobras.', ''];

// ── montagem ─────────────────────────────────────────────────────────────────
export function buildSeed() {
  const docs = {};
  const accounts = {};
  const now = Date.now();
  const rand = rng(20261213);

  const addUser = (uid, name, email, role, extra = {}) => {
    docs[`users/${uid}`] = { name, email, role, active: true, createdAt: now - 86400000 * 40, ...extra };
    accounts[email] = { uid, email, password: DEMO_PASSWORD, name };
  };
  addUser('u-coord', 'Profa. Helena Duarte', 'coord@demo.osce', 'coordenador');
  addUser('u-av1', 'Dr. Rafael Menezes', 'avaliador1@demo.osce', 'avaliador');
  addUser('u-av2', 'Dra. Camila Torres', 'avaliador2@demo.osce', 'avaliador');
  addUser('u-mod1', 'Marcos Oliveira', 'modelo1@demo.osce', 'modelo');
  addUser('u-mod2', 'Teresa Lima', 'modelo2@demo.osce', 'modelo');
  const students = NAMES.map((name, i) => {
    const n = String(i + 1).padStart(2, '0');
    const id = `u-aluno${n}`;
    addUser(id, name, `aluno${n}@demo.osce`, 'discente', { matricula: `2023${String(1000 + i * 7)}`, turma: 'Turma 2023' });
    return { id, name, matricula: `2023${String(1000 + i * 7)}` };
  });
  const studentIds = students.map((s) => s.id);

  function addStation(examId, stationId, spec, order, evaluatorIds, modelIds) {
    const mid = (k) => `${stationId}-${k}`;
    const checklist = {
      objectives: spec.checklist.map((o) => ({
        ...o,
        entries: o.entries.map((e) => {
          if (e.kind !== 'banner') return { sub: false, ...e };
          const { mediaKeys, ...rest } = e;
          return { ...rest, mediaIds: mediaKeys.map(mid) };
        }),
      })),
    };
    const maxP = itemRows(checklist).reduce((s, r) => s + r.entry.pts.a, 0);
    docs[`stations/${stationId}`] = {
      examId, order, title: spec.title, theme: spec.theme, specialty: spec.specialty, room: `Cabine ${order}`,
      durationMin: spec.durationMin, weight: 1, caseText: spec.caseText, instructions: spec.instructions,
      evaluatorIds, modelIds, itemsCount: itemRows(checklist).length, maxPoints: maxP, createdAt: now, updatedAt: now,
    };
    docs[`stations/${stationId}/private/checklist`] = checklist;
    docs[`stations/${stationId}/private/script`] = spec.script;
    docs[`stations/${stationId}/private/feedback`] = { ...spec.feedback, solutionVideo: null, demoVideo: null };
    spec.media.forEach((m, i) => {
      const { key, ...rest } = m;
      docs[`stations/${stationId}/media/${mid(key)}`] = { order: i + 1, ...rest };
    });
    return { id: stationId, ...docs[`stations/${stationId}`], checklist };
  }

  // Prova 1 — já realizada e publicada
  const ex1 = 'ex-emerg';
  docs[`exams/${ex1}`] = {
    title: 'OSCE — Emergências clínicas 2026.1', theme: 'Atendimento inicial em emergências', date: addDays(-21), startTime: '08:00', endTime: '12:00',
    location: 'Centro de Simulação Realística — Bloco B', description: 'Avaliação prática do módulo de urgência e emergência.',
    status: 'encerrada', studentIds, published: true, publishedAt: now - 86400000 * 14, showRank: true, createdBy: 'u-coord', createdAt: now - 86400000 * 40, updatedAt: now,
  };
  const s1 = [
    addStation(ex1, 'st-tv', SPEC_TV, 1, ['u-av1'], ['u-mod1']),
    addStation(ex1, 'st-sca', SPEC_SCA, 2, ['u-av2'], ['u-mod2']),
    addStation(ex1, 'st-asma', SPEC_ASMA, 3, ['u-av1'], ['u-mod2']),
  ];

  // avaliações geradas (habilidade por discente + ruído)
  const evals = [];
  students.forEach((stu, si) => {
    const ability = 0.38 + (si / 11) * 0.5 + (rand() - 0.5) * 0.2;
    for (const st of s1) {
      const answers = {};
      for (const { entry } of itemRows(st.checklist)) {
        if (entry.subtasks?.length) {
          const done = entry.subtasks.filter(() => rand() < ability + 0.1).map((s) => s.id);
          answers[entry.id] = { level: autoLevel(entry, done.length), done };
        } else {
          const r = rand();
          answers[entry.id] = { level: r < ability ? 'a' : (entry.partial !== false && r < ability + (1 - ability) * 0.5 ? 'p' : 'i'), done: [] };
        }
      }
      const sc = scoreChecklist(st.checklist, answers);
      const ev = {
        examId: ex1, stationId: st.id, studentId: stu.id, studentName: stu.name, stationTitle: st.title,
        evaluatorId: st.evaluatorIds[0], evaluatorName: docs[`users/${st.evaluatorIds[0]}`].name,
        status: 'submitted', answers, comment: COMMENTS[Math.floor(rand() * COMMENTS.length)],
        points: sc.points, max: sc.max, score10: sc.score10,
        startedAt: now - 86400000 * 21 + si * 60000, submittedAt: now - 86400000 * 21 + si * 60000 + 420000, updatedAt: now - 86400000 * 21,
      };
      evals.push({ id: `${st.id}_${stu.id}`, ...ev });
      docs[`evaluations/${st.id}_${stu.id}`] = ev;
    }
  });
  const checklists = Object.fromEntries(s1.map((s) => [s.id, s.checklist]));
  const feedbacks = Object.fromEntries(s1.map((s) => [s.id, docs[`stations/${s.id}/private/feedback`]]));
  const exam1 = { id: ex1, ...docs[`exams/${ex1}`] };
  const analysis = analyzeExam({ exam: exam1, stations: s1, checklists, evaluations: evals, students });
  for (const stu of students) {
    docs[`results/${ex1}_${stu.id}`] = buildResultDoc({ exam: exam1, stations: s1, checklists, feedbacks, evaluations: evals, analysis, student: stu, publishedAt: exam1.publishedAt });
  }

  // Prova 2 — acontecendo hoje (para testar a avaliação ao vivo)
  const ex2 = 'ex-clinica';
  docs[`exams/${ex2}`] = {
    title: 'OSCE — Clínica médica 2026.2', theme: 'Raciocínio clínico e conduta inicial', date: addDays(0), startTime: '08:00', endTime: '12:30',
    location: 'Ambulatório Escola — 2º andar', description: 'Segunda avaliação prática do semestre. Cada discente passa por todas as cabines.',
    status: 'em_andamento', studentIds, published: false, showRank: true, createdBy: 'u-coord', createdAt: now - 86400000 * 5, updatedAt: now,
  };
  const s2tv = addStation(ex2, 'st2-tv', SPEC_TV, 1, ['u-av1'], ['u-mod1']);
  addStation(ex2, 'st2-sca', SPEC_SCA, 2, ['u-av2'], ['u-mod2']);
  // 1 avaliação já enviada para mostrar o histórico e a fila
  const answers = {};
  for (const { entry } of itemRows(s2tv.checklist)) answers[entry.id] = { level: 'a', done: (entry.subtasks || []).map((s) => s.id) };
  answers.c3 = { level: 'p', done: ['s1'] };
  const sc = scoreChecklist(s2tv.checklist, answers);
  docs['evaluations/st2-tv_u-aluno01'] = {
    examId: ex2, stationId: 'st2-tv', studentId: 'u-aluno01', studentName: students[0].name, stationTitle: SPEC_TV.title,
    evaluatorId: 'u-av1', evaluatorName: 'Dr. Rafael Menezes', status: 'submitted', answers, comment: 'Demorou a pedir o carrinho de parada.',
    points: sc.points, max: sc.max, score10: sc.score10, startedAt: now - 3600000, submittedAt: now - 3600000 + 400000, updatedAt: now - 3000000,
  };

  return { docs, accounts };
}
