/*
 * 10-reglages-actions.js — Réglages : réactions aux champs (équipe, postes, salles, fermetures, préférences),
 *  sauvegarde / restauration en texte (textDialog, restore), export texte et agenda (.ics).
 */
$('addDoc').onclick = () => {
  const v = $('newDoc').value.trim();
  if (!v) return;
  S.docs.push({ id: 'd' + Date.now().toString(36), name: v });
  $('newDoc').value = '';
  save();
  renderEditors();
  render();
};
$('newDoc').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('addDoc').click();
});
$('meSel').onchange = e => {
  U.me = e.target.value;
  savePrefs();
  render();
};
$('defMode').onchange = e => {
  U.mode = e.target.value;
  savePrefs();
};
$('myCols').addEventListener('input', e => {
  const id = e.target.dataset.c;
  if (!id) return;
  U.colors = U.colors || {};
  U.colors[id] = e.target.value;
  savePrefs();
  render();
});
$('resetCols').onclick = () => {
  U.colors = {};
  savePrefs();
  renderEditors();
  render();
};
$('posts').addEventListener('change', e => {
  const r = e.target.closest('[data-i]');
  if (!r) return;
  const p = S.posts[+r.dataset.i],
    f = e.target.dataset.f;
  if (f === 'day') {
    const d = [1, 2, 3, 4, 5].filter(n => r.querySelector(`[data-d="${n}"]`).checked);
    if (d.length === 5) delete p.days;
    else p.days = d;
    save();
    renderEditors();
    render();
    return;
  }
  if (f === 'xadd') {
    const k = e.target.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      p.extra = [...new Set([...(p.extra || []), k])].sort();
    }
    save();
    renderEditors();
    render();
    return;
  }
  p[f] =
    f === 'auto'
      ? e.target.checked
      : ['t', 'tn'].includes(f)
        ? e.target.value.trim().slice(0, 20)
        : ['h', 'hn', 'nw', 'ne'].includes(f)
          ? Math.max(0, +e.target.value || 0)
          : e.target.value.trim() || p[f];
  save();
  render();
});
$('posts').addEventListener('click', e => {
  const x = e.target.closest('[data-xdel]');
  if (x) {
    const [i, k] = x.dataset.xdel.split('|'),
      p = S.posts[+i];
    p.extra = (p.extra || []).filter(d => d !== k);
    save();
    renderEditors();
    render();
    return;
  }
  const b = e.target.closest('[data-delp]');
  if (!b) return;
  const p = S.posts[+b.dataset.delp];
  if (!twoTap(b, 'Sûr ?')) return;
  for (const k in S.plan) for (const d in S.plan[k]) if (S.plan[k][d] === p.id) delete S.plan[k][d];
  S.posts.splice(+b.dataset.delp, 1);
  if (brush === p.id) brush = null;
  save();
  renderEditors();
  render();
});
$('blocN').onchange = e => {
  const b = BLOC();
  if (!b) return;
  b.nw = Math.max(0, Math.min(10, Math.round(+e.target.value || 0)));
  save();
  renderEditors();
  render();
};
$('rooms').addEventListener('change', e => {
  const r = e.target.closest('[data-r]');
  if (!r) return;
  const x = S.rooms[+r.dataset.r];
  if (e.target.dataset.rf === 'on') x.on = e.target.checked;
  else x.name = e.target.value.trim().slice(0, 40) || x.name;
  save();
  renderRooms();
  render();
});
$('rooms').addEventListener('click', e => {
  const b = e.target.closest('[data-delr]');
  if (!b || !twoTap(b, 'Sûr ?')) return;
  S.rooms.splice(+b.dataset.delr, 1);
  save();
  renderRooms();
  render();
});
$('addCl').onclick = () => {
  const f = $('clF').value,
    t = $('clT').value || f;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) {
    $('clF').focus();
    return;
  }
  const c = { r: $('clR').value, from: f <= t ? f : t, to: f <= t ? t : f };
  const w = $('clW').value.trim().slice(0, 40);
  c.why = w || CLZK.inst;
  if (!w) c.kind = 'inst';
  S.closures = S.closures || [];
  S.closures.push(c);
  $('clF').value = $('clT').value = $('clW').value = '';
  save();
  renderRooms();
  render();
};
$('cls').addEventListener('click', e => {
  const b = e.target.closest('[data-delc]');
  if (!b || !twoTap(b, 'Sûr ?')) return;
  S.closures.splice(+b.dataset.delc, 1);
  save();
  renderRooms();
  render();
});
$('zoneSel').onchange = () => {
  S.zone = $('zoneSel').value;
  save();
  VAC = [];
  loadVac(true)
    .catch(() => {})
    .finally(() => {
      renderVac();
      render();
      if (tab === 'Me') renderMe();
    });
};
$('vacRef').onclick = () => {
  const b = $('vacRef');
  b.disabled = true;
  loadVac(true)
    .then(() => {
      renderVac();
      render();
      if (tab === 'Me') renderMe();
    })
    .catch(() => {
      $('vacInfo').textContent = 'Mise à jour impossible : vérifiez le réseau.';
    })
    .finally(() => {
      b.disabled = false;
    });
};
$('addRoom').onclick = () => {
  const n = $('newRoom').value.trim().slice(0, 40);
  if (!n) return;
  S.rooms.push({ id: 'r' + Date.now().toString(36), name: n, on: true });
  $('newRoom').value = '';
  save();
  renderRooms();
  render();
};
$('addP').onclick = () => {
  S.posts.push({
    id: 'p' + Date.now().toString(36),
    code: 'NEW',
    label: 'Nouveau poste',
    color: '#888888',
    cat: 'travail',
    h: 8,
    nw: 0,
    ne: 0
  });
  save();
  renderEditors();
  render();
};
$('autoRS').onchange = e => {
  S.autoRS = e.target.checked;
  save();
};
$('startD').onchange = e => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
    S.start = e.target.value;
    if (S.dl) for (const ym of Object.keys(S.dl)) if (ym < S.start.slice(0, 7)) delete S.dl[ym];
    save();
    render();
    try {
      renderDl();
    } catch (x) {}
  }
};
$('minH').onchange = e => {
  S.minH = Math.max(0, +e.target.value || 0);
  save();
  render();
};
$('dayH').onchange = e => {
  S.dayH = Math.max(0, +e.target.value || 0);
  save();
  render();
};
$('wipe').onclick = e => {
  if (!twoTap(e.target, 'Confirmer : effacer tout le planning (équipe et postes gardés)')) return;
  S.plan = {};
  S.ex = false;
  save();
  e.target.dataset.sure = '';
  e.target.textContent = 'Tout effacer';
  e.target.style.fontSize = '';
  render();
};

