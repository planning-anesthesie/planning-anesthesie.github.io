/*
 * 20-chat.js — Chat de l'équipe : messages du jour, émojis, pièces jointes (bucket privé « chat »,
 *  images réduites avant envoi), modification / suppression le jour même, pastille de non-lus,
 *  temps réel (chatLive). Aucune donnée patient.
 */
// --- Chat de l'équipe ---
const ATT = {};
let chatAtt = null;
async function attUrl(p) {
  if (ATT[p]) return ATT[p];
  const { data, error } = await sb.storage.from('chat').download(p);
  if (error) throw error;
  return (ATT[p] = URL.createObjectURL(data));
}
function attFill() {
  if (!sb) return;
  for (const el of document.querySelectorAll('#chatL .att[data-fp]:not([data-ok])')) {
    el.dataset.ok = '1';
    const p = el.dataset.fp,
      img = /^image\//.test(el.dataset.ft),
      n = el.dataset.fn;
    attUrl(p)
      .then(u => {
        el.innerHTML = img
          ? `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${esc(n)}"></a>`
          : `<a href="${u}" target="_blank" rel="noopener" download="${esc(n)}">${pic('fichier')} ${esc(n)}</a>`;
      })
      .catch(() => {
        el.textContent = '📎 ' + n + ' (indisponible)';
      });
  }
}
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) return file;
  try {
    const bm = await createImageBitmap(file),
      k = Math.min(1, 1600 / Math.max(bm.width, bm.height)),
      c = document.createElement('canvas');
    c.width = Math.round(bm.width * k);
    c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return b ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch (e) {
    return file;
  }
}
$('chatClip').onclick = () => $('chatPick').click();
$('chatPick').onchange = async e => {
  const f0 = e.target.files[0];
  e.target.value = '';
  if (!f0) return;
  const f = await shrink(f0);
  if (f.size > 5 * 1024 * 1024) {
    sync('Fichier trop lourd (5 Mo maximum)', true);
    return;
  }
  chatAtt = f;
  $('chatFile').innerHTML =
    `${pic('piece')} <b>${esc(f.name)}</b> (${Math.max(1, Math.round(f.size / 1024))} Ko)<button type="button" class="tb" id="chatFileX" style="height:30px">Retirer</button>`;
  $('chatFile').hidden = false;
  $('chatFileX').onclick = () => {
    chatAtt = null;
    $('chatFile').hidden = true;
  };
};
let chat = [],
  chatErr = '';
