/*
 * 03-outils.js — Outils communs.
 *  - $(id) : document.getElementById. esc(texte) : échappement HTML (à utiliser pour TOUT texte inséré).
 *  - P(idPoste) → poste ; DOC(idIntervenant) → intervenant.
 *  - Jours fériés (fer, isFer, ferName) calculés, vacances scolaires (loadVac) chargées depuis
 *    data.education.gouv.fr et gardées 7 jours en cache.
 *  - isWE(k) : samedi, dimanche ou férié. needOf(poste, k) : besoin en médecins ce jour-là.
 *  - get(k, d) : contenu brut d'une case ; ids(v) : « b1+gm » → ['b1', 'gm'].
 */
// Pictogrammes au trait de l'interface (pas d'emoji hors du chat) : pic('attente'), pic('note')…
const PICS = {
  attente: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  note: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  message: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  batiment: '<path d="M5 20V5h10v15M15 10h4v10M3 20h18M8.5 9h3M8.5 13h3"/>',
  interdit: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  verrou: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  lieu: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2"/>',
  alerte: '<path d="M12 4 2.8 20h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  cloche: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  piece: '<path d="m20 11-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.8 16.6a1.6 1.6 0 0 1-2.3-2.3L15 6.8"/>',
  fichier: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>'
};
const pic = n => `<svg class="pi" viewBox="0 0 24 24" aria-hidden="true">${PICS[n]}</svg>`;

const $ = id => document.getElementById(id);
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const P = id => S.posts.find(p => p.id === id);
const DOC = id => S.docs.find(d => d.id === id);
const fg = hex => {
  const n = parseInt((okc(hex) ? hex : '#888888').slice(1), 16),
    r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#122630' : '#ffffff';
};
const MO = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre'
];
const DW = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const fc = {};
function fer(y) {
  if (fc[y]) return fc[y];
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  const E = ymd(new Date(y, mo - 1, da));
  return (fc[y] = new Set([
    y + '-01-01',
    addD(E, 1),
    y + '-05-01',
    y + '-05-08',
    addD(E, 39),
    addD(E, 50),
    y + '-07-14',
    y + '-08-15',
    y + '-11-01',
    y + '-11-11',
    y + '-12-25'
  ]));
}
const isFer = k => fer(+k.slice(0, 4)).has(k);
const ferName = k => {
  if (!isFer(k)) return '';
  const md = k.slice(5),
    y = +k.slice(0, 4),
    F = {
      '01-01': "Jour de l'an",
      '05-01': 'Fête du travail',
      '05-08': 'Victoire 1945',
      '07-14': 'Fête nationale',
      '08-15': 'Assomption',
      '11-01': 'Toussaint',
      '11-11': 'Armistice',
      '12-25': 'Noël'
    };
  if (F[md]) return F[md];
  const L = [...fer(y)];
  return k === L[1]
    ? 'Lundi de Pâques'
    : k === L[4]
      ? 'Ascension'
      : k === L[5]
        ? 'Lundi de Pentecôte'
        : 'Férié';
};
// Vacances scolaires : source officielle data.education.gouv.fr (calendrier scolaire), mise en cache 7 jours
let VAC = [];
const vacOf = k => {
  const v = VAC.find(o => o.from <= k && k < o.to);
  return v ? v.n : '';
};
const VURL =
  'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records';
const vDay = x => {
  const t = new Date(x);
  return isNaN(t) ? '' : new Date(t.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
};
async function loadVac(force) {
  const z = (S && S.zone) || 'A',
    c = ls(KEY + '-vac');
  if (z === '-') {
    VAC = [];
    return;
  }
  if (c && c.z === z && Array.isArray(c.L)) {
    VAC = c.L;
    if (!force && Date.now() - c.at < 7 * 864e5) return;
  }
  try {
    const since = addD(TK, -400),
      L = [],
      seen = new Set();
    for (let off = 0; off < 400; off += 100) {
      const q = new URLSearchParams({
        select: 'description,start_date,end_date',
        where: `zones="Zone ${z}" and end_date>="${since}" and population!="Enseignants"`,
        order_by: 'start_date',
        limit: '100',
        offset: String(off)
      });
      const r = await fetch(VURL + '?' + q, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(),
        res = Array.isArray(j.results) ? j.results : [];
      for (const o of res) {
        const n = String(o.description || '')
            .trim()
            .slice(0, 60),
          f = vDay(o.start_date),
          t = vDay(o.end_date);
        if (!/^(Vacances|Pont)/i.test(n) || !f || !t || t <= f) continue;
        const id = n + f + t;
        if (seen.has(id)) continue;
        seen.add(id);
        L.push({ n, from: f, to: t });
      }
      if (res.length < 100) break;
    }
    if (L.length) {
      VAC = L.sort((a, b) => (a.from < b.from ? -1 : 1));
      ls(KEY + '-vac', { z, at: Date.now(), L: VAC });
    }
  } catch (e) {
    if (force) throw e;
  }
}
const vacShort = n => n.replace(/^Vacances (de la |de l'|d'|de )?/i, '').replace(/^Pont de l'/i, 'Pont ');
const isWE = k => {
  const w = D(k).getDay();
  return w === 0 || w === 6 || isFer(k);
};
const dayOk = (p, k) =>
  !Array.isArray(p.days) || p.days.includes(D(k).getDay()) || (Array.isArray(p.extra) && p.extra.includes(k));
const needOf = (p, k) =>
  typeof BLOC === 'function' && BLOC() && p.id === BLOC().id && blocClosed(k)
    ? 0
    : isWE(k)
      ? +p.ne || 0
      : dayOk(p, k)
        ? +p.nw || 0
        : 0;
const get = (k, d) => S.plan[k]?.[d];
const ids = v => (v || '').split('+').filter(Boolean);
