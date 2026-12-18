/*
 * 13-notifications.js — Notifications push.
 *  - pushEnable() : abonne l'appareil (table push_subs) avec la clé publique fournie par la fonction « rappels ».
 *  - fnCall(action, …) : appelle la fonction Supabase « rappels » (supabase/functions/rappels/index.ts),
 *    qui envoie les notifications (rappels de saisie, échanges, chat, fermetures, alertes…).
 */
// ===== Notifications push =====
let PUSH = 'unsupported';
const FN = () => CFG.url.replace(/\/+$/, '') + '/functions/v1/rappels';
const b64u = x => {
  const b = atob((x + '='.repeat((4 - (x.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, c => c.charCodeAt(0));
};
const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function pushRefresh() {
  try {
    if (
      !REMOTE ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    )
      PUSH = isIOS() && !standalone() ? 'install' : 'unsupported';
    else {
      const r = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, j) => setTimeout(() => j(new Error('sw')), 5000))
        ]),
        sub = await r.pushManager.getSubscription();
      PUSH =
        Notification.permission === 'denied'
          ? 'denied'
          : sub && Notification.permission === 'granted'
            ? 'on'
            : 'off';
    }
  } catch (e) {
    PUSH = 'unsupported';
  }
  const T = {
    on: 'Activées sur cet appareil.',
    off: 'Pas encore activées sur cet appareil.',
    denied: 'Bloquées : autorisez les notifications pour cette appli dans les réglages du téléphone.',
    install:
      "Sur iPhone, installez d'abord l'appli sur l'écran d'accueil (Partager › Sur l'écran d'accueil), ouvrez-la depuis l'icône, puis activez les notifications ici.",
    unsupported: REMOTE
      ? 'Ce navigateur ne gère pas les notifications.'
      : 'Disponible dans la version en ligne.'
  };
  if ($('pushInfo')) $('pushInfo').textContent = T[PUSH] || '';
  $('pushOn').hidden = PUSH !== 'off';
  $('pushTest').hidden = PUSH !== 'on';
  if (tab === 'Me' && typeof renderMe === 'function') renderMe();
}
async function fnCall(action, auth, extra) {
  const h = { 'Content-Type': 'application/json', apikey: CFG.key };
  if (auth) {
    const { data } = await sb.auth.getSession();
    if (data?.session) h.Authorization = 'Bearer ' + data.session.access_token;
  }
  let r;
  try {
    r = await fetch(FN(), { method: 'POST', headers: h, body: JSON.stringify({ action, ...(extra || {}) }) });
  } catch (e) {
    throw new Error(
      'Impossible de joindre le service de notifications : vérifiez la connexion, et que la fonction « rappels » est bien déployée dans Supabase.'
    );
  }
  let j = {};
  try {
    j = await r.json();
  } catch (e) {}
  if (!r.ok)
    throw new Error(
      j.error ||
        'Service de notifications indisponible (erreur ' +
          r.status +
          (r.status === 401
            ? ' : désactivez « Enforce JWT Verification » dans la fonction rappels'
            : r.status === 404
              ? ' : la fonction « rappels » est introuvable dans Supabase'
              : '') +
          ')'
    );
  return j;
}
const TO = (pr, ms, msg) =>
  Promise.race([pr, new Promise((_, j) => setTimeout(() => j(new Error(msg)), ms))]);
