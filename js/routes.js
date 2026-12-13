// Tabela de rotas por perfil. Cada perfil só enxerga as rotas listadas para ele.
import { LiveEvaluation } from './views/live.js';
import { ModelScript } from './views/model.js';
import { EvaluatorHome, EvaluatorHistory, ModelHome } from './views/evaluator.js';
import { StudentHome, StudentResult } from './views/student.js';
import { Account, Help } from './views/account.js';
import { CoordDashboard } from './views/dashboard.js';
import { ExamList, ExamDetail } from './views/exams.js';
import { StationEditor } from './views/station-editor.js';
import { People } from './views/people.js';

const common = [
  { path: '/conta', view: Account },
  { path: '/ajuda', view: Help },
];

export const ROUTES = {
  coordenador: [
    { path: '/', view: CoordDashboard },
    { path: '/provas', view: ExamList },
    { path: '/provas/:id', view: ExamDetail },
    { path: '/provas/:id/cabines/:sid', view: StationEditor },
    { path: '/pessoas', view: People },
    { path: '/avaliar/:sid', view: LiveEvaluation, immersive: true },
    { path: '/roteiro/:sid', view: ModelScript },
    ...common,
  ],
  avaliador: [
    { path: '/', view: EvaluatorHome },
    { path: '/avaliar/:sid', view: LiveEvaluation, immersive: true },
    { path: '/historico', view: EvaluatorHistory },
    ...common,
  ],
  modelo: [
    { path: '/', view: ModelHome },
    { path: '/roteiro/:sid', view: ModelScript },
    ...common,
  ],
  discente: [
    { path: '/', view: StudentHome },
    { path: '/resultado/:examId', view: StudentResult },
    ...common,
  ],
};
