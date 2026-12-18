/*
 * 14-saisie.js — Saisie mensuelle : dates limites (S.dl), bannières « à faire », « J'ai terminé » (U.done),
 *  suivi par l'administrateur (loadAccList) et rappels.
 */
// ===== Saisie du planning : dates limites, rappels, suivi =====
let ACC = [];
const ymLab = ym => {
  const [y, m] = ym.split('-').map(Number);
  return MO[m - 1] + ' ' + y;
};
const dlOpen = () =>
  Object.entries(S.dl || {})
    .filter(([ym, due]) => addD(due, 30) >= TK)
    .sort();
const entered = (ym, d) =>
  Object.keys(S.plan).filter(k => k.startsWith(ym) && ids(get(k, d)).some(x => P(x) && !P(x).auto)).length;
const doneOf = (ym, d) => {
  if (d === U.me) return !!(U.done || {})[ym];
  const a = ACC.find(x => x.doc_id === d);
  return !!(a && a.prefs && a.prefs.done && a.prefs.done[ym]);
};
function dlTodo() {
  if (!U.me || isSec || !DOC(U.me) || DOC(U.me).tmp || DOC(U.me).intern) return [];
  return dlOpen().filter(([ym]) => !(U.done || {})[ym]);
}
const FK = KEY + '-final-';
function finBanner() {
  return Object.entries(S.final || {})
    .filter(([y, at]) => y >= TK.slice(0, 7) && localStorage.getItem(FK + y) !== at)
    .sort()
    .map(
      ([y, at]) =>
        `<div class="dlb fin"><div><b>✅ Planning définitif de ${esc(ymLab(y))} disponible</b><small>Publié le ${esc(D(at.slice(0, 10)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))} par l'administrateur.</small></div><div class="acts"><button class="tb pri" data-fingo="${esc(y)}">Voir</button><button class="tb" data-finok="${esc(y)}">OK</button></div></div>`
    )
    .join('');
}
function dlBanner() {
  const L = dlTodo();
  try {
    if (navigator.setAppBadge) {
      L.length ? navigator.setAppBadge(L.length) : navigator.clearAppBadge();
    }
  } catch (e) {}
  return L.map(([ym, due]) => {
    const late = due < TK,
      soon = !late && addD(TK, 7) >= due,
      n = entered(ym, U.me);
    return `<div class="dlb${late ? ' late' : soon ? ' soon' : ''}"><div><b>Saisie de ${esc(ymLab(ym))}</b><small>${late ? 'Date limite dépassée (' + fD(due) + ')' : 'À faire avant le ' + fD(due)}${' · ' + n + ' jour' + (n > 1 ? 's' : '') + ' saisi' + (n > 1 ? 's' : '')}. Gardes, SSPI, DIVLD, indisponibilités, congés.</small></div><div class="acts"><button class="tb" data-dlgo="${esc(ym)}">Saisir</button><button class="tb pri" data-dlok="${esc(ym)}">J'ai terminé</button>${PUSH === 'off' || PUSH === 'install' ? '<button class="tb" data-pushon="1">🔔 Recevoir les rappels</button>' : ''}</div></div>`;
  }).join('');
}
$('agenda').addEventListener(
  'click',
  e => {
    const fg = e.target.closest('[data-fingo]'),
      fo = e.target.closest('[data-finok]');
    if (fg || fo) {
      e.stopImmediatePropagation();
      const y = (fg || fo).dataset[fg ? 'fingo' : 'finok'];
      localStorage.setItem(FK + y, (S.final || {})[y] || '');
      if (fg) {
        U.mv = 'm';
        meM = y;
        meSel = y + '-01';
        savePrefs();
      }
      renderMe();
      window.scrollTo(0, 0);
      return;
    }
    const g = e.target.closest('[data-dlgo]'),
      o = e.target.closest('[data-dlok]');
    if (!g && !o) return;
    e.stopImmediatePropagation();
    if (g) {
      U.mv = 'm';
      meM = g.dataset.dlgo;
      meSel = meM + '-01';
      savePrefs();
      renderMe();
      window.scrollTo(0, 0);
      return;
    }
    U.done = Object.assign({}, U.done, { [o.dataset.dlok]: new Date().toISOString() });
    savePrefs();
    renderMe();
    sync('Merci ! Saisie de ' + ymLab(o.dataset.dlok) + ' signalée comme terminée');
  },
  true
);
async function loadAccList() {
  if (!REMOTE || !sb || !canAdmin) return;
  const { data, error } = await sb.from('profiles').select('id,email,display_name,role,active,doc_id,prefs');
  if (!error) {
    ACC = data || [];
    renderDl();
  }
}
function renderDl() {
  if (!$('dlList')) return;
  const L = Object.entries(S.dl || {})
    .sort()
    .reverse()
    .slice(0, 6);
  $('dlList').innerHTML = L.length
    ? L.map(([ym, due]) => {
        const docs = S.docs.filter(d => !d.tmp && !d.intern),
          late = docs.filter(d => !doneOf(ym, d.id));
        const mails = late.map(d => ACC.find(a => a.doc_id === d.id && a.active)?.email).filter(Boolean);
        const url = location.origin + location.pathname,
          subj = `Planning de ${ymLab(ym)} : saisie avant le ${fD(due)}`,
          body = `Bonjour,\n\nMerci de saisir dans l'appli planning vos gardes, SSPI, DIVLD, indisponibilités et congés de ${ymLab(ym)} avant le ${fD(due)}, puis d'appuyer sur « J'ai terminé ».\n\n${url}\n\nMerci !`;
        return `<div class="dlr"><div class="dlh"><b>${esc(cap(ymLab(ym)))}</b> · avant le ${esc(fD(due))}<button class="ib" data-dldel="${esc(ym)}" aria-label="Supprimer" style="height:32px;font-size:13px;margin-left:auto">✕</button></div>
      <div class="dlg">${docs
        .map(d => {
          const ok = doneOf(ym, d.id),
            n = entered(ym, d.id);
          return `<span class="${ok ? 'ok' : ''}">${ok ? '✓' : '…'} ${esc(d.name)} <small>${n} j</small></span>`;
        })
        .join('')}</div>
      ${late.length ? `<div class="acts"><a class="tb" href="mailto:?bcc=${encodeURIComponent(mails.join(','))}&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}">Relancer par e-mail les ${late.length} en retard</a></div>` : '<p class="note" style="margin:6px 0 0;color:var(--ok)">Tout le monde a terminé : vous pouvez lancer la répartition.</p>'}${REMOTE && late.length && mails.length < late.length ? '<p class="note" style="margin:4px 0 0">Certains médecins n\'ont pas de compte relié : relancez-les autrement.</p>' : ''}</div>`;
      }).join('')
    : '<p class="note">Aucune date limite fixée.</p>';
  if (!$('dlM').value) {
    const n = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    $('dlM').value = ymd(n).slice(0, 7);
  }
}
$('dlAdd').onclick = () => {
  const ym = $('dlM').value,
    due = $('dlD').value;
  if (!/^\d{4}-\d{2}$/.test(ym)) {
    $('dlM').focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) {
    $('dlD').focus();
    return;
  }
  if (S.start && ym < S.start.slice(0, 7)) {
    sync("Ce mois est avant le début de la répartition dans l'appli", true);
    return;
  }
  S.dl = S.dl || {};
  S.dl[ym] = due;
  save();
  renderDl();
  sync('Date limite enregistrée : chacun verra le rappel');
};
$('dlList').addEventListener('click', e => {
  const b = e.target.closest('[data-dldel]');
  if (!b || !twoTap(b, 'Sûr ?')) return;
  delete S.dl[b.dataset.dldel];
  save();
  renderDl();
});
