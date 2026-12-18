/*
 * 04-regles.js — Règles métier du planning.
 *  - PS(k, d) : postes d'une case (le jour de CS½, l'autre activité compte pour moitié).
 *  - hrs(poste, k) : heures comptées (garde de nuit en semaine = hn, 14 h par défaut).
 *  - mayEdit(d) : l'utilisateur peut-il modifier la ligne d ? allowed(poste) : peut-il poser ce poste ?
 *  - combine(case, poste) : ajoute ou retire un poste dans une case (journée + garde de nuit,
 *    CS½ cumulable, réunions cumulables avec tout).
 *  - mode / cur : vue Semaine ('w') ou Mois ('m') de l'onglet Équipe et date affichée ; range() : jours affichés.
 *  - coverage(k) : couverture des besoins par poste ; gap() : manque.
 *  - weekH(lundi, d) : heures de la semaine et repère (42 h × quotité, réduit d'1/5 par jour d'absence).
 *    wkPct : temps partiel une semaine sur deux. availOf : jours disponibles (lissage sur 3 mois).
 *  - warnsFor(k, d) : alertes d'une case (garde sans journée, poste le lendemain de garde, OFF trop tôt…).
 */
// jour de CS½ : l'autre activité de journée compte pour une demi-journée (moitié de ses heures)
const HALF = 'cs2';
const PS = (k, d) => {
  const L = ids(get(k, d)).map(P).filter(Boolean);
  if (!L.some(p => p.id === HALF)) return L;
  return L.map(p => (p.cat === 'travail' && p.id !== HALF ? { ...p, h: (+p.h || 0) / 2, half: true } : p));
};
const live = k => !S.start || k >= S.start;
const has = (k, d, c) => PS(k, d).some(p => p.cat === c);
const hrs = (p, k) => (p.cat === 'garde' && !isWE(k) ? (p.hn == null ? 14 : +p.hn || 0) : +p.h || 0);
// une case = un poste, ou en semaine : poste de jour + garde de nuit
const mayEdit = d => canAdmin || (canEdit && !!d && (isSec ? !!DOC(d)?.tmp : d === U.me));
const allowed = p => canAdmin || isSec || !p.auto;
const autoOnly = v =>
  ids(v)
    .filter(x => P(x)?.auto)
    .join('+') || null;
const isX = id => P(id)?.cat === 'autre';
function combine(cur, pid) {
  const np = P(pid),
    parts = ids(cur);
  if (!np) return cur;
  if (parts.includes(pid)) return parts.filter(x => x !== pid).join('+') || null;
  if (np.cat === 'autre') return [...parts, pid].join('+');
  const ex = parts.filter(isX),
    main = parts.filter(x => !isX(x));
  let r = pid;
  // CS½ : cumulable avec une autre activité de journée (et une garde)
  if (pid === HALF || (main.includes(HALF) && (np.cat === 'travail' || np.cat === 'garde'))) {
    const tv = main.filter(x => P(x)?.cat === 'travail' && x !== HALF),
      gd = main.filter(x => P(x)?.cat === 'garde');
    const t2 = pid === HALF ? tv.slice(0, 1) : np.cat === 'travail' ? [pid] : tv.slice(0, 1),
      g2 = np.cat === 'garde' ? [pid] : gd.slice(0, 1);
    return [...t2, HALF, ...g2, ...ex].join('+');
  }
  if (main.length === 1) {
    const op = P(main[0]);
    if (op && ((op.cat === 'travail' && np.cat === 'garde') || (op.cat === 'garde' && np.cat === 'travail')))
      r = np.cat === 'garde' ? main[0] + '+' + pid : pid + '+' + main[0];
  } else if (main.length === 2)
    r = np.cat === 'travail' ? pid + '+' + main[1] : np.cat === 'garde' ? main[0] + '+' + pid : pid;
  return [r, ...ex].join('+');
}

let mode = U.mode || 'w',
  scope = 'm',
  brush = null,
  cur = TK,
  openC = null;

