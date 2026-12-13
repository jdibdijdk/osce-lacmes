// Tela de entrada: login, cadastro de discente e recuperação de senha.
import { html, useState } from '../lib/preact.js';
import { Icon, Button, Field, Input, IconButton } from '../lib/ui.js';
import { signIn, registerStudent, useTheme } from '../lib/session.js';
import { db, errMsg } from '../data/index.js';
import { DEMO_LOGINS, DEMO_PASSWORD } from '../data/seed.js';

export function AuthScreen({ sessionError }) {
  const [mode, setMode] = useState('login'); // login | register | reset
  const [f, setF] = useState({ name: '', email: '', password: '', matricula: '' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const { resolved, toggle } = useTheme();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [errors, setErrors] = useState({});

  async function submit(e) {
    e.preventDefault();
    setErr(''); setInfo('');
    const v = {};
    if (!f.email.trim()) v.email = 'Informe seu e-mail.';
    if (mode !== 'reset' && !f.password) v.password = 'Informe sua senha.';
    if (mode === 'register') {
      if (!f.name.trim()) v.name = 'Informe seu nome completo.';
      if (f.password && f.password.length < 6) v.password = 'Use pelo menos 6 caracteres.';
    }
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      if (mode === 'login') await signIn(f.email, f.password);
      else if (mode === 'register') await registerStudent(f);
      else { await db.auth.sendReset(f.email.trim()); setInfo('Se esse e-mail estiver cadastrado, enviamos um link para criar uma nova senha.'); }
    } catch (ex) {
      setErr(await errMsg(ex));
    } finally { setBusy(false); }
  }

  const quick = async (l) => {
    setBusy(true); setErr('');
    try { await signIn(l.email, DEMO_PASSWORD); } catch (ex) { setErr(await errMsg(ex)); setBusy(false); }
  };

  const title = { login: 'Entrar', register: 'Criar conta de discente', reset: 'Recuperar senha' }[mode];

  return html`<main class="auth">
    <div class="auth-theme"><${IconButton} icon=${resolved === 'dark' ? 'sun' : 'moon'} label="Alternar tema claro/escuro" onClick=${toggle} /></div>
    <section class="auth-panel">
      <div class="auth-card">
        <div class="brand" style=${{ padding: 0 }}><span class="brand-mark"><${Icon} name="stethoscope" size=${18} /></span><span class="brand-name">OSCE<small>LACMES</small></span></div>
        <h1>${title}</h1>

        ${(err || sessionError) && html`<div class="form-alert" role="alert"><${Icon} name="circle-alert" size=${17} /><span>${err || sessionError}</span></div>`}
        ${info && html`<div class="form-info" role="status"><${Icon} name="info" size=${17} /><span>${info}</span></div>`}

        <form class="stack" onSubmit=${submit} noValidate>
          ${mode === 'register' && html`<${Field} label="Nome completo" error=${errors.name}><${Input} value=${f.name} onInput=${set('name')} autocomplete="name" /><//>`}
          <${Field} label="E-mail" error=${errors.email}><${Input} type="email" value=${f.email} onInput=${set('email')} autocomplete="email" inputmode="email" /><//>
          ${mode !== 'reset' && html`<${Field} label="Senha" error=${errors.password} hint=${mode === 'register' ? 'Mínimo de 6 caracteres.' : undefined}>
            <${Input} type="password" value=${f.password} onInput=${set('password')} autocomplete=${mode === 'login' ? 'current-password' : 'new-password'} /><//>`}
          ${mode === 'register' && html`<${Field} label="Matrícula (opcional)"><${Input} value=${f.matricula} onInput=${set('matricula')} inputmode="numeric" /><//>`}
          <${Button} type="submit" size="lg" loading=${busy} class="btn-block">
            ${{ login: 'Entrar', register: 'Criar conta', reset: 'Enviar link' }[mode]}<//>
        </form>

        <div class="row" style=${{ justifyContent: 'space-between' }}>
          ${mode === 'login' ? html`
            <button class="btn btn-ghost btn-sm" onClick=${() => { setMode('register'); setErr(''); setErrors({}); }}>Criar conta de discente</button>
            <button class="btn btn-ghost btn-sm" onClick=${() => { setMode('reset'); setErr(''); setErrors({}); }}>Esqueci a senha</button>`
    : html`<button class="btn btn-ghost btn-sm" onClick=${() => { setMode('login'); setErr(''); setInfo(''); setErrors({}); }}><${Icon} name="arrow-left" size=${16} />Voltar ao login</button>`}
        </div>

        ${mode === 'register' && html`<div class="form-info"><${Icon} name="info" size=${17} /><span>Avaliadores, modelos e coordenadores são cadastrados pela coordenação.</span></div>`}

        ${db.mode === 'demo' && mode === 'login' && html`<div class="stack-sm">
          <hr class="divider" style=${{ margin: '2px 0' }} />
          <strong class="small">Modo demonstração</strong>
          <div class="demo-logins">${DEMO_LOGINS.filter((l) => db.hasAccount?.(l.email) !== false).map((l) => html`<button key=${l.role} class="demo-login" disabled=${busy} onClick=${() => quick(l)}>
            <strong>${l.label}</strong></button>`)}</div>
        </div>`}
        ${db.mode === 'firebase' && db.emulator && html`<div class="form-info"><${Icon} name="flask-conical" size=${17} /><span>Conectado ao emulador local do Firebase.</span></div>`}
      </div>
    </section>
  </main>`;
}
