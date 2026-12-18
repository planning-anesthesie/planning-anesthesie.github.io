/*
 * 17-impression.js — Impression du planning de l'équipe (semaine ou mois affiché, A4 paysage) : buildPrint().
 */
$('printBtn').onclick = () => {
  buildPrint();
  setTimeout(() => window.print(), 50);
};
function buildPrint() {
  const days = range(),
    wk = days.length <= 7,
    used = new Set();
  const title = wk
    ? "Planning de l'équipe · semaine du " +
      D(days[0]).getDate() +
      ' ' +
      MO[D(days[0]).getMonth()] +
      ' au ' +
      D(days[6]).getDate() +
      ' ' +
      MO[D(days[6]).getMonth()] +
      ' ' +
      D(days[6]).getFullYear()
    : "Planning de l'équipe · " + MO[D(days[0]).getMonth()] + ' ' + D(days[0]).getFullYear();
  const pst = [...new Set(days.map(k => k.slice(0, 7)))].map(stOf);
  let h = `<h1>${esc(title)}${pst.includes('prov') ? ' — PROVISOIRE' : pst.includes('def') ? ' — définitif' : ''}</h1><table class="pt ${wk ? 'pw' : 'pm'}"><thead><tr><th></th>${days
    .map(k => {
      const d = D(k);
      return `<th class="${isWE(k) ? 'we' : ''} ${vacOf(k) ? 'vac' : ''}">${wk ? cap(DW[d.getDay()]) + '<br>' : DW[d.getDay()].charAt(0).toUpperCase() + '<br>'}${d.getDate()}${wk ? ' ' + MOS[d.getMonth()] : ''}${closedTxt(k) ? `<br><em>${wk ? esc(closedTxt(k)) : 'F'}</em>` : ''}</th>`;
    })
    .join('')}</tr></thead><tbody>`;
  for (const doc of S.docs) {
    h += `<tr><th>${esc(doc.name)}${doc.tmp ? ' <small>(intérim)</small>' : ''}${doc.intern ? ' <small>(interne)</small>' : ''}${(+doc.pct || 100) < 100 ? ' <small>' + doc.pct + ' %</small>' : ''}</th>`;
    for (const k of days) {
      const ps = PS(k, doc.id);
      ps.forEach(p => used.add(p.id));
      h += `<td class="${isWE(k) ? 'we' : ''}">${ps.map(p => `<span style="background:${esc(col(p))};color:${fg(col(p))}">${esc(wk ? (p.label.length > 14 ? p.code : p.label) : p.code)}${p.cat === 'garde' && wk ? (isWE(k) ? ' 24 h' : ' nuit') : ''}</span>`).join('')}</td>`;
    }
    h += '</tr>';
  }
  h += '</tbody></table>';
  const lg = S.posts.filter(p => used.has(p.id));
  const rooms = openRooms();
  h += `<p class="lg">${lg.map(p => `<span><i style="background:${esc(col(p))}"></i>${esc(p.code)} : ${esc(p.label)}</span>`).join('')}</p>${rooms.length ? `<p class="lg">Salles ouvertes : ${rooms.map(esc).join(', ')}</p>` : ''}<p class="ft">Imprimé le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>`;
  $('printArea').innerHTML = h;
}
$('mPer').onclick = () => $('perBtn').click();
