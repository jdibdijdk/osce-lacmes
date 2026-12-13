// Pessoas (coordenador): cria contas de avaliador/modelo/coordenador/discente, edita papéis, desativa e importa discentes.
import { html, useState } from '../lib/preact.js';
import { db, errMsg } from '../data/index.js';
import { Icon, IconButton, Button, Badge, Avatar, Field, Input, Select, Modal, Empty, Loading, ErrorState, PageHeader, Tabs, TabPanel, Textarea, useCol, toast, confirmDialog } from '../lib/ui.js';
import { navigate } from '../lib/session.js';
import { ROLES, sortBy, norm, plural, download, csvRow } from '../lib/util.js';

const TEMP_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tempPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => TEMP_CHARS[b % TEMP_CHARS.length]).join('');
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

async function createAccount({ name, email, role, matricula, password }, coordId) {
  const uid = await db.auth.createUser(email.trim(), password, name.trim());
  await db.set(`users/${uid}`, {
    name: name.trim(), email: email.trim().toLowerCase(), role, active: true, matricula: (matricula || '').trim(), createdAt: Date.now(), createdBy: coordId,
  });
  return uid;
}

const TABS = [
  { id: 'todos', label: 'Todos', icon: 'users' },
  { id: 'coordenador', label: 'Coordenadores', icon: 'shield-check' },
  { id: 'avaliador', label: 'Avaliadores', icon: 'clipboard-check' },
  { id: 'modelo', label: 'Modelos', icon: 'drama' },
  { id: 'discente', label: 'Discentes', icon: 'graduation-cap' },
];

