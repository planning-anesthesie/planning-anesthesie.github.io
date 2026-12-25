/*
 * 05-equipe.js — Onglet Équipe.
 *  - render() : redessine la grille (lignes = intervenants, colonnes = jours), les badges
 *    Provisoire / Définitif, les alertes de la période et les compteurs. Appelée après chaque changement.
 *  - renderAlerts, renderStats, gap3 (écart de jours de présence sur 3 mois glissants).
 *  - setCell(k, d, poste) : SEULE fonction qui modifie une case (pose aussi le RQ après une garde).
 *  - openCell / cellOpts / renderNote : fiche de saisie d'une case (postes, note, nom de l'interne).
 */
// statut du mois : provisoire tant que le planning définitif n'est pas publié (il reste modifiable ensuite)
const stOf = ym => (S.start && ym < S.start.slice(0, 7) ? '' : (S.final || {})[ym] ? 'def' : 'prov');
function stHtml(yms, many) {
  return [...new Set(yms)]
    .map(ym => {
      const t = stOf(ym);
      if (!t) return '';
      const lab = ymLab(ym);
      return t === 'def'
        ? `<span class="stp def">Définitif${many ? ' · ' + esc(lab) : ''}</span>`
        : `<span class="stp prov">Provisoire${many ? ' · ' + esc(lab) : ''}</span>`;
    })
    .join('');
}
function render() {
  setTimeout(() => {
    try {
      mselPaint();
    } catch (e) {}
  });
  try {
    renderWf();
  } catch (e) {}
  const days = range(),
    d0 = D(days[0]),
    d1 = D(days[days.length - 1]);
  {
    const yms = [...new Set(days.map(k => k.slice(0, 7)))],
      pv = yms.some(y => stOf(y) === 'prov');
    $('stBar').innerHTML =
      stHtml(yms, yms.length > 1) +
      (pv
        ? '<small class="stn">Planning non encore publié comme définitif : il peut encore changer.</small>'
        : '');
    $('board').classList.toggle('prov', pv);
    renderClzBox();
    renderPdBox();
  }
  $('title').innerHTML =
    mode === 'w'
      ? `Semaine du ${d0.getDate()} ${MO[d0.getMonth()]}<small>au ${d1.getDate()} ${MO[d1.getMonth()]} ${d1.getFullYear()}</small>`
      : `${MO[d0.getMonth()][0].toUpperCase() + MO[d0.getMonth()].slice(1)} ${d0.getFullYear()}<small>${S.docs.length} médecins</small>`;
  $('pal').innerHTML =
    S.posts
      .filter(allowed)
      .map(
        p =>
          `<button class="chip" data-b="${esc(p.id)}" aria-pressed="${brush === p.id}"><i style="background:${esc(col(p))}"></i>${esc(p.code)}</button>`
      )
      .join('') + `<button class="chip" data-b="x" aria-pressed="${brush === 'x'}">Gomme</button>`;
  $('hint').textContent = isChief
    ? "Chef de service : consultation du planning de toute l'équipe. Touchez une date pour voir qui est où."
    : !canEdit
      ? "Lecture seule : touchez une date pour voir qui est où. Seul l'administrateur modifie le planning."
      : !mem
        ? 'Stockage indisponible ici : les saisies seront perdues à la fermeture.'
        : brush
          ? brush === 'x'
            ? 'Gomme : touchez les cases à vider. Retouchez « Gomme » pour arrêter.'
            : 'Pinceau ' + P(brush).label + ' : touchez les cases à remplir.'
          : 'Touchez une case pour affecter un poste, une date pour voir la couverture, ou choisissez un pinceau.';
  const av = n => {
    let x = 0;
    for (const c of n) x = (x * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${x} 45% 55%)`;
  };
  const ini = n =>
    n
      .split(/[\s-]+/)
      .map(w => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
  let h = `<table class="g g2 ${mode === 'w' ? 'wk' : 'mo'}"><thead><tr><th class="nm"><span class="sr">Médecin</span></th>`;
  for (const k of days) {
    const cv = live(k) ? coverage(k) : [],
      miss = cv.reduce((s, c) => s + gap(c), 0),
      dd = D(k);
    h += `<th class="${isWE(k) ? 'we' : ''} ${isFer(k) ? 'fer' : ''} ${vacOf(k) ? 'vac' : ''} ${k === TK ? 'today' : ''}" ${isFer(k) || vacOf(k) ? `title="${esc([ferName(k), vacOf(k)].filter(Boolean).join(' · '))}"` : ''}><button data-day="${k}" aria-label="Couverture du ${dd.getDate()} ${MO[dd.getMonth()]}${isFer(k) ? ', férié (' + esc(ferName(k)) + ')' : ''}${vacOf(k) ? ', ' + esc(vacOf(k)) : ''}${miss ? ', ' + miss + ' poste(s) à pourvoir' : ''}"><span class="dw">${DW[dd.getDay()]}</span><span class="dn">${dd.getDate()}</span><span class="cv2 ${miss ? 'ko' : ''}">${miss ? miss : ''}</span>${closedTxt(k) ? `<span class="clz" title="${esc(closedTxt(k))}">${blocClosed(k) ? 'fermé' : '−' + (S.rooms || []).filter(r => r.on && closedOn(k, r.id)).length}</span>` : ''}${!blocClosed(k) && pendOn(k).length ? '<span class="clz pend" title="Fermeture proposée, à valider par le chef de service">à valider</span>' : ''}</button></th>`;
  }
  h += '</tr></thead><tbody>';
  for (const doc of S.docs) {
    h += `<tr class="${doc.id === U.me ? 'me' : ''}"><td class="nm"><div class="nmw"><span class="av" style="background:${av(doc.name)}">${esc(ini(doc.name))}</span><span class="nt"><span class="nn">${esc(doc.name)}${doc.tmp ? ' <small class="itag">intérim</small>' : ''}${doc.intern ? ' <small class="itag ntag">interne</small>' : ''}</span>${
      mode === 'w'
        ? (() => {
            const w = weekH(days[0], doc.id);
            return `<span class="hp ${w.any ? (w.h < w.target ? 'lo' : 'ok') : ''}">${w.any ? w.h + ' h' : '—'}</span>`;
          })()
        : ''
    }</span></div></td>`;
    for (const k of days) {
      const all = PS(k, doc.id),
        pd =
          typeof CHG !== 'undefined'
            ? CHG.find(r => r.status === 'proposed' && r.day === k && r.doc_id === doc.id)
            : null,
        w = warnsFor(k, doc.id);
      // proposition en attente : affichée en pointillés (ne compte ni dans les heures, ni dans les alertes, ni dans le tirage)
      const sp = swPend(k, doc.id),
        sh = pd ? ids(pd.new_post).map(P).filter(Boolean) : all,
        ps = sh.filter(x => x.cat !== 'autre'),
        xs = sh.filter(x => x.cat === 'autre');
      const body =
        (ps.length
          ? ps.map(x => `<span class="cp" style="${tint(esc(col(x)))}">${esc(x.code)}</span>`).join('')
          : pd
            ? '<span class="cp">—</span>'
            : '<span class="dot"></span>') +
        (pd ? `<span class="pdg" aria-hidden="true">${pic('attente')}</span>` : '') +
        (sp.length ? '<span class="swg" aria-hidden="true">⇄</span>' : '');
      h += `<td class="${isWE(k) ? 'we' : ''} ${k === TK ? 'today' : ''}"><button class="cell c2${ps.length === 2 ? ' duo' : ps.length > 2 ? ' duo trio' : ''}${w.length ? ' warn' : ''}${pd ? ' pend' : ''}${sp.length ? ' swp' : ''}" data-k="${k}" data-d="${esc(doc.id)}" ${pd ? `title="Proposition du secrétariat en attente · actuellement : ${esc(lblv(pd.old_post))}"` : sp.length ? `title="Échange en attente · ${esc(sp.map(swTxt).join(' ; '))}"` : ''} aria-label="${esc(doc.name)}, ${D(k).getDate()} ${MO[D(k).getMonth()]}${all.length ? ', ' + esc(all.map(x => x.label).join(' + ')) : ', libre'}${doc.intern && iwOf(k, doc.id) ? ', ' + esc(iwOf(k, doc.id)) : ''}${pd ? ', proposition en attente : ' + esc(lblv(pd.new_post)) : ''}${sp.length ? ', échange en attente' : ''}">${body}${xs.length ? `<i class="xd" style="background:${esc(col(xs[0]))}"></i>` : ''}${doc.intern && iwOf(k, doc.id) ? `<span class="iw">${esc(iwOf(k, doc.id))}</span>` : ''}</button></td>`;
    }
    h += '</tr>';
  }
  $('board').innerHTML = h + '</tbody></table>';
  if (mode === 'm') {
    const t = $('board').querySelector('.today');
    if (t) $('board').scrollLeft = Math.max(0, t.offsetLeft - 140);
  }
  $('exLine').hidden = !S.ex;
  renderAlerts(days);
  renderStats();
  if (typeof renderMe === 'function' && tab === 'Me') renderMe();
}

function renderAlerts(days) {
  const L = [];
  for (const k of days.filter(live)) {
    const dd = D(k),
      lab = DW[dd.getDay()] + ' ' + dd.getDate();
    for (const c of coverage(k))
      if (gap(c))
        L.push(
          `${lab} : ${c.p.label} non pourvu (${c.who.length}/${c.need})${c.rq ? ` · demande d'intérim de l'administrateur` : ''}`
        );
    if (D(k).getDay() === 1)
      for (const d of S.docs.filter(x => !x.tmp && !x.intern)) {
        const c = capa(k, d.id);
        if (c.ind && c.max < c.target)
          L.push(
            `§Semaine du ${dd.getDate()} ${MO[dd.getMonth()]} : ${d.name}, ${c.ind} indisponibilité(s), ${c.max} h possibles sur ${c.target} h`
          );
      }
    if (D(k).getDay() === 1)
      for (const d of S.docs.filter(x => !x.tmp && !x.intern)) {
        const w = weekH(k, d.id);
        if (w.any && w.h < w.target)
          L.push(
            `§Semaine du ${dd.getDate()} ${MO[dd.getMonth()]} : ${d.name} à ${w.h} h, sous le repère indicatif de ${w.target} h`
          );
      }
    for (const d of S.docs) {
      for (const w of warnsFor(k, d.id))
        L.push(
          `${lab} : ${d.name} affecté(e) en ${PS(k, d.id)
            .map(x => x.label)
            .join(' + ')}, ${w}`
        );
    }
  }
  $('alerts').innerHTML = L.length
    ? L.slice(0, 40)
        .map(t => (t[0] === '§' ? `<li class="info">${esc(t.slice(1))}</li>` : `<li>${esc(t)}</li>`))
        .join('') + (L.length > 40 ? `<li>… et ${L.length - 40} autres</li>` : '')
    : !days.some(live)
      ? `<li class="info">Période antérieure au début de la répartition dans l'appli (${esc(D(S.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))}) : planning fait hors de l'appli.</li>`
      : '<li class="ok">Tous les besoins sont couverts et aucun conflit de repos ni semaine sous le minimum sur la période.</li>';
}

// lissage sur 3 mois glissants : mois de fin + 2 précédents
const last3 = ym => {
  const [y, m] = ym.split('-').map(Number);
  return new Set([0, 1, 2].map(i => ymd(new Date(y, m - 1 - i, 1)).slice(0, 7)));
};
const worked = (k, d) => PS(k, d).some(p => p.cat === 'travail' || p.cat === 'garde');
function gap3(ym) {
  const ms = last3(ym),
    days = {};
  let tot = 0,
    sp = 0;
  const av = {};
  for (const d of S.docs.filter(x => !x.tmp && !x.intern)) {
    days[d.id] = 0;
    av[d.id] = pctOf(d.id) * availOf([...ms], d.id);
    sp += av[d.id];
  }
  for (const [k, day] of Object.entries(S.plan)) {
    if (!ms.has(k.slice(0, 7)) || !live(k)) continue;
    for (const d in day)
      if (d in days && worked(k, d)) {
        days[d]++;
        tot++;
      }
  }
  const out = {};
  for (const d of S.docs)
    out[d.id] =
      d.tmp || d.intern
        ? { n: 0, gap: 0 }
        : { n: days[d.id], gap: sp ? Math.round((days[d.id] - (tot * av[d.id]) / sp) * 10) / 10 : 0 };
  return out;
}
function renderStats() {
  const d = D(cur),
    y = d.getFullYear(),
    m = d.getMonth(),
    pre = scope === 'm' ? y + '-' + pad(m + 1) + '-' : y + '-';
  $('stTitle').textContent = scope === 'm' ? 'Compteurs de ' + MO[m] : 'Compteurs ' + y;
  const G3 = gap3(scope === 'm' ? y + '-' + pad(m + 1) : y + '-12');
  const rows = S.docs.map(doc => {
    const r = { name: doc.name, pct: +doc.pct || 100, g: 0, gwe: 0, ast: 0, trav: 0, abs: 0, h: 0 };
    for (const [k, day] of Object.entries(S.plan)) {
      if (!k.startsWith(pre)) continue;
      for (const p of PS(k, doc.id)) {
        r.h += hrs(p, k);
        if (p.cat === 'garde') {
          r.g++;
          if (isWE(k)) r.gwe++;
        } else if (p.cat === 'astreinte') r.ast++;
        else if (p.cat === 'travail') r.trav++;
        else if (p.cat === 'absence') r.abs++;
      }
    }
    r.gap = doc.tmp || doc.intern ? null : G3[doc.id].gap;
    return r;
  });
  const mx = Math.max(1, ...rows.map(r => r.g));
  $('stats').innerHTML =
    '<thead><tr><th>Médecin</th><th>Gardes</th><th>dont WE/fériés</th><th>Astr.</th><th>Jours trav.</th><th>Absences</th><th>Heures</th><th title="Jours travaillés sur les 3 derniers mois, comparés à la part attendue selon la quotité et les jours disponibles (congés et formations déduits)">Écart 3 mois</th></tr></thead><tbody>' +
    rows
      .map(
        r =>
          `<tr><td>${esc(r.name)}${r.pct && r.pct < 100 ? ` <small style="color:var(--mut)">${r.pct} %</small>` : ''}</td><td class="g">${r.g}<span class="bar" style="width:${(r.g / mx) * 40}px"></span></td><td>${r.gwe}</td><td>${r.ast}</td><td>${r.trav}</td><td>${r.abs}</td><td>${r.h}</td>${r.gap == null ? '<td title="Intérim : hors équilibre des jours" style="color:var(--mut)">—</td>' : `<td style="color:${Math.abs(r.gap) >= 2 ? (r.gap > 0 ? 'var(--red)' : '#b7791f') : 'var(--ok)'};font-weight:700">${r.gap > 0 ? '+' : ''}${r.gap} j</td>`}</tr>`
      )
      .join('') +
    '</tbody>';
}

function pruneNotes(k, d) {
  const o = ((S.notes || {})[k] || {})[d];
  if (!o) return;
  const have = ids(get(k, d));
  for (const id of Object.keys(o)) if (!have.includes(id) && !(id === '_who' && have.length)) delete o[id];
  if (!Object.keys(o).length) {
    delete S.notes[k][d];
    if (!Object.keys(S.notes[k]).length) delete S.notes[k];
  }
}
function setNote(k, d, id, n) {
  S.notes = S.notes || {};
  const o = ((S.notes[k] = S.notes[k] || {})[d] = S.notes[k][d] || {});
  if (n && (n.n || n.t)) o[id] = n;
  else delete o[id];
  pruneNotes(k, d);
}
// week-ends et jours fériés : seules les gardes (et absences, réunions…) ; pas de journée de travail
const offDay = (p, k) => !!p && p.cat === 'travail' && isWE(k);
function setCell(k, d, pid) {
  if (pid && offDay(P(pid), k) && !ids(get(k, d)).includes(pid)) {
    sync('Week-ends et jours fériés : seules les gardes sont travaillées', true);
    return;
  }
  S.ex = false;
  try {
    return setCell0(k, d, pid);
  } finally {
    pruneNotes(k, d);
    if (
      pid &&
      P(pid)?.cat === 'garde' &&
      !isWE(k) &&
      !has(k, d, 'travail') &&
      !DOC(d)?.tmp &&
      !DOC(d)?.intern
    )
      sync('Garde de semaine : ajoutez aussi un bloc ou une consultation ce jour-là');
  }
}
function setCell0(k, d, pid) {
  if (!pid) {
    if (S.plan[k]) {
      delete S.plan[k][d];
      if (!Object.keys(S.plan[k]).length) delete S.plan[k];
    }
    return;
  }
  const v = combine(get(k, d), pid);
  if (!v) {
    if (S.plan[k]) {
      delete S.plan[k][d];
      if (!Object.keys(S.plan[k]).length) delete S.plan[k];
    }
    return;
  }
  (S.plan[k] = S.plan[k] || {})[d] = v;
  const rs =
    S.posts.find(p => p.id === 'rs') ||
    S.posts.find(p => p.cat === 'repos' && /(s[ée]curit|garde)/i.test(p.label));
  if (P(pid)?.cat === 'garde' && S.autoRS && rs) {
    const n = addD(k, 1);
    if (!get(n, d)) (S.plan[n] = S.plan[n] || {})[d] = rs.id;
  }
}

$('pal').addEventListener('click', e => {
  const b = e.target.closest('[data-b]');
  if (!b) return;
  brush = brush === b.dataset.b ? null : b.dataset.b;
  render();
});
$('board').addEventListener('click', e => {
  const dy = e.target.closest('[data-day]');
  if (dy) return openDay(dy.dataset.day);
  const c = e.target.closest('[data-k]');
  if (!c) return;
  const k = c.dataset.k,
    d = c.dataset.d;
  if (!mayEdit(d)) {
    if (isSec && sb && DOC(d) && !DOC(d).tmp) return openProp(k, d);
    return openDay(k);
  }
  if (brush) {
    if (brush !== 'x' && !allowed(P(brush))) return;
    if (brush === 'x' && !canAdmin && !isSec) {
      (S.plan[k] = S.plan[k] || {})[d] = autoOnly(get(k, d));
      if (!S.plan[k][d]) delete S.plan[k][d];
      save();
      render();
      return;
    }
    setCell(k, d, brush === 'x' ? null : brush);
    save();
    render();
    return;
  }
  openCell(k, d);
});
function cellOpts() {
  setTimeout(renderNote);
  const { k, d } = openC,
    cur_ = get(k, d),
    btn = p => {
      const taken = S.docs.filter(x => x.id !== d && !x.intern && ids(get(k, x.id)).includes(p.id)).length,
        need = needOf(p, k);
      return `<button class="opt" data-p="${esc(p.id)}" aria-pressed="${ids(cur_).includes(p.id)}" style="${ids(cur_).includes(p.id) ? `--c:${esc(col(p))};background:${esc(col(p))};color:${fg(col(p))}` : tint(esc(col(p)))}"><span><b>${esc(p.code)}</b>${need ? ` <small>(${taken}/${need})</small>` : ''}<small style="display:block;font-weight:400;font-size:12px;line-height:1.2">${esc(p.label)}</small></span></button>`;
    };
  const mine = S.posts.filter(p => !p.auto && !offDay(p, k)),
    auto = S.posts.filter(p => p.auto && !offDay(p, k)),
    lock = ids(cur_)
      .map(P)
      .filter(p => p && p.auto);
  const tmpL = !!DOC(d)?.tmp,
    showAuto = (canAdmin || (isSec && tmpL)) && auto.length,
    autoH = showAuto
      ? `<p class="grp">${tmpL ? 'Bloc et consultation' : 'Bloc et consultation (administrateur)'}</p><div class="opts">${auto.map(btn).join('')}</div>`
      : '';
  $('dOpts').innerHTML =
    (tmpL && showAuto ? autoH : '') +
    `<p class="grp">${tmpL ? 'Gardes, SSPI, DIVLD et absences' : 'Mes saisies'}</p><div class="opts">${mine.map(btn).join('')}</div>` +
    (showAuto
      ? tmpL
        ? ''
        : autoH
      : lock.length
        ? `<p class="grp">Posé par l'administrateur : ${lock.map(p => esc(p.label)).join(', ')}</p>`
        : '');
}
function openCell(k, d) {
  openC = { k, d };
  const dd = D(k);
  $('dCellT').textContent =
    (d === U.me ? '' : DOC(d).name + ' · ') +
    dd.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  cellOpts();
  $('dSwap').hidden = isSec || !canEdit;
  $('dReqGo').hidden = !(canAdmin && !isSec);
  $('dSwN').textContent = '';
  $('dCell').showModal();
}
$('dOpts').addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  setCell(openC.k, openC.d, b.dataset.p);
  save();
  cellOpts();
  render();
});
const t2h = v => (v ? String(+v.slice(0, 2)) + ':' + v.slice(3, 5) : ''),
  h2t = v => {
    const m = String(v || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? pad(+m[1]) + ':' + m[2] : '';
  };
function renderNote() {
  const { k, d } = openC,
    ps = ids(get(k, d)).map(P).filter(noteable);
  const iw =
    DOC(d)?.intern && get(k, d)
      ? `<div class="nf" data-np="_who"><p class="grp">Interne ce jour-là</p><input class="in" data-nf="n" maxlength="40" list="iwL" autocomplete="off" placeholder="Nom de l'interne" value="${esc(iwOf(k, d))}"><datalist id="iwL">${iwAll()
          .map(n => `<option value="${esc(n)}">`)
          .join('')}</datalist></div>`
      : '';
  $('dNote').innerHTML =
    iw +
    ps
      .map(p => {
        const n = noteOf(k, d, p.id) || {},
          [a, b] = String(n.t || '').split('–');
        return `<div class="nf" data-np="${esc(p.id)}"><p class="grp">${esc(p.label)} : nom et horaires</p><input class="in" data-nf="n" maxlength="40" placeholder="Nom (ex. CME, staff, RMM)" value="${esc(n.n || '')}"><div class="nt2"><label>De<input class="in" type="time" data-nf="a" value="${esc(h2t(a))}"></label><label>à<input class="in" type="time" data-nf="b" value="${esc(h2t(b))}"></label></div>${p.id === 'reu' ? `<div data-reuh>${reuHint(k, d)}</div>` : ''}</div>`;
      })
      .join('') +
    (ps.length && REMOTE && !HASNOTE
      ? '<p class="note" style="color:var(--red)">Le nom et les horaires ne seront enregistrés qu\'après la mise à jour de la base (fichier SQL à exécuter).</p>'
      : '');
}
$('dNote').addEventListener('change', e => {
  const w = e.target.closest('[data-np]');
  if (!w) return;
  const { k, d } = openC,
    g = f => w.querySelector(`[data-nf=${f}]`)?.value || '';
  const n = g('n').trim().slice(0, 40),
    a = t2h(g('a')),
    b = t2h(g('b')),
    t = a && b ? a + '–' + b : a ? a : '';
  setNote(k, d, w.dataset.np, { ...(n ? { n } : {}), ...(t ? { t } : {}) });
  const rh = w.querySelector('[data-reuh]');
  if (rh) rh.innerHTML = reuHint(k, d);
  save();
  render();
});
$('dClear').onclick = () => {
  const { k, d } = openC;
  if (canAdmin) setCell(k, d, null);
  else {
    const v = autoOnly(get(k, d));
    if (v) (S.plan[k] = S.plan[k] || {})[d] = v;
    else setCell(k, d, null);
  }
  save();
  $('dCell').close();
  render();
};
$('dReqGo').onclick = () => {
  const k = openC.k;
  $('dCell').close();
  openDay(k);
  setTimeout(() => $('dReq').scrollIntoView({ block: 'nearest' }), 50);
};
$('dClose').onclick = () => $('dCell').close();
for (const dl of document.querySelectorAll('dialog'))
  dl.addEventListener('click', e => {
    if (e.target === dl) dl.close();
  });
