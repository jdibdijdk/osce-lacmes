// Popula o Emulator Suite (Auth + Firestore) com os mesmos dados do modo demonstração.
// Uso: npm run emulators   (num terminal)   e   npm run seed:emulator   (em outro)
// Depois abra  http://localhost:5173/?emulator  e entre com  coord@demo.osce / demo123.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, writeBatch, setLogLevel } from 'firebase/firestore';
import { buildSeed, DEMO_PASSWORD } from '../js/data/seed.js';

setLogLevel('silent');
const AUTH = 'http://127.0.0.1:9099';
const { docs, accounts } = buildSeed();

// 1) contas no Auth (o emulador aceita definir o uid via localId)
let n = 0;
for (const acc of Object.values(accounts)) {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, // "owner" = admin do emulador
    body: JSON.stringify({ email: acc.email, password: acc.password || DEMO_PASSWORD, displayName: acc.name, localId: acc.uid }),
  });
  if (res.ok) n += 1;
  else if (!/EMAIL_EXISTS|DUPLICATE_LOCAL_ID/.test(await res.text())) throw new Error(`Falha ao criar ${acc.email}`);
}
console.log(`Auth: ${n} contas criadas`);

// 2) documentos no Firestore (ignora as regras)
const env = await initializeTestEnvironment({ projectId: 'demo-osce', firestore: { host: '127.0.0.1', port: 8080 } });
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const entries = Object.entries(docs);
  for (let i = 0; i < entries.length; i += 400) {
    const b = writeBatch(db);
    for (const [path, data] of entries.slice(i, i + 400)) b.set(doc(db, path), JSON.parse(JSON.stringify(data)));
    await b.commit();
  }
  console.log(`Firestore: ${entries.length} documentos gravados`);
});
await env.cleanup();
