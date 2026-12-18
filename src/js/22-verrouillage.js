/*
 * 22-verrouillage.js — Verrouillage de l'appareil : code à 4 chiffres (haché, stocké sur l'appareil) demandé après
 *  1 h sans utilisation. Déconnexion.
 */
// --- Verrouillage de l'appareil : code à 4 chiffres après 1 h sans utilisation (réglage propre à chaque appareil) ---
const LKK = KEY + '-lock',
  LKA = KEY + '-act',
  LKIDLE = 3600e3;
let lkMode = null,
  lkPin = '',
  lkFirst = '',
  lkFails = 0,
  lkTimer = null;
const lkCfg = () => {
  try {
    return JSON.parse(localStorage.getItem(LKK) || 'null');
  } catch (e) {
    return null;
  }
};
const lkAct = () => +localStorage.getItem(LKA) || 0;
function lkTouch() {
  if (lkMode) return;
  const n = Date.now();
  if (n - lkAct() > 15e3)
    try {
      localStorage.setItem(LKA, String(n));
    } catch (e) {}
}
async function lkHash(salt, pin) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function lkClear() {
  try {
    localStorage.removeItem(LKK);
  } catch (e) {}
}
function lkShow(mode, msg) {
  lkMode = mode;
  lkPin = '';
  lkPaint();
  $('lkT').textContent = mode === 'unlock' ? 'Planning verrouillé' : 'Code de verrouillage';
  $('lkM').textContent = msg || 'Entrez votre code à 4 chiffres';
  $('lkForgot').hidden = mode !== 'unlock';
  $('lkPad').querySelector('[data-n=x]').style.visibility = mode === 'unlock' ? 'hidden' : 'visible';
  $('lock').hidden = false;
  document.body.classList.add('lock-on');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
}
function lkHide() {
  lkMode = null;
  $('lock').hidden = true;
  document.body.classList.remove('lock-on');
  try {
    localStorage.setItem(LKA, String(Date.now()));
  } catch (e) {}
}
function lkPaint() {
  [...$('lkDots').children].forEach((d, i) => d.classList.toggle('f', i < lkPin.length));
}
function lkBad(msg) {
  lkPin = '';
  lkPaint();
  $('lkM').textContent = msg;
  $('lkDots').classList.remove('shake');
  void $('lkDots').offsetWidth;
  $('lkDots').classList.add('shake');
}
function lkCheck() {
  const c = lkCfg();
  if (!c || lkMode) return;
  if (prof && c.uid !== prof.id) {
    lkClear();
    return;
  }
  if (Date.now() - lkAct() > LKIDLE) lkShow('unlock');
}
function lkInfo() {
  const c = lkCfg();
  $('lkInfo').textContent = c
    ? "Activé : après 1 h sans utilisation, l'appli se verrouille et demande votre code à 4 chiffres. 5 erreurs ou « code oublié » = déconnexion complète."
    : "Désactivé. Recommandé sur un ordinateur partagé : après 1 h sans utilisation, l'appli se verrouille et demande un code à 4 chiffres.";
  $('lkOn').textContent = c ? 'Changer le code' : 'Activer le code';
  $('lkOff').hidden = !c;
  delete $('lkOff').dataset.sure;
  $('lkOff').style.fontSize = '';
  $('lkOff').textContent = 'Désactiver';
}
function lkStart() {
  lkInfo();
  lkCheck();
  if (!lkTimer) {
    lkTimer = setInterval(lkCheck, 30e3);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') lkCheck();
    });
  }
}
for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel'])
  addEventListener(ev, lkTouch, { passive: true, capture: true });
// verrouiller tout de suite à l'ouverture si l'appareil est resté inactif plus d'1 h (avant même le chargement des données)
if (lkCfg() && Date.now() - lkAct() > LKIDLE) lkShow('unlock');
else lkTouch();
async function lkDigit(n) {
  if (!lkMode) return;
  if (n === 'x') {
    if (lkMode !== 'unlock') lkHide();
    return;
  }
  if (n === 'b') {
    lkPin = lkPin.slice(0, -1);
    lkPaint();
    return;
  }
  if (lkPin.length >= 4) return;
  lkPin += n;
  lkPaint();
  if (lkPin.length < 4) return;
  await new Promise(r => setTimeout(r, 120));
  const pin = lkPin;
  if (lkMode === 'set1') {
    lkFirst = pin;
    lkMode = 'set2';
    lkPin = '';
    lkPaint();
    $('lkM').textContent = 'Confirmez le code';
    return;
  }
  if (lkMode === 'set2') {
    if (pin !== lkFirst) {
      lkMode = 'set1';
      return lkBad('Les deux codes diffèrent. Choisissez un code à 4 chiffres');
    }
    const salt = [...crypto.getRandomValues(new Uint8Array(8))]
      .map(x => x.toString(16).padStart(2, '0'))
      .join('');
    localStorage.setItem(LKK, JSON.stringify({ salt, h: await lkHash(salt, pin), uid: prof?.id || '' }));
    lkHide();
    lkInfo();
    sync('Code de verrouillage activé sur cet appareil');
    return;
  }
  const c = lkCfg();
  if (!c) {
    lkHide();
    return;
  }
  if ((await lkHash(c.salt, pin)) === c.h) {
    lkFails = 0;
    lkHide();
    return;
  }
  if (++lkFails >= 5) {
    lkClear();
    try {
      await sb.auth.signOut();
    } catch (e) {}
    try {
      localStorage.removeItem(KEY + '-cache');
    } catch (e) {}
    location.reload();
    return;
  }
  lkBad(
    `Code incorrect (${5 - lkFails} essai${5 - lkFails > 1 ? 's' : ''} restant${5 - lkFails > 1 ? 's' : ''})`
  );
}
$('lkPad').addEventListener('click', e => {
  const b = e.target.closest('[data-n]');
  if (b) lkDigit(b.dataset.n);
});
addEventListener(
  'keydown',
  e => {
    if (!lkMode) return;
    if (/^\d$/.test(e.key)) lkDigit(e.key);
    else if (e.key === 'Backspace') lkDigit('b');
    else if (e.key === 'Escape') lkDigit('x');
    e.preventDefault();
    e.stopPropagation();
  },
  true
);
$('lkForgot').onclick = async () => {
  lkClear();
  try {
    await sb.auth.signOut();
  } catch (e) {}
  try {
    localStorage.removeItem(KEY + '-cache');
  } catch (e) {}
  location.reload();
};
$('lkOn').onclick = () => {
  lkFirst = '';
  lkShow('set1', 'Choisissez un code à 4 chiffres');
};
$('lkOff').onclick = e => {
  if (!twoTap(e.currentTarget, 'Sûr ?')) return;
  lkClear();
  lkInfo();
  sync('Verrouillage désactivé sur cet appareil');
};
$('logout').onclick = async () => {
  lkClear();
  try {
    await sb.auth.signOut();
  } catch (e) {}
  try {
    localStorage.removeItem(KEY + '-cache');
  } catch (e) {}
  location.reload();
};
