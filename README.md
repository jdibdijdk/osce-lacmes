# OSCE · LACMES — gerenciador de provas OSCE

Sistema web para montar e aplicar provas OSCE: **provas → cabines → caso, documentos (imagens, GIFs, áudios, vídeos, laudos laboratoriais, monitor de sinais vitais), roteiro do modelo e checklist clicável com nota automática**, com quatro perfis de acesso.

- **Sem build para publicar**: é um site estático (HTML + módulos ES + Preact). Basta servir a pasta.
- **Firebase** como backend (**Authentication e Firestore** — o Storage é opcional e não é necessário) — ou **modo demonstração**, que funciona sem nada configurado.
- Fonte **Poppins**, visual sóbrio em vermelho e branco, tema **claro e escuro**, ícones por aba, layout compacto e responsivo (computador, tablet e celular).

## Perfis

| Perfil | O que vê e faz |
|---|---|
| **Coordenador** | Cria e altera tudo: provas, cabines, checklists, documentos, roteiros, resoluções, pessoas; acompanha as avaliações, vê estatísticas e **publica os resultados**. Pode testar qualquer cabine como avaliador ou modelo (nada é salvo). |
| **Avaliador** | Só vê as **cabines em que foi designado**. Escolhe o discente, marca o checklist na hora — em **cartões** ou na **ficha em tabela** (os três níveis lado a lado, como na ficha de papel), subitens clicáveis e nível adequado / parcial / inadequado —, pode **imprimir a ficha**, usa o cronômetro e **apresenta documentos em tela cheia — um por vez, sem mostrar os nomes dos outros**. Ao enviar, a avaliação vai para o banco e a tela oferece o próximo discente. |
| **Modelo** | Só vê o **roteiro da sua cabine**: personagem, como atuar e as perguntas possíveis com as respostas. |
| **Discente** | Só depois que a coordenação publicar: nota final, nota de cada cabine, estatísticas da turma (média, distribuição, posição), **checklist completo** com o que marcou, **resolução do caso em texto e vídeo** e o vídeo de como fazer. |

## Testar agora (modo demonstração)

### Opção 1 — um único arquivo HTML

Abra **[`osce-lacmes.html`](osce-lacmes.html)** com duplo clique. Tudo está dentro dele (CSS, JavaScript, fontes, ícones e arquivos de exemplo), sem instalar nada e sem internet. Os dados fictícios ficam só no seu navegador.

Para usar com Firebase, abra o arquivo num editor de texto e troque `window.OSCE_FIREBASE_CONFIG = null;` pelo objeto `firebaseConfig` do console; depois hospede o arquivo em https (por exemplo no Firebase Hosting, renomeado para `index.html`). Não abra do disco nesse caso. Para regerá-lo após mudar o código: `npm run build:single`.

### Opção 2 — pasta do projeto

Com `js/firebase-config.js` em `null` o site usa dados fictícios salvos só no seu navegador.

```bash
node tools/serve.mjs        # abre em http://localhost:5173
```

Na tela de entrada há botões para entrar como cada perfil (senha `demo123`). O caso do exemplo é o da prova de papel que originou o projeto: *TV monomórfica com pulso*. Para voltar aos dados originais: **Conta → Restaurar dados de demonstração**; para apagar tudo e começar vazio (só a conta de coordenação): **Conta → Começar do zero**. Para forçar a demonstração mesmo com Firebase configurado, acrescente `?demo` ao endereço.

## Colocar no ar com Firebase

### 1. Criar o projeto

