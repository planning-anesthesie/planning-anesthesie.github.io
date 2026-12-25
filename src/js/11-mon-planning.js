/*
 * 11-mon-planning.js — Onglet Mon planning (planning personnel) et barre d'onglets.
 *  - showTab(nom) : affiche 'Me' (Mon planning), 'Team' (Équipe), 'Set' (Réglages) ou 'Chat'.
 *  - Vue Semaine : 5 présentations au choix (U.wv : wA agenda, wB grille horaire, wC mosaïque,
 *    wD frise 24 h, weekCards anciennes cartes) ; vue Mois : monthView.
 *  - Notes de case : noteOf(k, d, idPoste) → { n : nom, t : horaires } (réunions, nom de l'interne '_who').
 *  - renderMe() : redessine l'onglet. applySkin() : habillage de couleurs.
 */
let tab = 'Me',
  meM = TK.slice(0, 7),
  meW = monOf(TK),
  meSel = TK;
function showTab(t) {
  tab = t;
  for (const x of ['Me', 'Team', 'Set', 'Chat']) $('tab' + x).hidden = x !== t;
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.t === t);
  window.scrollTo(0, 0);
  if (t === 'Chat') {
    chatDay = '';
    renderChat();
    return;
  }
  if (t === 'Me') renderMe();
  else render();
}
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-t]');
  if (b) showTab(b.dataset.t);
});
const ICP = {
  travail: '<path d="M4 8h16v12H4z"/><path d="M9 8V5h6v3"/>',
  bloc: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M12 9v6M9 12h6"/>',
  sspi: '<path d="M22 12h-4l-3 8-6-16-3 8H2"/>',
  cs: '<path d="M5 3v6a5 5 0 0 0 10 0V3"/><path d="M10 14v2a5 5 0 0 0 10 0v-3"/><circle cx="20" cy="11" r="2"/>',
  divld:
    '<path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3a1 1 0 0 1-1.4 0l-2.6-2.6a1 1 0 0 1 0-1.4L15 5M9 11l4 4M5 19l-3 3"/>',
  tnc: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  garde: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
  repos:
    '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8M2 17h20M6 10V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
  off: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v3M10 2v3M14 2v3"/>',
  absence: '<path d="M13 8c0-2.8-2.2-5-5-5S3 5.2 3 8M13 8c0-2.8 2.2-5 5-5s5 2.2 5 5M13 8v14M9 22h8"/>',
  for: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  indispo: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  autre:
    '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M22 21v-2a4 4 0 0 0-3-3.9"/>',
  astreinte:
    '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  free: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
};
if (ICP.cs && !ICP.cs2) ICP.cs2 = ICP.cs;
const icoOf = p => {
  const id = p ? p.id : 'free';
  const k =
    /^b\d/.test(id) || (p && BLOC() && p.id === BLOC().id)
      ? 'bloc'
      : ICP[id] &&
          !['travail', 'garde', 'repos', 'absence', 'indispo', 'autre', 'astreinte', 'bloc'].includes(id)
        ? id
        : p
          ? ICP[p.cat]
            ? p.cat
            : 'travail'
          : 'free';
  return `<svg class="ico" viewBox="0 0 24 24">${ICP[k]}</svg>`;
};
const noteable = p => !!p && (p.id === 'reu' || p.cat === 'autre');
const iwOf = (k, d) => (DOC(d)?.intern ? noteOf(k, d, '_who')?.n || '' : '');
const iwAll = () => {
  const n = new Set();
  for (const day of Object.values(S.notes || {}))
    for (const o of Object.values(day || {})) if (o && o._who && o._who.n) n.add(o._who.n);
  return [...n].sort((a, b) => a.localeCompare(b, 'fr'));
};
const noteOf = (k, d, id) => ((S.notes || {})[k] || {})[d]?.[id] || null;
const lbl = (p, k, d) => {
  const n = d && noteOf(k, d, p.id);
  return n && n.n ? p.label + ' · ' + n.n : p.label;
};
const tOf = (p, k, d) =>
  d && noteOf(k, d, p.id)?.t
    ? noteOf(k, d, p.id).t
    : p.cat === 'garde'
      ? isWE(k)
        ? '24 h' + (p.t ? ' · ' + p.t : '')
        : 'nuit' + (p.tn ? ' ' + p.tn : '')
      : p.t || '';