const CHK = KEY + '-chatseen';
const EMO = [
  '👍',
  '👌',
  '✅',
  '❌',
  '🙏',
  '😊',
  '😅',
  '😂',
  '🤔',
  '👋',
  '🔄',
  '📅',
  '🏥',
  '💉',
  '☕',
  '🎉',
  '❤️',
  '😴',
  '😀',
  '😁',
  '😉',
  '😍',
  '🥰',
  '😎',
  '🤩',
  '🥳',
  '😇',
  '🙂',
  '🙃',
  '😬',
  '😐',
  '😕',
  '😟',
  '😢',
  '😭',
  '😡',
  '🤯',
  '😱',
  '🥱',
  '🤒',
  '🤕',
  '😷',
  '🤞',
  '✌️',
  '👏',
  '🙌',
  '💪',
  '🤝',
  '👀',
  '💡',
  '⚠️',
  '❓',
  '❗',
  '⏰',
  '⏳',
  '🕐',
  '📌',
  '📎',
  '📝',
  '📞',
  '✉️',
  '🔔',
  '🚗',
  '🚑',
  '🌙',
  '☀️',
  '🌧️',
  '❄️',
  '🎄',
  '🎂',
  '🍕',
  '🍾',
  '💤',
  '🏖️',
  '✈️',
  '🏃',
  '👶',
  '💯',
  '⭐',
  '🔥',
  '💙',
  '💚'
];
let emoAll = false;
function emoPaint() {
  const L = emoAll ? EMO : EMO.slice(0, 10);
  $('chatE').style.flexWrap = emoAll ? 'wrap' : 'nowrap';
  $('chatE').innerHTML =
    L.map(e => `<button type="button" data-emo="${e}" aria-label="Insérer ${e}">${e}</button>`).join('') +
    `<button type="button" id="emoMore" aria-label="${emoAll ? "Moins d'émojis" : "Plus d'émojis"}" style="width:auto;padding:0 12px;font-size:15px;font-weight:700">${emoAll ? 'Moins' : '＋ Plus'}</button>`;
}
emoPaint();
$('chatE').addEventListener('click', e => {
  if (e.target.closest('#emoMore')) {
    emoAll = !emoAll;
    emoPaint();
  }
});
$('chatE').addEventListener('click', e => {
  const b = e.target.closest('[data-emo]');
  if (!b) return;
  const t = $('chatT'),
    a = t.selectionStart ?? t.value.length,
    z = t.selectionEnd ?? a;
  t.value = t.value.slice(0, a) + b.dataset.emo + t.value.slice(z);
  t.focus();
  const p = a + b.dataset.emo.length;
  try {
    t.setSelectionRange(p, p);
  } catch (x) {}
});
$('chatT').addEventListener('input', e => {
  const t = e.target;
  t.style.height = 'auto';
  t.style.height = Math.min(140, t.scrollHeight) + 'px';
});
$('chatT').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) {
    e.preventDefault();
    $('chatF').requestSubmit();
  }
});
const chatSeen = () => +(localStorage.getItem(CHK) || 0);
const unread = () => (tab === 'Chat' ? [] : chat.filter(m => m.id > chatSeen() && m.by_user !== prof?.id));
const T0 = document.title;
let toastT = null;
function chatDot() {
  const n = unread().length;
  $('chatDot').hidden = !n;
  document.title = n ? `(${n}) ${T0}` : T0;
  if (!n) $('chatToast').hidden = true;
}
function chatToast(txt) {
  $('chatToastT').textContent = txt;
  $('chatToast').hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => {
    $('chatToast').hidden = true;
  }, 15000);
}
$('chatToast').addEventListener('click', e => {
  $('chatToast').hidden = true;
  if (e.target.closest('#chatToastX')) return;
  showTab('Chat');
});
const dayOfM = m => ymd(new Date(m.at)),
  todayK = () => ymd(new Date());
let chatEd = null;
let chatDay = '',
  chatOld = {};