let dlName = '',
  dlType = '';
function textDialog(title, note, txt, name, type, imp) {
  $('dTxtT').textContent = title;
  $('dTxtN').textContent = note;
  $('dTxtA').value = txt;
  $('tMsg').textContent = '';
  dlName = name;
  dlType = type;
  $('tImp').hidden = $('tFileL').hidden = !imp;
  $('dTxt').showModal();
}
$('tClose').onclick = () => $('dTxt').close();
$('tCopy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('dTxtA').value);
    $('tMsg').textContent = 'Copié.';
  } catch (e) {
    $('dTxtA').select();
    $('tMsg').textContent = 'Copie refusée : sélectionnez le texte et copiez-le.';
  }
};
$('tDl').onclick = () => {
  try {
    const u = URL.createObjectURL(new Blob([$('dTxtA').value], { type: dlType }));
    const a = document.createElement('a');
    a.href = u;
    a.download = dlName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    $('tMsg').textContent = 'Téléchargement lancé (sinon, utilisez Copier).';
  } catch (e) {
    $('tMsg').textContent = 'Téléchargement impossible ici : utilisez Copier.';
  }
};
function restore(t) {
  try {
    const p = JSON.parse(t);
    if (!p.docs || !p.posts || !p.plan) throw 0;
    S = p;
    save();
    renderEditors();
    render();
    $('tMsg').textContent = 'Sauvegarde restaurée.';
  } catch (e) {
    $('tMsg').textContent = "Ce texte n'est pas une sauvegarde valide.";
  }
}
$('tImp').onclick = () => restore($('dTxtA').value);
$('tFile').onchange = e => {
  const f = e.target.files[0];
  if (f) f.text().then(restore);
  e.target.value = '';
};
$('bak').onclick = () =>
  textDialog(
    'Sauvegarde',
    "Copiez ce texte ou téléchargez-le. Pour restaurer, ou reprendre le planning d'un collègue : collez une sauvegarde ici puis « Restaurer ce texte ».",
    JSON.stringify(S),
    'planning-service-' + TK + '.json',
    'application/json',
    canEdit
  );
