/*
 * 08-salles-reglages.js — Salles du bloc et éditeurs de Réglages.
 *  - BLOC() : poste « Bloc ». blocClosed(k) : bloc entièrement fermé ce jour-là. roomsOn(k) : salles ouvertes.
 *  - renderEditors() : remplit les sections de Réglages (équipe, postes, salles, fermetures, vacances…).
 *  - twoTap(bouton, texte) : confirmation par second appui, utilisée pour toutes les actions risquées.
 */
const BLOC = () => P('b1') || S.posts.find(p => p.auto && p.cat === 'travail' && p.id !== 'cs');
const openRooms = () => (S.rooms || []).filter(r => r.on).map(r => r.name);
const closedOn = (k, r) =>
  (S.closures || []).some(
    c => c.st !== 'prop' && c.from <= k && k <= (c.to || c.from) && (c.r === 'bloc' || c.r === r)
  );
const roomsOn = k => (S.rooms || []).filter(r => r.on && !closedOn(k, r.id)).map(r => r.name);
const blocClosed = k => ((S.rooms || []).some(r => r.on) ? !roomsOn(k).length : closedOn(k, 'bloc'));
const closedTxt = k => {
  if (blocClosed(k)) {
    const c = (S.closures || []).find(
      c => c.st !== 'prop' && c.r === 'bloc' && c.from <= k && k <= (c.to || c.from)
    );
    return (c && c.why ? c.why : 'Bloc fermé') + (c && c.note ? ' · ' + c.note : '');
  }
  const n = (S.rooms || []).filter(r => r.on && closedOn(k, r.id)).length;
  return n ? n + ' salle' + (n > 1 ? 's' : '') + ' fermée' + (n > 1 ? 's' : '') : '';
};
const roomsOf = (p, k) => (p && BLOC() && p.id === BLOC().id ? (k ? roomsOn(k) : openRooms()) : []);
function renderCl() {
  $('clR').innerHTML =
    '<option value="bloc">Bloc entier</option>' +
    (S.rooms || []).map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  const nm = r =>
      r === 'bloc'
        ? 'Bloc entier'
        : ((S.rooms || []).find(x => x.id === r) || { name: 'Salle supprimée' }).name,
    f = k => D(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const L = (S.closures || [])
    .map((c, i) => ({ c, i }))
    .filter(o => (o.c.to || o.c.from) >= addD(TK, -60))
    .sort((a, b) => (a.c.from < b.c.from ? -1 : 1));
  $('cls').innerHTML = L.length
    ? L.map(
        ({ c, i }) =>
          `<div class="clrow"><span><b>${esc(nm(c.r))}</b> · ${c.to && c.to !== c.from ? 'du ' + f(c.from) + ' au ' + f(c.to) : 'le ' + f(c.from)}${c.why ? ' · ' + esc(c.why) : ''}${c.st === 'prop' ? ' <small class="itag">à valider</small>' : ''}</span><button class="ib" data-delc="${i}" aria-label="Supprimer cette fermeture" style="height:36px;font-size:14px">✕</button></div>`
      ).join('')
    : '<p class="note">Aucune fermeture prévue.</p>';
}
function renderVac() {
  if (!$('zoneSel')) return;
  $('zoneSel').value = S.zone || 'A';
  const c = ls(KEY + '-vac'),
    up = VAC.filter(o => o.to > TK).slice(0, 4);
  $('vacInfo').innerHTML =
    S.zone === '-'
      ? 'Vacances scolaires masquées.'
      : VAC.length
        ? `Source : calendrier scolaire officiel (data.education.gouv.fr)${c && c.at ? ', mis à jour le ' + new Date(c.at).toLocaleDateString('fr-FR') : ''}.${up.length ? '<br>À venir : ' + up.map(o => esc(vacShort(o.n)) + ' du ' + D(o.from).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' au ' + D(addD(o.to, -1)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })).join(' ; ') : ''}`
        : 'Calendrier scolaire pas encore chargé (réseau nécessaire).';
}
function renderRooms() {
  renderVac();
  renderDl();
  renderCl();
  const b = BLOC();
  $('blocN').value = b ? +b.nw || 0 : 0;
  $('blocN').disabled = !b;
  const n = openRooms().length,
    a = b ? +b.nw || 0 : 0;
  $('roomsInfo').textContent = b
    ? `${n} salle${n > 1 ? 's' : ''} ouverte${n > 1 ? 's' : ''} pour ${a} anesthésiste${a > 1 ? 's' : ''} par jour.`
    : 'Aucun poste de bloc : ajoutez un poste « Bloc » dans Postes et besoins.';
  $('rooms').innerHTML = (S.rooms || [])
    .map(
      (r, i) =>
        `<div class="rrow${r.on ? '' : ' off'}" data-r="${i}"><label class="sw"><input type="checkbox" data-rf="on" ${r.on ? 'checked' : ''} aria-label="Salle ouverte"><span>${r.on ? 'Ouverte' : 'Fermée'}</span></label><input class="in" type="text" data-rf="name" value="${esc(r.name)}" maxlength="40" aria-label="Nom de la salle"><button class="ib" data-delr="${i}" aria-label="Supprimer ${esc(r.name)}" style="height:40px;font-size:15px">✕</button></div>`
    )
    .join('');
}
function renderEditors() {
  renderRooms();
  $('docs').innerHTML =
    S.docs
      .map(
        (d, i) =>
          `<div class="drow" data-i="${i}"><input type="text" data-f="name" value="${esc(d.name)}" maxlength="30" aria-label="Nom"><select data-f="pct" aria-label="Quotité de travail">${[100, 90, 80, 70, 60, 50].map(v => `<option value="${v}" ${(+d.pct || 100) === v ? 'selected' : ''}>${v} %</option>`).join('')}</select><label class="chk tmpk" title="Intérimaire : hors répartition automatique et hors équilibre"><input type="checkbox" data-f="tmp" ${d.tmp ? 'checked' : ''}>Intérim</label><label class="chk tmpk" title="Interne : hors répartition, hors équilibre, ne compte pas dans les besoins"><input type="checkbox" data-f="intern" ${d.intern ? 'checked' : ''}>Interne</label><button class="ib" data-del="${i}" aria-label="Retirer ${esc(d.name)}" style="height:40px;font-size:15px">✕</button>${(+d.pct || 100) < 100 && !d.tmp && !d.intern ? `<select class="rhy" data-f="rhythm" aria-label="Répartition du temps partiel"><option value="" ${!d.rhythm ? 'selected' : ''}>Présent toutes les semaines (${Math.round((42 * (+d.pct || 100)) / 100)} h / sem.)</option><option value="even" ${d.rhythm === 'even' ? 'selected' : ''}>Une semaine sur deux : semaines paires</option><option value="odd" ${d.rhythm === 'odd' ? 'selected' : ''}>Une semaine sur deux : semaines impaires</option></select>` : ''}</div>`
      )
      .join('') +
    `<p class="note">Semaine en cours : S${isoW(monOf(TK))} (${isoW(monOf(TK)) % 2 ? 'impaire' : 'paire'}). « Une semaine sur deux » : à 50 %, le temps minimum (42 h) est demandé la semaine de présence et rien l'autre semaine ; au-delà de 50 %, l'autre semaine porte le reste.</p>`;
  $('meSel').innerHTML =
    '<option value="">—</option>' +
    S.docs
      .map(d => `<option value="${esc(d.id)}" ${d.id === U.me ? 'selected' : ''}>${esc(d.name)}</option>`)
      .join('');
  $('posts').innerHTML = S.posts
    .map(
      (p, i) => `<div class="prow" data-i="${i}">
   <input type="color" data-f="color" value="${esc(p.color)}" aria-label="Couleur">
   <input type="text" data-f="code" value="${esc(p.code)}" maxlength="4" aria-label="Code">
   <input type="text" data-f="label" value="${esc(p.label)}" maxlength="40" aria-label="Libellé">
   <select data-f="cat" aria-label="Catégorie">${Object.entries(CATS)
     .map(([v, l]) => `<option value="${v}" ${p.cat === v ? 'selected' : ''}>${l}</option>`)
     .join('')}</select>
   <label class="nl"><span>Heures</span><input type="number" data-f="h" value="${esc(p.h)}" min="0" max="24" step="0.5" aria-label="Heures" title="Heures"></label><span class="nt"><label class="nl" title="Horaires affichés dans Mon planning"><span>${p.cat === 'garde' ? 'Horaires WE' : 'Horaires'}</span><input type="text" data-f="t" value="${esc(p.t || '')}" maxlength="20" placeholder="8:00–19:00" aria-label="Horaires"></label>${p.cat === 'garde' ? `<label class="nl" title="Garde de nuit en semaine"><span>Nuit sem.</span><input type="text" data-f="tn" value="${esc(p.tn || '')}" maxlength="20" placeholder="18:30–8:30" aria-label="Horaires de nuit en semaine"></label><label class="nl" title="Heures comptées pour une garde de nuit en semaine"><span>H nuit sem.</span><input type="number" data-f="hn" value="${esc(p.hn == null ? 14 : p.hn)}" min="0" max="24" step="0.5" aria-label="Heures de garde de nuit en semaine"></label>` : ''}</span>
   ${
     p.cat === 'travail'
       ? `<span class="pdays" title="Jours d'ouverture (lun.–ven.)">${[1, 2, 3, 4, 5].map(n => `<label><input type="checkbox" data-f="day" data-d="${n}" ${!Array.isArray(p.days) || p.days.includes(n) ? 'checked' : ''} aria-label="${['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'][n]}"><b>${'LMMJV'[n - 1]}</b></label>`).join('')}</span>${
           Array.isArray(p.days)
             ? `<span class="pext"><label title="Ouvrir ce poste un jour supplémentaire"><span>+ jour</span><input type="date" data-f="xadd" aria-label="Ouvrir un jour supplémentaire"></label>${(
                 p.extra || []
               )
                 .filter(k => k >= addD(TK, -31))
                 .sort()
                 .map(
                   k =>
                     `<button class="xch" data-xdel="${i}|${k}" aria-label="Retirer le ${k}">${D(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} ✕</button>`
                 )
                 .join('')}</span>`
             : ''
         }`
       : ''
   }
   <label class="nl"><span>Bes. sem.</span><input type="number" data-f="nw" value="${esc(p.nw)}" min="0" max="20" aria-label="Besoin semaine" title="Besoin lun-ven"></label>
   <label class="nl"><span>Bes. WE</span><input type="number" data-f="ne" value="${esc(p.ne)}" min="0" max="20" aria-label="Besoin week-end" title="Besoin WE/fériés"></label>
   <label class="nl" title="Inclus dans la répartition automatique"><span>Auto</span><input type="checkbox" data-f="auto" ${p.auto ? 'checked' : ''} aria-label="Répartition automatique" style="width:22px;height:22px"></label>
   <button class="ib" data-delp="${i}" aria-label="Supprimer ${esc(p.label)}" style="height:40px;font-size:15px">✕</button></div>`
    )
    .join('');
  $('defMode').value = U.mode || 'w';
  $('myCols').innerHTML = S.posts
    .map(
      p =>
        `<label><input type="color" data-c="${esc(p.id)}" value="${esc(col(p))}">${esc(p.code)} · ${esc(p.label)}</label>`
    )
    .join('');
  $('autoRS').checked = !!S.autoRS;
  $('minH').value = S.minH;
  $('startD').value = S.start || '';
  renderReu();
  $('dayH').value = S.dayH;
}
const twoTap = (b, msg) => {
  if (b.dataset.sure === '1') return true;
  b.dataset.sure = '1';
  b.textContent = msg;
  b.style.fontSize = '12px';
  return false;
};
$('docs').addEventListener('change', e => {
  const r = e.target.closest('[data-i]');
  if (!r) return;
  const doc = S.docs[+r.dataset.i];
  if (e.target.dataset.f === 'tmp') {
    if (e.target.checked) {
      doc.tmp = true;
      delete doc.intern;
    } else delete doc.tmp;
    renderEditors();
  } else if (e.target.dataset.f === 'intern') {
    if (e.target.checked) {
      doc.intern = true;
      delete doc.tmp;
    } else delete doc.intern;
    renderEditors();
  } else if (e.target.dataset.f === 'pct') doc.pct = +e.target.value;
  else if (e.target.dataset.f === 'rhythm') {
    if (e.target.value) doc.rhythm = e.target.value;
    else delete doc.rhythm;
  } else {
    const v = e.target.value.trim();
    if (!v) return;
    doc.name = v;
  }
  save();
  render();
  renderEditors();
});
$('docs').addEventListener('click', e => {
  const b = e.target.closest('[data-del]');
  if (!b || !twoTap(b, 'Sûr ?')) return;
  const d = S.docs.splice(+b.dataset.del, 1)[0];
  for (const k in S.plan) delete S.plan[k][d.id];
  save();
  renderEditors();
  render();
});
