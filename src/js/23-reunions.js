/*
 * 23-reunions.js — Réunions : alertes (ajoutée, modifiée, annulée) et rappels.
 *  - Les notifications sont calculées par la base (migration 15 : trigger log_meeting, fonction meeting_due)
 *    et envoyées par la fonction « rappels » (action "reu", toutes les 5 minutes).
 *  - Réglages du service : S.reu { al : alertes, eve : rappel la veille, h : heure de la veille,
 *    mn : minutes avant le début (0 = non), hm : heure du rappel le matin même si l'horaire n'est pas saisi }.
 *  - Choix personnel : U.reu { eve, mn }, qui remplace le réglage du service.
 *  - meetBanner() : bandeau de Mon planning (réunions du jour et du lendemain, derniers changements).
 */
const RK = KEY + '-reu-';
let MTA = []; // changements de mes réunions, envoyés depuis moins de 7 jours
const hLab = h => h + ' h';
const mnLab = m => (m < 60 ? m + ' min' : m % 60 ? Math.floor(m / 60) + ' h ' + pad(m % 60) : m / 60 + ' h');
const reuEve = () => U.reu?.eve ?? S.reu.eve;
const reuMn = () => U.reu?.mn ?? S.reu.mn;
const meetLab = n => (n && n.n ? 'Réunion « ' + n.n + ' »' : 'Réunion');
const dayLong = k => D(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

// ----- Bandeau de Mon planning -----
const meetSeen = id => !!localStorage.getItem(RK + id);
// « 14:00–16:00 » : terminée ? (sans heure de fin : une heure après le début ; sans horaire : jamais avant la fin du jour)
function meetOver(k, n) {
  if (k !== TK) return k < TK;
  const m = String(n?.t || '').match(/^(\d{1,2}):(\d{2})(?:–(\d{1,2}):(\d{2}))?/);
  if (!m) return false;
  const a = +m[1] * 60 + +m[2],
    b = m[3] ? +m[3] * 60 + +m[4] : a + 60,
    t = new Date();
  return b > a && t.getHours() * 60 + t.getMinutes() >= b;
}
function meetBanner() {
  const row = (id, day, title, sub) =>
    `<div class="dlb reu"><div><b>${esc(title)}</b><small>${esc(sub)}</small></div><div class="acts"><button class="tb pri" data-reugo="${esc(day)}" data-reuid="${esc(id)}">Voir</button><button class="tb" data-reuok="${esc(id)}">OK</button></div></div>`;
  let h = '';
  if (prof && prof.doc_id === U.me)
    for (const a of MTA) {
      if (meetSeen('a' + a.id)) continue;
      const m = a.after || a.before,
        T = { new: 'Nouvelle réunion', changed: 'Réunion modifiée', cancelled: 'Réunion annulée' }[a.kind];
      h += row(
        'a' + a.id,
        a.day,
        T + (m?.n ? ' : ' + m.n : ''),
        [cap(dayLong(a.day)), m?.t, a.by_name && 'par ' + a.by_name].filter(Boolean).join(' · ')
      );
    }
  for (const k of [TK, addD(TK, 1)]) {
    if (!ids(get(k, U.me)).includes('reu')) continue;
    const n = noteOf(k, U.me, 'reu'),
      id = 'r' + k + (n?.t || '');
    if (meetSeen(id) || meetOver(k, n)) continue;
    h += row(
      id,
      k,
      (k === TK ? "Aujourd'hui : " : 'Demain : ') + meetLab(n).replace(/^R/, 'r'),
      n?.t || 'Horaire non précisé'
    );
  }
  return h;
}
function openMeet(k) {
  U.mv = 'w';
  meW = monOf(k);
  meSel = k;
  meM = k.slice(0, 7);
  showTab('Me');
  renderMe();
  window.scrollTo(0, 0);
}
$('agenda').addEventListener(
  'click',
  e => {
    const g = e.target.closest('[data-reugo]'),
      o = e.target.closest('[data-reuok]');
    if (!g && !o) return;
    e.stopImmediatePropagation();
    localStorage.setItem(RK + (g ? g.dataset.reuid : o.dataset.reuok), '1');
    if (g) openMeet(g.dataset.reugo);
    else renderMe();
  },
  true
);
async function loadMeet() {
  if (!REMOTE || !sb || !prof?.doc_id) return;
  const { data, error } = await sb
    .from('meeting_alerts')
    .select('id,day,doc_id,before,after,kind,by_name,sent_at')
    .eq('doc_id', prof.doc_id)
    .gte('sent_at', new Date(Date.now() - 7 * 864e5).toISOString())
    .order('id');
  if (error) return; // base pas encore à jour (migration 15) : pas de bandeau
  MTA = (data || []).filter(a => a.kind && a.day >= TK);
  if (tab === 'Me') renderMe();
}
function meetLive() {
  sb.channel('reunions')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meeting_alerts' }, () => loadMeet())
    .subscribe();
}
// arrivée depuis une notification : #reunion-AAAA-MM-JJ
function meetHash(h) {
  const m = String(h || '').match(/^#?reunion-(\d{4}-\d{2}-\d{2})$/);
  if (!m) return false;
  openMeet(m[1]);
  loadMeet();
  return true;
}
if ('serviceWorker' in navigator)
  navigator.serviceWorker.addEventListener('message', e => {
    if (typeof e.data === 'string') meetHash(e.data);
  });

// ----- Rappel prévu, affiché dans la saisie d'une réunion -----
function reuHint(k, d) {
  if (!REMOTE || DOC(d)?.intern) return '';
  const mine = d === U.me,
    eve = mine ? reuEve() : S.reu.eve,
    mn = mine ? reuMn() : S.reu.mn,
    t = noteOf(k, d, 'reu')?.t;
  const L = [
    eve && 'la veille à ' + hLab(S.reu.h),
    mn && (t ? mnLab(mn) + ' avant' : 'le matin même à ' + hLab(S.reu.hm))
  ].filter(Boolean);
  return `<p class="note" style="margin:6px 0 0">${pic('cloche')} ${
    L.length ? 'Rappel ' + L.join(', puis ') + '.' : 'Aucun rappel (voir Réglages).'
  }${mn && !t ? ' Indiquez l’heure de début pour être prévenu juste avant.' : ''}</p>`;
}

// ----- Réglages -----
const MNS = [0, 10, 15, 30, 45, 60, 90, 120, 180];
function renderReu() {
  const mnOpt = v =>
    [...new Set([...MNS, v])]
      .sort((a, b) => a - b)
      .map(m => `<option value="${m}">${m ? mnLab(m) + ' avant' : 'pas de rappel'}</option>`)
      .join('');
  const hOpt = (a, b) =>
    Array.from({ length: b - a + 1 }, (_, i) => `<option value="${a + i}">${hLab(a + i)}</option>`).join('');
  $('reuAl').checked = !!S.reu.al;
  $('reuEve').checked = !!S.reu.eve;
  $('reuH').innerHTML = hOpt(12, 22);
  $('reuH').value = S.reu.h;
  $('reuMn').innerHTML = mnOpt(S.reu.mn);
  $('reuMn').value = S.reu.mn;
  $('reuHm').innerHTML = hOpt(5, 10);
  $('reuHm').value = S.reu.hm;
  $('myReuEve').innerHTML =
    `<option value="">comme le service (${S.reu.eve ? 'oui, à ' + hLab(S.reu.h) : 'non'})</option><option value="1">oui, à ${hLab(S.reu.h)}</option><option value="0">non</option>`;
  $('myReuEve').value = U.reu?.eve == null ? '' : U.reu.eve ? '1' : '0';
  $('myReuMn').innerHTML =
    `<option value="">comme le service (${S.reu.mn ? mnLab(S.reu.mn) + ' avant' : 'non'})</option>` +
    mnOpt(U.reu?.mn ?? 0);
  $('myReuMn').value = U.reu?.mn == null ? '' : String(U.reu.mn);
  $('myReuBox').hidden = !DOC(U.me) || !!DOC(U.me).intern;
}
for (const [id, k] of [
  ['reuAl', 'al'],
  ['reuEve', 'eve'],
  ['reuH', 'h'],
  ['reuMn', 'mn'],
  ['reuHm', 'hm']
])
  $(id).onchange = e => {
    if (!canAdmin) return;
    S.reu = { ...S.reu, [k]: e.target.type === 'checkbox' ? e.target.checked : +e.target.value };
    save();
    renderReu();
  };
for (const [id, k] of [
  ['myReuEve', 'eve'],
  ['myReuMn', 'mn']
])
  $(id).onchange = e => {
    const v = e.target.value,
      o = { ...U.reu };
    if (v === '') delete o[k];
    else o[k] = k === 'eve' ? v === '1' : +v;
    U.reu = o;
    savePrefs();
    sync('Rappels de réunion : choix enregistré');
  };
