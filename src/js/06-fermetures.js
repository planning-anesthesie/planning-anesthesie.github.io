/*
 * 06-fermetures.js — Fermetures, alertes du chef de service, demandes d'intérim.
 *  - Fermetures (S.closures) : { r : salle ou 'bloc', from, to, kind : 'inst' | 'staff', st : 'prop' si proposée }.
 *    Secrétariat : fermetures institutionnelles (RPC set_closure). Référent : propose une fermeture
 *    faute de personnel (st 'prop', ne ferme rien). Chef de service : valide ou refuse (RPC decide_closure).
 *  - renderClz(k) : partie « fermetures » de la fiche du jour. renderPdBox : « Changements en attente ».
 *    renderClzBox : « Fermetures à valider ».
 *  - Alertes du chef de service vers le référent : table alerts (loadAl, renderAl, alLive).
 *  - Demandes d'intérim posées par l'administrateur sur un jour : S.req (renderReq, reqSet).
 */
let reqK = null;
// fermeture du bloc sur un jour : institutionnelle, ou faute de personnel disponible (le bloc n'est alors ni tiré ni signalé à pourvoir)
const CLZK = { inst: 'Fermeture institutionnelle', staff: 'Bloc fermé : personne disponible' };
// circuit : la secrétaire place les fermetures institutionnelles (conseil de bloc) ; le référent propose les fermetures faute de personnel, validées par le chef de service
const rnm = r =>
  r === 'bloc' ? 'Tout le bloc' : ((S.rooms || []).find(x => x.id === r) || { name: 'Salle supprimée' }).name;
const clzWhy = (kind, r) =>
  kind === 'inst' ? CLZK.inst : (r === 'bloc' ? 'Bloc fermé' : 'Salle fermée') + ' : personne disponible';
const pendOn = k => (S.closures || []).filter(c => c.st === 'prop' && c.from <= k && k <= (c.to || c.from));
const clzDay = k => (S.closures || []).filter(c => c.from <= k && k <= (c.to || c.from));
const meName = () =>
  prof?.display_name || (canAdmin ? 'Le référent' : isChief ? 'Le chef de service' : 'Le secrétariat');