async function chatGo(k) {
  chatDay = k >= todayK() ? '' : k;
  if (chatDay && !chatOld[k] && sb) {
    const a = D(k),
      z = D(addD(k, 1));
    a.setHours(0, 0, 0, 0);
    z.setHours(0, 0, 0, 0);
    const { data, error } = await sb
      .from('chat')
      .select('*')
      .gte('at', a.toISOString())
      .lt('at', z.toISOString())
      .order('at', { ascending: true })
      .limit(500);
    chatOld[k] = error ? [] : data || [];
  }
  renderChat();
}
$('chatPrev').onclick = () => chatGo(addD(chatDay || todayK(), -1));
$('chatNext').onclick = () => chatGo(addD(chatDay || todayK(), 1));
$('chatToday').onclick = () => chatGo(todayK());
$('chatD').onchange = e => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) chatGo(e.target.value);
};
$('chatDays').addEventListener('click', e => {
  const b = e.target.closest('[data-cday]');
  if (b) chatGo(b.dataset.cday);
});
function renderChat() {
  const el = $('chatL');
  if (!el) return;
  if (chatErr) {
    el.innerHTML = `<p class="note">${esc(chatErr)}</p>`;
    $('chatF').hidden = true;
    $('chatNav').hidden = true;
    return;
  }
  $('chatNav').hidden = false;
  const tk = todayK(),
    k = chatDay || tk,
    ro = k !== tk;
  $('chatF').hidden = ro;
  $('chatD').value = k;
  $('chatD').max = tk;
  $('chatNext').disabled = !ro;
  $('chatToday').hidden = !ro;
  const days = [...new Set(chat.map(dayOfM))]
    .filter(x => x !== tk)
    .sort()
    .reverse()
    .slice(0, 10);
  $('chatDays').innerHTML = days.length
    ? `<span class="note" style="align-self:center;flex:0 0 auto">Jours avec messages :</span>` +
      days
        .map(
          x =>
            `<button type="button" data-cday="${x}" style="width:auto;padding:0 10px;font-size:13px;${x === k ? 'background:var(--blue);color:#fff' : ''}">${esc(D(x).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))}</button>`
        )
        .join('')
    : '';
  const L = ro ? chatOld[k] || [] : chat.filter(m => dayOfM(m) === tk);
  const head = `<p class="note" style="text-align:center;margin:2px 0 0"><b>${esc(D(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</b>${ro ? ' · archive en lecture seule' : ''}</p>`;
  el.innerHTML =
    head +
    (L.length
      ? L.map(m => {
          const t = new Date(m.at),
            me = m.by_user === prof?.id;
          return `<div class="msg${me ? ' me' : ''}"><div class="h"><b>${esc(me ? 'Moi' : m.by_name || '?')}</b><span>${pad(t.getHours())}:${pad(t.getMinutes())}</span>${m.edited_at ? '<span class="edm">modifié</span>' : ''}${!ro && me && chatEd?.id !== m.id && !(m.file_path && m.body === '📎 ' + m.file_name) ? `<button class="del" data-cedit="${m.id}" style="margin-left:auto">Modifier</button>` : ''}${!ro && (me || canAdmin) ? `<button class="del" data-cdel="${m.id}"${me && !(m.file_path && m.body === '📎 ' + m.file_name) ? ' style="margin-left:0"' : ''}>Supprimer</button>` : ''}</div>${chatEd?.id === m.id ? `<textarea class="ed" id="chatEdT" maxlength="1000">${esc(chatEd.v)}</textarea><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px"><button type="button" class="tb" data-cecx style="height:32px">Annuler</button><button type="button" class="tb" data-cesv style="height:32px;background:var(--blue);color:#fff;border-color:transparent;font-weight:700">Enregistrer</button></div>` : m.file_path && m.body === '📎 ' + m.file_name ? '' : `<div class="b">${esc(m.body)}</div>`}${m.file_path ? `<span class="att" data-fp="${esc(m.file_path)}" data-ft="${esc(m.file_type || '')}" data-fn="${esc(m.file_name || 'fichier')}">⏳ ${esc(m.file_name || 'pièce jointe')}</span>` : ''}</div>`;
        }).join('')
      : ro
        ? '<p class="note" style="text-align:center">Aucun message ce jour-là.</p>'
        : '<p class="note" style="text-align:center">Aucun message aujourd\'hui. Écrivez le premier !</p>');
  attFill();
  if (tab === 'Chat' && !ro) {
    if (chat.length) localStorage.setItem(CHK, String(chat[chat.length - 1].id));
    if (!chatEd) setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 30);
  }
  chatDot();
}
async function loadChat() {
  if (!sb) return;
  const { data, error } = await sb.from('chat').select('*').order('at', { ascending: false }).limit(150);
  if (error) {
    chatErr = /chat|relation|schema/i.test(error.message || '')
      ? "Le chat n'est pas encore activé : l'administrateur doit exécuter la mise à jour SQL du chat."
      : 'Chat indisponible : ' + error.message;
    renderChat();
    return;
  }
  const nx = (data || []).reverse(),
    same = !chatErr && JSON.stringify(nx) === JSON.stringify(chat);
  chatErr = '';
  const prev = chat.length ? chat[chat.length - 1].id : 0;
  chat = nx;
  if (same) return;
  renderChat();
  const u = unread().filter(m => m.id > prev);
  if (u.length) {
    const m = u[u.length - 1];
    chatToast(
      u.length > 1
        ? `${u.length} messages non lus · dernier de ${m.by_name || '?'}`
        : `${m.by_name || '?'} : ${m.body}`
    );
  }
}
$('chatF').onsubmit = async e => {
  e.preventDefault();
  const t = $('chatT'),
    txt = t.value.trim();
  if ((!txt && !chatAtt) || !sb) return;
  $('chatS').disabled = true;
  try {
    const row = { body: (txt || '📎 ' + chatAtt.name).slice(0, 1000) };
    if (chatAtt) {
      const safe = chatAtt.name
          .normalize('NFD')
          .replace(/[^\w.-]+/g, '_')
          .slice(-80),
        path = `${prof.id}/${Date.now()}-${safe}`;
      const up = await sb.storage
        .from('chat')
        .upload(path, chatAtt, { contentType: chatAtt.type || 'application/octet-stream' });
      if (up.error)
        throw new Error(
          /bucket|not found/i.test(up.error.message || '')
            ? "Pièces jointes pas encore activées : l'administrateur doit exécuter la mise à jour SQL."
            : up.error.message
        );
      Object.assign(row, {
        file_path: path,
        file_name: chatAtt.name,
        file_type: chatAtt.type,
        file_size: chatAtt.size
      });
    }
    const { data, error } = await sb.from('chat').insert(row).select().single();
    if (error) throw error;
    t.value = '';
    t.style.height = '';
    chatAtt = null;
    $('chatFile').hidden = true;
    if (!chat.some(m => m.id === data.id)) chat.push(data);
    renderChat();
    fnCall('chat', true, { id: data.id })
      .then(j => {
        if (!j || j.users == null)
          sync(
            "Message envoyé, mais l'alerte n'est pas partie : la fonction « rappels » n'est pas à jour dans Supabase",
            true
          );
        else if (!j.sent)
          sync(
            j.active
              ? "Message envoyé · vu directement dans l'appli par les personnes connectées"
              : "Message envoyé · aucun autre appareil n'a encore activé les notifications"
          );
        else sync(`Message envoyé · alerte envoyée à ${j.sent} appareil${j.sent > 1 ? 's' : ''}`);
      })
      .catch(err => sync('Message envoyé, alerte impossible : ' + (err.message || err), true));
  } catch (x) {
    sync('Message non envoyé : ' + (x.message || x), true);
  } finally {
    $('chatS').disabled = false;
  }
};
$('chatL').addEventListener('input', e => {
  if (e.target.id === 'chatEdT' && chatEd) chatEd.v = e.target.value;
});
$('chatL').addEventListener('click', async e => {
  const ed = e.target.closest('[data-cedit]');
  if (ed) {
    const m = chat.find(x => x.id === +ed.dataset.cedit);
    if (!m) return;
    chatEd = { id: m.id, v: m.body };
    renderChat();
    const t = $('chatEdT');
    if (t) {
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length);
    }
    return;
  }
  if (e.target.closest('[data-cecx]')) {
    chatEd = null;
    renderChat();
    return;
  }
  const sv = e.target.closest('[data-cesv]');
  if (sv && chatEd) {
    const v = chatEd.v.trim();
    if (!v) return sync('Message vide : utilisez « Supprimer »', true);
    sv.disabled = true;
    const { data, error } = await sb.rpc('edit_chat', { p_id: chatEd.id, p_body: v });
    if (error) {
      sv.disabled = false;
      return sync(
        /edit_chat|function/i.test(error.message || '')
          ? "Modification pas encore activée : l'administrateur doit exécuter la mise à jour SQL."
          : 'Modification impossible : ' + error.message,
        true
      );
    }
    const m = chat.find(x => x.id === chatEd.id);
    if (m) {
      m.body = v.slice(0, 1000);
      m.edited_at = data;
    }
    chatEd = null;
    renderChat();
    return;
  }
  const b = e.target.closest('[data-cdel]');
  if (!b || !twoTap(b, 'Sûr ?')) return;
  const id = +b.dataset.cdel;
  const fp = chat.find(m => m.id === id)?.file_path;
  const { error } = await sb.from('chat').delete().eq('id', id);
  if (error) return sync('Suppression impossible : ' + error.message, true);
  if (fp)
    sb.storage
      .from('chat')
      .remove([fp])
      .catch(() => {});
  chat = chat.filter(m => m.id !== id);
  renderChat();
});
function chatLive() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sb && prof) loadChat();
  });
  // filet de sécurité : sur PC la fenêtre reste « visible » même quand la connexion temps réel a été coupée (veille, Wi-Fi…)
  let lastPoll = 0;
  const poll = () => {
    if (!sb || !prof || document.visibilityState !== 'visible' || Date.now() - lastPoll < 5e3) return;
    lastPoll = Date.now();
    loadChat();
    if (typeof loadChg === 'function') loadChg();
  };
  setInterval(poll, 30e3);
  addEventListener('focus', poll);
  addEventListener('online', poll);
  sb.channel('chat')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat' }, pl => {
      const m = pl.new,
        i = m ? chat.findIndex(x => x.id === m.id) : -1;
      if (i < 0) return;
      chat[i] = Object.assign(chat[i], m);
      renderChat();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat' }, pl => {
      const m = pl.new;
      if (!m || chat.some(x => x.id === m.id)) return;
      chat.push(m);
      renderChat();
      if (m.by_user !== prof?.id && tab !== 'Chat')
        chatToast((m.by_name || '?') + ' : ' + String(m.body || ''));
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat' }, pl => {
      const id = pl.old?.id;
      if (id) {
        chat = chat.filter(m => m.id !== id);
        renderChat();
      }
    })
    .subscribe();
}
