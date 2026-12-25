/*
 * 02-etat.js — État de l'application et enregistrement.
 *  - S (état partagé du service) : docs (intervenants), posts (postes), plan (planning :
 *    S.plan[jour][idIntervenant] = « idPoste » ou « idPoste+idPoste »), notes (note par case),
 *    rooms, closures (fermetures), dl (dates limites de saisie), sent / final (circuit mensuel),
 *    req (demandes d'intérim), start (début de la répartition), minH (repère hebdomadaire), etc.
 *  - U (préférences de l'utilisateur, propres à son compte) : me (sa ligne), mode, colors, skin, wv…
 *  - norm(x) : complète et migre un état ancien (drapeaux v3…vrh : chaque migration ne joue qu'une fois).
 *    Pour ajouter un poste à tous les services existants, ajouter une migration ici (voir vrh).
 *  - Rôles (fixés à la connexion, voir 18-serveur.js) : canAdmin (administrateur / référent),
 *    isSec (secrétariat), isChief (chef de service, lecture seule), canEdit.
 *  - save() : enregistre localement puis envoie au serveur 0,7 s plus tard (pushRemote).
 *  - savePrefs() : enregistre U dans profiles.prefs.
 *  - Couleurs : col(poste) tient compte de l'habillage (SKC) et des couleurs choisies par l'utilisateur.
 */
