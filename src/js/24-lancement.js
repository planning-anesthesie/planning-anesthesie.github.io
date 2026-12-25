/*
 * 24-lancement.js — Lancement : boot(), numéro de version affiché (APPV, à changer à chaque mise en ligne
 *  avec VERSION dans src/sw.js), enregistrement du service worker (hors ligne et notifications).
 */
boot();
const APPV = '2027.65 (25 déc.)';
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  try {
    const had = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had && !reloaded) {
        reloaded = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register('sw.js', { updateViaCache: 'none' })
      .then(r => {
        r.update();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') r.update();
        });
      })
      .catch(() => {});
  } catch (e) {}
}
{
  const v = document.getElementById('appv');
  if (v) v.textContent = 'Version ' + APPV;
}