function range() {
  if (mode === 'w') {
    const mon = addD(cur, -((D(cur).getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addD(mon, i));
  }
  const d = D(cur),
    y = d.getFullYear(),
    m = d.getMonth(),
    n = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => y + '-' + pad(m + 1) + '-' + pad(i + 1));
}
const gap = c => (c.need > c.who.length && (c.p.auto || c.rq) ? c.need - c.who.length : 0);
function coverage(k) {
  const we = isWE(k),
    out = [];
  for (const p of S.posts) {
    const rq = +((S.req || {})[k] || {})[p.id] || 0,
      need = needOf(p, k) + rq;
    const who = S.docs.filter(d => !d.intern && ids(get(k, d.id)).includes(p.id));
    if (need || who.length) out.push({ p, need, who, rq });
  }
  return out;
}
const pctOf = id => {
  const p = +DOC(id)?.pct;
  return p > 0 && p <= 100 ? p / 100 : 1;
};
function weekH(mon, d) {
  let h = 0,
    abs = 0,
    any = false;
  for (let i = 0; i < 7; i++) {
    const k = addD(mon, i),
      ps = PS(k, d);
    if (ps.length) any = true;
    if (ps.some(p => p.cat === 'absence')) {
      if (!isWE(k)) abs++;
      continue;
    }
    for (const p of ps) h += hrs(p, k);
  }
  return {
    h,
    any,
    abs,
    target: Math.round(Math.max(0, (+S.minH || 0) * wkPct(mon, d) * (1 - Math.min(5, abs) / 5)))
  };
}
// temps partiel une semaine sur deux : semaine de présence = 2 × quotité (plafonné à 100 %), l'autre = le reste
const onWeek = (mon, d) => {
  const r = DOC(d)?.rhythm;
  if (r !== 'even' && r !== 'odd') return null;
  return (isoW(mon) % 2 === 0) === (r === 'even');
};
function wkPct(mon, d) {
  const q = pctOf(d),
    o = onWeek(mon, d);
  if (o === null || q >= 1) return q;
  return o ? Math.min(1, 2 * q) : Math.max(0, 2 * q - 1);
}
// disponibilité sur une période : jours ouvrés hors congés/formation (les congés ne créent pas de dette)
function availOf(months, d) {
  let n = 0;
  for (const ym of months) {
    const [y, m] = ym.split('-').map(Number),
      N = new Date(y, m, 0).getDate();
    for (let i = 1; i <= N; i++) {
      const k = ym + '-' + pad(i);
      if (isWE(k)) continue;
      if (!PS(k, d).some(p => p.cat === 'absence')) n++;
    }
  }
  return n;
}
function capa(mon, d) {
  const w = weekH(mon, d);
  let ind = 0,
    free = 0;
  for (let i = 0; i < 7; i++) {
    const k = addD(mon, i),
      ps = PS(k, d).filter(p => p.cat !== 'autre');
    if (ps.some(p => p.cat === 'indispo')) ind++;
    if (!ps.length && !isWE(k)) free++;
  }
  return { ...w, ind, max: w.h + free * (+S.dayH || 11) };
}
const monOf = k => addD(k, -((D(k).getDay() + 6) % 7));
function warnsFor(k, d) {
  const w = [];
  if (!get(k, d)) return w;
  if (BLOC() && ids(get(k, d)).includes(BLOC().id) && blocClosed(k))
    w.push('bloc fermé ce jour (fermeture institutionnelle)');
  if (has(addD(k, -1), d, 'garde') && (has(k, d, 'travail') || has(k, d, 'garde')))
    w.push("poste le lendemain d'une garde");
  if (
    !isWE(k) &&
    has(k, d, 'garde') &&
    !has(k, d, 'travail') &&
    !has(k, d, 'absence') &&
    !DOC(d)?.tmp &&
    !DOC(d)?.intern
  )
    w.push('garde de nuit sans activité de journée : ajouter un bloc ou une consultation');
  if (ids(get(k, d)).some(x => P(x) && /^off$/i.test(P(x).code))) {
    const wh = weekH(monOf(k), d);
    if (wh.h < wh.target)
      w.push(`plage OFF posée alors que la semaine n'atteint que ${wh.h} h sur ${wh.target} h`);
  }
  return w;
}
