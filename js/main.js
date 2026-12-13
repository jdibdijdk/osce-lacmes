// Ponto de entrada: inicia a camada de dados, a sessão e desenha o app.
import { html, render } from './lib/preact.js';
import { initStore } from './data/index.js';
import { startSession, useSession, useHashPath, matchRoute, applyTheme } from './lib/session.js';
import { Toaster, ConfirmHost, Loading, ErrorState, Empty, Button } from './lib/ui.js';
import { Shell } from './components/shell.js';
import { PresenterHost } from './components/presenter.js';
import { AuthScreen } from './views/auth.js';
import { ROUTES } from './routes.js';

applyTheme();

function NotFound() {
  return html`<${Empty} icon="map-pin" title="Página não encontrada" text="O endereço não existe ou você não tem acesso a ele."
    action=${html`<${Button} onClick=${() => { location.hash = '/'; }}>Ir para o início<//>`} />`;
}

function App() {
  const session = useSession();
  const path = useHashPath();

  let body;
  if (!session.ready) {
    body = html`<${Loading} label="Abrindo o sistema…" />`;
  } else if (!session.user) {
    body = html`<${AuthScreen} sessionError=${session.error} />`;
  } else if (!session.profile) {
    body = html`<div class="content"><${ErrorState} title="Não foi possível abrir sua conta" error=${session.error} onRetry=${() => location.reload()} /></div>`;
  } else {
    const { profile } = session;
    const { route, params, query } = matchRoute(ROUTES[profile.role] || [], path);
    const View = route?.view;
    body = html`<${Shell} profile=${profile} path=${path} immersive=${!!route?.immersive}>
      ${View ? html`<${View} key=${`${profile.id}:${path.split('?')[0]}`} params=${params} query=${query} profile=${profile} />` : html`<${NotFound} />`}
    <//>`;
  }
  return html`${body}<${Toaster} /><${ConfirmHost} /><${PresenterHost} />`;
}

try {
  await initStore();
  startSession();
  render(html`<${App} />`, document.getElementById('app'));
} catch (e) {
  console.error(e);
  document.getElementById('app').innerHTML = `<div style="padding:2rem;font-family:sans-serif"><h2>Não foi possível iniciar</h2><p>${String(e.message || e)}</p><p>Confira o arquivo <code>js/firebase-config.js</code>.</p></div>`;
}
