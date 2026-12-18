/*
 * 07-fiche-jour.js — Fiche du jour et navigation.
 *  - openDay(k) : fiche d'un jour (couverture, absents, fermetures, historique des modifications).
 *  - go(n) : période suivante / précédente ; glissement du doigt ; boutons Semaine / Mois ; touches clavier.
 */
function openDay(k) {
  const dd = D(k);
  $('dDayT').textContent =
    dd.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) +
    (isFer(k) ? ' · ' + ferName(k) + ' (férié)' : '') +
    (vacOf(k) ? ' · ' + vacOf(k) : '');
  $('dDayL').innerHTML = coverage(k)
    .map(
      c =>
        `<li><i style="background:${esc(col(c.p))}"></i><span>${esc(c.p.label)} : ${c.who.map(w => esc(w.name)).join(', ') || '—'}</span><span class="${gap(c) ? 'ko' : ''}">${c.who.length}${c.need ? '/' + c.need : ''}</span></li>`
    )
    .join('');
  const free = S.docs.filter(d => !get(k, d.id));
  $('dDayF').textContent = free.length
    ? 'Non affectés : ' + free.map(d => d.name).join(', ')
    : "Toute l'équipe est affectée.";
  {
    const it = S.docs.filter(d => d.intern && get(k, d.id));
    if (it.length)
      $('dDayF').textContent +=
        ' · Internes : ' +
        it
          .map(
            d =>
              (iwOf(k, d.id) || d.name) +
              ' (' +
              PS(k, d.id)
                .map(p => p.code)
                .join(' + ') +
              ')'
          )
          .join(', ');
  }
  renderReq(k);
  renderClz(k);
  if (!$('dDay').open) $('dDay').showModal();
  if (sb && prof) {
    $('dDayH').innerHTML = '<li>Chargement…</li>';
    sb.from('assignment_log')
      .select('*')
      .eq('day', k)
      .order('changed_at', { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        const code = v =>
          v
            ? ids(v)
                .map(id => P(id)?.code || id)
                .join('+')
            : 'vide';
        $('dDayH').innerHTML = error
          ? '<li>Historique indisponible.</li>'
          : data.length
            ? data
                .map(r => {
                  const t = new Date(r.changed_at);
                  return `<li>${t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${pad(t.getHours())}:${pad(t.getMinutes())} · ${esc(DOC(r.doc_id)?.name || r.doc_id)} : ${esc(code(r.old_post))} → ${esc(code(r.new_post))} (${esc(r.changed_by_name || '?')}${r.swap_id ? ', échange n° ' + r.swap_id : ''})</li>`;
                })
                .join('')
            : '<li>Aucune modification enregistrée.</li>';
      });
  }
}

const go = n => {
  cur =
    mode === 'w'
      ? addD(cur, 7 * n)
      : (() => {
          const d = D(cur);
          return ymd(new Date(d.getFullYear(), d.getMonth() + n, 1));
        })();
  render();
};
$('prev').onclick = () => go(-1);
$('next').onclick = () => go(1);
// glisser le doigt à gauche / à droite : période suivante / précédente (Mon planning et Équipe)
(() => {
  let x0 = 0,
    y0 = 0,
    t0 = 0,
    el = null;
  const scrollerOf = n => {
    for (; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(cs.overflowX)) return n;
    }
    return null;
  };
  addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t) {
        el = null;
        return;
      }
      x0 = t.clientX;
      y0 = t.clientY;
      t0 = Date.now();
      el = e.target;
    },
    { passive: true }
  );
  addEventListener(
    'touchend',
    e => {
      if (!el) return;
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = t.clientY - y0,
        tg = el;
      el = null;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 60 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
      if (
        document.querySelector('dialog[open]') ||
        (typeof lkMode !== 'undefined' && lkMode) ||
        tg.closest('input,textarea,select,.wvs,.skins,#chatE')
      )
        return;
      const sc = scrollerOf(tg);
      if (sc && (dx < 0 ? sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2 : sc.scrollLeft > 2)) return; // la grille défile d'abord
      const fw = dx < 0;
      if (tab === 'Me' && tg.closest('#tabMe')) $(fw ? 'mNext' : 'mPrev').click();
      else if (tab === 'Team' && tg.closest('#tabTeam')) $(fw ? 'next' : 'prev').click();
    },
    { passive: true }
  );
})();
$('today').onclick = () => {
  cur = TK;
  render();
};
$('mode').addEventListener('click', e => {
  const b = e.target.closest('[data-m]');
  if (!b) return;
  mode = b.dataset.m;
  for (const x of $('mode').children) x.setAttribute('aria-pressed', x === b);
  render();
});
$('scope').addEventListener('click', e => {
  const b = e.target.closest('[data-s]');
  if (!b) return;
  scope = b.dataset.s;
  for (const x of $('scope').children) x.setAttribute('aria-pressed', x === b);
  renderStats();
});
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))
    return;
  if (e.key === 'ArrowLeft') go(-1);
  if (e.key === 'ArrowRight') go(1);
});