function clzOf(k) {
  return (S.closures || []).find(
    c => c.st !== 'prop' && c.r === 'bloc' && c.from <= k && k <= (c.to || c.from)
  );
}
function renderClz(k) {
  const L = clzDay(k),
    we = isWE(k),
    adm = canAdmin || isSec;
  let h = '';
  for (const c of L) {
    const one = c.from === (c.to || c.from);
    if (c.st === 'prop') {
      h += `<div class="clzp"><b>${pic('attente')} Fermeture proposée · ${esc(rnm(c.r))}</b><small>Personne disponible${c.by ? ' · proposée par ' + esc(c.by) : ''} · en attente de validation par le chef de service</small>${isChief ? `<div class="acts"><button class="tb pri" data-clzok="${esc(c.r)}">✓ Valider la fermeture</button><button class="tb" data-clzno="${esc(c.r)}">Refuser</button></div>` : canAdmin && one ? `<div class="acts"><button class="tb" data-clzx="${esc(c.r)}">Retirer la proposition</button></div>` : ''}</div>`;
      continue;
    }
    const canX = one && (canAdmin || (isSec && c.kind !== 'staff'));
    h +=
      `<p class="note clzn"><b>${pic('verrou')} ${c.r === 'bloc' ? '' : esc(rnm(c.r)) + ' · '}${esc(c.why || 'Fermé')}</b>${one ? '' : ' (du ' + esc(fDay(c.from)) + ' au ' + esc(fDay(c.to)) + ', réglable dans Réglages › Bloc)'}${c.ok_by ? ' · validée par ' + esc(c.ok_by) : ''}</p>` +
      (c.note ? `<p class="clznote">${pic('lieu')} ${esc(c.note)}</p>` : '') +
      (adm && one && c.r === 'bloc'
        ? `<div class="clzed"><input class="in" id="clzNote" maxlength="140" autocomplete="off" placeholder="${c.kind === 'inst' ? 'Note : où le bloc est déporté (lieu, salle…)' : 'Note (facultatif)'}" value="${esc(c.note || '')}"><button class="tb" data-clzn="${k}">${c.note ? 'Modifier' : 'Ajouter'} la note</button></div>`
        : '') +
      (canX
        ? `<div class="acts" style="margin:4px 0 8px"><button class="tb" data-clzx="${esc(c.r)}">Rouvrir ${c.r === 'bloc' ? 'le bloc' : 'la salle'} ce jour</button></div>`
        : '');
  }
  if (adm && !we && !clzOf(k)) {
    const used = new Set(L.map(c => c.r)),
      rs = (S.rooms || []).filter(r => r.on && !used.has(r.id)),
      opt = (used.has('bloc') ? [] : [{ id: 'bloc', name: 'Tout le bloc' }]).concat(rs);
    if (opt.length)
      h += `<p class="note" style="margin-bottom:4px"><b>Fermer ce jour</b> : plus de poste à pourvoir ni tiré pour ce qui est fermé.${canAdmin ? ' Une fermeture faute de personnel est proposée au chef de service, qui la valide.' : ''}</p>${opt.length > 1 ? `<div class="clzed"><select class="in" id="clzR" aria-label="Bloc ou salle à fermer">${opt.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></div>` : `<input type="hidden" id="clzR" value="${esc(opt[0].id)}">`}<div class="acts" style="margin:0 0 8px"><button class="tb" data-clz="inst">${pic('batiment')} Fermeture institutionnelle</button>${canAdmin ? `<button class="tb" data-clz="staff">${pic('interdit')} Proposer (faute de personnel)</button>` : ''}</div>`;
  }
  if (alOK() && ALS)
    for (const a of ALS.filter(a => a.day === k && a.status === 'open'))
      h += `<p class="alday">${pic('alerte')} <b>Alerte du chef de service :</b> ${esc(a.msg)}</p>`;
  $('dClz').innerHTML = h;
}
const srvErr = (err, fn) =>
  sync(
    'Impossible : ' +
      (new RegExp(fn + '|function', 'i').test(err.message || '')
        ? "mise à jour du serveur à faire par l'administrateur"
        : err.message),
    true
  );
function clzDone(k, msg) {
  ls(KEY + '-cache', { S, U });
  render();
  try {
    renderRooms();
  } catch (_) {}
  openDay(k);
  sync(msg);
}
$('dClz').addEventListener('click', async e => {
  const a = e.target.closest('[data-clz]'),
    x = e.target.closest('[data-clzx]'),
    nb = e.target.closest('[data-clzn]'),
    ok = e.target.closest('[data-clzok]'),
    no = e.target.closest('[data-clzno]');
  const k = reqK;
  if (!k) return;
  if (ok || no) {
    if (!isChief || !sb) return;
    const bt = ok || no,
      r = ok ? ok.dataset.clzok : no.dataset.clzno;
    if (no && !twoTap(no, 'Confirmer le refus')) return;
    bt.disabled = true;
    try {
      const { error } = await sb.rpc('decide_closure', { p_day: k, p_r: r, p_ok: !!ok });
      if (error) throw error;
      const c = (S.closures || []).find(c => c.st === 'prop' && c.r === r && c.from === k);
      if (c) {
        if (ok) {
          delete c.st;
          c.why = clzWhy('staff', r);
          c.ok_by = meName();
        } else S.closures.splice(S.closures.indexOf(c), 1);
      }
      fnCall('clz', true, { ev: ok ? 'ok' : 'no', day: k, r }).catch(() => {});
      clzDone(k, ok ? 'Fermeture validée : ' + rnm(r) + ' le ' + fDay(k) : 'Fermeture refusée');
    } catch (err) {
      bt.disabled = false;
      srvErr(err, 'decide_closure');
    }
    return;
  }
  if (!(canAdmin || isSec)) return;
  if (nb) {
    const v = $('clzNote').value.trim().slice(0, 140),
      c = clzOf(k);
    if (!c) return;
    if (canAdmin) {
      if (v) c.note = v;
      else delete c.note;
      save();
    } else {
      nb.disabled = true;
      try {
        const { error } = await sb.rpc('set_bloc_note', { p_day: k, p_note: v });
        if (error) throw error;
        if (v) c.note = v;
        else delete c.note;
        ls(KEY + '-cache', { S, U });
      } catch (err) {
        nb.disabled = false;
        srvErr(err, 'set_bloc_note');
        return;
      }
    }
    render();
    openDay(k);
    sync(v ? 'Note enregistrée' : 'Note effacée');
    return;
  }
  if (!a && !x) return;
  const r = a ? $('clzR')?.value || 'bloc' : x.dataset.clzx,
    kind = a ? a.dataset.clz : '';
  if (x && !twoTap(x, 'Confirmer')) return;
  const same = c => c.r === r && c.from === k && (c.to || c.from) === k;
  if (isSec && !canAdmin) {
    if (kind && kind !== 'inst') return;
    const bt = a || x;
    bt.disabled = true;
    try {
      const { error } = await sb.rpc('set_closure', { p_day: k, p_r: r, p_kind: kind });
      if (error) throw error;
      S.closures = (S.closures || []).filter(c => !(same(c) && c.kind !== 'staff'));
      if (kind) S.closures.push({ r, from: k, to: k, why: CLZK.inst, kind: 'inst' });
      clzDone(
        k,
        kind
          ? CLZK.inst + ' · ' + rnm(r) + ' le ' + fDay(k)
          : (r === 'bloc' ? 'Bloc' : rnm(r)) + ' rouvert le ' + fDay(k)
      );
    } catch (err) {
      bt.disabled = false;
      srvErr(err, 'set_closure');
    }
    return;
  }
  S.closures = (S.closures || []).filter(c => !same(c));
  if (kind === 'staff') {
    S.closures.push({
      r,
      from: k,
      to: k,
      why: 'Proposée : faute de personnel',
      kind: 'staff',
      st: 'prop',
      by: meName()
    });
    save();
    if (sb) setTimeout(() => fnCall('clz', true, { ev: 'prop', day: k, r }).catch(() => {}), 2500);
    clzDone(k, 'Fermeture proposée au chef de service');
  } else if (kind) {
    S.closures.push({ r, from: k, to: k, why: CLZK.inst, kind: 'inst' });
    save();
    clzDone(k, CLZK.inst + ' · ' + rnm(r) + ' le ' + fDay(k));
  } else {
    save();
    clzDone(
      k,
      x.textContent.startsWith('Retirer')
        ? 'Proposition retirée'
        : (r === 'bloc' ? 'Bloc' : rnm(r)) + ' rouvert le ' + fDay(k)
    );
  }
});
// encadré « Fermetures à valider » (onglet Équipe) pour le chef de service et le référent
function renderPdBox() {
  const el = $('pdBox');
  if (!el) return;
  const cs = (typeof CHG !== 'undefined' ? CHG : [])
    .filter(r => r.status === 'proposed' && r.day >= TK)
    .map(r => ({
      k: r.day,
      t: 'sec',
      h: `<div class="m">${pic('note')} <span class="dtag">${esc(fDay(r.day))}</span> ${esc(DOC(r.doc_id)?.name || '?')} : ${esc(lblv(r.old_post))} → <b>${esc(lblv(r.new_post))}</b></div><small>Proposé par ${esc(r.by_name || 'le secrétariat')} · en attente de réponse du médecin</small>`
    }));
  const ss = swList()
    .filter(x => x.status === 'proposed' && (x.day_a >= TK || (x.day_b || '') >= TK))
    .map(x => ({
      k: x.day_a,
      t: 'sw',
      h: `<div class="m">⇄ <span class="dtag">${esc(fDay(x.day_a))}</span> ${esc(swTxt(x))}</div><small>Échange entre collègues · en attente de réponse de ${esc(DOC(x.to_doc)?.name || '?')}</small>`
    }));
  const L = [...cs, ...ss].sort((a, b) => (a.k < b.k ? -1 : 1));
  if (!L.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `<div class="wfc alb pdb"><b>Changements en attente · ${L.length}</b><p class="note" style="margin:4px 0 0">Pas encore appliqués au planning. Dans la grille : <span class="lg pd">${pic('attente')} secrétariat</span> <span class="lg sw">⇄ échange</span></p><ul>${L.map(o => `<li class="${o.t}">${o.h}<div class="acts"><button class="tb" data-pdd="${o.k}">Voir le jour</button></div></li>`).join('')}</ul></div>`;
}
$('pdBox').addEventListener('click', e => {
  const b = e.target.closest('[data-pdd]');
  if (b) openDay(b.dataset.pdd);
});
function renderClzBox() {
  const el = $('clzBox');
  if (!el) return;
  const L =
    isChief || canAdmin
      ? (S.closures || [])
          .filter(c => c.st === 'prop' && (c.to || c.from) >= TK)
          .sort((a, b) => (a.from < b.from ? -1 : 1))
      : [];
  if (!L.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `<div class="wfc alb clzb" id="fermetures"><b>Fermetures à valider · ${L.length}</b><p class="note" style="margin:4px 0 0">${isChief ? 'Proposées par le référent faute de personnel. Ouvrez le jour pour valider ou refuser.' : 'En attente de validation par le chef de service.'}</p><ul>${L.map(c => `<li><div class="m">${pic('attente')} <span class="dtag">${esc(fDay(c.from))}</span> ${esc(rnm(c.r))} : personne disponible</div><small>${c.by ? 'Proposée par ' + esc(c.by) : 'Proposée'}</small><div class="acts"><button class="tb${isChief ? ' pri' : ''}" data-clzd="${c.from}">${isChief ? 'Valider ou refuser' : 'Voir le jour'}</button></div></li>`).join('')}</ul></div>`;
}
$('clzBox').addEventListener('click', e => {
  const b = e.target.closest('[data-clzd]');
  if (b) openDay(b.dataset.clzd);
});
// alertes du chef de service vers le référent (admin)
let ALS = [];
const alOK = () => !!sb && (canAdmin || isChief);
async function loadAl() {
  if (!alOK()) return;
  const { data, error } = await sb
    .from('alerts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) {
    ALS = null;
    renderAl();
    return;
  }
  ALS = data || [];
  renderAl();
}
function renderAl() {
  const el = $('alBox');
  if (!el) return;
  if (!alOK()) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  if (ALS === null) {
    el.innerHTML = `<div class="wfc alb"><b>Alertes ${isChief ? 'au référent' : 'du chef de service'}</b><p class="note">Fonction en attente de la mise à jour du serveur par l'administrateur.</p></div>`;
    return;
  }
  const open = ALS.filter(a => a.status === 'open'),
    old = ALS.filter(a => a.status !== 'open').slice(0, 10);
  const li =
    a => `<li class="${a.status === 'open' ? '' : 'done'}"><div class="m">${a.status === 'open' ? pic('alerte') + ' ' : '✓ '}${a.day ? '<span class="dtag">' + esc(fDay(a.day)) + '</span> ' : ''}${esc(a.msg)}</div><small>${esc(a.by_name || 'Chef de service')} · ${esc(new Date(a.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${a.status === 'done' ? ' · traitée' + (a.done_name ? ' par ' + esc(a.done_name) : '') + (a.done_at ? ' le ' + esc(new Date(a.done_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) : '') : ' · en attente'}</small>
    <div class="acts">${canAdmin ? `<button class="tb" data-ald="${a.id}" data-v="${a.status === 'open' ? 1 : 0}">${a.status === 'open' ? 'Marquer traitée' : 'Rouvrir'}</button>` : ''}${canAdmin || (a.status === 'open' && a.created_by === prof?.id) ? `<button class="tb" data-alx="${a.id}">Supprimer</button>` : ''}</div></li>`;
  el.innerHTML = `<div class="wfc alb" id="alertes"><b>${isChief ? 'Alertes au référent' : 'Alertes du chef de service'}${open.length ? ' · ' + open.length + ' en attente' : ''}</b>
  ${isChief ? `<textarea id="alMsg" maxlength="300" placeholder="Ex. TTA dépassé pour un collègue, intérimaires non placés, salle sans anesthésiste…"></textarea><div class="row2"><label class="note" for="alDay" style="margin:0">Jour concerné (facultatif)</label><input class="in" type="date" id="alDay"><button class="tb" id="alGo" style="background:var(--blue);color:#fff;border-color:transparent;font-weight:700">Envoyer au référent</button></div>` : ''}
  ${open.length || old.length ? `<ul>${open.map(li).join('')}${old.map(li).join('')}</ul>` : `<p class="note" style="margin:6px 0 0">Aucune alerte.</p>`}</div>`;
}
$('alBox').addEventListener('click', async e => {
  const go = e.target.closest('#alGo'),
    dn = e.target.closest('[data-ald]'),
    dx = e.target.closest('[data-alx]');
  try {
    if (go) {
      const m = $('alMsg').value.trim();
      if (!m) {
        sync('Écrivez votre alerte', true);
        return;
      }
      go.disabled = true;
      const { data, error } = await sb.rpc('create_alert', { p_day: $('alDay').value || null, p_msg: m });
      if (error) throw error;
      let pushed = false;
      try {
        const r = await fnCall('alert', true, { id: data });
        pushed = !!r;
      } catch (_) {}
      sync('Alerte envoyée au référent');
      await loadAl();
      return;
    }
    if (dn) {
      dn.disabled = true;
      const { error } = await sb.rpc('set_alert_done', {
        p_id: +dn.dataset.ald,
        p_done: dn.dataset.v === '1'
      });
      if (error) throw error;
      if (dn.dataset.v === '1') fnCall('alert', true, { id: +dn.dataset.ald }).catch(() => {});
      sync(dn.dataset.v === '1' ? 'Alerte marquée traitée' : 'Alerte rouverte');
      await loadAl();
      return;
    }
    if (dx) {
      if (!twoTap(dx, 'Confirmer')) return;
      const { error } = await sb.rpc('delete_alert', { p_id: +dx.dataset.alx });
      if (error) throw error;
      sync('Alerte supprimée');
      await loadAl();
    }
  } catch (err) {
    if (go) go.disabled = false;
    sync(
      'Impossible : ' +
        (/alert|function/i.test(err.message || '')
          ? "mise à jour du serveur à faire par l'administrateur"
          : err.message),
      true
    );
  }
});
function alLive() {
  if (!alOK()) return;
  sb.channel('alerts')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, () => loadAl())
    .subscribe();
}
function renderReq(k) {
  reqK = k;
  const box = $('dReq');
  box.hidden = !(canAdmin && !isSec);
  if (box.hidden) return;
  const r = (S.req || {})[k] || {};
  $('dReqL').innerHTML =
    Object.entries(r)
      .filter(([, n]) => n > 0)
      .map(
        ([pid, n]) =>
          `<li><i style="background:${esc(col(P(pid) || {}))}"></i><span>${esc(P(pid)?.label || pid)} : ${n} intérimaire${n > 1 ? 's' : ''} demandé${n > 1 ? 's' : ''}</span><button class="tb" data-reqdel="${esc(pid)}" aria-label="Retirer une demande">Retirer</button></li>`
      )
      .join('') || '<li style="display:block">Aucune demande ce jour-là.</li>';
  const keep = $('dReqP').value;
  $('dReqP').innerHTML = S.posts
    .filter(p => (p.cat === 'travail' || p.cat === 'garde') && !offDay(p, k))
    .map(p => `<option value="${esc(p.id)}">${esc(p.code)} · ${esc(p.label)}</option>`)
    .join('');
  if (keep && [...$('dReqP').options].some(o => o.value === keep)) $('dReqP').value = keep;
}
const reqSet = (k, pid, dn) => {
  S.req = S.req || {};
  const r = (S.req[k] = S.req[k] || {});
  r[pid] = Math.max(0, (+r[pid] || 0) + dn);
  if (!r[pid]) delete r[pid];
  if (!Object.keys(r).length) delete S.req[k];
  S.ex = false;
  save();
  render();
  openDay(k);
};
$('dReqAdd').onclick = () => {
  if (reqK && $('dReqP').value) {
    reqSet(reqK, $('dReqP').value, 1);
    sync("Demande d'intérim ajoutée : elle apparaît dans les postes à pourvoir du secrétariat");
  }
};
$('dReqL').addEventListener('click', e => {
  const b = e.target.closest('[data-reqdel]');
  if (b && reqK) reqSet(reqK, b.dataset.reqdel, -1);
});
