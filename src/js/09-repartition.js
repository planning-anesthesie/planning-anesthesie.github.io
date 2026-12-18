/*
 * 09-repartition.js — Répartition automatique (bouton « Répartir bloc et consultation », administrateur seulement).
 *  Ordre : 1) temps minimum hebdomadaire de chaque titulaire (quotité, congés déduits) ;
 *  2) heures en plus pour les volontaires (U.more) ; 3) le reste est laissé à pourvoir (intérim).
 *  Le tirage est aléatoire mais équilibre les jours de présence au prorata de la quotité sur 3 mois.
 *  « Annuler » rétablit le planning d'avant (variable undo).
 *  Saisie d'une période (congés, absences… du … au …) : bouton « Période », formulaire fPer.
 */
let undo = null;
$('autoFill').onclick = () => {
  const rg = range().filter(live),
    inR = new Set(rg),
    days = rg.filter(k => !isWE(k)),
    slots = S.posts.filter(p => p.auto && p.cat === 'travail' && (+p.nw || 0) > 0);
  if (!rg.length) {
    $('fillMsg').textContent =
      `La répartition commence le ${D(S.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} : les mois précédents sont faits hors de l'appli.`;
    return;
  }
  if (!S.docs.length || !slots.length) {
    $('fillMsg').textContent =
      'Rien à répartir : ajoutez des médecins et cochez « Auto » sur les postes concernés.';
    return;
  }
  undo = clone(S.plan);
  // compteurs de départ sur 3 mois glissants
  const months = new Set([...last3(rg[0].slice(0, 7)), ...last3(rg[rg.length - 1].slice(0, 7))]),
    cnt = {},
    tot = {};
  const docs = S.docs.filter(d => !d.tmp && !d.intern);
  // heures en plus souhaitées par chacun (préférence personnelle)
  const moreOf = d => {
    if (d === U.me) return +U.more || 0;
    const a = (typeof ACC !== 'undefined' ? ACC : []).find(x => x.doc_id === d && x.active);
    return +(a && a.prefs && a.prefs.more) || +DOC(d)?.more || 0;
  };
  for (const d of S.docs) {
    cnt[d.id] = {};
    tot[d.id] = 0;
  }
  for (const [k, day] of Object.entries(S.plan)) {
    if (!months.has(k.slice(0, 7)) || !live(k)) continue;
    for (const [d, v] of Object.entries(day)) {
      if (!cnt[d]) continue;
      for (const pid of ids(v)) cnt[d][pid] = (cnt[d][pid] || 0) + 1;
      if (worked(k, d)) tot[d]++;
    }
  }
  // poids de chacun = quotité × jours disponibles (congés et formations déduits)
  const W = Math.max(1, ...docs.map(d => availOf([...months], d.id))),
    eff = {};
  for (const d of docs) eff[d.id] = Math.max(0.05, (pctOf(d.id) * availOf([...months], d.id)) / W);
  // libre : rien ce jour-là (ou seulement une garde de nuit), pas de garde la veille
  const isFree = (k, d) => {
    const m = PS(k, d).filter(x => x.cat !== 'autre');
    if (m.length && !(m.length === 1 && m[0].cat === 'garde' && !isWE(k))) return false;
    return !PS(addD(k, -1), d).some(x => x.cat === 'garde');
  };
  // heures manquantes pour atteindre le minimum de la semaine (42 h × quotité, congés déduits)
  // semaine à cheval sur la période : minimum au prorata des jours de semaine de la période, sauf si l'autre partie est déjà remplie
  const defOf = (wk, d) => {
    const w = weekH(wk, d);
    let fin = 0,
      outW = false,
      hIn = 0;
    for (let i = 0; i < 7; i++) {
      const k = addD(wk, i);
      if (inR.has(k)) {
        if (!isWE(k)) fin++;
        for (const p of PS(k, d)) if (p.cat !== 'absence') hIn += hrs(p, k);
      } else if (!isWE(k) && PS(k, d).some(p => p.cat === 'travail')) outW = true;
    }
    if (fin >= 5 || outW) return w.target - w.h;
    const tw = [0, 1, 2, 3, 4].filter(i => !isWE(addD(wk, i))).length || 1;
    return w.target * Math.min(1, fin / tw) - hIn;
  };
  const freeLeft = (wk, d, from) => {
    let n = 0;
    for (let i = 0; i < 5; i++) {
      const k = addD(wk, i);
      if (k >= from && inR.has(k) && !isWE(k) && isFree(k, d)) n++;
    }
    return n;
  };
  const put = (k, d, pid) => {
    (S.plan[k] = S.plan[k] || {})[d] = combine(get(k, d), pid);
    cnt[d][pid] = (cnt[d][pid] || 0) + 1;
    tot[d]++;
  };
  const pick = k => {
    const b = slots.find(p => p.id === 'b1') || slots[0];
    if (needOf(b, k) || !(typeof BLOC === 'function' && BLOC() && b.id === BLOC().id && blocClosed(k)))
      return b;
    return slots.find(p => p.id !== b.id && dayOk(p, k)) || null;
  };
  let filled = 0,
    miss = 0,
    extra = 0,
    plus = 0,
    gday = 0;
  // 0) garde de semaine (de nuit) : le médecin est aussi présent en journée, au bloc ou en consultation
  const BC = slots.filter(p => p.id === 'b1' || p.id === 'cs' || /^(bloc|cs)$/i.test(p.code));
  for (const k of days)
    for (const d of docs) {
      const ps = PS(k, d.id);
      if (!ps.some(p => p.cat === 'garde') || ps.some(p => p.cat === 'travail' || p.cat === 'absence'))
        continue;
      if (PS(addD(k, -1), d.id).some(p => p.cat === 'garde')) continue;
      const open = BC.filter(
        p => needOf(p, k) > S.docs.filter(o => !o.intern && ids(get(k, o.id)).includes(p.id)).length
      ).sort(() => Math.random() - 0.5);
      const p =
        open[0] ||
        BC.find(x => x.id === 'b1' && pick(k) === x) ||
        BC.find(x => dayOk(x, k) && needOf(x, k)) ||
        pick(k);
      if (p) {
        put(k, d.id, p.id);
        gday++;
      }
    }
  // 1) postes à pourvoir : d'abord ceux qui n'ont pas encore leur temps de la semaine, puis équilibre des jours au prorata
  for (const k of days) {
    const need = [];
    for (const p of slots) {
      const n = needOf(p, k);
      if (!n) continue;
      const have = S.docs.filter(d => !d.intern && ids(get(k, d.id)).includes(p.id)).length;
      for (let i = have; i < n; i++) need.push(p);
    }
    need.sort(() => Math.random() - 0.5);
    for (const p of need) {
      // 1) titulaires sous leur minimum, 2) titulaires qui souhaitent des heures en plus, 3) sinon laissé à l'intérim
      const wk = monOf(k),
        free = docs.filter(d => isFree(k, d.id) && defOf(wk, d.id) + moreOf(d.id) > 0);
      if (!free.length) {
        miss++;
        continue;
      }
      const mxH = Math.max(...slots.map(x => +x.h || 0)),
        hp = hrs(p, k);
      const score = d => {
        const df = defOf(wk, d.id),
          fl = freeLeft(wk, d.id, k),
          urg = df > 0 ? df / Math.max(1, fl * (+S.dayH || 11)) : 0,
          ko = df > 0 && df - hp > (fl - 1) * mxH;
        return (
          (df > 0 ? (ko ? 50 : -100 - 50 * urg) : -(df + moreOf(d.id)) / 10) +
          (cnt[d.id][p.id] || 0) / eff[d.id] +
          (tot[d.id] / eff[d.id]) * 2 -
          (get(k, d.id) ? 3 : 0) +
          Math.random() * 0.5
        );
      };
      const sc = new Map(free.map(d => [d.id, score(d)])),
        best = free.reduce((a, b) => (sc.get(b.id) < sc.get(a.id) ? b : a));
      if (defOf(wk, best.id) <= 0) plus++;
      put(k, best.id, p.id);
      filled++;
    }
  }
  // 2) temps hebdomadaire : ceux encore sous le minimum reçoivent des jours en plus (jamais moins, plus possible)
  const present = k => docs.filter(d => worked(k, d.id)).length;
  const weeks = [...new Set(days.map(monOf))];
  let short = new Set();
  for (const wk of weeks) {
    for (const d of [...docs].sort(() => Math.random() - 0.5)) {
      let guard = 0;
      while (defOf(wk, d.id) > 0 && guard++ < 7) {
        const c = [0, 1, 2, 3, 4]
          .map(i => addD(wk, i))
          .filter(k => inR.has(k) && !isWE(k) && isFree(k, d.id) && pick(k));
        if (!c.length) {
          // plus de jour libre : échanger une consultation (8 h) contre le bloc (11 h) d'un collègue qui garde son minimum
          let sw = null;
          for (let i = 0; i < 5 && !sw; i++) {
            const k = addD(wk, i);
            if (!inR.has(k)) continue;
            if (ids(get(k, d.id)).includes(HALF)) continue;
            const mine = ids(get(k, d.id))
              .map(P)
              .find(x => x && x.auto && x.cat === 'travail');
            if (!mine) continue;
            for (const o of docs) {
              if (o.id === d.id) continue;
              const th = ids(get(k, o.id)).includes(HALF)
                ? null
                : ids(get(k, o.id))
                    .map(P)
                    .find(x => x && x.auto && x.cat === 'travail');
              if (
                th &&
                hrs(th, k) > hrs(mine, k) &&
                defOf(wk, o.id) + hrs(th, k) - hrs(mine, k) <= 0 &&
                dayOk(mine, k)
              ) {
                sw = [k, o.id, mine.id, th.id];
                break;
              }
            }
          }
          if (!sw) {
            // dernier recours : sa consultation devient une journée de bloc, la consultation est laissée à l'intérim
            let up = null;
            for (let i = 0; i < 5 && !up; i++) {
              const k = addD(wk, i);
              if (!inR.has(k)) continue;
              const mine = ids(get(k, d.id)).includes(HALF)
                  ? null
                  : ids(get(k, d.id))
                      .map(P)
                      .find(x => x && x.auto && x.cat === 'travail'),
                b = pick(k);
              if (mine && b && b.id !== mine.id && hrs(b, k) > hrs(mine, k)) up = [k, mine.id, b.id];
            }
            if (up) {
              const [k, x, y] = up;
              S.plan[k][d.id] = ids(get(k, d.id))
                .map(z => (z === x ? y : z))
                .join('+');
              extra++;
              miss++;
              continue;
            }
            short.add(d.id + wk);
            break;
          }
          const [k, o, a1, b1] = sw,
            rp = (v, x, y) =>
              ids(v)
                .map(z => (z === x ? y : z))
                .join('+');
          S.plan[k][d.id] = rp(get(k, d.id), a1, b1);
          S.plan[k][o] = rp(get(k, o), b1, a1);
          extra++;
          continue;
        }
        const k = c.reduce((a, b) => {
          const x = present(a) + (get(a, d.id) ? 0.5 : 0) + Math.random() * 0.9,
            y = present(b) + (get(b, d.id) ? 0.5 : 0) + Math.random() * 0.9;
          return y < x ? b : a;
        });
        put(k, d.id, pick(k).id);
        extra++;
      }
    }
  }
  S.ex = false;
  save();
  render();
  $('undoFill').hidden = !(filled || extra);
  const L = [];
  if (gday) L.push(`${gday} journée(s) de bloc ou de consultation posée(s) le jour d'une garde de semaine`);
  if (filled)
    L.push(
      `${filled} poste(s) confié(s) aux titulaires${plus ? ` (dont ${plus} en heures en plus souhaitées)` : ''}`
    );
  if (extra) L.push(`${extra} journée(s) ajoutée(s) pour atteindre le temps hebdomadaire de chacun`);
  $('fillMsg').textContent =
    (L.length
      ? L.join(', ') + ', en équilibrant les jours de présence selon la quotité.'
      : 'Tout est déjà pourvu et chacun a son temps sur la période.') +
    (miss
      ? ` ${miss} poste(s) laissé(s) à pourvoir par intérim (pastilles rouges et alertes) : le secrétariat y place les intérimaires.`
      : '') +
    (short.size ? ` ${short.size} semaine(s) restent sous le minimum faute de jour libre.` : '') +
    " Vous pouvez ensuite compléter ou corriger à la main. Gardes, SSPI, DIVLD, TNC, repos et congés déjà saisis n'ont pas été touchés.";
};
$('perBtn').onclick = () => {
  if (!S.docs.length) {
    $('fillMsg').textContent = "Ajoutez d'abord des médecins dans « Équipe ».";
    return;
  }
  $('perDoc').innerHTML = S.docs
    .filter(d => canAdmin || d.id === U.me)
    .map(d => `<option value="${esc(d.id)}" ${d.id === U.me ? 'selected' : ''}>${esc(d.name)}</option>`)
    .join('');
  const abs = S.posts.find(p => p.id === 'ca') || S.posts.find(p => p.cat === 'absence');
  $('perPost').innerHTML = S.posts
    .filter(allowed)
    .map(
      p =>
        `<option value="${esc(p.id)}" ${p === abs ? 'selected' : ''}>${esc(p.code)} · ${esc(p.label)}</option>`
    )
    .join('');
  const r = range();
  $('perFrom').value = $('perFrom').value || r[0];
  $('perTo').value = $('perTo').value || r[r.length - 1];
  $('perMsg').textContent = '';
  $('dPer').showModal();
};
$('fPer').onsubmit = e => {
  e.preventDefault();
  const d = $('perDoc').value,
    pid = $('perPost').value,
    a = $('perFrom').value,
    b = $('perTo').value;
  if (!a || !b || b < a)
    return ($('perMsg').textContent = 'La date de fin doit être après la date de début.');
  let n = 0,
    kept = [],
    k = a,
    i = 0;
  while (k <= b && i++ < 400) {
    if (($('perWE').checked || !isWE(k)) && !offDay(P(pid), k)) {
      const cur = get(k, d);
      if (!cur || ($('perOver').checked && (canAdmin || !autoOnly(cur)))) {
        if (cur !== pid) {
          (S.plan[k] = S.plan[k] || {})[d] = pid;
          n++;
        }
      } else if (cur !== pid)
        kept.push(
          D(k).getDate() +
            '/' +
            pad(D(k).getMonth() + 1) +
            ' (' +
            ids(cur)
              .map(x => P(x)?.code || x)
              .join('+') +
            ')'
        );
    }
    k = addD(k, 1);
  }
  S.ex = false;
  save();
  render();
  $('perMsg').textContent =
    `${n} jour(s) enregistré(s) pour ${DOC(d).name}.` +
    (kept.length ? ` Gardés car déjà remplis : ${kept.join(', ')}.` : '');
};
$('undoFill').onclick = () => {
  if (!undo) return;
  S.plan = undo;
  undo = null;
  save();
  render();
  $('undoFill').hidden = true;
  $('fillMsg').textContent = 'Répartition annulée.';
};