1. Abra o [console do Firebase](https://console.firebase.google.com) → **Adicionar projeto**.
2. Em **Configurações do projeto → Seus aplicativos**, clique em **Web (`</>`)**, registre o app e copie o objeto `firebaseConfig`.
3. Cole-o em [`js/firebase-config.js`](js/firebase-config.js), no lugar de `null`:

```js
export const firebaseConfig = {
  apiKey: 'AIza…',
  authDomain: 'meu-projeto.firebaseapp.com',
  projectId: 'meu-projeto',
  storageBucket: 'meu-projeto.firebasestorage.app',
  messagingSenderId: '…',
  appId: '1:…:web:…',
};
```

> A `apiKey` do Firebase Web **não é segredo** — quem protege os dados são as regras (próximo passo).

### 2. Ativar os serviços

| Onde no console | O que fazer |
|---|---|
| **Authentication** | Clique em **Começar** (sem isso o login falha com `CONFIGURATION_NOT_FOUND`) → **Método de login** → ative **E-mail/senha**. |
| **Authentication → Configurações → Domínios autorizados** | Se o site ficar fora de `*.web.app`/`*.firebaseapp.com` (por exemplo no GitHub Pages, `seu-usuario.github.io`), adicione o domínio. Sem isso o login dá “domínio não autorizado”. |
| **Firestore Database** | **Criar banco de dados** (modo de produção; região `southamerica-east1` é a de São Paulo). |
| **Storage** | **Não precisa ativar.** Imagens (reduzidas sozinhas), áudios, vídeos curtos e PDFs de até **8 MB** ficam no próprio Firestore: os pequenos (até ~650 KB) dentro do documento, os maiores divididos em partes. Vídeos de resolução do caso vão por link do YouTube/Vimeo. Se um dia ativar o Storage (pode exigir o plano Blaze), publique `storage.rules` e troque `useStorage` para `true` em `js/firebase-config.js`. |

### 3. Publicar regras e site

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # escolha o projeto
firebase deploy --only firestore:rules,firestore:indexes,hosting   # regras do Firestore + site
```

- Sem instalar nada: no console, **Firestore Database → Regras**, cole o conteúdo de [`firestore.rules`](firestore.rules) e clique em **Publicar** (o banco novo vem bloqueado para todos, e o site só funciona depois disso). O mesmo vale para [`storage.rules`](storage.rules) em **Storage → Regras**.
- `firebase deploy --only firestore:rules,firestore:indexes` publica **só as regras** (se hospedar o site em outro lugar, como GitHub Pages ou o servidor da faculdade).
- Só se ativar o Storage: inclua `storage` no `--only`; na primeira vez o CLI pergunta se pode conceder a função **“Firebase Rules Firestore Service Agent”** — responda sim.

### 4. Criar o primeiro coordenador

Por segurança, ninguém vira coordenador sozinho pelo site. Uma vez só, faça à mão:

1. Abra o site publicado, clique em **“Sou discente e não tenho conta”** e cadastre a sua conta.
2. No console: **Firestore Database → coleção `users` →** documento com o seu UID → altere o campo `role` de `discente` para **`coordenador`**.
3. Saia e entre de novo. Agora o menu mostra **Painel, Provas e Pessoas**.

A partir daí, as contas de avaliadores, modelos e outros coordenadores são criadas por você em **Pessoas → Nova pessoa** (o sistema gera uma senha temporária para você repassar) ou **Importar discentes** (cole `nome; e-mail; matrícula` direto de uma planilha). Discentes também podem se cadastrar sozinhos; o cadastro deles sempre nasce como *discente*.

### 5. Montar e aplicar uma prova

1. **Provas → Nova prova**: título, tema/foco, data, horário, local e duração padrão da cabine.
2. **Cabines → Nova cabine**. Dentro de cada cabine:
   - **Caso e equipe** — texto do caso, instruções, e quem avalia / quem é o modelo (cada pessoa só enxerga a cabine em que foi designada).
   - **Checklist** — objetivos com itens; cada item tem **subitens clicáveis**, pontos e descrição para *adequado / parcialmente / inadequado* (regra automática por quantidade de subitens marcados, se quiser). *Banners* como “SE SOLICITAR O ECG ⇒ ENTREGAR O ANEXO 01” abrem o documento com um clique.
   - **Documentos** — imagem/GIF, áudio, vídeo, PDF, **exame laboratorial** (apresentado como laudo: monte a tabela e os ↑/↓ saem sozinhos comparando com a referência; o **solicitante** é o nome do discente que está sendo avaliado e a **data e hora da solicitação** são as do momento em que o avaliador abre o exame), **monitor de sinais vitais** (somente os parâmetros: FC, PA, SpO₂, FR, temperatura e glicemia) e texto. Cada documento tem *nome do documento*, *nome do exame*, a escolha do que o avaliador vê (**só o nome do exame** ou **o nome do documento**), o **gatilho** (“se solicitar…”) e, para áudio/vídeo, a **delimitação do trecho** (início, fim e repetição).
   - **Roteiro do modelo** — personagem, como atuar e perguntas/respostas por tópico.
   - **Resolução** — texto do professor, vídeo da resolução e vídeo de “como fazer” (arquivo ou link do YouTube/Vimeo).
3. **Participantes**: adicione os discentes da prova.
4. Mude a situação para **Agendada** (já aparece para avaliadores e modelos) e depois **Em andamento**. Em **Rascunho** só você vê.
5. No dia, cada avaliador abre **Minhas cabines → Abrir cabine**, escolhe o discente e avalia. O rascunho é salvo sozinho; **Enviar avaliação** trava a ficha (só você reabre).
6. Ao terminar, mude para **Encerrada** (as regras passam a bloquear novas avaliações) e vá em **Resultados → Publicar**. Antes disso nenhum discente vê nada. “Atualizar publicação” reprocessa depois de qualquer correção.

**Ficha impressa**: o botão **Imprimir ficha** gera a ficha em A4 paisagem, com os três níveis lado a lado. O avaliador a imprime já preenchida durante a avaliação; a coordenação imprime a ficha preenchida pela tela de resultados (revisão da avaliação) e a **ficha em branco** no editor do checklist da cabine.

**Nota**: pontos obtidos ÷ pontos possíveis × 10 em cada cabine; a nota final é a média ponderada pelo peso das cabines.

## Do modo demonstração para o real

O sistema **só sai da demonstração quando há um `firebaseConfig`**; enquanto ele for `null` (ou o endereço tiver `?demo`), tudo roda com dados fictícios guardados no navegador.

1. Siga **Colocar no ar com Firebase** (passos 1 a 3): projeto, Authentication por e-mail/senha, Firestore e publicação das regras.
2. Cole o `firebaseConfig` em `js/firebase-config.js` — ou, no arquivo único `osce-lacmes.html`, troque `window.OSCE_FIREBASE_CONFIG = null;` pelo objeto — e hospede em https.
3. Crie o primeiro coordenador (passo 4) e, depois, avaliadores, modelos e discentes em **Pessoas**.
4. Cadastre as provas de verdade. Os dados da demonstração **não são copiados** para o Firebase: eles ficam só no navegador onde foram criados. Para usar o modo demonstração como ponto de partida, entre com a conta de coordenação e use **Conta → Começar do zero**.

Os documentos apresentados (laudo, monitor etc.) não trazem a palavra “simulado” nem “fictício”: aparecem como documentos reais para o discente na cabine.

## Se algo não abrir

| Sintoma | Causa e solução |
|---|---|
| Só aparece **“Carregando…”** (ou uma tela “Não foi possível abrir o sistema”) | Um arquivo `.js` está com erro. O mais comum é colar o trecho do console do Firebase inteiro em `js/firebase-config.js`: ali só pode haver `export const firebaseConfig = { … };` — sem `import { initializeApp } …`, sem `initializeApp(…)` e sem um segundo `const`. Abra o console do navegador (F12) para ver a linha do erro. |
| Envio de arquivo: “Arquivo muito grande” | Sem Storage o limite é 8 MB por arquivo (fotos grandes são reduzidas sozinhas). Comprima o áudio/vídeo/PDF; para vídeos longos use um link do YouTube/Vimeo. |
| Envio de arquivo: `storage/unknown` | Só acontece com `useStorage = true` e o Storage não ativado; o site então guarda o arquivo no Firestore do mesmo jeito. Para parar de tentar o Storage, deixe `useStorage = false`. |
| Login: `CONFIGURATION_NOT_FOUND` | Em **Authentication**, clique em **Começar** e ative **E-mail/senha**. |
| Login: domínio não autorizado | Adicione o endereço do site em **Authentication → Configurações → Domínios autorizados**. |
| “Missing or insufficient permissions” depois do login | As regras ainda não foram publicadas (veja o passo 3). |
| Entra, mas não vê Provas e Pessoas | A conta ainda é *discente*: faça o passo 4 (campo `role` = `coordenador`). |

## Modelo de dados

```
users/{uid}                      nome, e-mail, papel, ativo, matrícula
exams/{id}                       título, tema, data, local, situação, studentIds[], publicada…
stations/{id}                    examId, ordem, título, caso, evaluatorIds[], modelIds[]…
  ├─ media/{id}                  documentos apresentáveis (arquivo, rótulo, gatilho, trecho, laudo…)
  ├─ files/{id}/parts/{n}        partes (base64) dos arquivos de mais de ~650 KB
  └─ private/checklist|script|feedback
evaluations/{stationId_studentId}   respostas do checklist, comentário, pontos, status draft|submitted
results/{examId_studentId}          cópia pronta que o discente lê (nota, estatísticas, checklist, resolução)
(Storage, opcional: osce/{provaId}/{cabineId}/arquivo)
```

Os **resultados são uma cópia gerada pela coordenação** ao publicar. Assim o discente lê um único documento próprio e as regras impedem que ele (ou qualquer outra pessoa) alcance fichas de colegas, checklists, roteiros ou resoluções antes da hora.

## Segurança (resumo das regras)

| Dado | Coord. | Avaliador | Modelo | Discente |
|---|---|---|---|---|
| Perfil (`users`) | tudo | próprio + lista de discentes | próprio | próprio (só nome/matrícula) |
| Prova (`exams`) | tudo | leitura | leitura | só as suas |
| Cabine (`stations`) | tudo | só as suas | só as suas | — |
| Documentos (`media`) | tudo | só da sua cabine | — | — |
| Checklist (`private/checklist`) | tudo | só da sua cabine | — | — |
| Roteiro (`private/script`) | tudo | — | só da sua cabine | — |
| Resolução (`private/feedback`) | tudo | — | — | via `results`, depois de publicado |
| Avaliações | tudo | cria/edita rascunho da sua cabine; **depois de enviada, só leitura** | — | — |
| Resultados | tudo | — | — | só o próprio |
| Arquivos (`files/*/parts`, no Firestore) | envia/apaga | só da sua cabine | — | — |
| Arquivos no Storage (opcional) | envia/apaga | lê | lê | lê |

Detalhes e comentários em [`firestore.rules`](firestore.rules) e [`storage.rules`](storage.rules). As regras são testadas (`npm run test:rules`, 29 casos, incluindo tentativas de acesso indevido).

Limites conhecidos: avaliadores conseguem listar nome, e-mail e matrícula dos **discentes** (precisam escolher quem avaliar) e, se o Storage for usado, leem arquivos por URL autenticada; o conteúdo restrito (checklist, roteiro, resolução) está protegido no Firestore. Para um sigilo maior nos arquivos, use caminhos por cabine e custom claims — não é necessário para o uso típico em sala.

## Desenvolvimento

```bash
npm install                  # só necessário para (re)gerar vendor/ e rodar testes
npm run build                # regenera vendor/firebase.js, vendor/preact-htm.js, fontes e js/lib/icons.js
npm run build:single         # regenera o osce-lacmes.html (arquivo único)
npm run emulators            # Auth + Firestore (+ Storage) locais (precisa de Java)
npm run seed:emulator        # popula o emulador com os dados de demonstração
npm run serve                # em outro terminal; abra http://localhost:5173/?emulator
npm run test:rules           # testa as regras do Firestore e do Storage
```

- `?emulator` conecta o site ao Emulator Suite (projeto `demo-osce`), útil para testar com as regras reais sem tocar na produção.
- Para usar outro ícone, acrescente o nome (de [lucide.dev](https://lucide.dev/icons)) em `tools/build-icons.mjs` e rode `npm run build`.
- A camada de dados tem duas implementações com a mesma interface: `js/data/firebase.js` e `js/data/local.js` (demonstração). O resto do app não sabe qual está em uso.

## Estrutura

```
index.html · css/styles.css        tokens de cor (claro/escuro), componentes, responsivo
js/main.js · js/routes.js          shell, rotas por perfil
js/views/                          telas (coordenador, avaliador, modelo, discente)
js/components/                     checklist, apresentador em tela cheia, editores, gráficos
js/lib/                            nota (scoring), estatísticas (results), laudos (lab), UI, sessão
js/data/                           Firebase, modo demonstração e dados de exemplo
firestore.rules · storage.rules    segurança
tests/rules.test.mjs               testes das regras
```
