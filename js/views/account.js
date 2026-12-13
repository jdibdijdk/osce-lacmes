// Minha conta e central de ajuda (passos concretos por perfil).
import { html, useState } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import { Icon, Badge, Button, Avatar, Field, Input, Segmented, PageHeader, Section, toast, confirmDialog } from '../lib/ui.js';
import { useTheme, signOut } from '../lib/session.js';
import { ROLES } from '../lib/util.js';

export function Account({ profile }) {
  const [name, setName] = useState(profile.name);
  const [matricula, setMatricula] = useState(profile.matricula || '');
  const [busy, setBusy] = useState(false);
  const { theme, setTheme } = useTheme();
  const role = ROLES[profile.role];

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return toast('Informe seu nome.', { tone: 'warn' });
    setBusy(true);
    try {
      await db.set(`users/${profile.id}`, { name: name.trim(), matricula: matricula.trim(), updatedAt: Date.now() }, { merge: true });
      toast('Dados atualizados.');
    } catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); } finally { setBusy(false); }
  }
  async function reset() {
    try { await db.auth.sendReset(profile.email); toast(db.mode === 'demo' ? 'No modo demonstração nenhum e-mail é enviado.' : `Enviamos um link para ${profile.email}.`, { tone: 'info' }); }
    catch (ex) { toast(await errMsg(ex), { tone: 'bad' }); }
  }
  async function clearDemo() {
    const ok = await confirmDialog({ title: 'Começar do zero?', icon: 'trash-2', tone: 'danger', confirmLabel: 'Apagar tudo',
      message: 'Provas, cabines, pessoas e avaliações deste navegador serão apagadas. Só a conta de coordenador de demonstração é mantida.' });
    if (ok) { db.clearDemo(); await signOut(); }
  }
  async function resetDemo() {
    const ok = await confirmDialog({ title: 'Restaurar os dados de demonstração?', icon: 'refresh-cw', tone: 'danger', confirmLabel: 'Restaurar dados',
      message: 'O que você criou ou alterou neste navegador será apagado e os dados de demonstração voltam ao estado original.' });
    if (ok) { db.resetDemo(); await signOut(); }
  }

  return html`<div style=${{ maxWidth: '720px' }}>
    <${PageHeader} title="Minha conta" />
    <div class="card stack" style=${{ marginBottom: '20px' }}>
      <div class="row"><${Avatar} name=${profile.name} role=${profile.role} size=${44} /><div><strong>${profile.name}</strong><div class="muted">${profile.email}</div></div>
        <${Badge} tone=${role.tone} class="grow-badge">${role.label}<//></div>
      <form class="form-grid" onSubmit=${save}>
        <${Field} label="Nome completo"><${Input} value=${name} onInput=${(e) => setName(e.target.value)} autocomplete="name" /><//>
        ${profile.role === 'discente' && html`<${Field} label="Matrícula"><${Input} value=${matricula} onInput=${(e) => setMatricula(e.target.value)} /><//>`}
        <div class="span-2 row"><${Button} type="submit" loading=${busy} icon="save">Salvar alterações<//><${Button} variant="ghost" icon="key-round" onClick=${reset}>Enviar link para trocar a senha<//></div>
      </form>
    </div>
    <div class="card stack" style=${{ marginBottom: '20px' }}>
      <h2>Aparência</h2>
      <${Segmented} label="Tema" value=${theme} onChange=${setTheme} options=${[{ value: 'light', label: 'Claro', icon: 'sun' }, { value: 'dark', label: 'Escuro', icon: 'moon' }, { value: 'auto', label: 'Automático', icon: 'monitor' }]} />
    </div>
    ${db.mode === 'demo' && html`<div class="card stack"><h2>Modo demonstração</h2><p class="muted" style=${{ margin: 0 }}>Os dados ficam apenas neste navegador.</p>
      <div class="row"><${Button} variant="soft" icon="refresh-cw" onClick=${resetDemo}>Restaurar dados de demonstração<//><${Button} variant="danger" icon="trash-2" onClick=${clearDemo}>Começar do zero<//></div></div>`}
  </div>`;
}

const HELP = {
  coordenador: [
    { icon: 'clipboard-list', title: 'Como montar uma prova', steps: ['Em Provas, toque em “Nova prova” e informe título, tema, data, horário e espaço físico.', 'Dentro da prova, abra Cabines → “Nova cabine” e escreva o caso clínico e as instruções ao candidato.', 'Na cabine, monte o checklist (ações esperadas, itens, níveis e pontos), anexe os documentos e escreva o roteiro do modelo.', 'Designe avaliador(es) e modelo na aba “Caso e equipe”.', 'Em Participantes, adicione os discentes. Quando tudo estiver verde no Resumo, mude o status para “Agendada”.'] },
    { icon: 'list-checks', title: 'Como funciona o checklist', steps: ['Cada item tem 3 níveis: Adequado, Parcialmente e Inadequado, com descrição e pontos próprios.', 'Itens podem ter microtarefas (por exemplo, “pergunta 3 de 4 itens”). Ao marcar, o nível é sugerido automaticamente.', 'Os gatilhos (“se solicitar o ECG, entregar o anexo 01”) mostram botões de abertura rápida do documento.', 'A nota da cabine é pontos obtidos ÷ pontos possíveis × 10.'] },
    { icon: 'monitor', title: 'Documentos, exames e áudios', steps: ['Envie imagens, GIFs, áudios, vídeos e PDFs — ou crie um exame laboratorial simulado sem fazer PDF.', 'Defina como o avaliador vê o documento: com o nome do documento ou só com o nome do exame.', 'Em áudios e vídeos você pode delimitar o trecho (início e fim) e repetir em loop.', 'Ao clicar, só aquele documento abre em tela cheia — nenhum outro nome aparece.'] },
    { icon: 'trophy', title: 'Publicar resultados', steps: ['Em Provas → Resultados confira a tabela de notas e corrija marcações se necessário.', 'Anexe a resolução (texto e vídeo) em cada cabine, na aba “Resolução”.', 'Toque em “Publicar resultados”. Cada discente passa a ver nota, estatísticas e checklist completo.', 'Para corrigir algo depois, ajuste e publique de novo, ou retire a publicação.'] },
  ],
  avaliador: [
    { icon: 'clipboard-check', title: 'Avaliar um discente', steps: ['Abra a cabine em “Minhas cabines” e toque em “Iniciar avaliação” para o próximo discente.', 'Inicie o cronômetro. Marque cada item como Adequado, Parcialmente ou Inadequado — ou use as microtarefas.', 'Quando o discente pedir um exame, toque no documento: ele abre sozinho em tela cheia.', 'Ao terminar, toque em “Enviar avaliação”. Um novo registro aparece para o próximo discente.'] },
    { icon: 'monitor', title: 'Apresentar exames e áudios', steps: ['Os documentos ficam no painel “Documentos para apresentar” e também nos gatilhos do checklist.', 'Para sair da tela cheia, toque no X ou aperte Esc.', 'Em áudios, use o botão de repetir para tocar de novo.'] },
  ],
  modelo: [
    { icon: 'drama', title: 'Usar o roteiro', steps: ['Abra a cabine em “Minhas cabines”. Você vê seu personagem, como atuar e as perguntas possíveis.', 'Responda só ao que o candidato perguntar. Toque numa pergunta para marcá-la como respondida.', 'Entre um candidato e outro, toque em “Novo candidato” para limpar as marcações.'] },
  ],
  discente: [
    { icon: 'trophy', title: 'Ver meus resultados', steps: ['Quando a coordenação publicar, a prova aparece em “Resultados disponíveis” com sua nota final.', 'Abra cada cabine para ver o checklist completo, a resolução comentada e o vídeo de como a estação deve ser feita.', 'Na aba Estatísticas você compara sua nota com a média e a distribuição da turma.'] },
  ],
};

export function Help({ profile }) {
  const items = HELP[profile.role] || [];
  return html`<div style=${{ maxWidth: '860px' }}>
    <${PageHeader} title="Ajuda" />
    <div class="stack">${items.map((it) => html`<details key=${it.title} class="card" open>
      <summary style=${{ cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '10px', listStyle: 'none' }}><${Icon} name=${it.icon} size=${18} />${it.title}</summary>
      <ol style=${{ margin: '12px 0 0', paddingLeft: '1.3em' }}>${it.steps.map((s) => html`<li style=${{ marginBottom: '6px' }}>${s}</li>`)}</ol></details>`)}</div>
  </div>`;
}