export function People({ profile, query }) {
  const users = useCol('users');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // { user? }
  const [importing, setImporting] = useState(false);
  const tab = TABS.some((t) => t.id === query.papel) ? query.papel : 'todos';
  const setTab = (t) => navigate(`/pessoas?papel=${t}`, { replace: true });

  if (users.error) return html`<${ErrorState} error=${users.error} />`;
  if (users.loading) return html`<${Loading} />`;
  const all = users.data;
  const list = sortBy(all.filter((u) => (tab === 'todos' || u.role === tab) && (!q || norm(`${u.name} ${u.email} ${u.matricula || ''}`).includes(norm(q)))), (u) => norm(u.name));

  async function toggleActive(u) {
    const next = u.active === false;
    if (!next) {
      const ok = await confirmDialog({ title: `Desativar ${u.name}?`, icon: 'lock', tone: 'danger', confirmLabel: 'Desativar conta', message: 'A pessoa não conseguirá entrar no sistema. Os dados dela são mantidos e você pode reativar a conta quando quiser.' });
      if (!ok) return;
    }
    await db.set(`users/${u.id}`, { active: next }, { merge: true });
    toast(next ? `${u.name} foi reativado.` : `${u.name} foi desativado.`);
  }
  async function reset(u) {
    try { await db.auth.sendReset(u.email); toast(db.mode === 'demo' ? 'No modo demonstração nenhum e-mail é enviado.' : `Link para nova senha enviado a ${u.email}.`, { tone: 'info' }); } catch (e) { toast(await errMsg(e), { tone: 'bad' }); }
  }

  return html`<div>
    <${PageHeader} title="Pessoas" icon="users" subtitle="Crie contas, defina papéis e desative acessos."
      actions=${html`<${Button} variant="soft" icon="file-up" onClick=${() => setImporting(true)}>Importar discentes<//><${Button} icon="user-plus" onClick=${() => setForm({})}>Nova pessoa<//>`} />
    <${Tabs} tabs=${TABS.map((t) => ({ ...t, badge: t.id === 'todos' ? all.length : all.filter((u) => u.role === t.id).length }))} value=${tab} onChange=${setTab} label="Filtrar por papel" />
    <${TabPanel} id=${tab}>
      <div class="toolbar"><div class="searchbox"><${Icon} name="search" size=${18} /><input class="input" type="search" placeholder="Buscar por nome, e-mail ou matrícula" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar pessoas" /></div></div>
      ${list.length === 0 ? html`<div class="card"><${Empty} icon="users" title=${all.length ? 'Ninguém encontrado' : 'Nenhuma pessoa cadastrada'} text=${all.length ? 'Ajuste a busca ou o filtro de papel.' : 'Crie as contas de avaliadores e modelos para designá-los às cabines.'} /></div>`
    : html`<div class="table-wrap"><table class="table"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
      ${list.map((u) => { const r = ROLES[u.role] || ROLES.discente; const me = u.id === profile.id; return html`<tr key=${u.id} style=${{ opacity: u.active === false ? 0.6 : 1 }}>
        <td><div class="row" style=${{ flexWrap: 'nowrap' }}><${Avatar} name=${u.name} role=${u.role} size=${34} /><div><b>${u.name}${me ? ' (você)' : ''}</b>${u.matricula && html`<div class="small muted">Matrícula ${u.matricula}</div>`}</div></div></td>
        <td class="muted">${u.email}</td>
        <td><${Badge} tone=${r.tone} icon=${r.icon}>${r.label}<//></td>
        <td>${u.active === false ? html`<${Badge} tone="rose" icon="lock">Desativado<//>` : html`<${Badge} tone="mint" icon="circle-check">Ativo<//>`}</td>
        <td style=${{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          <${IconButton} icon="pencil" label=${`Editar ${u.name}`} size=${17} onClick=${() => setForm({ user: u })} />
          <${IconButton} icon="key-round" label=${`Enviar link de nova senha para ${u.name}`} size=${17} onClick=${() => reset(u)} />
          <${IconButton} icon=${u.active === false ? 'lock-open' : 'lock'} label=${u.active === false ? `Reativar ${u.name}` : `Desativar ${u.name}`} size=${17} disabled=${me} onClick=${() => toggleActive(u)} /></td></tr>`; })}</tbody></table></div>`}
    <//>
    ${form && html`<${PersonForm} user=${form.user} me=${profile} defaultRole=${tab !== 'todos' ? tab : 'avaliador'} onClose=${() => setForm(null)} />`}
    ${importing && html`<${ImportStudents} me=${profile} onClose=${() => setImporting(false)} />`}
  </div>`;
}

function PersonForm({ user, me, defaultRole, onClose }) {
  const [f, setF] = useState({ name: user?.name || '', email: user?.email || '', role: user?.role || defaultRole, matricula: user?.matricula || '', password: tempPassword() });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const self = user?.id === me.id;

  async function submit(e) {
    e.preventDefault();
    const v = {};
    if (!f.name.trim()) v.name = 'Informe o nome completo.';
    if (!user && !isEmail(f.email.trim())) v.email = 'Informe um e-mail válido.';
    if (!user && f.password.length < 6) v.password = 'Use pelo menos 6 caracteres.';
    setErr(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      if (user) { await db.set(`users/${user.id}`, { name: f.name.trim(), role: f.role, matricula: f.matricula.trim() }, { merge: true }); toast('Dados atualizados.'); onClose(); }
      else { await createAccount(f, me.id); setCreated({ ...f }); }
    } catch (ex) {
      const m = await errMsg(ex);
      toast(ex?.code === 'auth/email-already-in-use' ? 'Já existe uma conta com esse e-mail. Se a pessoa se cadastrou sozinha, ajuste o papel dela na lista.' : m, { tone: 'bad' });
    }
    setBusy(false);
  }
  const creds = created && `Acesso ao sistema OSCE\nE-mail: ${created.email}\nSenha temporária: ${created.password}\n(peça para trocar a senha no primeiro acesso)`;

  if (created) {
    return html`<${Modal} title="Conta criada" icon="circle-check" size="sm" onClose=${onClose} footer=${html`<${Button} onClick=${onClose}>Concluir<//>`}>
      <div class="stack"><p style=${{ margin: 0 }}><strong>${created.name}</strong> já pode entrar. Compartilhe estes dados por um canal seguro — a senha não aparece de novo.</p>
        <pre class="card card-flat" style=${{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit', fontSize: '.88rem' }}>${creds}</pre>
        <div><${Button} variant="soft" icon="copy" onClick=${async () => { try { await navigator.clipboard.writeText(creds); toast('Dados copiados.'); } catch { toast('Não foi possível copiar. Selecione o texto manualmente.', { tone: 'warn' }); } }}>Copiar dados de acesso<//></div></div>
    <//>`;
  }

  return html`<${Modal} title=${user ? 'Editar pessoa' : 'Nova pessoa'} icon=${user ? 'pencil' : 'user-plus'} onClose=${onClose}
    footer=${html`<${Button} variant="ghost" onClick=${onClose}>Cancelar<//><${Button} type="submit" form="person-form" loading=${busy} icon=${user ? 'save' : 'user-plus'}>${user ? 'Salvar alterações' : 'Criar conta'}<//>`}>
    <form id="person-form" class="form-grid" onSubmit=${submit} noValidate>
      <${Field} class="span-2" label="Nome completo" required error=${err.name}><${Input} value=${f.name} onInput=${set('name')} autocomplete="off" /><//>
      <${Field} class="span-2" label="E-mail" required error=${err.email} hint=${user ? 'O e-mail não pode ser alterado aqui.' : undefined}><${Input} type="email" value=${f.email} onInput=${set('email')} disabled=${!!user} autocomplete="off" /><//>
      <${Field} label="Papel" hint=${self ? 'Você não pode alterar o seu próprio papel.' : undefined}><${Select} value=${f.role} onChange=${set('role')} disabled=${self} options=${Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label }))} /><//>
      ${f.role === 'discente' && html`<${Field} label="Matrícula"><${Input} value=${f.matricula} onInput=${set('matricula')} inputmode="numeric" /><//>`}
      ${!user && html`<${Field} class="span-2" label="Senha temporária" error=${err.password} hint="A pessoa pode trocá-la depois usando “Esqueci a senha”.">
        <div class="row" style=${{ flexWrap: 'nowrap' }}><${Input} value=${f.password} onInput=${set('password')} style=${{ fontFamily: 'monospace' }} autocomplete="off" /><${IconButton} icon="refresh-cw" label="Gerar outra senha" variant="ghost" onClick=${() => setF({ ...f, password: tempPassword() })} /></div><//>`}
    </form>
  <//>`;
}

