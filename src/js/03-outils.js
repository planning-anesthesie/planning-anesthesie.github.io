/*
 * 03-outils.js — Outils communs.
 *  - $(id) : document.getElementById. esc(texte) : échappement HTML (à utiliser pour TOUT texte inséré).
 *  - P(idPoste) → poste ; DOC(idIntervenant) → intervenant.
 *  - Jours fériés (fer, isFer, ferName) calculés, vacances scolaires (loadVac) chargées depuis
 *    data.education.gouv.fr et gardées 7 jours en cache.
 *  - isWE(k) : samedi, dimanche ou férié. needOf(poste, k) : besoin en médecins ce jour-là.
 *  - get(k, d) : contenu brut d'une case ; ids(v) : « b1+gm » → ['b1', 'gm'].
 */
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
