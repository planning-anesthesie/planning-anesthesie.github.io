/*
 * 21-connexion.js — Connexion : boot() (session existante ?), formulaire de connexion, changement de mot de passe,
 *  effacement des notifications déjà vues, présence (pour ne pas notifier un appareil en cours d'utilisation).
 */
async function boot() {
  if (!REMOTE) return startApp();
  document.body.classList.add('authing');
  if (!window.supabase)
    await new Promise(r => {
      const sc = document.createElement('script');
      sc.src = 'supabase.js';
      sc.onload = sc.onerror = r;
      document.head.appendChild(sc);
    });
  if (!window.supabase)
    return offline('Hors ligne : dernière version enregistrée sur ce téléphone, en lecture seule.');
  sb = supabase.createClient(CFG.url, CFG.key);
  try {
    const {
      data: { session }
    } = await sb.auth.getSession();
    if (!session) return showAuth();
    await afterLogin();
  } catch (e) {
    offline('Hors ligne : dernière version enregistrée, en lecture seule.');
  }
}
$('fLogin').onsubmit = async e => {
  e.preventDefault();
  if (!sb) return;
  $('aMsg').textContent = 'Connexion…';
  const { error } = await sb.auth.signInWithPassword({
    email: $('aMail').value.trim(),
    password: $('aPass').value
  });
  if (error) return ($('aMsg').textContent = 'Identifiant ou mot de passe incorrect.');
  $('aPass').value = '';
  try {
    await afterLogin();
  } catch (e) {
    $('aMsg').textContent = 'Erreur : ' + e.message;
  }
};
$('fPw').onsubmit = async e => {
  e.preventDefault();
  const a = $('pw1').value;
  if (a !== $('pw2').value) return ($('aMsg').textContent = 'Les deux mots de passe diffèrent.');
  if (a.length < 10 || !/[A-Za-z]/.test(a) || !/[0-9]/.test(a))
    return ($('aMsg').textContent = '10 caractères minimum, avec au moins une lettre et un chiffre.');
  const { error } = await sb.auth.updateUser({ password: a });
  if (error) return ($('aMsg').textContent = 'Refusé : ' + error.message);
  await sb.from('profiles').update({ must_change_pw: false }).eq('id', prof.id);
  $('pw1').value = $('pw2').value = '';
  afterLogin();
};
$('chPw').onclick = () => showAuth('', true);
// --- Alertes déjà vues : effacées de cet appareil à l'ouverture ; présence signalée pour ne pas alerter les autres appareils pendant qu'on utilise l'appli ---
function clearNotifs() {
  try {
    if ('serviceWorker' in navigator && document.visibilityState === 'visible')
      navigator.serviceWorker.ready
        .then(r => (r.getNotifications ? r.getNotifications() : []))
        .then(l => l.forEach(n => n.close()))
        .catch(() => {});
  } catch (e) {}
}
let presAt = 0,
  presOff = false;
function presence() {
  if (!sb || !prof || presOff || lkMode || Date.now() - presAt < 60e3) return;
  presAt = Date.now();
  try {
    sb.from('presence')
      .upsert({ user_id: prof.id, at: new Date().toISOString() })
      .then(
        ({ error }) => {
          if (error && /presence|relation|schema/i.test(error.message || '')) presOff = true;
        },
        () => {}
      );
  } catch (e) {
    presOff = true;
  }
}
for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel'])
  addEventListener(ev, presence, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && prof) {
    clearNotifs();
    presAt = 0;
    presence();
  }
});