function ImportStudents({ me, onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(null);

  function parse() {
    return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [name, email, matricula] = l.split(/[;\t,]/).map((x) => x.trim());
      return { name, email, matricula };
    });
  }
  async function run() {
    const parsed = parse();
    if (!parsed.length) return toast('Cole pelo menos uma linha: nome; e-mail; matrícula.', { tone: 'warn' });
    setBusy(true);
    const out = [];
    for (const p of parsed) {
      if (!p.name || !isEmail(p.email || '')) { out.push({ ...p, status: 'erro', msg: 'Nome ou e-mail inválido' }); setRows([...out]); continue; }
      const password = tempPassword();
      try { await createAccount({ ...p, role: 'discente', password }, me.id); out.push({ ...p, status: 'ok', password }); }
      catch (ex) { out.push({ ...p, status: 'erro', msg: ex?.code === 'auth/email-already-in-use' ? 'E-mail já cadastrado' : await errMsg(ex) }); }
      setRows([...out]);
    }
    setBusy(false);
  }
  const ok = (rows || []).filter((r) => r.status === 'ok');
  const exportCreds = () => download('acessos-discentes.csv', [csvRow(['Nome', 'E-mail', 'Matrícula', 'Senha temporária']), ...ok.map((r) => csvRow([r.name, r.email, r.matricula, r.password]))].join('\n'));

  return html`<${Modal} title="Importar discentes" icon="file-up" size="lg" onClose=${onClose} dismissible=${!busy}
    footer=${rows
    ? html`${ok.length > 0 && html`<${Button} variant="soft" icon="download" onClick=${exportCreds}>Baixar senhas temporárias (CSV)<//>`}<${Button} onClick=${onClose}>Concluir<//>`
    : html`<${Button} variant="ghost" onClick=${onClose}>Cancelar<//><${Button} icon="user-plus" loading=${busy} onClick=${run}>Criar contas<//>`}>
    ${!rows ? html`<div class="stack-sm"><p class="muted" style=${{ margin: 0 }}>Cole uma linha por discente no formato <span class="kbd">nome; e-mail; matrícula</span> (a matrícula é opcional). Dá para copiar direto de uma planilha. Cada conta recebe uma senha temporária.</p>
      <${Textarea} rows=${10} value=${text} onInput=${(e) => setText(e.target.value)} placeholder=${'Ana Souza; ana@exemplo.com; 20231001\nBruno Lima; bruno@exemplo.com; 20231002'} aria-label="Lista de discentes" />
      <span class="small muted">${plural(parse().length, 'linha', 'linhas')} reconhecida${parse().length === 1 ? '' : 's'}.</span></div>`
    : html`<div class="stack-sm"><div class="row"><${Badge} tone="mint" icon="circle-check">${ok.length} criadas<//><${Badge} tone="rose" icon="circle-alert">${rows.filter((r) => r.status === 'erro').length} com erro<//>${busy && html`<span class="spinner spinner-sm"></span>`}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Nome</th><th>E-mail</th><th>Resultado</th></tr></thead><tbody>${rows.map((r, i) => html`<tr key=${i}><td>${r.name}</td><td class="muted">${r.email}</td>
        <td>${r.status === 'ok' ? html`<${Badge} tone="mint" icon="circle-check">Criada<//>` : html`<${Badge} tone="rose" icon="circle-alert">${r.msg}<//>`}</td></tr>`)}</tbody></table></div>
      ${ok.length > 0 && html`<p class="small muted" style=${{ margin: 0 }}>Baixe o CSV com as senhas temporárias agora — elas não aparecem de novo.</p>`}</div>`}
  <//>`;
}
