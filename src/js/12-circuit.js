/*
 * 12-circuit.js — Circuit mensuel du planning (encadré dans Équipe) :
 *  1) répartir, 2) compléter à la main, 3) transmettre au secrétariat (S.sent), 4) publier le définitif (S.final).
 */
// ===== Circuit du planning : 1) répartir 2) compléter 3) transmettre au secrétariat =====
const wfYm = () => {
  const r = range(),
    y = r[Math.floor(r.length / 2)].slice(0, 7);
  return S.start && y < S.start.slice(0, 7) ? S.start.slice(0, 7) : y;
};
function missOf(ym) {
  const [y, m] = ym.split('-').map(Number),
    N = new Date(y, m, 0).getDate();
  let n = 0;
  for (let i = 1; i <= N; i++) {
    const k = ym + '-' + pad(i);
    if (!live(k)) continue;
    for (const c of coverage(k)) n += gap(c);
  }
  return n;
}
function renderWf() {
  const el = $('wf');
  if (!el) return;
  const ym = wfYm(),
    sent = (S.sent || {})[ym],
    fin = (S.final || {})[ym],
    lab = ymLab(ym);
  if (canAdmin) {
    const auto = S.posts.filter(p => p.auto).map(p => p.id),
      done = Object.keys(S.plan).some(
        k =>
          k.startsWith(ym) &&
          Object.entries(S.plan[k]).some(([d, v]) => !DOC(d)?.tmp && ids(v).some(x => auto.includes(x)))
      ),
      n = missOf(ym);
    el.innerHTML = `<div class="wfc"><b>Préparer le planning de ${esc(lab)}</b><ol>
      <li class="${done ? 'ok' : ''}"><span>1</span>Répartir le bloc et la consultation : chaque titulaire reçoit son temps minimum.</li>
      <li class="${done ? 'ok' : ''}"><span>2</span>Compléter à la main si vous voulez du temps additionnel (toucher une case de votre ligne, ou « Sélection »).</li>
      <li class="${sent ? 'ok' : ''}"><span>3</span>Transmettre au secrétariat, qui place les intérimaires sur les ${n} poste${n > 1 ? 's' : ''} restant${n > 1 ? 's' : ''}.${sent ? ` <em>Transmis le ${esc(D(sent.slice(0, 10)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</em>` : ''}</li>
      <li class="${fin ? 'ok' : ''}"><span>4</span>Une fois l'intérim placé, publier le planning définitif : toute l'équipe et le secrétariat sont alertés.${fin ? ` <em>Publié le ${esc(D(fin.slice(0, 10)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</em>` : ''}</li></ol>
      <div class="acts"><button class="tb" id="wfSend">${sent ? 'Transmettre à nouveau' : 'Transmettre au secrétariat'}</button>${sent ? `<button class="tb pri" id="wfFinal">${fin ? 'Republier (modifications)' : 'Publier le planning définitif'}</button>` : ''}</div></div>`;
    return;
  }
  if (isSec) {
    const sl = chgSecList();
    const L = Object.entries(S.sent || {})
      .filter(([y]) => y >= TK.slice(0, 7))
      .sort();
    el.innerHTML = L.length
      ? L.map(([y, at]) => {
          const n = missOf(y);
          return `<div class="wfc sec"><b>Planning de ${esc(ymLab(y))} transmis le ${esc(D(at.slice(0, 10)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</b><p>${n ? `${n} poste${n > 1 ? 's' : ''} à pourvoir par intérim (pastilles rouges sous les dates et liste des alertes).` : 'Tous les postes sont pourvus.'}${(S.final || {})[y] ? ` <b>Planning définitif publié.</b>` : ''}</p>${y !== ym ? `<div class="acts"><button class="tb" data-wfgo="${esc(y)}">Afficher ${esc(ymLab(y))}</button></div>` : ''}</div>`;
        }).join('')
      : `<div class="wfc sec"><p>Le planning de ${esc(lab)} est en préparation par l'administrateur. Une notification vous préviendra dès qu'il vous sera transmis.</p></div>`;
    el.innerHTML += sl;
    return;
  }
  el.innerHTML = '';
}
$('wf').addEventListener('click', async e => {
  const g = e.target.closest('[data-wfgo]');
  if (g) {
    mode = 'm';
    cur = g.dataset.wfgo + '-15';
    render();
    return;
  }
  const fb = e.target.closest('#wfFinal');
  if (fb) {
    if (!twoTap(fb, 'Confirmer la publication')) return;
    const ym = wfYm(),
      n = missOf(ym);
    S.final = Object.assign({}, S.final, { [ym]: new Date().toISOString() });
    save();
    render();
    let msg =
      'Planning définitif de ' +
      ymLab(ym) +
      ' publié' +
      (n ? ` (attention : ${n} poste${n > 1 ? 's' : ''} encore à pourvoir)` : '');
    if (REMOTE) {
      try {
        const j = await fnCall('final', true, { ym });
        msg +=
          j.users == null
            ? " · alerte non envoyée : la fonction « rappels » n'est pas à jour dans Supabase"
            : j.sent
              ? ` · alerte envoyée à ${j.sent} appareil${j.sent > 1 ? 's' : ''}`
              : " · personne n'a encore activé les notifications";
      } catch (err) {
        msg += ' (notification impossible : ' + err.message + ')';
      }
    }
    sync(msg);
    return;
  }
  const b = e.target.closest('#wfSend');
  if (!b || !twoTap(b, "Confirmer l'envoi")) return;
  const ym = wfYm(),
    n = missOf(ym);
  S.sent = Object.assign({}, S.sent, { [ym]: new Date().toISOString() });
  save();
  render();
  let msg = 'Planning de ' + ymLab(ym) + ' transmis au secrétariat';
  if (REMOTE) {
    try {
      const j = await fnCall('toSec', true, { ym, n });
      msg += j.sent
        ? ' (notification envoyée)'
        : " (aucune secrétaire n'a activé les notifications : prévenez-la)";
    } catch (err) {
      msg += ' (notification impossible : ' + err.message + ')';
    }
  }
  sync(msg);
});