const pInfo = (t, err) => {
  const e = $('pushInfo');
  if (!e) return;
  e.textContent = t;
  e.style.color = err ? 'var(--red)' : '';
  e.style.fontWeight = err ? '600' : '';
};
async function pushEnable() {
  pInfo("1/4 · Demande d'autorisation au téléphone…");
  const perm = await TO(
    Notification.requestPermission(),
    60000,
    "Pas de réponse à la demande d'autorisation."
  );
  if (perm !== 'granted')
    throw new Error(
      'Notifications refusées : autorisez-les pour cette appli dans les réglages du téléphone (Notifications).'
    );
  pInfo('2/4 · Contact du service de notifications…');
  const { publicKey } = await TO(
    fnCall('key'),
    20000,
    'Le service de notifications ne répond pas (fonction « rappels » dans Supabase).'
  );
  if (!publicKey) throw new Error('Réponse inattendue du service de notifications.');
  pInfo('3/4 · Inscription de ce téléphone…');
  const r = await TO(
    navigator.serviceWorker.ready,
    10000,
    "L'appli n'est pas prête : fermez-la complètement et rouvrez-la."
  );
  let sub = await r.pushManager.getSubscription();
  if (sub) {
    const k = sub.options && sub.options.applicationServerKey;
    if (
      k &&
      btoa(String.fromCharCode(...new Uint8Array(k)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '') !== publicKey
    ) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub)
    sub = await TO(
      r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(publicKey) }),
      30000,
      "Le téléphone n'a pas pu s'inscrire aux notifications."
    );
  pInfo('4/4 · Enregistrement…');
  const j = sub.toJSON();
  await sb.from('push_subs').delete().eq('endpoint', j.endpoint);
  const { error } = await sb
    .from('push_subs')
    .insert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
  if (error && error.code !== '23505') throw new Error('Enregistrement impossible : ' + error.message);
}
$('pushOn').onclick = async () => {
  const b = $('pushOn');
  b.disabled = true;
  try {
    await pushEnable();
    sync('Notifications activées sur cet appareil');
    await pushRefresh();
    pInfo('Activées sur cet appareil. Touchez « Tester ».');
  } catch (e) {
    pInfo('Échec : ' + (e.message || e), true);
    sync(e.message, true);
  } finally {
    b.disabled = false;
  }
};
$('pushTest2').onclick = async () => {
  pInfo('Envoi programmé…');
  try {
    const j = await TO(
      fnCall('test', true, { delay: 20 }),
      35000,
      'Le service de notifications ne répond pas.'
    );
    if (j.queued) {
      const t =
        "Fermez l'appli maintenant (ou verrouillez le téléphone) : la notification arrive dans 20 secondes. Si rien n'arrive, voyez les réglages de notification du téléphone.";
      pInfo(t);
      sync(t);
    } else {
      const t = "Le serveur n'a pas encore la mise à jour du test appli fermée.";
      pInfo(t, true);
      sync(t, true);
    }
  } catch (e) {
    pInfo('Test impossible : ' + (e.message || e), true);
  }
};
$('pushTest').onclick = async () => {
  pInfo('Envoi du test…');
  try {
    const j = await TO(fnCall('test', true), 20000, 'Le service de notifications ne répond pas.');
    const t = j.sent
      ? 'Notification de test envoyée : elle doit arriver dans quelques secondes.'
      : j.failed
        ? 'Envoi refusé par le service du téléphone : touchez « Réactiver ».'
        : 'Aucun appareil enregistré pour ce compte.';
    pInfo(t, !j.sent);
    sync(t, !j.sent);
    if (!j.sent) {
      $('pushOn').hidden = false;
      $('pushOn').textContent = 'Réactiver';
    }
  } catch (e) {
    pInfo('Échec : ' + (e.message || e), true);
    sync(e.message, true);
  }
};
$('pushSend').onclick = async () => {
  const b = $('pushSend');
  if (!twoTap(b, "Confirmer l'envoi")) return;
  try {
    const j = await fnCall('send', true);
    sync(`${j.sent || 0} notification(s) envoyée(s) à ${j.users || 0} médecin(s) en retard`);
  } catch (e) {
    sync(e.message, true);
  } finally {
    b.dataset.sure = '';
    b.textContent = 'Envoyer maintenant une notification aux retardataires';
    b.style.fontSize = '';
  }
};
setTimeout(() => pushRefresh().catch(() => {}));
if ('serviceWorker' in navigator)
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data === 'echanges') {
      loadSwaps();
      openSwL();
    }
    if (e.data === 'modifs') {
      loadChg();
      showTab(isSec ? 'Team' : 'Me');
    }
    if (e.data === 'chat') {
      loadChat();
      showTab('Chat');
    }
  });
$('agenda').addEventListener(
  'click',
  e => {
    const b = e.target.closest('[data-pushon]');
    if (!b) return;
    e.stopImmediatePropagation();
    showTab('Set');
    const i = $('pushInfo');
    if (i) {
      const d = i.closest('details');
      if (d) d.open = true;
      setTimeout(() => i.scrollIntoView({ block: 'center' }), 60);
    }
    if (PUSH !== 'install') $('pushOn').click();
  },
  true
);
