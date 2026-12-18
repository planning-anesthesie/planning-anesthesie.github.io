/*
 * 16-echanges.js — Échanges entre collègues (l'accord des deux suffit, tout est tracé).
 *  Tables swaps et swap_events, RPC propose_swap / respond_swap / cancel_swap (swCall).
 *  swPend(k, d) : échange en attente sur une case (pointillés violets dans la grille).
 */
// ===== Échanges entre collègues =====
let SW = [],
  SWE = {},
  HASSW = true,
  swScope = 'me',
  swTodo0 = 0;
const swList = () => (REMOTE ? SW : S.swaps || []);
const swEv = id => (REMOTE ? SWE[id] || [] : (S.swapEv || {})[id] || []);
const swOk = () => (REMOTE ? HASSW && !isSec && !!prof && !!prof.doc_id && U.me === prof.doc_id : !!U.me);
const swPend = (k, d) =>
  swList().filter(
    x => x.status === 'proposed' && (x.day_a === k || x.day_b === k) && (x.from_doc === d || x.to_doc === d)
  );
const swTxt = x =>
  `${DOC(x.from_doc)?.name || '?'} propose à ${DOC(x.to_doc)?.name || '?'} : ${P(x.post_a)?.label || x.post_a} du ${fD(x.day_a)}${x.post_b ? ' contre ' + (P(x.post_b)?.label || x.post_b) + ' du ' + fD(x.day_b) : ' (cession)'}`;
