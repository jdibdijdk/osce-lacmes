// Roteiro do paciente simulado (modelo). Mostra SÓ persona, comportamento e perguntas possíveis com respostas.
import { html, useState, useMemo } from '../lib/preact.js';
import { Icon, Badge, Button, Avatar, Loading, ErrorState, Empty, Input, PageHeader, useDoc, Check } from '../lib/ui.js';
import { StationTimer } from '../components/timer.js';
import { norm, clsx } from '../lib/util.js';

export function ModelScript({ params, profile }) {
  const sid = params.sid;
  const preview = profile.role === 'coordenador';
  const station = useDoc(`stations/${sid}`);
  const script = useDoc(`stations/${sid}/private/script`);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [asked, setAsked] = useState({});
  const [round, setRound] = useState(1);

  if (station.error || script.error) return html`<${ErrorState} error=${station.error || script.error} />`;
  if (station.loading || script.loading) return html`<${Loading} />`;
  if (!station.data) return html`<${Empty} icon="map-pin" title="Cabine não encontrada" />`;
  if (!preview && !(station.data.modelIds || []).includes(profile.id)) {
    return html`<${Empty} icon="lock" title="Você não está designado para esta cabine" text="Peça à coordenação para incluir você como modelo." />`;
  }
  const sc = script.data;
  const back = preview ? `/provas/${station.data.examId}/cabines/${sid}?aba=roteiro` : '/';
  if (!sc || !(sc.categories || []).some((c) => c.qa?.length)) {
    return html`<div><${PageHeader} title=${station.data.title} back=${back} backLabel=${preview ? 'Voltar ao editor' : 'Minhas cabines'} />
      <${Empty} icon="messages-square" title="O roteiro ainda está vazio" text="A coordenação precisa cadastrar as perguntas possíveis e as respostas." /></div>`;
  }
  const p = sc.persona || {};
  const cats = sc.categories || [];
  const needle = norm(q);
  const visible = cats.map((c) => ({ ...c, qa: (c.qa || []).filter((x) => (cat === 'all' || cat === c.id) && (!needle || norm(`${x.q} ${x.a}`).includes(needle))) })).filter((c) => c.qa.length);

  return html`<div>
    <${PageHeader} title=${station.data.title} subtitle=${`${station.data.room || 'Cabine'} · roteiro do paciente simulado`} icon="drama" back=${back} backLabel=${preview ? 'Voltar ao editor' : 'Minhas cabines'}
      actions=${html`<${StationTimer} minutes=${station.data.durationMin || 7} resetKey=${round} />
        <${Button} variant="soft" icon="user-plus" onClick=${() => { setAsked({}); setRound(round + 1); }}>Novo candidato<//>`} />
    ${preview && html`<div class="form-info" style=${{ marginBottom: '16px' }}><${Icon} name="eye" size=${18} /><span>Pré-visualização: é exatamente isto que o modelo vê — nada além do roteiro.</span></div>`}

    <div class="grid grid-2" style=${{ marginBottom: '22px', alignItems: 'start' }}>
      <div class="card persona">
        <${Avatar} name=${p.name || 'Paciente'} tone="peach" size=${64} />
        <div><${Badge} tone="peach" icon="drama">Seu personagem<//>
          <h2 style=${{ margin: '8px 0 2px', fontSize: '1.3rem' }}>${p.name}${p.age && html`<span class="muted" style=${{ fontWeight: 400 }}> · ${p.age}</span>`}</h2>
          ${p.role && html`<div class="muted">${p.role}</div>`}
          ${p.summary && html`<p style=${{ margin: '10px 0 0' }}>${p.summary}</p>`}</div>
      </div>
      <div class="card" style=${{ background: 'var(--butter-bg)', color: 'var(--butter-ink)', borderColor: 'var(--butter-accent)' }}>
        <h3 style=${{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}><${Icon} name="lightbulb" size=${18} />Como atuar</h3>
        <p class="case-text" style=${{ margin: 0 }}>${sc.behavior || 'Responda apenas ao que for perguntado, de forma natural.'}</p>
      </div>
    </div>

    <div class="toolbar">
      <div class="searchbox"><${Icon} name="search" size=${18} /><${Input} type="search" placeholder="Buscar pergunta ou resposta" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Buscar no roteiro" /></div>
      <div class="chip-select" role="group" aria-label="Filtrar por assunto">
        <button class="chip" aria-pressed=${cat === 'all'} onClick=${() => setCat('all')}>Todos</button>
        ${cats.map((c) => html`<button key=${c.id} class="chip" aria-pressed=${cat === c.id} onClick=${() => setCat(c.id)}>${c.title}</button>`)}
      </div>
    </div>

    ${visible.length === 0 ? html`<${Empty} compact icon="search" title="Nada encontrado" text="Tente outra palavra ou limpe o filtro." />`
    : visible.map((c) => html`<section key=${c.id} style=${{ marginBottom: '22px' }}>
      <h2 style=${{ fontSize: '.8rem', textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-2)', margin: '0 0 10px' }}>${c.title}</h2>
      ${c.qa.map((x) => html`<button key=${x.id} class=${clsx('script-q', asked[x.id] && 'is-done')} aria-pressed=${!!asked[x.id]} onClick=${() => setAsked({ ...asked, [x.id]: !asked[x.id] })}>
        <${Icon} name=${asked[x.id] ? 'circle-check' : 'message-square-quote'} size=${22} style=${{ color: 'var(--peach-accent)', marginTop: '2px' }} />
        <span class="grow"><div class="q-text">${x.q}</div><div class="a-text">${x.a}</div></span></button>`)}
    </section>`)}
    <p class="small muted">Toque em uma pergunta para marcá-la como já respondida. “Novo candidato” limpa as marcações.</p>
  </div>`;
}
