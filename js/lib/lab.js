// Exames laboratoriais: modelos prontos + regras de sinalização (↑ ↓).
// O coordenador escolhe um modelo, ajusta os valores do caso e o sistema monta o laudo, sem PDF.

/** Lê números no formato brasileiro: "7,35", "7.500" (milhar) ou "-2". */
export const parseNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  let s = String(v).trim();
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** 'H' (alto), 'L' (baixo), 'A' (alterado), 'N' (normal) ou '' (sem sinal). */
export function labFlag(row) {
  if (row.flag) return row.flag === 'N' ? '' : row.flag;
  const v = parseNum(row.value);
  if (v === null) return '';
  const min = parseNum(row.min); const max = parseNum(row.max);
  if (max !== null && v > max) return 'H';
  if (min !== null && v < min) return 'L';
  return '';
}

export function labRef(row) {
  if (row.ref) return row.ref;
  const min = parseNum(row.min); const max = parseNum(row.max);
  if (min !== null && max !== null) return `${fmt(min)} a ${fmt(max)}`;
  if (max !== null) return `< ${fmt(max)}`;
  if (min !== null) return `> ${fmt(min)}`;
  return '';
}

const r = (name, value, unit, min, max, extra = {}) => ({ name, value, unit, min, max, ...extra });

export const LAB_TEMPLATES = [
  {
    id: 'hemograma', name: 'Hemograma completo', material: 'Sangue total (EDTA)',
    rows: [
      r('Hemácias', '4,9', 'milhões/mm³', '4,2', '5,9'), r('Hemoglobina', '14,2', 'g/dL', '12', '17,5'),
      r('Hematócrito', '42', '%', '36', '52'), r('VCM', '88', 'fL', '80', '100'), r('HCM', '29', 'pg', '27', '33'),
      r('CHCM', '33', 'g/dL', '32', '36'), r('RDW', '13', '%', '11,5', '14,5'),
      r('Leucócitos', '7.500', '/mm³', '4.000', '11.000'), r('Neutrófilos segmentados', '60', '%', '40', '70'),
      r('Bastonetes', '2', '%', '0', '5'), r('Linfócitos', '30', '%', '20', '40'), r('Monócitos', '6', '%', '2', '10'),
      r('Eosinófilos', '2', '%', '1', '5'), r('Basófilos', '0', '%', '0', '2'), r('Plaquetas', '250.000', '/mm³', '150.000', '450.000'),
    ],
  },
  {
    id: 'gaso', name: 'Gasometria arterial', material: 'Sangue arterial',
    rows: [
      r('pH', '7,40', '', '7,35', '7,45'), r('pCO₂', '40', 'mmHg', '35', '45'), r('pO₂', '95', 'mmHg', '80', '100'),
      r('HCO₃⁻', '24', 'mEq/L', '22', '26'), r('Excesso de bases (BE)', '0', 'mEq/L', '-2', '2'),
      r('SatO₂', '98', '%', '95', '100'), r('Lactato', '1,0', 'mmol/L', '0,5', '1,6'),
    ],
  },
  {
    id: 'bioq', name: 'Função renal e eletrólitos', material: 'Soro',
    rows: [
      r('Ureia', '28', 'mg/dL', '15', '45'), r('Creatinina', '0,9', 'mg/dL', '0,6', '1,3'),
      r('Sódio', '140', 'mEq/L', '135', '145'), r('Potássio', '4,2', 'mEq/L', '3,5', '5,0'),
      r('Magnésio', '2,0', 'mg/dL', '1,6', '2,6'), r('Cálcio total', '9,4', 'mg/dL', '8,5', '10,5'),
      r('Cloro', '102', 'mEq/L', '98', '107'), r('Glicemia', '92', 'mg/dL', '70', '99', { ref: '70 a 99 (jejum)' }),
    ],
  },
  {
    id: 'cardiaco', name: 'Marcadores cardíacos', material: 'Soro',
    rows: [
      r('Troponina I ultrassensível', '0,02', 'ng/mL', '', '0,04'), r('CK-MB (massa)', '2,1', 'ng/mL', '', '5'),
      r('CPK total', '110', 'U/L', '30', '200'), r('NT-proBNP', '90', 'pg/mL', '', '125'),
    ],
  },
  {
    id: 'coag', name: 'Coagulograma', material: 'Plasma citratado',
    rows: [
      r('Tempo de protrombina (TP)', '12,5', 's', '11', '13,5'), r('INR', '1,0', '', '0,8', '1,2'),
      r('TTPA', '30', 's', '25', '35'), r('Fibrinogênio', '300', 'mg/dL', '200', '400'),
      r('D-dímero', '320', 'ng/mL', '', '500'),
    ],
  },
  {
    id: 'hepatico', name: 'Função hepática', material: 'Soro',
    rows: [
      r('AST (TGO)', '28', 'U/L', '5', '40'), r('ALT (TGP)', '30', 'U/L', '5', '41'),
      r('Fosfatase alcalina', '85', 'U/L', '40', '129'), r('Gama-GT', '35', 'U/L', '8', '61'),
      r('Bilirrubina total', '0,8', 'mg/dL', '0,2', '1,2'), r('Bilirrubina direta', '0,2', 'mg/dL', '', '0,3'),
      r('Albumina', '4,3', 'g/dL', '3,5', '5,2'),
    ],
  },
  {
    id: 'urina', name: 'Urina tipo I (EAS)', material: 'Urina jato médio',
    rows: [
      r('Cor', 'Amarelo-citrino', '', '', '', { ref: 'Amarelo-citrino' }), r('Aspecto', 'Límpido', '', '', '', { ref: 'Límpido' }),
      r('Densidade', '1.015', '', '1.005', '1.030'), r('pH', '6,0', '', '5', '8'),
      r('Proteínas', 'Negativo', '', '', '', { ref: 'Negativo' }), r('Glicose', 'Negativo', '', '', '', { ref: 'Negativo' }),
      r('Cetonas', 'Negativo', '', '', '', { ref: 'Negativo' }), r('Nitrito', 'Negativo', '', '', '', { ref: 'Negativo' }),
      r('Leucócitos', '2', '/campo', '', '5'), r('Hemácias', '1', '/campo', '', '3'),
    ],
  },
  {
    id: 'lipidico', name: 'Perfil lipídico', material: 'Soro (jejum)',
    rows: [
      r('Colesterol total', '180', 'mg/dL', '', '190'), r('LDL', '100', 'mg/dL', '', '130'),
      r('HDL', '55', 'mg/dL', '40', ''), r('Triglicerídeos', '110', 'mg/dL', '', '150'),
    ],
  },
  {
    id: 'sepse', name: 'Inflamatórios e sepse', material: 'Soro / sangue',
    rows: [
      r('PCR', '3', 'mg/L', '', '5'), r('Procalcitonina', '0,1', 'ng/mL', '', '0,5'),
      r('Lactato', '1,1', 'mmol/L', '0,5', '1,6'), r('VHS', '10', 'mm/h', '0', '20'),
    ],
  },
  { id: 'vazio', name: 'Exame em branco', material: '', rows: [r('', '', '', '', '')] },
];

export function newLabFromTemplate(tpl, ids) {
  return {
    title: tpl.name,
    material: tpl.material,
    patient: { name: '', age: '', sex: '' },
    lab: '',
    collected: '',
    responsible: '',
    notes: '',
    rows: tpl.rows.map((row) => ({ id: ids(), ...row })),
  };
}