const swPosts = (k, d) => PS(k, d).filter(p => ['travail', 'garde', 'astreinte'].includes(p.cat));
const fD = k => D(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const SWST = {
  proposed: 'En attente de réponse',
  applied: 'Accepté et appliqué',
  refused: 'Refusé',
  cancelled: 'Annulé',
  reverted: "Annulé par l'administrateur",
  accepted: 'Accepté',
  rejected: 'Rejeté'
};
async function loadSwaps() {
  if (!REMOTE || !sb) return renderSwBadge();
  try {
    const a = await sb
      .from('swaps')
      .select('*')
      .gte('created_at', addD(TK, -400))
      .order('created_at', { ascending: false })
      .limit(500);
    if (a.error) {
      HASSW = false;
      return renderSwBadge();
    }
    HASSW = true;
    SW = a.data || [];
    const L = SW.map(x => x.id);
    SWE = {};
    if (L.length) {
      const e = await sb.from('swap_events').select('*').in('swap_id', L).order('at');
      if (!e.error) for (const r of e.data || []) (SWE[r.swap_id] = SWE[r.swap_id] || []).push(r);
    }
  } catch (e) {
    HASSW = false;
  }
  renderSwBadge();
  if ($('dSwL').open) renderSwL();
  if (tab === 'Team') render();
}
function renderSwBadge() {
  const ok = swOk() || (canAdmin && (!REMOTE || HASSW));
  $('mSw').hidden = !ok || (!U.me && !canAdmin);
  const n = swList().filter(x => x.status === 'proposed' && x.to_doc === U.me).length;
  $('swBadge').hidden = !n;
  $('swBadge').textContent = n;
  if (n > swTodo0 && REMOTE)
    sync(n > 1 ? n + " propositions d'échange en attente" : "Une proposition d'échange vous attend");
  swTodo0 = n;
}
const swLocal = {
  ev(id, action, detail) {
    S.swapEv = S.swapEv || {};
    (S.swapEv[id] = S.swapEv[id] || []).push({
      at: new Date().toISOString(),
      by_name: DOC(U.me)?.name || 'Moi',
      action,
      detail: detail || null
    });
  },
  has(k, d, p) {
    return ids(get(k, d)).includes(p);
  },
  move(k, a, b, p) {
    if (!this.has(k, a, p))
      throw new Error('Le planning a changé depuis la proposition : échange impossible');
    const v = ids(get(k, a))
      .filter(x => x !== p)
      .join('+');
    if (v) S.plan[k][a] = v;
    else {
      delete S.plan[k][a];
      if (!Object.keys(S.plan[k]).length) delete S.plan[k];
    }
    const w = ids(get(k, b));
    if (!w.includes(p)) (S.plan[k] = S.plan[k] || {})[b] = [...w, p].join('+');
  },
  apply(x, rev) {
    const a = rev ? x.to_doc : x.from_doc,
      b = rev ? x.from_doc : x.to_doc,
      bk = clone(S.plan);
    try {
      const one = (k, from, to, p) => {
        this.move(k, from, to, p);
        const n = addD(k, 1);
        if (P(p)?.cat === 'garde' && this.has(n, from, 'rs') && !this.has(n, to, 'rs'))
          this.move(n, from, to, 'rs');
      };
      one(x.day_a, a, b, x.post_a);
      if (x.post_b) one(x.day_b, b, a, x.post_b);
    } catch (e) {
      S.plan = bk;
      throw e;
    }
  },
  propose_swap(o) {
    if (!o.p_to || o.p_to === U.me) throw new Error('Choisissez un collègue');
    if (!this.has(o.p_day_a, U.me, o.p_post_a))
      throw new Error("Ce poste n'est pas sur votre ligne ce jour-là");
    if (o.p_post_b && !this.has(o.p_day_b, o.p_to, o.p_post_b))
      throw new Error("Ce poste n'est pas sur la ligne du collègue ce jour-là");
    S.swaps = S.swaps || [];
    const id = S.swaps.reduce((m, x) => Math.max(m, x.id), 0) + 1;
    S.swaps.unshift({
      id,
      created_at: new Date().toISOString(),
      from_doc: U.me,
      to_doc: o.p_to,
      day_a: o.p_day_a,
      post_a: o.p_post_a,
      day_b: o.p_day_b || null,
      post_b: o.p_post_b || null,
      msg: o.p_msg || null,
      status: 'proposed'
    });
    this.ev(id, 'proposé', o.p_msg);
    return id;
  },
  respond_swap(o) {
    const x = (S.swaps || []).find(y => y.id === o.p_id);
    if (!x || x.status !== 'proposed') throw new Error("Cet échange n'est plus en attente");
    if (!o.p_accept) {
      x.status = 'refused';
      this.ev(x.id, 'refusé');
      return 'refused';
    }
    this.apply(x, false);
    x.status = 'applied';
    this.ev(x.id, 'accepté et appliqué');
    return 'applied';
  },
  cancel_swap(o) {
    const x = (S.swaps || []).find(y => y.id === o.p_id);
    if (!x) throw new Error('Échange introuvable');
    if (x.status === 'proposed') {
      x.status = 'cancelled';
      this.ev(x.id, 'annulé', o.p_reason);
      return 'cancelled';
    }
    if (x.status === 'applied' && canAdmin) {
      this.apply(x, true);
      x.status = 'reverted';
      this.ev(x.id, "annulé par l'administrateur, planning rétabli", o.p_reason);
      return 'reverted';
    }
    throw new Error('Annulation impossible');
  }
};
async function swCall(fn, args) {
  if (REMOTE) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    try {
      await pull();
    } catch (e) {}
    await loadSwaps();
    if (tab === 'Me') renderMe();
    return data;
  }
  const r = swLocal[fn](args);
  save();
  render();
  if (tab === 'Me') renderMe();
  renderSwBadge();
  return r;
}
let swSt = {};
const chipsOf = (L, name, sel) =>
  L.map(
    p =>
      `<button type="button" class="opt${p.id === sel ? ' on' : ''}" data-${name}="${esc(p.id)}" style="${tint(esc(col(p)))}"><b>${esc(p.code)}</b> <small>${esc(p.label)}</small></button>`
  ).join('');
