/*
 * 18-serveur.js — Démarrage et synchronisation avec Supabase.
 *  - startApp() : premier affichage. showAuth() : écran de connexion. offline() : mode hors ligne (cache).
 *  - pull() : charge service_state (configuration) et assignments (cases) → S.
 *  - pushRemote() : envoie les différences depuis le dernier pull (base / baseN / baseCfg) ;
 *    la configuration (service_state) n'est écrite que par l'administrateur.
 *  - afterLogin() : lit le profil (rôle, ligne liée, préférences), règle les droits puis charge tout.
 *  - Comptes (loadAccts) et lien des internes (loadIl, page internes.html).
 */
function startApp() {
  setTimeout(mselPaint);
  applySkin();
  document.body.classList.remove('authing');
  $('auth').hidden = true;
  document.body.classList.toggle('ro', !canEdit);
  document.body.classList.toggle('noadm', !canAdmin);
  document.body.classList.toggle('loc', !REMOTE);
  mode = U.mode || 'w';
  for (const x of $('mode').children) x.setAttribute('aria-pressed', x.dataset.m === mode);
  renderEditors();
  render();
  showTab(DOC(U.me) ? tab : S.docs.length ? 'Me' : 'Set');
  loadVac()
    .then(() => {
      renderVac();
      render();
      if (tab === 'Me') renderMe();
    })
    .catch(() => {});
}
function showAuth(msg, pw) {
  document.body.classList.add('authing');
  $('auth').hidden = false;
  $('fLogin').hidden = !!pw;
  $('fPw').hidden = !pw;
  $('aMsg').textContent = msg || '';
}
const offline = msg => {
  const c = ls(KEY + '-cache');
  if (c && c.S) {
    S = norm(c.S);
    U = Object.assign({ colors: {} }, c.U);
    canEdit = false;
    canAdmin = false;
    startApp();
    sync(msg, true);
  } else showAuth('Connexion impossible : vérifiez le réseau.');
};
let HASNOTE = true,
  baseN = {};
