// Casca do app: barra lateral (desktop), barra superior + navegação inferior (celular).
import { html } from '../lib/preact.js';
import { Icon, IconButton, Avatar, Button, confirmDialog } from '../lib/ui.js';
import { useTheme, signOut } from '../lib/session.js';
import { ROLES, clsx } from '../lib/util.js';
import { db } from '../data/index.js';

// Cada aba tem seu próprio ícone e cor de destaque.
export const NAV = {
  coordenador: [
    { to: '/', icon: 'layout-dashboard', label: 'Painel', accent: 'lav' },
    { to: '/provas', icon: 'clipboard-list', label: 'Provas', accent: 'mint' },
    { to: '/pessoas', icon: 'users', label: 'Pessoas', accent: 'peach' },
    { to: '/ajuda', icon: 'circle-help', label: 'Ajuda', accent: 'sky' },
  ],
  avaliador: [
    { to: '/', icon: 'clipboard-check', label: 'Minhas cabines', accent: 'mint', also: ['/avaliar'] },
    { to: '/historico', icon: 'history', label: 'Histórico', accent: 'lav' },
    { to: '/ajuda', icon: 'circle-help', label: 'Ajuda', accent: 'sky' },
  ],
  modelo: [
    { to: '/', icon: 'drama', label: 'Minhas cabines', accent: 'peach', also: ['/roteiro'] },
    { to: '/ajuda', icon: 'circle-help', label: 'Ajuda', accent: 'sky' },
  ],
  discente: [
    { to: '/', icon: 'trophy', label: 'Minhas provas', accent: 'lav', also: ['/resultado'] },
    { to: '/ajuda', icon: 'circle-help', label: 'Ajuda', accent: 'sky' },
  ],
};

const isActive = (item, path) => {
  const p = path.split('?')[0];
  if (item.to === '/') return p === '/' || (item.also || []).some((a) => p.startsWith(a));
  return p === item.to || p.startsWith(`${item.to}/`);
};

function Brand({ small }) {
  return html`<a class="brand" href="#/" aria-label="OSCE LACMES — início">
    <span class="brand-mark"><${Icon} name="stethoscope" size=${small ? 20 : 24} /></span>
    <span class="brand-name">OSCE<small>LACMES</small></span></a>`;
}

export function Shell({ profile, path, immersive, children }) {
  const { resolved, toggle } = useTheme();
  const role = ROLES[profile.role] || ROLES.discente;
  const nav = NAV[profile.role] || NAV.discente;
  const themeBtn = html`<${IconButton} icon=${resolved === 'dark' ? 'sun' : 'moon'} label=${resolved === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} onClick=${toggle} />`;

  const logout = async () => {
    if (db.mode === 'demo' || await confirmDialog({ title: 'Sair da conta?', message: 'Você precisará entrar de novo para continuar.', confirmLabel: 'Sair' })) signOut();
  };

  return html`<div class=${clsx('shell', immersive && 'is-immersive')}>
    <aside class="sidebar" aria-label="Menu principal">
      <${Brand} />
      <nav class="nav" aria-label="Seções">
        ${nav.map((n) => html`<a key=${n.to} class=${clsx('nav-link', isActive(n, path) && 'is-active')} href=${`#${n.to}`} style=${{ '--nav-accent': `var(--${n.accent}-accent)` }}
          aria-current=${isActive(n, path) ? 'page' : undefined} title=${n.label}><${Icon} name=${n.icon} size=${20} /><span>${n.label}</span></a>`)}
      </nav>
      <div class="sidebar-foot">
        ${db.mode === 'demo' && html`<div class="demo-pill"><${Icon} name="flask-conical" size=${16} /><div><strong>Modo demonstração.</strong> Dados fictícios, salvos só neste navegador. <button onClick=${logout}>Trocar perfil</button></div></div>`}
        <a class="user-chip" href="#/conta" style=${{ textDecoration: 'none', color: 'inherit' }} title="Minha conta">
          <${Avatar} name=${profile.name} role=${profile.role} size=${38} />
          <span class="user-chip-text"><span class="user-chip-name truncate" style=${{ display: 'block' }}>${profile.name}</span><span class="user-chip-role">${role.label}</span></span>
        </a>
        <div class="row" style=${{ justifyContent: immersive ? 'center' : 'space-between', flexWrap: 'nowrap' }}>
          ${themeBtn}
          <${Button} variant="ghost" size="sm" icon="log-out" onClick=${logout}>Sair<//>
        </div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar"><${Brand} small /><div class="row" style=${{ gap: '4px', flexWrap: 'nowrap' }}>${themeBtn}
        <a href="#/conta" aria-label="Minha conta"><${Avatar} name=${profile.name} role=${profile.role} size=${34} /></a></div></header>
      <main class="content" id="conteudo">${children}</main>
      <nav class="bottom-nav" aria-label="Seções">
        ${nav.map((n) => html`<a key=${n.to} class=${clsx(isActive(n, path) && 'is-active')} href=${`#${n.to}`} aria-current=${isActive(n, path) ? 'page' : undefined}><${Icon} name=${n.icon} size=${22} /><span>${n.label}</span></a>`)}
      </nav>
    </div>
  </div>`;
}