function openSwap(k) {
  const ps = swPosts(k, U.me);
  if (!ps.length) return;
  $('swErr').textContent = '';
  $('swMsg').value = '';
  swSt = { k, pa: (ps.find(p => p.cat === 'garde') || ps[0]).id, to: '', kb: k, pb: '' };
  $('swWhat').textContent =
    'Échanger mon ' + D(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('swTo').innerHTML = S.docs
    .filter(d => d.id !== U.me && !d.tmp && !d.intern)
    .map(d => `<button type="button" class="tb" data-swto="${esc(d.id)}">${esc(d.name)}</button>`)
    .join('');
  $('swDay').value = k;
  swForm();
  $('dSw').showModal();
}
function swForm() {
  const { k, to } = swSt,
    kb = $('swDay').value,
    mine = swPosts(k, U.me);
  swSt.kb = kb;
  $('swMine').innerHTML =
    mine.length > 1
      ? `<p class="grp" style="margin:0 0 6px">Quel poste ?</p><div class="opts">${chipsOf(mine, 'swpa', swSt.pa)}</div>`
      : `<p class="note" style="margin:0">Votre poste : <b>${esc(mine[0]?.label || '')}</b></p>`;
  for (const b of $('swTo').children) b.setAttribute('aria-pressed', b.dataset.swto === to);
  const his = to && kb ? swPosts(kb, to) : [];
  if (!his.some(p => p.id === swSt.pb))
    swSt.pb = (his.find(p => p.cat === P(swSt.pa)?.cat) || his[0])?.id || '';
  $('swHis').innerHTML =
    his.length > 1
      ? `<p class="grp" style="margin:0 0 6px">Son poste ce jour-là</p><div class="opts">${chipsOf(his, 'swpb', swSt.pb)}</div>`
      : '';
  const who = DOC(to)?.name || '',
    pa = P(swSt.pa)?.label || '',
    pb = P(swSt.pb)?.label;
  const fL = x => D(x).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('swInfo').innerHTML = !to
    ? 'Choisissez le collègue.'
    : pb
      ? `Vous lui donnez <b>${esc(pa)}</b> du ${esc(fL(k))}, ${esc(who)} vous donne <b>${esc(pb)}</b> du ${esc(fL(kb))}.`
      : `${esc(who)} n'a rien ce jour-là : vous lui cédez <b>${esc(pa)}</b> du ${esc(fL(k))}, sans contrepartie.`;
  $('swSend').disabled = !to;
}
$('swTo').addEventListener('click', e => {
  const b = e.target.closest('[data-swto]');
  if (!b) return;
  swSt.to = b.dataset.swto;
  swForm();
});
$('dSw').addEventListener('click', e => {
  const a = e.target.closest('[data-swpa]'),
    b = e.target.closest('[data-swpb]');
  if (a) {
    swSt.pa = a.dataset.swpa;
    swForm();
  }
  if (b) {
    swSt.pb = b.dataset.swpb;
    swForm();
  }
});
$('swDay').addEventListener('change', swForm);
const swNotify = id => {
  if (REMOTE && id) fnCall('swap', true, { id }).catch(() => {});
};
$('fSw').onsubmit = async e => {
  e.preventDefault();
  if (!swSt.to) return;
  const same = swSt.pb && swSt.kb === swSt.k && swSt.pb === swSt.pa;
  if (same) {
    $('swErr').textContent = 'Vous avez le même poste ce jour-là : choisissez un autre jour.';
    return;
  }
  const a = {
    p_to: swSt.to,
    p_day_a: swSt.k,
    p_post_a: swSt.pa,
    p_day_b: swSt.pb ? swSt.kb : null,
    p_post_b: swSt.pb || null,
    p_msg: $('swMsg').value.trim().slice(0, 200) || null
  };
  $('swSend').disabled = true;
  try {
    const id = await swCall('propose_swap', a);
    swNotify(id);
    $('dSw').close();
    $('dCell').close();
    sync('Proposition envoyée à ' + (DOC(a.p_to)?.name || 'votre collègue'));
  } catch (err) {
    $('swErr').textContent = err.message;
  } finally {
    $('swSend').disabled = false;
  }
};
const swWhyNot = (k, d) => {
  if (REMOTE && (!prof || !prof.doc_id))
    return "Votre compte n'est pas relié à votre ligne du planning : dans Réglages › Comptes, choisissez votre nom en face de votre compte.";
  if (d !== U.me)
    return 'Un échange se propose depuis un de VOS jours : touchez une case de votre propre ligne.';
  if (REMOTE && !HASSW)
    return "Les échanges ne sont pas encore activés dans la base : l'administrateur doit exécuter la mise à jour SQL des échanges.";
  if (REMOTE && (!prof || !prof.doc_id || U.me !== prof.doc_id))
    return "Votre compte n'est pas relié à votre ligne du planning : l'administrateur doit la choisir dans Réglages › Comptes.";
  if (!swPosts(k, U.me).length)
    return "Rien à échanger ce jour-là : posez d'abord votre garde ou votre poste, puis touchez Échange.";
  if (!S.docs.some(d => d.id !== U.me && !d.tmp && !d.intern))
    return "Aucun collègue titulaire dans l'équipe pour l'instant : les échanges se font entre médecins ayant un compte (pas avec les intérimaires).";
  return '';
};
$('dSwap').onclick = () => {
  const w = swWhyNot(openC.k, openC.d);
  if (w) {
    $('dSwN').textContent = w;
    return;
  }
  openSwap(openC.k);
};
function openSwL() {
  renderSwL();
  if (!$('dSwL').open) $('dSwL').showModal();
  if (REMOTE) loadSwaps();
}
$('mSw').onclick = openSwL;
$('swScope').addEventListener('click', e => {
  const b = e.target.closest('[data-sc]');
  if (!b) return;
  swScope = b.dataset.sc;
  for (const x of $('swScope').children) x.setAttribute('aria-pressed', x === b);
  renderSwL();
});
function renderSwL() {
  const nm = d => esc(DOC(d)?.name || d),
    cd = id => esc(P(id)?.label || id),
    me = U.me;
  let L = swList();
  if (swScope === 'me') L = L.filter(x => x.from_doc === me || x.to_doc === me);
  const item = x => {
    const ev = swEv(x.id),
      acts = [];
    if (x.status === 'proposed' && ((x.to_doc === me && swOk()) || !REMOTE))
      acts.push(
        `<button class="tb ok" data-swa="${x.id}">Accepter</button><button class="tb" data-swr="${x.id}">Refuser</button>`
      );
    if (x.status === 'proposed' && (x.from_doc === me || canAdmin))
      acts.push(`<button class="tb" data-swc="${x.id}">Annuler la proposition</button>`);
    if (x.status === 'applied' && canAdmin)
      acts.push(`<button class="tb" data-swc="${x.id}">Annuler et rétablir le planning</button>`);
    return `<div class="swi st-${esc(x.status)}"><div class="swh"><b>${nm(x.from_doc)} ⇄ ${nm(x.to_doc)}</b><span class="sst">${esc(SWST[x.status] || x.status)}</span></div>
     <div class="swd">${nm(x.from_doc)} cède <b>${cd(x.post_a)}</b> du ${fD(x.day_a)}${x.post_b ? ` · ${nm(x.to_doc)} cède en retour <b>${cd(x.post_b)}</b> du ${fD(x.day_b)}` : ' · cession sans contrepartie'}</div>
     ${x.msg ? `<div class="swm">« ${esc(x.msg)} »</div>` : ''}${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}
     <details><summary>Traçabilité (${ev.length})</summary><ul>${
       ev
         .map(e => {
           const t = new Date(e.at);
           return `<li>${t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} ${pad(t.getHours())}:${pad(t.getMinutes())} · ${esc(e.by_name || '?')} · ${esc(e.action)}${e.detail ? ' · « ' + esc(e.detail) + ' »' : ''}</li>`;
         })
         .join('') || '<li>—</li>'
     }</ul></details></div>`;
  };
  const todo = L.filter(x => x.status === 'proposed' && x.to_doc === me),
    wait = L.filter(x => x.status === 'proposed' && x.to_doc !== me),
    done = L.filter(x => x.status !== 'proposed');
  $('swList').innerHTML =
    (REMOTE && !HASSW
      ? '<p class="note" style="color:var(--red)">Les échanges ne sont pas encore activés dans la base : l\'administrateur doit exécuter la mise à jour SQL.</p>'
      : '') +
    (todo.length ? '<p class="grp">À traiter</p>' + todo.map(item).join('') : '') +
    (wait.length ? '<p class="grp">En attente</p>' + wait.map(item).join('') : '') +
    (done.length ? '<p class="grp">Historique</p>' + done.map(item).join('') : '') +
    (L.length
      ? ''
      : '<p class="note">Aucun échange pour l\'instant. Pour en proposer un, touchez un de vos jours, puis « Échange ».</p>');
}
$('swList').addEventListener('click', async e => {
  const b = e.target.closest('[data-swa],[data-swr],[data-swc]');
  if (!b) return;
  const id = +(b.dataset.swa || b.dataset.swr || b.dataset.swc);
  if (b.dataset.swc && !twoTap(b, "Confirmer l'annulation")) return;
  b.disabled = true;
  try {
    if (b.dataset.swc) await swCall('cancel_swap', { p_id: id, p_reason: null });
    else {
      await swCall('respond_swap', { p_id: id, p_accept: !!b.dataset.swa });
      swNotify(id);
    }
    sync(
      b.dataset.swa
        ? 'Échange accepté : planning mis à jour'
        : b.dataset.swr
          ? 'Échange refusé'
          : 'Échange annulé'
    );
  } catch (err) {
    sync(err.message, true);
  }
  renderSwL();
});
