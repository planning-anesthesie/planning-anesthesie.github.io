/*
 * 15-selection.js — Sélection de plusieurs jours (Mon planning « Plusieurs jours », Équipe « Sélection »),
 *  puis application d'un poste à toutes les cases. Pour le secrétariat, chaque case d'un médecin
 *  devient une proposition à valider (multiProp).
 */
// ===== Sélection de plusieurs jours (Mon planning) =====
let msel = null,
  mmode = 'r';
const mk = (k, d) => k + '|' + d,
  mkS = x => x.split('|');
function mselPaint() {
  const on = !!msel;
  document.body.classList.toggle('msel-on', on);
  $('mBar').hidden = !on;
  const meOk = !!DOC(U.me) && mayEdit(U.me);
  $('mMulti').hidden = on || !meOk;
  $('mPer').hidden = on || !meOk;
  $('gMulti').hidden = !canEdit;
  $('gMulti').setAttribute('aria-pressed', on);
  if (!on) return;
  const n = msel.size,
    docs = new Set([...msel].map(x => mkS(x)[1]));
  $('mBarN').textContent = n
    ? n +
      ' case' +
      (n > 1 ? 's' : '') +
      ' sélectionnée' +
      (n > 1 ? 's' : '') +
      (docs.size > 1 ? ' (' + docs.size + ' médecins)' : '')
    : tab === 'Team'
      ? 'Touchez les cases à corriger'
      : 'Touchez les jours à corriger';
  $('mBarGo').disabled = !n;
  document
    .querySelectorAll('#agenda [data-k],#agenda [data-sel]')
    .forEach(e => e.classList.toggle('picked', msel.has(mk(e.dataset.k || e.dataset.sel, U.me))));
  document
    .querySelectorAll('#board [data-k][data-d]')
    .forEach(e => e.classList.toggle('picked', msel.has(mk(e.dataset.k, e.dataset.d))));
}
$('mMulti').onclick = () => {
  msel = new Set();
  mselPaint();
};
$('gMulti').onclick = () => {
  msel = msel ? null : new Set();
  brush = null;
  render();
  mselPaint();
};
$('mBarX').onclick = () => {
  msel = null;
  mselPaint();
};
document.body.appendChild($('mBar'));
$('agenda').addEventListener(
  'click',
  e => {
    if (!msel) return;
    const b = e.target.closest('[data-k],[data-sel]');
    if (!b || b.disabled) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const x = mk(b.dataset.k || b.dataset.sel, U.me);
    msel.has(x) ? msel.delete(x) : msel.add(x);
    mselPaint();
  },
  true
);
$('board').addEventListener(
  'click',
  e => {
    if (!msel) return;
    const b = e.target.closest('[data-k][data-d]');
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!b) return;
    if (!mayEdit(b.dataset.d) && !(isSec && sb && DOC(b.dataset.d))) {
      sync('Vous ne pouvez modifier que votre ligne', true);
      return;
    }
    const x = mk(b.dataset.k, b.dataset.d);
    msel.has(x) ? msel.delete(x) : msel.add(x);
    mselPaint();
  },
  true
);
const mselDocs = () => [...new Set([...msel].map(x => mkS(x)[1]))];
function multiOpts() {
  const ds = mselDocs(),
    posts = S.posts.filter(p => allowed(p) && (canAdmin || isSec || !p.auto));
  const np = isSec ? [...msel].filter(x => !mayEdit(mkS(x)[1])).length : 0;
  const L = [...msel].map(mkS).sort();
  $('dMultiT').textContent =
    msel.size +
    ' case' +
    (msel.size > 1 ? 's' : '') +
    ' : ' +
    L.slice(0, 8)
      .map(
        ([k, d]) =>
          (ds.length > 1 ? (DOC(d)?.name || d) + ' ' : '') + D(k).getDate() + ' ' + MOS[D(k).getMonth()]
      )
      .join(', ') +
    (L.length > 8 ? '…' : '');
  $('mModeN').textContent =
    (np
      ? np + ' case(s) de médecin : une proposition sera envoyée pour chacune, à valider par le médecin. '
      : '') +
    (mmode === 'r'
      ? 'Le poste choisi remplace ce qui était saisi' +
        (canAdmin ? '.' : " (le bloc et la consultation posés par l'administrateur sont gardés).")
      : "Le poste choisi s'ajoute à ce qui est déjà saisi (ex. réunion, garde de nuit après une journée).");
  $('mOpts').innerHTML =
    `<div class="opts">${posts.map(p => `<button class="opt" data-mp="${esc(p.id)}" style="${tint(esc(col(p)))}"><span><b>${esc(p.code)}</b><small style="display:block;font-weight:400;font-size:12px;line-height:1.2">${esc(p.label)}</small></span></button>`).join('')}</div>`;
}
$('mBarGo').onclick = () => {
  if (!msel || !msel.size) return;
  multiOpts();
  $('dMulti').showModal();
};
$('mMode').addEventListener('click', e => {
  const b = e.target.closest('[data-mm]');
  if (!b) return;
  mmode = b.dataset.mm;
  for (const x of $('mMode').children) x.setAttribute('aria-pressed', x === b);
  multiOpts();
});
// secrétariat : les cases d'un médecin deviennent des propositions (une par case)
async function multiProp(list, valOf) {
  let ok = 0,
    ko = 0,
    last = '';
  for (const [k, d] of list) {
    const cur = get(k, d) || '',
      v = valOf(k, d, cur);
    if (v == null || (v || '') === cur) continue;
    try {
      const { data, error } = await sb.rpc('propose_change', { p_day: k, p_doc: d, p_new: v, p_note: '' });
      if (error) throw error;
      ok++;
      fnCall('chg', true, { id: data }).catch(() => {});
    } catch (e) {
      ko++;
      last = e.message || String(e);
    }
  }
  loadChg();
  return ok
    ? `${ok} proposition(s) envoyée(s) aux médecins` + (ko ? ` · ${ko} impossible(s) : ${last}` : '')
    : ko
      ? 'Propositions impossibles : ' + last
      : '';
}
function multiDone(msg) {
  save();
  $('dMulti').close();
  msel = null;
  render();
  if (tab === 'Me') renderMe();
  mselPaint();
  sync(msg);
}
$('mOpts').addEventListener('click', async e => {
  const b = e.target.closest('[data-mp]');
  if (!b || !msel) return;
  const pid = b.dataset.mp;
  const pr = [...msel].map(mkS).filter(([k, d]) => !mayEdit(d) && isSec && !offDay(P(pid), k));
  let pm = '';
  if (pr.length) {
    b.disabled = true;
    pm = await multiProp(pr, (k, d, cur) => (mmode === 'r' ? pid : combine(cur, pid) || cur));
    b.disabled = false;
  }
  const mine = [...msel].map(mkS).filter(([k, d]) => mayEdit(d));
  if (!mine.length) {
    $('dMulti').close();
    msel = null;
    render();
    mselPaint();
    sync(pm || 'Rien à modifier', !pm);
    return;
  }
  for (const [k, d] of mine) {
    if (offDay(P(pid), k)) continue;
    if (mmode === 'r') {
      const keep = canAdmin ? null : autoOnly(get(k, d));
      if (keep) (S.plan[k] = S.plan[k] || {})[d] = keep;
      else setCell(k, d, null);
    }
    if (!ids(get(k, d)).includes(pid)) setCell(k, d, pid);
  }
  multiDone(mine.length + ' case(s) modifiée(s) : ' + (P(pid)?.label || pid) + (pm ? ' · ' + pm : ''));
});
$('mErase').onclick = async () => {
  const b = $('mErase');
  if (!msel || !twoTap(b, "Confirmer l'effacement")) return;
  const pr = [...msel].map(mkS).filter(([k, d]) => !mayEdit(d) && isSec);
  const pm = pr.length ? await multiProp(pr, () => '') : '';
  const n = [...msel].map(mkS).filter(([k, d]) => mayEdit(d)).length;
  for (const [k, d] of [...msel].map(mkS)) {
    if (!mayEdit(d)) continue;
    const keep = canAdmin ? null : autoOnly(get(k, d));
    if (keep) (S.plan[k] = S.plan[k] || {})[d] = keep;
    else setCell(k, d, null);
    pruneNotes(k, d);
  }
  b.dataset.sure = '';
  b.textContent = 'Effacer ces jours';
  b.style.fontSize = '';
  multiDone(n + ' case(s) effacée(s)' + (pm ? ' · ' + pm : ''));
};
$('dMulti').addEventListener('close', () => {
  const b = $('mErase');
  b.dataset.sure = '';
  b.textContent = 'Effacer ces jours';
  b.style.fontSize = '';
});
