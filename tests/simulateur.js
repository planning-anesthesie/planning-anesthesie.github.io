/*
 * Simulateur de Supabase pour les tests : l'appli tourne dans un vrai navigateur (Playwright),
 * mais avec une fausse base en mémoire. Aucune donnée réelle, aucun accès réseau à Supabase.
 *
 * - DONNEES : un petit service fictif (3 médecins, 2 intérimaires) sur la semaine du 30/11/2026.
 * - installerSimulateur(contexte, page, role) : à appeler avant d'ouvrir la page.
 *   role = 'admin' | 'member' | 'secretary' | 'chief'.
 */

// Planning fictif : une ligne par intervenant, une colonne par jour (lundi 30/11 → dimanche 6/12)
const JOURS = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const SEMAINE = {
  d1: ['b1+gm', 'rs', 'cs', 'sspi', 'divld', '', ''],
  d2: ['sspi', 'b1', 'gu', 'rs', 'b1', 'gm', ''],
  d3: ['cs', 'gu', 'rs', 'b1', '', '', 'gu'],
  i1: ['', '', '', '', 'b1+gu', 'rs', 'gm'],
  i2: ['gu', 'rs', 'b1', 'cs+gm', 'rs', 'gu', 'rs']
};

function casesFictives() {
  const cases = [];
  const ajouter = (day, doc, post) => cases.push({ day, doc_id: doc, post_id: post, note: null });
  for (const [doc, ligne] of Object.entries(SEMAINE)) ligne.forEach((p, i) => p && ajouter(JOURS[i], doc, p));
  for (const j of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']) ajouter(j, 'd1', 'ca');
  ajouter('2026-12-09', 'd1', 'gm');
  ajouter('2026-12-10', 'd1', 'rs');
  ajouter('2026-12-22', 'd1', 'ind');
  return cases;
}

// Exécuté DANS la page, avant le chargement de l'appli : remplace window.supabase par une fausse base.
function scriptDansLaPage([cases, role]) {
  const db = {
    profiles: [
      {
        id: 'u1', email: 'medecin@exemple.fr', display_name: 'Dr Lefèvre', role, active: true,
        must_change_pw: false, prefs: {}, created_at: 1, doc_id: role === 'secretary' ? null : 'd1'
      }
    ],
    service_state: [
      {
        id: 1, updated_at: 't0', updated_by: null,
        data: {
          dl: { '2027-01': '2026-12-10' },
          docs: [
            { id: 'd1', name: 'Lefèvre' }, { id: 'd2', name: 'Moreau' }, { id: 'd3', name: 'Roux' },
            { id: 'i1', name: 'Intérim Garnier', tmp: true }, { id: 'i2', name: 'Intérim Petit', tmp: true }
          ]
        }
      }
    ],
    assignments: cases,
    assignment_log: [],
    push_subs: [],
    alerts: [],
    swaps: [
      {
        id: 7, created_at: '2026-11-27T10:00:00Z', from_doc: 'd2', to_doc: 'd1', day_a: '2026-12-05', post_a: 'gm',
        day_b: '2026-12-09', post_b: 'gm', msg: 'mariage de ma sœur', status: 'proposed'
      }
    ],
    swap_events: [{ swap_id: 7, at: '2026-11-27T10:00:00Z', by_name: 'Moreau', action: 'proposé', detail: 'mariage de ma sœur' }],
    change_requests: [
      {
        id: 4, created_at: '2026-11-30T09:00:00Z', created_by: 'u9', by_name: 'Secrétariat', day: '2026-12-03',
        doc_id: 'd1', old_post: 'divld', new_post: 'cs', note: 'échange avec Dr Moreau', status: 'proposed'
      }
    ]
  };
  // Requête façon supabase-js : sb.from('table').select().eq(...).then(...)
  const requete = table => {
    let op = 'select', valeur = null;
    const filtres = [];
    const q = {
      select: () => q, order: () => q, range: () => q, limit: () => q, lte: () => q,
      eq(k, v) { filtres.push(r => r[k] === v); return q; },
      in(k, v) { filtres.push(r => v.includes(r[k])); return q; },
      gte(k, v) { filtres.push(r => r[k] >= v); return q; },
      single() { q.une = true; return q; },
      maybeSingle() { q.une = true; return q; },
      update(x) { op = 'update'; valeur = x; return q; },
      upsert(x) { op = 'upsert'; valeur = x; return q; },
      insert(x) { op = 'insert'; valeur = x; return q; },
      delete() { op = 'delete'; return q; },
      then(res) {
        const T = db[table] || [];
        const lignes = T.filter(r => filtres.every(f => f(r)));
        if (op === 'update') {
          lignes.forEach(r => Object.assign(r, valeur, table === 'service_state' ? { updated_at: 't' + Math.random() } : {}));
          return res({ data: lignes.map(r => ({ updated_at: r.updated_at })), error: null });
        }
        if (op === 'upsert') {
          for (const x of valeur) {
            const e = T.find(r => r.day === x.day && r.doc_id === x.doc_id);
            if (e) Object.assign(e, x); else T.push({ ...x });
          }
          return res({ data: null, error: null });
        }
        if (op === 'insert') return res({ data: null, error: null });
        if (op === 'delete') { db[table] = T.filter(r => !lignes.includes(r)); return res({ data: null, error: null }); }
        return res({ data: JSON.parse(JSON.stringify(q.une ? lignes[0] : lignes)), error: null });
      }
    };
    return q;
  };
  window.supabase = {
    createClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: { access_token: 'x' } } }),
        getUser: async () => ({ data: { user: { id: 'u1', email: 'medecin@exemple.fr' } } }),
        signOut: async () => {}, updateUser: async () => ({ error: null }),
        signInWithPassword: async () => ({ error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
      },
      // les appels RPC sont notés dans window.__rpc pour pouvoir les vérifier
      rpc: async (fn, args) => {
        window.__rpc = (window.__rpc || []).concat([[fn, args]]);
        return { data: fn === 'respond_change' ? 'accepted' : 7, error: null };
      },
      from: requete,
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel() {}
    })
  };
  try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch (e) {}
}

async function installerSimulateur(contexte, page, role) {
  // pas de réseau extérieur pendant les tests
  await contexte.route('https://data.education.gouv.fr/**', r => r.abort());
  await contexte.route('**/fonts.g*/**', r => r.abort());
  await contexte.route('**/supabase.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await contexte.route('**/functions/v1/rappels', r =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"users":1,"sent":1}' })
  );
  // index.html : on retire la CSP (qui interdit eval) et on expose window.__E pour piloter l'appli
  await contexte.route(/\/index\.html$|\/$/, async r => {
    const rep = await r.fetch();
    let html = await rep.text();
    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
    html = html.replace('<script>\n{\n', '<script>\n{\nwindow.__E = s => eval(s);\n');
    await r.fulfill({ response: rep, body: html });
  });
  await page.addInitScript(scriptDansLaPage, [casesFictives(), role]);
}

module.exports = { installerSimulateur };