function sample() {
  const docs = ['Martin', 'Bernard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Garnier', 'Roux'].map((n, i) => ({
    id: 'd' + i,
    name: n
  }));
  const plan = {},
    mon = addD(TK, -((now.getDay() + 6) % 7)),
    N = docs.length;
  for (let i = 0; i < 14; i++) {
    const k = addD(mon, i),
      dow = D(k).getDay(),
      we = dow === 0 || dow === 6,
      day = {};
    day[docs[(2 * i) % N].id] = 'gm';
    day[docs[(2 * i + 1) % N].id] = 'gu';
    if (i > 0) {
      day[docs[(2 * i - 2) % N].id] = 'rs';
      day[docs[(2 * i - 1) % N].id] = 'rs';
    }
    if (!we) {
      const free = docs.map(d => d.id).filter(id => day[id] !== 'rs');
      free.sort((a, b) => (day[b] ? 1 : 0) - (day[a] ? 1 : 0));
      ['b1', 'cs', 'sspi']
        .filter(p => p !== 'cs' || [2, 3, 4].includes(dow))
        .forEach((p, j) => {
          const id = free[j];
          if (id) day[id] = day[id] ? p + '+' + day[id] : p;
        });
    }
    plan[k] = day;
  }
  return { docs, posts: clone(DEF_POSTS), plan, autoRS: true, ex: true, minH: 42, dayH: 11 };
}
const REMOTE = !!(CFG.url && CFG.key);
const norm = x => {
  x = x && typeof x === 'object' ? x : {};
  if (!Array.isArray(x.docs)) x.docs = [];
  if (!Array.isArray(x.posts)) x.posts = clone(DEF_POSTS);
  if (!x.plan || typeof x.plan !== 'object') x.plan = {};
  if (!x.notes || typeof x.notes !== 'object') x.notes = {};
  if (x.autoRS == null) x.autoRS = true;
  if (!x.v8) {
    if (!x.posts.some(p => p.id === 'ind'))
      x.posts.push({
        id: 'ind',
        code: 'IND',
        label: 'Indisponible',
        color: '#7c8798',
        cat: 'indispo',
        h: 0,
        nw: 0,
        ne: 0,
        auto: false
      });
    x.v8 = true;
  }
  if (!x.v7) {
    if (!x.posts.some(p => p.id === 'tnc'))
      x.posts.push({
        id: 'tnc',
        code: 'TNC',
        label: 'Temps non clinique',
        color: '#7a8f3a',
        cat: 'travail',
        h: 11,
        nw: 0,
        ne: 0,
        auto: false
      });
    x.v7 = true;
  }
  if (!x.v6) {
    for (const p of x.posts) if (p.id === 'reu') p.cat = 'autre';
    if (!x.posts.some(p => p.id === 'off'))
      x.posts.push({
        id: 'off',
        code: 'OFF',
        label: 'Plage OFF',
        color: '#c9d3d8',
        cat: 'repos',
        h: 0,
        nw: 0,
        ne: 0,
        auto: false
      });
    x.v6 = true;
  }
  if (!x.v5) {
    if (!x.posts.some(p => p.id === 'reu'))
      x.posts.push({
        id: 'reu',
        code: 'RÉU',
        label: 'Réunion',
        color: '#5b6f78',
        cat: 'travail',
        h: 0,
        nw: 0,
        ne: 0,
        auto: false
      });
    x.v5 = true;
  }
  if (!x.v4) {
    for (const p of x.posts) if (p.id === 'rs' && p.code === 'RS') p.code = 'RQ';
    x.v4 = true;
  }
  if (!x.v3) {
    for (const p of x.posts)
      if (p.id === 'sspi') {
        p.auto = false;
        p.nw = 0;
      }
    x.v3 = true;
  }
  for (const p of x.posts)
    if (p.auto === undefined) p.auto = p.cat === 'travail' && (+p.nw || 0) > 0 && p.id !== 'divld';
  if (!x.vfu) {
    if (!x.posts.some(p => p.id === 'fu')) {
      const i = x.posts.findIndex(p => p.id === 'for');
      x.posts.splice(i < 0 ? x.posts.length : i, 0, {
        id: 'fu',
        code: 'FU',
        label: 'Formation universitaire (internes)',
        color: '#b07cc6',
        cat: 'absence',
        h: 0,
        nw: 0,
        ne: 0
      });
    }
    x.vfu = true;
  }
  if (!x.vrh) {
    if (!x.posts.some(p => p.id === 'rh')) {
      const i = x.posts.findIndex(p => p.id === 'off');
      x.posts.splice(i < 0 ? x.posts.length : i + 1, 0, {
        id: 'rh',
        code: 'RH',
        label: 'Repos hebdomadaire',
        color: '#a7b8c9',
        cat: 'repos',
        h: 0,
        nw: 0,
        ne: 0,
        auto: false
      });
    }
    x.vrh = true;
  }
  if (!x.vjf) {
    if (!x.posts.some(p => p.id === 'jf')) {
      const i = x.posts.findIndex(p => p.id === 'cet');
      x.posts.splice(i < 0 ? x.posts.length : i + 1, 0, {
        id: 'jf',
        code: 'JF',
        label: 'Jour férié récupéré',
        color: '#6b8e4e',
        cat: 'absence',
        h: 0,
        nw: 0,
        ne: 0
      });
    }
    x.vjf = true;
  }
  if (!x.vcet) {
    if (!x.posts.some(p => p.id === 'cet')) {
      const i = x.posts.findIndex(p => p.id === 'ca');
      x.posts.splice(i < 0 ? x.posts.length : i + 1, 0, {
        id: 'cet',
        code: 'CET',
        label: 'Compte épargne-temps',
        color: '#2f8a8f',
        cat: 'absence',
        h: 0,
        nw: 0,
        ne: 0
      });
    }
    x.vcet = true;
  }
  if (!x.vcs2) {
    if (!x.posts.some(p => p.id === 'cs2')) {
      const i = x.posts.findIndex(p => p.id === 'cs');
      x.posts.splice(i < 0 ? x.posts.length : i + 1, 0, {
        id: 'cs2',
        code: 'CS½',
        label: 'Consultation demi-journée',
        color: '#9b8fd9',
        cat: 'travail',
        h: 4,
        t: '8:30–12:30',
        nw: 0,
        ne: 0,
        auto: true
      });
    }
    x.vcs2 = true;
  }
  if (!x.vsspi) {
    const p = x.posts.find(p => p.id === 'sspi');
    if (p) {
      if (!p.t || p.t === '8:00–19:00') p.t = '8:30–18:30';
      if (+p.h === 11) p.h = 10;
    }
    x.vsspi = true;
  }
  if (!x.v13) {
    const t = x.posts.find(p => p.id === 'tnc');
    if (t) {
      if (+t.h === 11) t.h = 8;
      if (t.t === '8:00–19:00') t.t = '9:00–17:00';
    }
    x.v13 = true;
  }
  if (!x.v12) {
    const c = x.posts.find(p => p.id === 'cs');
    if (c && !Array.isArray(c.days)) c.days = [2, 3, 4];
    x.v12 = true;
  }
  if (!x.v10) {
    const b = x.posts.find(p => p.id === 'b1');
    if (b && b.code === 'B1') {
      b.code = 'BLOC';
      b.label = 'Bloc opératoire';
    }
    const used = new Set();
    for (const day of Object.values(x.plan))
      for (const v of Object.values(day || {})) for (const t of String(v || '').split('+')) used.add(t);
    x.posts = x.posts.filter(
      p => !(((p.id === 'b2' && p.code === 'B2') || (p.id === 'b3' && p.code === 'B3')) && !used.has(p.id))
    );
    x.v10 = true;
  }
  if (!Array.isArray(x.closures)) x.closures = [];
  if (!['A', 'B', 'C', '-'].includes(x.zone)) x.zone = 'A';
  if (!x.dl || typeof x.dl !== 'object') x.dl = {};
  if (!x.sent || typeof x.sent !== 'object') x.sent = {};
  if (!x.req || typeof x.req !== 'object') x.req = {};
  if (!x.final || typeof x.final !== 'object') x.final = {};
  if (!Array.isArray(x.rooms) || (!x.v11 && x.rooms.map(r => r.id).join() === 'endo,oph,pneu,orth,s5'))
    x.rooms = clone(DEF_ROOMS);
  x.v11 = true;
  if (!x.v9) {
    const T = {
      b1: '7:30–18:30',
      b2: '7:30–18:30',
      b3: '7:30–18:30',
      sspi: '8:30–18:30',
      divld: '8:00–19:00',
      tnc: '9:00–17:00',
      cs: '8:30–16:30',
      for: '9:00–17:00',
      gm: '8:30–8:30',
      gu: '8:30–8:30'
    };
    for (const p of x.posts) {
      if (p.t == null) p.t = T[p.id] || (p.cat === 'garde' ? '8:30–8:30' : '');
      if (p.cat === 'garde' && p.tn == null) p.tn = '18:30–8:30';
    }
    x.v9 = true;
  }
  if (!x.v14) {
    for (const p of x.posts) {
      if (p.id === 'b1' && p.t === '8:00–19:00') p.t = '7:30–18:30';
      if (p.id === 'cs' && p.t === '9:00–17:00') p.t = '8:30–16:30';
    }
    x.v14 = true;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.start || '')) x.start = '2027-01-01';
  if (x.dl) for (const ym of Object.keys(x.dl)) if (ym < x.start.slice(0, 7)) delete x.dl[ym];
  // réunions : réglages des alertes et des rappels (23-reunions.js)
  x.reu = Object.assign({ al: true, eve: true, h: 18, mn: 60, hm: 7 }, x.reu);
  if (x.minH == null) x.minH = 42;
  if (x.dayH == null) x.dayH = 11;
  return x;
};
const ls = (k, v) => {
  try {
    if (v === undefined) {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : null;
    }
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {
    mem = false;
    return null;
  }
};
let isSec = false,
  isChief = false,
  S,
  U,
  mem = true,
  canEdit = true,
  canAdmin = true,
  sb = null,
  prof = null,
  lastAt = null,
  pushT = null,
  prefT = null,
  base = {},
  baseCfg = '';
const cfgOf = x =>
  JSON.stringify({
    docs: x.docs,
    posts: x.posts,
    rooms: x.rooms,
    closures: x.closures,
    zone: x.zone,
    dl: x.dl,
    sent: x.sent,
    final: x.final,
    req: x.req,
    start: x.start,
    minH: x.minH,
    dayH: x.dayH,
    autoRS: x.autoRS,
    reu: x.reu
  });
if (REMOTE) {
  const c = ls(KEY + '-cache');
  S = norm(c && c.S);
  U = Object.assign({ colors: {} }, c && c.U);
} else {
  S = ls(KEY);
  if (!S || !S.docs || S.ex) S = sample();
  S = norm(S);
  U = Object.assign({ me: S.me || 'd0', mode: 'w', colors: {} }, ls(KEY + '-prefs'));
  delete S.me;
}
const tint = c =>
  `--c:${c};--f:${fg(c)};background:color-mix(in srgb,${c} ${fg(c) === '#ffffff' ? 20 : 38}%,var(--card));color:color-mix(in srgb,${c} ${fg(c) === '#ffffff' ? 'var(--tm)' : '30%'},var(--ink))`;
const okc = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const SKC = {
  'marine': {
    'b1': '#1f5aa6',
    'sspi': '#14766f',
    'cs': '#6a4c9c',
    'divld': '#9c3d6b',
    'gm': '#b02a3c',
    'gu': '#bd5a1c',
    'rs': '#dbe1e8',
    'tnc': '#5a7730',
    'ind': '#66727f',
    'reu': '#2a7a9e',
    'off': '#e6eaef',
    'ast': '#c08a24',
    'ca': '#2f8260',
    'for': '#7863a8',
    'rec': '#a9cbbb',
    'cs2': '#9d8bbf'
  },
  'ardoise': {
    'b1': '#3a679b',
    'sspi': '#397a76',
    'cs': '#6f6396',
    'divld': '#8f5c78',
    'gm': '#9b3f4b',
    'gu': '#a9683a',
    'rs': '#a7b0ba',
    'tnc': '#6c7d4c',
    'ind': '#77818c',
    'reu': '#48809a',
    'off': '#ccd2d9',
    'ast': '#ab8644',
    'ca': '#4a8068',
    'for': '#7d74a3',
    'rec': '#9dbbae',
    'cs2': '#a199bb'
  },
  'pastel': {
    'b1': '#5b84b8',
    'sspi': '#3f9a93',
    'cs': '#8c7bb5',
    'divld': '#b07294',
    'gm': '#a8505f',
    'gu': '#c58a45',
    'rs': '#bdb2a6',
    'tnc': '#7f9c5a',
    'ind': '#8b8178',
    'reu': '#4f9fbf',
    'off': '#ddd7cf',
    'ast': '#cfa24a',
    'ca': '#5ea47e',
    'for': '#7d70ad',
    'rec': '#a8cdb8',
    'cs2': '#b4a9cf'
  },
  'lagon': {
    'b1': '#2563eb',
    'sspi': '#0d9488',
    'cs': '#7c3aed',
    'divld': '#db2777',
    'gm': '#e11d48',
    'gu': '#f97316',
    'rs': '#a5b4c4',
    'tnc': '#65a30d',
    'ind': '#64748b',
    'reu': '#0ea5e9',
    'off': '#cbd5e1',
    'ast': '#f59e0b',
    'ca': '#10b981',
    'for': '#8b5cf6',
    'rec': '#6ee7b7',
    'cs2': '#aa7ff3'
  },
  'soleil': {
    'b1': '#6366f1',
    'sspi': '#14b8a6',
    'cs': '#8b5cf6',
    'divld': '#ec4899',
    'gm': '#e11d48',
    'gu': '#ea580c',
    'rs': '#fda4af',
    'tnc': '#84cc16',
    'ind': '#78716c',
    'reu': '#06b6d4',
    'off': '#e7e5e4',
    'ast': '#f59e0b',
    'ca': '#22c55e',
    'for': '#a78bfa',
    'rec': '#86efac',
    'cs2': '#b495f9'
  },
  'jade': {
    'b1': '#1d4ed8',
    'sspi': '#0f766e',
    'cs': '#7c3aed',
    'divld': '#be185d',
    'gm': '#dc2626',
    'gu': '#ea580c',
    'rs': '#a8a29e',
    'tnc': '#4d7c0f',
    'ind': '#57534e',
    'reu': '#0891b2',
    'off': '#d6d3d1',
    'ast': '#d97706',
    'ca': '#16a34a',
    'for': '#9333ea',
    'rec': '#86efac',
    'cs2': '#aa7ff3'
  }
};
const col = p =>
  okc(U.colors && U.colors[p.id])
    ? U.colors[p.id]
    : okc(SKC[U.skin || 'lagon']?.[p.id])
      ? SKC[U.skin || 'lagon'][p.id]
      : okc(p.color)
        ? p.color
        : '#888888';
const sync = (t, err) => {
  $('sync').textContent = t;
  $('sync').classList.toggle('err', !!err);
};
function save() {
  if (!REMOTE) {
    ls(KEY, S);
    return;
  }
  ls(KEY + '-cache', { S, U });
  if (!canEdit || !sb) return;
  sync('Enregistrement…');
  clearTimeout(pushT);
  pushT = setTimeout(pushRemote, 700);
}
function savePrefs() {
  if (!REMOTE) {
    ls(KEY + '-prefs', U);
    return;
  }
  ls(KEY + '-cache', { S, U });
  if (!sb || !prof) return;
  clearTimeout(prefT);
  prefT = setTimeout(
    () =>
      sb
        .from('profiles')
        .update({ prefs: U })
        .eq('id', prof.id)
        .then(({ error }) => {
          if (error) sync('Préférences non enregistrées : ' + error.message, true);
        }),
    700
  );
}