const nj = (N, k, d) => {
  const o = ((N || {})[k] || {})[d];
  return o && Object.keys(o).length ? JSON.stringify(o) : null;
};
async function pushRemote() {
  const ups = [],
    dels = {};
  for (const k of new Set([...Object.keys(S.plan), ...Object.keys(base), ...Object.keys(S.notes || {})])) {
    const a = S.plan[k] || {},
      b = base[k] || {};
    for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const na = nj(S.notes, k, d);
      if (a[d] === b[d] && (!HASNOTE || na === nj(baseN, k, d))) continue;
      if (a[d])
        ups.push(
          HASNOTE ? { day: k, doc_id: d, post_id: a[d], note: na } : { day: k, doc_id: d, post_id: a[d] }
        );
      else (dels[k] = dels[k] || []).push(d);
    }
  }
  let err = null;
  if (ups.length) {
    const { error } = await sb.from('assignments').upsert(ups);
    if (error) err = error;
  }
  for (const [k, ds] of Object.entries(dels)) {
    const { error } = await sb.from('assignments').delete().eq('day', k).in('doc_id', ds);
    if (error) err = error;
  }
  if (!err) {
    base = clone(S.plan);
    baseN = clone(S.notes || {});
  }
  if (!err && canAdmin && cfgOf(S) !== baseCfg) {
    const at = new Date().toISOString(),
      data = {
        docs: S.docs,
        posts: S.posts,
        rooms: S.rooms,
        closures: S.closures,
        zone: S.zone,
        dl: S.dl,
        sent: S.sent,
        final: S.final,
        req: S.req,
        start: S.start,
        minH: S.minH,
        dayH: S.dayH,
        autoRS: S.autoRS,
        reu: S.reu
      };
    const r = await sb
      .from('service_state')
      .update({ data, updated_at: at, updated_by: prof.id })
      .eq('id', 1)
      .eq('updated_at', lastAt)
      .select('updated_at');
    if (r.error) err = r.error;
    else if (!r.data.length) {
      await pull();
      return sync(
        'Les réglages avaient été modifiés sur un autre appareil : version la plus récente rechargée.',
        true
      );
    } else {
      lastAt = r.data[0].updated_at;
      baseCfg = cfgOf(S);
    }
  }
  if (err) {
    sync("Échec de l'enregistrement (" + err.message + ') : planning rechargé depuis le serveur.', true);
    try {
      await pull();
    } catch (e) {}
    return;
  }
  ls(KEY + '-cache', { S, U });
  sync('Enregistré');
}
async function pull() {
  const st = await sb.from('service_state').select('data,updated_at').eq('id', 1).single();
  if (st.error) throw st.error;
  const plan = {},
    notes = {},
    min = now.getFullYear() - 1 + '-01-01';
  for (let from = 0; ; from += 1000) {
    let { data, error } = await sb
      .from('assignments')
      .select(HASNOTE ? 'day,doc_id,post_id,note' : 'day,doc_id,post_id')
      .gte('day', min)
      .order('day')
      .order('doc_id')
      .range(from, from + 999);
    if (error && HASNOTE && /note/.test(error.message || '')) {
      HASNOTE = false;
      from -= 1000;
      continue;
    }
    if (error) throw error;
    for (const r of data) {
      (plan[r.day] = plan[r.day] || {})[r.doc_id] = r.post_id;
      if (r.note) {
        try {
          const o = JSON.parse(r.note);
          if (o && typeof o === 'object') (notes[r.day] = notes[r.day] || {})[r.doc_id] = o;
        } catch (e) {}
      }
    }
    if (data.length < 1000) break;
  }
  S = norm(Object.assign({}, st.data.data, { plan, notes }));
  baseN = clone(notes);
  lastAt = st.data.updated_at;
  base = clone(plan);
  baseCfg = cfgOf(S);
  ls(KEY + '-cache', { S, U });
  renderEditors();
  render();
}
// lien des internes (page internes.html, jeton secret dans l'adresse)
const ilHref = t => new URL('internes.html#t=' + t, location.href.split('#')[0]).href;
async function loadIl() {
  if (!REMOTE || !sb || !canAdmin) return;
  const { data, error } = await sb.rpc('get_intern_link');
  if (error) {
    $('ilUrl').textContent = 'En attente de la mise à jour du serveur (SQL à exécuter).';
    $('ilNew').hidden = true;
    return;
  }
  $('ilUrl').textContent = data ? ilHref(data) : 'Pas encore de lien.';
  $('ilCopy').hidden = !data;
  $('ilNew').textContent = data ? 'Renouveler le lien' : 'Créer le lien';
  $('ilNew').hidden = false;
}
$('ilNew').onclick = async () => {
  const b = $('ilNew');
  if (b.textContent.startsWith('Renouveler') && !twoTap(b, "Confirmer : l'ancien lien ne marchera plus"))
    return;
  b.disabled = true;
  const { error } = await sb.rpc('rotate_intern_link');
  b.disabled = false;
  if (error) {
    sync('Impossible : ' + error.message, true);
    return;
  }
  await loadIl();
  sync('Lien des internes prêt');
};
$('ilCopy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('ilUrl').textContent);
    sync('Lien copié');
  } catch (_) {
    sync('Copie impossible : sélectionnez le lien à la main', true);
  }
};
async function loadAccts() {
  if (!canAdmin) return;
  const { data, error } = await sb
    .from('profiles')
    .select('id,email,display_name,role,active,doc_id')
    .order('created_at');
  if (error) {
    $('accts').textContent = 'Liste indisponible : ' + error.message;
    return;
  }
  $('accts').innerHTML = data
    .map(
      a => `<div class="acc" data-id="${esc(a.id)}"><span>${esc(a.display_name || a.email)}<small>${esc(a.email)}</small></span>
    <label class="chk" style="margin:0"><input type="checkbox" data-a="active" ${a.active ? 'checked' : ''} ${a.id === prof.id ? 'disabled' : ''}>Activé</label>
    <select class="in" data-a="doc_id" style="height:40px;width:auto" aria-label="Ligne du planning"><option value="">— ligne —</option>${S.docs.map(d => `<option value="${esc(d.id)}" ${a.doc_id === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
    <select class="in" data-a="role" style="height:40px;width:auto" ${a.id === prof.id ? 'disabled' : ''}><option value="member" ${a.role === 'member' ? 'selected' : ''}>Membre</option><option value="secretary" ${a.role === 'secretary' ? 'selected' : ''}>Secrétaire</option><option value="chief" ${a.role === 'chief' ? 'selected' : ''}>Chef de service</option><option value="admin" ${a.role === 'admin' ? 'selected' : ''}>Admin</option></select></div>`
    )
    .join('');
}
$('accts').addEventListener('change', async e => {
  const r = e.target.closest('[data-id]'),
    f = e.target.dataset.a;
  if (!r || !f) return;
  const v = f === 'active' ? e.target.checked : f === 'doc_id' ? e.target.value || null : e.target.value;
  const { error } = await sb
    .from('profiles')
    .update({ [f]: v })
    .eq('id', r.dataset.id);
  sync(error ? 'Modification du compte refusée : ' + error.message : 'Compte mis à jour', !!error);
  loadAccts();
});
async function afterLogin() {
  const {
    data: { user }
  } = await sb.auth.getUser();
  if (!user) return showAuth();
  const { data: p, error } = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (error) return showAuth('Profil introuvable : ' + error.message);
  prof = p;
  if (p.must_change_pw) return showAuth('', true);
  if (!p.active) {
    await sb.auth.signOut();
    return showAuth(
      "Votre compte n'est pas encore activé. Demandez à l'administrateur du planning de l'activer."
    );
  }
  U = Object.assign({ mode: 'w', colors: {} }, p.prefs);
  isChief = p.role === 'chief';
  canEdit = !isChief;
  canAdmin = p.role === 'admin';
  isSec = p.role === 'secretary';
  if (p.doc_id && !isSec && !isChief) U.me = p.doc_id;
  else if (!canAdmin && !isSec) U.me = '';
  $('acct').textContent =
    (p.display_name || user.email) +
    ' · ' +
    user.email +
    ' · ' +
    (canAdmin ? 'administrateur' : isSec ? 'secrétaire' : 'membre');
  await pull();
  startApp();
  lkStart();
  clearNotifs();
  presence();
  sync('À jour');
  loadAccts();
  loadIl();
  loadSwaps();
  loadAccList();
  pushRefresh();
  loadChat();
  chatLive();
  loadChg();
  chgLive();
  loadAl();
  alLive();
  loadMeet();
  meetLive();
  if (meetHash(location.hash)) history.replaceState(null, '', location.pathname);
  if (location.hash === '#echanges') {
    history.replaceState(null, '', location.pathname);
    openSwL();
  }
  if (location.hash === '#modifs') {
    history.replaceState(null, '', location.pathname);
    showTab(isSec ? 'Team' : 'Me');
  }
  if (location.hash === '#fermetures') {
    history.replaceState(null, '', location.pathname);
    showTab('Team');
    setTimeout(() => $('clzBox').scrollIntoView({ block: 'center' }), 400);
  }
  if (location.hash === '#alertes') {
    history.replaceState(null, '', location.pathname);
    showTab('Team');
    setTimeout(() => $('alBox').scrollIntoView({ block: 'center' }), 400);
  }
  if (location.hash === '#chat') {
    history.replaceState(null, '', location.pathname);
    showTab('Chat');
  }
  sb.channel('planning')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'swaps' }, () => loadSwaps())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, pl => {
      const r = pl.eventType === 'DELETE' ? pl.old : pl.new;
      if (!r || !r.day) return;
      const k = r.day,
        d = r.doc_id;
      for (const o of [S.plan, base]) {
        if (pl.eventType === 'DELETE') {
          if (o[k]) {
            delete o[k][d];
            if (!Object.keys(o[k]).length) delete o[k];
          }
        } else (o[k] = o[k] || {})[d] = r.post_id;
      }
      if (HASNOTE && pl.eventType !== 'DELETE' && 'note' in r) {
        let nt = null;
        try {
          nt = r.note ? JSON.parse(r.note) : null;
        } catch (e) {}
        for (const N of [(S.notes = S.notes || {}), baseN]) {
          if (nt) (N[k] = N[k] || {})[d] = nt;
          else if (N[k]) {
            delete N[k][d];
            if (!Object.keys(N[k]).length) delete N[k];
          }
        }
      }
      ls(KEY + '-cache', { S, U });
      render();
      if (r.updated_by && r.updated_by !== prof.id) sync('Planning modifié par un collègue');
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_state' }, pl => {
      if (pl.new.updated_by === prof.id && Date.parse(pl.new.updated_at) === Date.parse(lastAt)) return;
      const plan = S.plan;
      S = norm(Object.assign({}, pl.new.data, { plan, notes: S.notes }));
      lastAt = pl.new.updated_at;
      baseCfg = cfgOf(S);
      ls(KEY + '-cache', { S, U });
      renderEditors();
      render();
      sync('Réglages du service mis à jour');
    })
    .subscribe();
}