const grad = c => {
  const lt = fg(c) !== '#ffffff';
  return `--c:${c};--f:${lt ? '#122630' : '#ffffff'};background:linear-gradient(135deg,${c},color-mix(in srgb,${c} 78%,${lt ? '#ffffff' : '#000000'}));color:${lt ? '#122630' : '#ffffff'}`;
};
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const MOS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.'
];
const isoW = k => {
  const d = D(k);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const j = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - j) / 864e5 - 3 + ((j.getDay() + 6) % 7)) / 7);
};
function hoursBy(keys, d) {
  const m = {};
  let t = 0;
  for (const k of keys)
    for (const p of PS(k, d)) {
      const h = hrs(p, k);
      if (h > 0) {
        m[p.id] = (m[p.id] || 0) + h;
        t += h;
      }
    }
  return {
    t,
    list: Object.entries(m)
      .map(([id, h]) => ({ p: P(id), h }))
      .sort((a, b) => b.h - a.h)
  };
}
function dayCard(k, d) {
  const ps = PS(k, d),
    day = ps.filter(p => p.cat !== 'garde' && p.cat !== 'autre'),
    g = ps.filter(p => p.cat === 'garde'),
    x = ps.filter(p => p.cat === 'autre');
  const dd = D(k),
    lab = cap(DW[dd.getDay()]) + '. ' + dd.getDate() + (isFer(k) ? ' · ' + ferName(k) + ' (férié)' : ''),
    w = warnsFor(k, d),
    hh = ps.reduce((a, p) => a + hrs(p, k), 0),
    td = k === TK;
  const tag = td ? '<span class="tag">AUJOURD\'HUI</span>' : '',
    wr = w.length ? `<div class="wr">${esc(w.join(' ; '))}</div>` : '';
  const main = day[0] || g[0] || x[0];
  if (!main)
    return `<button class="dcard free${isWE(k) ? ' we' : ''}${td ? ' today' : ''}" id="dc-${k}" data-k="${k}">${tag}<div class="h"><div class="ic">${icoOf(null)}</div><div><div class="tt">Libre</div><div class="ss">${lab}${canEdit ? ' · touchez pour saisir' : ''}</div></div></div>${wr}</button>`;
  const c = col(main),
    lt = fg(c) !== '#ffffff',
    rest = main.cat === 'garde' ? [] : g,
    tm = tOf(main, k, d);
  const title = (main.cat === 'garde' || main.cat === 'autre' ? [main] : day)
    .map(p => esc(lbl(p, k, d)))
    .join(' + ');
  return `<button class="dcard${lt ? ' lt' : ''}${td ? ' today' : ''}" id="dc-${k}" data-k="${k}" style="${grad(c)}">${tag}<div class="h"><div class="ic">${icoOf(main)}</div><div><div class="tt">${title}</div><div class="ss">${lab}${tm ? ' · ' + esc(tm) : ''}</div></div>${hh ? `<span class="hh">${hh} h</span>` : ''}</div>${rest.map(p => `<div class="nn">${icoOf(p)}puis ${esc(p.label)} · ${esc(tOf(p, k))}</div>`).join('')}${(() => {
    const ch = [
      ...day.flatMap(p => roomsOf(p, k)),
      ...(main.cat === 'autre' ? x.slice(1) : x).map(
        p => lbl(p, k, d) + (noteOf(k, d, p.id)?.t ? ' ' + noteOf(k, d, p.id).t : '')
      )
    ];
    return ch.length ? `<div class="xs">${ch.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : '';
  })()}${wr}</button>`;
}
function calB(days) {
  const v = [...new Set(days.map(vacOf).filter(Boolean))],
    f = days.filter(isFer);
  return v.length || f.length
    ? `<div class="calb">${v.map(n => `<span class="vch">${esc(n)}${S.zone && S.zone !== '-' ? ' · zone ' + esc(S.zone) : ''}</span>`).join('')}${f.map(k => `<span class="fch">Férié · ${esc(ferName(k))} (${DW[D(k).getDay()]}. ${D(k).getDate()})</span>`).join('')}</div>`
    : '';
}
const tn = c => `--c:${esc(c)};--f:${fg(c)};background:${esc(c)};color:${fg(c)}`;
const pT = v => {
  const m = String(v || '').match(/(\d{1,2})[:h](\d{2})?\s*[–-]\s*(\d{1,2})[:h]?(\d{2})?/);
  if (!m) return null;
  const a = +m[1] + (+m[2] || 0) / 60;
  let b = +m[3] + (+m[4] || 0) / 60;
  if (b <= a) b += 24;
  return [a, b];
};
const spanOf = (p, k, d) => {
  const nt = d && noteOf(k, d, p.id)?.t;
  if (nt) return pT(nt);
  if (p.cat === 'garde') {
    return pT(isWE(k) ? p.t : p.tn) || (isWE(k) ? [8.5, 32.5] : [18.5, 32.5]);
  }
  return pT(p.t);
};
const carry = (k, d) => {
  const y = addD(k, -1);
  return PS(y, d)
    .map(p => ({ p, s: spanOf(p, y) }))
    .filter(o => o.s && o.s[1] > 24)
    .map(o => ({ p: o.p, b: o.s[1] - 24 }));
};
const fH = x => Math.floor(x) + ':' + pad(Math.round((x % 1) * 60));
function sumS(days, d) {
  const w = weekH(days[0], d),
    hb = hoursBy(days, d),
    den = Math.max(w.h, w.target, 1),
    ok = w.h >= w.target;
  return `<div class="sums"><span class="bh">${w.h} h</span><small>/ ${w.target} h</small><span class="hb">${hb.list.map(o => `<u style="width:${(o.h / den) * 100}%;background:${esc(col(o.p))}"></u>`).join('')}</span><span class="okb${ok ? '' : ' lo'}">${ok ? '✓ atteint' : 'encore ' + (w.target - w.h) + ' h'}</span></div>`;
}
function wA(days, d) {
  return `<div class="vwa">${days
    .map(k => {
      const dd = D(k),
        ps = PS(k, d),
        w = warnsFor(k, d);
      return `<button class="r${k === TK ? ' td' : ''}${isWE(k) ? ' we' : ''}" data-k="${k}"><span class="dy"><small>${DW[dd.getDay()]}</small><b>${dd.getDate()}</b></span><span class="ps">${isFer(k) ? `<i class="fch">Férié · ${esc(ferName(k))}</i>` : ''}${
        ps.length
          ? ps
              .map(p => {
                const rm = roomsOf(p, k);
                return `<span class="p" style="${tn(col(p))}"><b>${esc(p.code)}</b><em>${esc(lbl(p, k, d))}${rm.length ? '<small>' + esc(rm.join(' · ')) + '</small>' : ''}</em><u>${esc(tOf(p, k, d))}</u></span>`;
              })
              .join('')
          : '<span class="p free">Libre</span>'
      }${w.length ? `<span class="wr">${esc(w.join(' ; '))}</span>` : ''}</span></button>`;
    })
    .join('')}</div>`;
}
function wB(days, d) {
  const PX = 19;
  let h = `<div class="vwb"><div class="hd"><span></span>${days
    .map(k => {
      const dd = D(k);
      return `<span class="${k === TK ? 'td' : ''}${vacOf(k) ? ' va' : ''}"><small>${DW[dd.getDay()]}</small><b>${dd.getDate()}</b>${isFer(k) ? '<i class="fch">férié</i>' : ''}</span>`;
    })
    .join(
      ''
    )}</div><div class="bd"><div class="ax">${[0, 4, 8, 12, 16, 20].map(x => `<span style="top:${x * PX}px">${x}h</span>`).join('')}</div>`;
  for (const k of days) {
    let e = '',
      st = 0;
    const ev = (p, a, b, sub, cl) =>
      `<span class="ev${cl || ''}" style="top:${a * PX}px;height:${Math.max(16, (b - a) * PX - 2)}px;${tn(col(p))}">${esc(p.code)}${sub && b - a > 2 ? '<small>' + esc(sub) + '</small>' : ''}</span>`;
    for (const o of carry(k, d)) {
      e += ev(o.p, 0, o.b, '');
      st = Math.max(st, o.b);
    }
    const T = PS(k, d).map(p => ({ p, s: spanOf(p, k, d) })),
      tim = T.filter(o => o.s);
    let n = 0;
    T.forEach((o, i) => {
      if (o.s) {
        const b = Math.min(24, o.s[1]),
          ov = T.slice(0, i).some(x => x.s && x.s[0] < b && o.s[0] < Math.min(24, x.s[1]));
        e += ev(o.p, o.s[0], b, fH(o.s[0]), ov ? ' ov' : '');
      } else if (!tim.length) {
        const a = Math.max(st, 8);
        e += ev(o.p, a, Math.max(a + 4, 19), '');
      } else
        e += `<span class="tg" style="top:${(st || 7) * PX - 18 - n++ * 18}px;${tn(col(o.p))}">${esc(o.p.code)}</span>`;
    });
    if (k === TK) {
      const t = new Date();
      e += `<span class="now" style="top:${(t.getHours() + t.getMinutes() / 60) * PX}px"></span>`;
    }
    h += `<button class="col${isWE(k) ? ' we' : ''}" data-k="${k}" style="height:${24 * PX}px">${e}</button>`;
  }
  return h + '</div></div>';
}
function wC(days, d) {
  const w = weekH(days[0], d),
    ng = days.filter(k => has(k, d, 'garde')).length;
  return `<div class="vwc">${days
    .map(k => {
      const dd = D(k),
        ps = PS(k, d),
        p = ps.find(x => x.cat !== 'autre') || ps[0],
        q = ps.filter(x => x !== p),
        c = p ? col(p) : '';
      return `<button class="t${k === TK ? ' td' : ''}${p ? '' : ' free'}" data-k="${k}" style="${p ? tn(c) : ''}"><span class="d"><span>${cap(DW[dd.getDay()])}. ${dd.getDate()}</span>${isFer(k) ? `<i class="fch">${esc(ferName(k))}</i>` : ''}</span><span class="c">${p ? esc(p.code) : 'Libre'}${q.length ? ` <small>+ ${q.map(x => esc(x.code)).join(' + ')}</small>` : ''}</span>${p ? `<span class="l">${esc([p, ...q].map(x => lbl(x, k, d)).join(' · '))}</span>` : ''}${
        p && [p, ...q].some(x => tOf(x, k, d))
          ? `<span class="x">${esc(
              [p, ...q]
                .map(x => tOf(x, k, d))
                .filter(Boolean)
                .join(' · ')
            )}</span>`
          : ''
      }</button>`;
    })
    .join(
      ''
    )}<div class="t s"><span class="d">Semaine ${isoW(days[0])}</span><span class="c">${w.h} h</span><span class="l">${ng} garde${ng > 1 ? 's' : ''} · repère ${w.target} h${w.h >= w.target ? ' ✓' : ''}</span></div></div>`;
}
function wD(days, d) {
  const L = x => (x / 24) * 100,
    used = new Map();
  let h = `<div class="vwd"><div class="ax"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>`;
  for (const k of days) {
    const dd = D(k);
    let e = '',
      st = 0;
    const ev = (p, a, b, t, cl) => {
      used.set(p.id, p);
      return `<span class="ev${cl || ''}" style="left:${L(a)}%;width:${L(b - a)}%;${tn(col(p))}">${t}</span>`;
    };
    for (const o of carry(k, d)) {
      e += ev(o.p, 0, o.b, esc(o.p.code));
      st = Math.max(st, o.b);
    }
    const T = PS(k, d).map(p => ({ p, s: spanOf(p, k, d) })),
      tim = T.filter(o => o.s);
    T.forEach(o => {
      if (o.s) {
        const b = Math.min(24, o.s[1]),
          inr = tim.some(
            x => x !== o && x.s[0] <= o.s[0] && Math.min(24, x.s[1]) >= b && x.s[1] - x.s[0] > o.s[1] - o.s[0]
          );
        e += inr
          ? ev(o.p, o.s[0], b, '', ' in')
          : ev(
              o.p,
              o.s[0],
              b,
              esc(o.p.code) + (o.p.cat !== 'garde' && b - o.s[0] >= 7 ? ' ' + esc(tOf(o.p, k, d)) : '')
            );
      } else if (!tim.length) e += ev(o.p, st, 24, esc(o.p.label));
      else {
        used.set(o.p.id, o.p);
        e += `<span class="tg" style="${tn(col(o.p))}">${esc(o.p.code)}</span>`;
      }
    });
    h += `<button class="r${k === TK ? ' td' : ''}" data-k="${k}"><span class="dy">${DW[dd.getDay()]}<b>${dd.getDate()}</b>${isFer(k) ? '<i class="fch">férié</i>' : ''}</span><span class="tl${vacOf(k) ? ' va' : ''}">${e}</span></button>`;
  }
  return (
    h +
    (used.size
      ? `<div class="lg">${[...used.values()].map(p => `<span><i style="background:${esc(col(p))}"></i>${esc(p.label)}</span>`).join('')}</div>`
      : '') +
    '</div>'
  );
}
function weekView(d) {
  const days = Array.from({ length: 7 }, (_, i) => addD(meW, i)),
    v = U.wv || 'A';
  if (v === 'E') return weekCards(d);
  return calB(days) + sumS(days, d) + ({ A: wA, B: wB, C: wC, D: wD }[v] || wA)(days, d);
}
function weekCards(d) {
  const days = Array.from({ length: 7 }, (_, i) => addD(meW, i)),
    w = weekH(meW, d),
    hb = hoursBy(days, d),
    den = Math.max(w.h, w.target, 1);
  const strip = `<div class="strip">${days
    .map(k => {
      const dd = D(k);
      return `<button class="dchip${k === TK ? ' on' : ''}${isFer(k) ? ' fe' : ''}${vacOf(k) ? ' va' : ''}" data-go="${k}"><b>${DW[dd.getDay()]}</b><span>${dd.getDate()}</span><i>${PS(
        k,
        d
      )
        .slice(0, 3)
        .map(p => `<u style="background:${esc(col(p))}"></u>`)
        .join('')}</i></button>`;
    })
    .join('')}</div>`;
  const ng = Object.keys(S.plan)
    .filter(k => k >= TK && has(k, d, 'garde'))
    .sort()[0];
  const ok = w.h >= w.target;
  const sum = `<div class="sumc"><div class="row"><div class="bigh">${w.h} h <small>/ ${w.target} h repère</small></div><span class="okb${ok ? '' : ' lo'}">${ok ? '✓ Repère atteint' : 'Encore ' + (w.target - w.h) + ' h'}</span></div>
   <div class="hbar">${hb.list.map(o => `<u style="width:${(o.h / den) * 100}%;background:${esc(col(o.p))}"></u>`).join('')}</div>
   <div class="hleg">${hb.list.length ? hb.list.map(o => `<span><u style="background:${esc(col(o.p))}"></u>${esc(o.p.code)} ${o.h} h</span>`).join('') : '<span>Aucune activité saisie cette semaine</span>'}</div>
   <div class="nx"><span>Prochaine garde</span><b>${ng ? D(ng).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : 'aucune'}</b></div></div>`;
  return (
    calB(days) +
    strip +
    sum +
    `<div class="secl">${days.includes(TK) ? 'Cette semaine' : 'Semaine ' + isoW(meW)}</div>` +
    days.map(k => dayCard(k, d)).join('')
  );
}
function monthView(d) {
  const [y, m] = meM.split('-').map(Number),
    n = new Date(y, m, 0).getDate(),
    first = meM + '-01',
    last = meM + '-' + pad(n),
    mdays = Array.from({ length: n }, (_, i) => meM + '-' + pad(i + 1));
  if (!meSel.startsWith(meM)) meSel = TK.startsWith(meM) ? TK : first;
  const mons = [];
  for (let k = monOf(first); k <= last; k = addD(k, 7)) mons.push(k);
  let g =
    '<div class="wd">' +
    ['L', 'M', 'M', 'J', 'V', 'S', 'D', 'Σ'].map(t => `<span>${t}</span>`).join('') +
    '</div>';
  const wk = [];
  for (const mon of mons) {
    let row = '';
    for (let i = 0; i < 7; i++) {
      const k = addD(mon, i),
        out = !k.startsWith(meM),
        ps = out ? [] : PS(k, d),
        mp = ps.find(p => p.cat !== 'autre') || ps[0];
      row += `<button class="cc${out ? ' out' : ''}${!out && isFer(k) ? ' fe' : ''}${!out && vacOf(k) ? ' va' : ''}${k === TK ? ' td' : ''}${k === meSel && !out ? ' sel' : ''}${!out && warnsFor(k, d).length ? ' wr' : ''}" ${out ? 'disabled' : `data-sel="${k}"`} ${mp ? `style="background:color-mix(in srgb,${esc(col(mp))} 16%,var(--card))"` : ''}><span class="nb">${D(k).getDate()}</span>${ps
        .filter(p => p.cat !== 'autre')
        .slice(0, 2)
        .map(
          p => `<span class="pl" style="background:${esc(col(p))};color:${fg(col(p))}">${esc(p.code)}</span>`
        )
        .join(
          ''
        )}${ps.some(p => p.cat === 'autre') && ps.filter(p => p.cat !== 'autre').length < 2 ? '<span class="pl" style="background:var(--ink);color:var(--card)">RÉU</span>' : ''}</button>`;
    }
    const w = weekH(mon, d);
    wk.push({ mon, w });
    g += `<div class="wk">${row}<div class="wt ${!w.target ? '' : w.h >= w.target ? 'ok' : w.any ? 'lo' : ''}">${w.any ? w.h + 'h' : '—'}</div></div>`;
  }
  const hb = hoursBy(mdays, d),
    tot = hb.t,
    top = hb.list.slice(0, 4),
    oth = hb.list.slice(4).reduce((a, o) => a + o.h, 0),
    segs = top.map(o => ({ c: col(o.p), h: o.h }));
  if (oth) segs.push({ c: '#94a3b8', h: oth });
  const R = 26,
    PC = 2 * Math.PI * R;
  let acc = 0;
  const donut = `<svg width="68" height="68" viewBox="0 0 70 70" style="transform:rotate(-90deg)"><circle cx="35" cy="35" r="${R}" fill="none" stroke="var(--soft)" stroke-width="10"/>${
    tot
      ? segs
          .map(o => {
            const l = (o.h / tot) * PC,
              r = `<circle cx="35" cy="35" r="${R}" fill="none" stroke="${esc(o.c)}" stroke-width="10" stroke-dasharray="${Math.max(0, l - 1.5)} ${PC}" stroke-dashoffset="${-acc}"/>`;
            acc += l;
            return r;
          })
          .join('')
      : ''
  }</svg>`;
  const ng = mdays.filter(k => has(k, d, 'garde')).length,
    na = mdays.filter(k => has(k, d, 'absence')).length;
  const mx = Math.max(1, ...wk.map(o => Math.max(o.w.h, o.w.target)));
  const bars = `<div class="wbars"><span class="ln" style="bottom:${(((+S.minH || 42) * pctOf(d)) / mx) * 70}px"></span>${wk.map(o => `<i style="height:${Math.max(4, (o.w.h / mx) * 70)}px;background:${!o.w.h ? 'var(--soft)' : o.w.h >= o.w.target ? 'var(--acc)' : '#e39b2d'}"></i>`).join('')}</div><div class="wbl">${wk.map(o => `<span>S${isoW(o.mon)}</span>`).join('')}</div>`;
  const tiles = `<div class="two"><div class="tile"><h4>Ce mois-ci</h4><div class="dn">${donut}<div><div class="v">${tot} h</div><small>${ng} garde${ng > 1 ? 's' : ''}${na ? '<br>' + na + " j d'absence" : ''}</small></div></div></div><div class="tile"><h4>Par semaine</h4>${bars}</div></div>`;
  const ps = PS(meSel, d),
    dd = D(meSel);
  const det = `<div class="det"><div class="dh">${dd.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${meSel === TK ? " · aujourd'hui" : ''}${isFer(meSel) ? ` <span class="fch">${esc(ferName(meSel))}</span>` : ''}${vacOf(meSel) ? ` <span class="vch">${esc(vacShort(vacOf(meSel)))}</span>` : ''}</div>${ps.length ? ps.map(p => `<div class="r"><span class="i2" style="${grad(col(p))}">${icoOf(p)}</span><span><b>${esc(lbl(p, meSel, d))}</b><small>${esc([tOf(p, meSel, d), ...roomsOf(p, meSel)].filter(Boolean).join(' · ')) || '&nbsp;'}</small></span><span>${hrs(p, meSel) ? hrs(p, meSel) + ' h' : ''}</span></div>`).join('') : '<div class="r"><span class="i2" style="background:var(--soft);color:var(--mut)">' + icoOf(null) + '</span><span><b>Libre</b></span><span></span></div>'}${warnsFor(meSel, d).length ? `<p class="note" style="color:var(--red);margin:6px 0 0">${esc(warnsFor(meSel, d).join(' ; '))}</p>` : ''}${canEdit ? `<button class="ed" data-k="${meSel}">Modifier ce jour</button>` : ''}</div>`;
  return calB(mdays) + `<div class="calm">${g}</div>` + det + tiles;
}
// Habillage professionnel : les bannières sont regroupées dans une liste « À traiter »,
// repliée sur téléphone (le planning d'abord), ouverte à côté du planning sur ordinateur.
let todoOpen = null;
function todoBox(html) {
  const n = html.split('<div class="dlb').length - 1;
  if (!n || (U.skin || 'marine') !== 'marine') return html;
  const open = todoOpen === null ? matchMedia('(min-width: 1000px)').matches : todoOpen;
  return `<details class="todo"${open ? ' open' : ''}><summary><span><b>${n}</b> ${n > 1 ? 'points' : 'point'} à traiter</span></summary>${html}</details>`;
}
$('agenda').addEventListener(
  'toggle',
  e => {
    if (e.target.matches('.todo')) todoOpen = e.target.open;
  },
  true
);
function renderMe() {
  const me = DOC(U.me),
    mv = U.mv === 'm' ? 'm' : 'w';
  $('mPick').hidden = !!me;
  $('agenda').hidden = $('mPer').hidden = $('mView').hidden = !me;
  for (const b of $('mView').children) b.setAttribute('aria-pressed', b.dataset.v === mv);
  for (const b of $('wvs').children) b.setAttribute('aria-pressed', b.dataset.wv === (U.wv || 'A'));
  $('moreSel').value = String(+U.more || 0);
  $('moreBox').hidden = isSec || !U.me || !DOC(U.me) || !!DOC(U.me).tmp;
  renderSwBadge();
  {
    const yms =
      mv === 'm' ? [meM] : [...new Set(Array.from({ length: 7 }, (_, i) => addD(meW, i).slice(0, 7)))];
    $('mSt').innerHTML = stHtml(yms, yms.length > 1)
      .replace(/ 20\d\d</g, '<');
  }
  if (mv === 'm') {
    const [y, m] = meM.split('-').map(Number);
    $('mTitle').textContent = cap(MO[m - 1]) + ' ' + y;
  } else {
    const e = addD(meW, 6),
      a = D(meW),
      z = D(e);
    $('mTitle').textContent =
      'Du ' +
      a.getDate() +
      (a.getMonth() !== z.getMonth() ? ' ' + MOS[a.getMonth()] : '') +
      ' au ' +
      z.getDate() +
      ' ' +
      MOS[z.getMonth()];
  }
  $('mPrev').setAttribute('aria-label', mv === 'm' ? 'Mois précédent' : 'Semaine précédente');
  $('mNext').setAttribute('aria-label', mv === 'm' ? 'Mois suivant' : 'Semaine suivante');
  $('mWarn').innerHTML = '';
  if (!me && REMOTE && !canAdmin && !isSec) {
    $('mPick').innerHTML =
      '<h2>Compte pas encore relié</h2><p class="note">Votre compte n\'est pas encore relié à une ligne du planning. Demandez à l\'administrateur de le faire dans Réglages, Comptes.</p>';
    return;
  }
  if (!me) {
    $('mWho').textContent = '';
    $('mPickL').innerHTML =
      S.docs
        .map(
          d =>
            `<button class="opt" data-me="${esc(d.id)}" style="background:var(--soft)">${esc(d.name)}</button>`
        )
        .join('') || '<p class="note">Aucun médecin : ajoutez l\'équipe dans Réglages.</p>';
    return;
  }
  $('mWho').textContent = me.name + (canAdmin || isSec || !REMOTE ? ' · changer' : '');
  $('mPer').hidden = !mayEdit(me.id);
  $('mWho').disabled = REMOTE && !canAdmin && !isSec;
  $('agenda').innerHTML =
    todoBox(chgBanner() + finBanner() + (me.id === U.me ? meetBanner() + dlBanner() : '')) +
    `<div class="mem">${mv === 'm' ? monthView(me.id) : weekView(me.id)}</div>`;
  mselPaint();
  let mons;
  if (mv === 'm') {
    const [y, m] = meM.split('-').map(Number),
      n = new Date(y, m, 0).getDate();
    mons = [...new Set(Array.from({ length: n }, (_, i) => monOf(meM + '-' + pad(i + 1))))];
  } else mons = [meW];
  const warn = [];
  for (const mon of mons.filter(m => addD(m, 6) >= TK)) {
    const c = capa(mon, me.id);
    if (c.ind && c.max < c.target)
      warn.push(
        `Semaine du ${D(mon).getDate()} ${MO[D(mon).getMonth()]} : avec ${c.ind} jour(s) d'indisponibilité, vous ne pourrez atteindre que ${c.max} h sur ${c.target} h.`
      );
  }
  $('mWarn').innerHTML = warn
    .map(t => `<div class="warnc"><b>Temps de travail</b><span>${esc(t)}</span></div>`)
    .join('');
}
function applySkin() {
  const k = U.skin || 'marine';
  document.documentElement.dataset.skin = k;
  // habillages « professionnels » : mise en forme commune dans 10-professionnel.css
  document.documentElement.toggleAttribute('data-pro', k === 'marine');
  for (const b of $('skins').children) b.setAttribute('aria-pressed', b.dataset.s === k);
  const m = document.querySelector('meta[name=theme-color]');
  const TC = { vif: '#4338ca', lagon: '#0284c7', soleil: '#f43f5e', jade: '#065f46', marine: '#17324d' };
  if (m && TC[k]) m.content = TC[k];
  if (typeof render === 'function' && S) {
    try {
      render();
      if (tab === 'Me') renderMe();
    } catch (e) {}
  }
}
$('moreSel').onchange = e => {
  U.more = +e.target.value || 0;
  savePrefs();
  sync(U.more ? 'Noté : environ ' + U.more + ' h en plus par semaine' : 'Noté : votre minimum suffit');
};
$('wvs').addEventListener('click', e => {
  const b = e.target.closest('[data-wv]');
  if (!b) return;
  U.wv = b.dataset.wv;
  savePrefs();
  for (const x of $('wvs').children) x.setAttribute('aria-pressed', x === b);
  renderMe();
});
$('skins').addEventListener('click', e => {
  const b = e.target.closest('[data-s]');
  if (!b) return;
  U.skin = b.dataset.s;
  savePrefs();
  applySkin();
});
$('mPrev').onclick = () => {
  if (U.mv === 'm') {
    const [y, m] = meM.split('-').map(Number);
    meM = ymd(new Date(y, m - 2, 1)).slice(0, 7);
  } else meW = addD(meW, -7);
  renderMe();
};
$('mNext').onclick = () => {
  if (U.mv === 'm') {
    const [y, m] = meM.split('-').map(Number);
    meM = ymd(new Date(y, m, 1)).slice(0, 7);
  } else meW = addD(meW, 7);
  renderMe();
};
$('mView').addEventListener('click', e => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  U.mv = b.dataset.v;
  if (U.mv === 'm') {
    meM = (meW <= TK && TK <= addD(meW, 6) ? TK : addD(meW, 3)).slice(0, 7);
  } else {
    meW = monOf(meSel.startsWith(meM) ? meSel : meM + '-01');
  }
  savePrefs();
  renderMe();
  window.scrollTo(0, 0);
});
$('mWho').onclick = () => {
  U.me = '';
  renderMe();
};
$('mPickL').addEventListener('click', e => {
  const b = e.target.closest('[data-me]');
  if (!b) return;
  U.me = b.dataset.me;
  savePrefs();
  renderEditors();
  renderMe();
});
$('agenda').addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) {
    const c = $('dc-' + go.dataset.go);
    if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const sl = e.target.closest('[data-sel]');
  if (sl) {
    meSel = sl.dataset.sel;
    renderMe();
    return;
  }
  const b = e.target.closest('[data-k]');
  if (b && mayEdit(U.me)) openCell(b.dataset.k, U.me);
});
$('mTeam').onclick = () => showTab('Team');