$('txt').onclick = () => {
  const save_ = mode;
  mode = 'w';
  const days = range();
  mode = save_;
  const t = days
    .map(k => {
      const dd = D(k);
      return (
        DW[dd.getDay()] +
        ' ' +
        dd.getDate() +
        '/' +
        pad(dd.getMonth() + 1) +
        '\n' +
        coverage(k)
          .map(
            c =>
              '  ' + c.p.code + ' ' + c.p.label + ' : ' + (c.who.map(w => w.name).join(', ') || 'NON POURVU')
          )
          .join('\n')
      );
    })
    .join('\n\n');
  textDialog(
    'Planning de la semaine',
    'À coller dans un mail ou une messagerie.',
    t,
    'planning-semaine-' + days[0] + '.txt',
    'text/plain',
    false
  );
};
$('icsM').value = TK.slice(0, 7);
$('ics').onclick = () => {
  if (!U.me || !DOC(U.me)) {
    textDialog(
      'Export agenda',
      "Choisissez d'abord « Ma ligne » dans Mes préférences.",
      '',
      'x.ics',
      'text/calendar',
      false
    );
    return;
  }
  // mois choisi dans le champ « Mois » (par défaut : le mois affiché)
  const ym = /^\d{4}-\d{2}$/.test($('icsM').value) ? $('icsM').value : cur.slice(0, 7),
    y = +ym.slice(0, 4),
    m = +ym.slice(5, 7) - 1,
    d = U.me,
    pre = ym + '-',
    st = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ie = s => String(s).replace(/[\\;,]/g, c => '\\' + c);
  const ev = Object.keys(S.plan)
    .filter(k => k.startsWith(pre) && get(k, U.me))
    .sort()
    .map(k => {
      const ps = PS(k, U.me),
        p = ps[0];
      return p
        ? [
            'BEGIN:VEVENT',
            'UID:' + k + '-' + ps.map(x => x.id).join('-') + '@planning-service',
            'DTSTAMP:' + st,
            'DTSTART;VALUE=DATE:' + k.replace(/-/g, ''),
            'DTEND;VALUE=DATE:' + addD(k, 1).replace(/-/g, ''),
            'SUMMARY:' +
              ie(
                ps
                  .map(
                    x =>
                      lbl(x, k, d) +
                      (noteable(x) && noteOf(k, d, x.id)?.t ? ' ' + noteOf(k, d, x.id).t : '') +
                      (x.cat === 'garde' && !isWE(k) ? ' (nuit)' : '')
                  )
                  .join(' puis ')
              ),
            'TRANSP:' + (ps.some(x => x.cat === 'travail' || x.cat === 'garde') ? 'OPAQUE' : 'TRANSPARENT'),
            'END:VEVENT'
          ].join('\r\n')
        : '';
    })
    .filter(Boolean);
  textDialog(
    'Mon agenda – ' + MO[m] + ' ' + y,
    ev.length +
      ' journée(s) pour ' +
      DOC(U.me).name +
      ". Ouvrez le fichier .ics pour l'ajouter à votre agenda.",
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Planning service//FR', ...ev, 'END:VCALENDAR'].join('\r\n'),
    'planning-' + y + '-' + pad(m + 1) + '.ics',
    'text/calendar',
    false
  );
};
