/*
 * 19-propositions.js — Propositions de modification du secrétariat, validées par le médecin concerné.
 *  Table change_requests, RPC propose_change / respond_change / comment_change.
 *  Discussion courte (140 caractères) sous chaque proposition (openCm). Réunions proposées (REUM).
 */
// --- Modifications proposées par le secrétariat ---
let CHG = [],
  prSt = null;
const lblv = v =>
  v
    ? ids(v)
        .map(x => P(x)?.label || x)
        .join(' + ')
    : 'rien';
const fDay = k => D(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
async function loadChg() {
  if (!sb) return;
  const { data, error } = await sb
    .from('change_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return;
  const same = JSON.stringify(data || []) === JSON.stringify(CHG);
  CHG = data || [];
  if (same) return;
  chgBadge();
  if (tab === 'Me') renderMe();
  else render();
}
const chgTodo = () => CHG.filter(r => r.status === 'proposed' && (r.doc_id === U.me || canAdmin) && !isSec);
function chgBadge() {}
function chgBanner() {
  const L = chgTodo();
  return L.map(
    r =>
      `<div class="dlb chg"><div><b>${pic('note')} Modification proposée pour ${whoTag(r.doc_id)}</b><small>${esc(r.by_name || 'Le secrétariat')} propose le ${esc(fDay(r.day))} : ${esc(lblv(r.old_post))} → <b>${esc(lblv(r.new_post))}</b>${r.note ? ' · ' + esc(noteTxt(r.note)) : ''}</small></div><div class="acts"><button class="tb" data-chm="${r.id}">${pic('message')} Discuter${(r.msgs || []).length ? ' (' + r.msgs.length + ')' : ''}</button><button class="tb pri" data-chok="${r.id}">Accepter</button><button class="tb" data-chko="${r.id}">Refuser</button></div>${cmLast(r)}</div>`
  ).join('');
}
async function chgRespond(id, ok) {
  try {
    const { data, error } = await sb.rpc('respond_change', { p_id: id, p_accept: ok });
    if (error) throw error;
    if (data === 'stale')
      sync(
        'Le planning de ce jour a changé depuis la proposition : elle est annulée, le secrétariat doit en refaire une',
        true
      );
    else {
      sync(ok ? 'Modification acceptée : le planning est à jour' : 'Modification refusée');
      fnCall('chg', true, { id }).catch(() => {});
    }
  } catch (e) {
    sync('Réponse impossible : ' + (e.message || e), true);
  }
  const rr = CHG.find(x => x.id === id),
    ro = rr && ids(rr.new_post).includes('reu') && reuOf(rr.note);
  loadChg();
  if (ok && typeof pull === 'function') {
    try {
      await pull();
      if (ro && ids(get(rr.day, rr.doc_id)).includes('reu')) {
        setNote(rr.day, rr.doc_id, 'reu', ro);
        save();
      }
      render();
      if (tab === 'Me') renderMe();
    } catch (e) {}
  }
}
document.addEventListener(
  'click',
  e => {
    const a = e.target.closest('[data-chok]'),
      b = e.target.closest('[data-chko]');
    if (!a && !b) return;
    e.stopPropagation();
    const el = a || b;
    if (!twoTap(el, a ? 'Confirmer' : 'Sûr ?')) return;
    chgRespond(+(a ? a.dataset.chok : b.dataset.chko), !!a);
  },
  true
);
function openProp(k, d) {
  prSt = { k, d, mode: 'rep', pid: '' };
  $('prT').innerHTML = 'Proposer une modification pour ' + whoTag(d) + ' · ' + esc(fDay(k));
  const cur = get(k, d),
    pend = CHG.find(r => r.status === 'proposed' && r.day === k && r.doc_id === d);
  $('prCur').innerHTML =
    'Actuellement : <b>' +
    esc(lblv(cur)) +
    '</b>' +
    (pend
      ? '<br>Une proposition est déjà en attente (' +
        esc(lblv(pend.new_post)) +
        ') : la nouvelle la remplacera.'
      : '');
  $('prPosts').innerHTML = S.posts
    .filter(p => !offDay(p, k))
    .map(
      p =>
        `<button type="button" class="tb" data-pp="${esc(p.id)}" aria-pressed="false"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(col(p))};margin-right:6px"></i>${esc(p.code)}</button>`
    )
    .join('');
  $('prNote').value = '';
  $('prRn').value = '';
  $('prRa').value = '';
  $('prRb').value = '';
  $('prErr').textContent = '';
  prPaint();
  $('dProp').showModal();
}
// réunion proposée par le secrétariat : « Réunion « nom » 14:00–16:00 · motif » (lisible aussi dans l'alerte)
const REUM = /^Réunion(?: « ([^»]{1,40}) »)?(?: (\d{1,2}:\d{2}(?:–\d{1,2}:\d{2})?))?(?: · |$)/;
function reuOf(note) {
  const m = String(note || '').match(REUM);
  return m && (m[1] || m[2]) ? { ...(m[1] ? { n: m[1] } : {}), ...(m[2] ? { t: m[2] } : {}) } : null;
}
const noteTxt = n => String(n || '');
function prVal() {
  const { k, d, mode, pid } = prSt,
    cur = get(k, d);
  if (mode === 'clr') return '';
  if (!pid) return null;
  return mode === 'add' ? combine(cur, pid) || cur : pid;
}
function prPaint() {
  for (const b of $('prMode').children) b.setAttribute('aria-pressed', b.dataset.pm === prSt.mode);
  $('prPosts').hidden = prSt.mode === 'clr';
  const rq = prSt.mode !== 'clr' && prSt.pid === 'reu';
  $('prReu').hidden = !rq;
  $('prReu').style.display = rq ? 'grid' : 'none';
  for (const b of $('prPosts').children) b.setAttribute('aria-pressed', b.dataset.pp === prSt.pid);
  const v = prVal();
  $('prNew').textContent = v == null ? 'Choisissez un poste.' : 'Proposé : ' + lblv(v);
  $('prSend').disabled = v == null || (v || '') === (get(prSt.k, prSt.d) || '');
}
$('prMode').addEventListener('click', e => {
  const b = e.target.closest('[data-pm]');
  if (b) {
    prSt.mode = b.dataset.pm;
    prPaint();
  }
});
$('prPosts').addEventListener('click', e => {
  const b = e.target.closest('[data-pp]');
  if (b) {
    prSt.pid = b.dataset.pp;
    if (b.dataset.pp === 'reu' && get(prSt.k, prSt.d)) prSt.mode = 'add';
    prPaint();
  }
});
function prNoteVal() {
  const t = $('prNote').value.trim();
  if (prSt.mode === 'clr' || prSt.pid !== 'reu') return t;
  const n = $('prRn').value.trim().replace(/[«»]/g, '').slice(0, 40),
    a = t2h($('prRa').value),
    b = t2h($('prRb').value),
    h = a && b ? a + '–' + b : a || '';
  if (!n && !h) return t;
  return ['Réunion' + (n ? ' « ' + n + ' »' : '') + (h ? ' ' + h : ''), t]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 200);
}
$('fProp').onsubmit = async e => {
  e.preventDefault();
  const v = prVal();
  if (v == null) return;
  $('prSend').disabled = true;
  try {
    const { data, error } = await sb.rpc('propose_change', {
      p_day: prSt.k,
      p_doc: prSt.d,
      p_new: v,
      p_note: prNoteVal()
    });
    if (error) throw error;
    $('dProp').close();
    let msg = 'Proposition envoyée à ' + DOC(prSt.d).name;
    try {
      const j = await fnCall('chg', true, { id: data });
      msg +=
        j.users == null
          ? ' (alerte non envoyée : fonction « rappels » pas à jour)'
          : j.sent
            ? ' (alerte envoyée)'
            : " (il n'a pas encore activé les notifications)";
    } catch (x) {}
    sync(msg);
    loadChg();
  } catch (x) {
    $('prErr').textContent = /change_requests|propose_change|function/i.test(x.message || '')
      ? "Les propositions ne sont pas encore activées : l'administrateur doit exécuter la mise à jour SQL."
      : x.message || String(x);
  } finally {
    $('prSend').disabled = false;
  }
};
// --- discussion courte sous une proposition (140 caractères) ---
let cmId = null;
// nom du praticien concerné, encadré et en gras (orange pour l'intérim)
function whoTag(d) {
  const o = DOC(d),
    it = !!o?.tmp,
    me = d === U.me && !isSec;
  return `<span class="dtag${it ? ' it' : ''}">${esc(me ? 'vous (' + (o?.name || '') + ')' : o?.name || d)}${it ? ' · intérim' : ''}</span>`;
}
function cmLast(r) {
  const m = (r.msgs || []).slice(-1)[0];
  return m
    ? `<small style="display:block;width:100%;margin-top:4px">${pic('message')} <b>${esc(m.name || '')}</b> : ${esc(m.t)}</small>`
    : '';
}
function cmPaint() {
  const r = CHG.find(x => x.id === cmId);
  if (!r) return;
  $('cmT').innerHTML = 'Discussion · ' + whoTag(r.doc_id) + ' · ' + esc(fDay(r.day));
  $('cmW').innerHTML =
    esc(r.by_name || 'Le secrétariat') +
    ' propose : ' +
    esc(lblv(r.old_post)) +
    ' → <b>' +
    esc(lblv(r.new_post)) +
    '</b>' +
    (r.note ? ' · ' + esc(r.note) : '');
  const L = r.msgs || [];
  $('cmL').innerHTML = L.length
    ? L.map(m => {
        const me = m.by === prof?.id;
        return `<div style="justify-self:${me ? 'end' : 'start'};max-width:85%;background:${me ? 'color-mix(in srgb,var(--blue) 18%,var(--card))' : 'var(--bg)'};border-radius:12px;padding:6px 10px"><small style="color:var(--mut)">${esc(me ? 'Vous' : m.name || '')} · ${new Date(m.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small><div>${esc(m.t)}</div></div>`;
      }).join('')
    : '<p class="note" style="margin:0">Pas encore de message.</p>';
  $('cmL').scrollTop = 1e6;
}
function openCm(id) {
  cmId = id;
  $('cmIn').value = '';
  $('cmN').textContent = '0/140';
  $('cmErr').textContent = '';
  cmPaint();
  if (!$('dChgM').open) $('dChgM').showModal();
  setTimeout(() => $('cmIn').focus(), 50);
}
document.addEventListener(
  'click',
  e => {
    const b = e.target.closest('[data-chm]');
    if (!b) return;
    e.stopPropagation();
    openCm(+b.dataset.chm);
  },
  true
);
$('cmIn').oninput = () => {
  $('cmN').textContent = $('cmIn').value.length + '/140';
};
$('fChgM').onsubmit = async e => {
  e.preventDefault();
  const t = $('cmIn').value.trim().slice(0, 140);
  if (!t || !sb) return;
  $('cmS').disabled = true;
  $('cmErr').textContent = '';
  try {
    const { data, error } = await sb.rpc('comment_change', { p_id: cmId, p_text: t });
    if (error) throw error;
    const r = CHG.find(x => x.id === cmId);
    if (r) r.msgs = data;
    $('cmIn').value = '';
    $('cmN').textContent = '0/140';
    cmPaint();
    fnCall('chgc', true, { id: cmId }).catch(() => {});
    loadChg();
  } catch (x) {
    $('cmErr').textContent = /comment_change|function/i.test(x.message || '')
      ? "Discussion pas encore activée : l'administrateur doit exécuter la mise à jour SQL."
      : x.message || String(x);
  } finally {
    $('cmS').disabled = false;
  }
};
function chgSecList() {
  const L = CHG.filter(r => r.created_by === prof?.id).slice(0, 8);
  if (!L.length) return '';
  const st = {
    proposed: 'en attente',
    accepted: 'acceptée',
    refused: 'refusée',
    cancelled: 'annulée',
    stale: 'périmée (planning modifié entre-temps)'
  };
  return `<div class="wfc sec"><b>Mes propositions de modification</b><ul style="margin:6px 0 0;padding-left:18px">${L.map(r => `<li style="margin:6px 0;display:block">${whoTag(r.doc_id)} ${esc(fDay(r.day))} : ${esc(lblv(r.old_post))} → ${esc(lblv(r.new_post))} · <strong style="color:var(--ink)">${st[r.status] || r.status}</strong> <button class="tb" data-chm="${r.id}" style="height:30px">💬${(r.msgs || []).length ? ' ' + r.msgs.length : ''}</button>${r.status === 'proposed' ? ` <button class="tb" data-chx="${r.id}" style="height:30px">Annuler</button>` : ''}${cmLast(r)}</li>`).join('')}</ul></div>`;
}
document.addEventListener(
  'click',
  async e => {
    const b = e.target.closest('[data-chx]');
    if (!b) return;
    e.stopPropagation();
    if (!twoTap(b, 'Sûr ?')) return;
    const { error } = await sb.rpc('cancel_change', { p_id: +b.dataset.chx });
    sync(error ? 'Annulation impossible : ' + error.message : 'Proposition annulée', !!error);
    loadChg();
  },
  true
);
function chgLive() {
  sb.channel('chg')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'change_requests' }, pl => {
      const r = pl.new;
      loadChg().then(() => {
        if ($('dChgM').open) cmPaint();
      });
      const lm = r && pl.eventType === 'UPDATE' && (r.msgs || []).slice(-1)[0];
      if (
        lm &&
        lm.by !== prof?.id &&
        Date.now() - Date.parse(lm.at) < 6e4 &&
        (r.doc_id === U.me || r.created_by === prof?.id || canAdmin || isSec)
      )
        sync((lm.name || '') + ' : ' + lm.t);
      if (
        r &&
        pl.eventType === 'INSERT' &&
        r.status === 'proposed' &&
        r.created_by !== prof?.id &&
        (r.doc_id === U.me || canAdmin) &&
        !isSec
      )
        sync('Modification proposée par le secrétariat : voir Mon planning');
    })
    .subscribe();
}
