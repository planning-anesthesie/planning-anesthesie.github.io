/*
 * Captures d'écran de référence de l'appli, pour chaque rôle, avec le simulateur de Supabase.
 *
 * Usage (depuis la racine du dépôt, après python3 outils/build.py) :
 *   node tests/captures.js <dossier-de-sortie>
 * Puis, pour comparer deux séries (avant / après une modification) :
 *   python3 tests/comparer.py <dossier-avant> <dossier-apres>
 *
 * Le script sert lui-même les fichiers de la racine du dépôt sur http://localhost:8800.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { installerSimulateur } = require('./simulateur');

const RACINE = path.resolve(__dirname, '..');
const SORTIE = path.resolve(process.argv[2] || 'captures');
const ROLES = ['admin', 'member', 'secretary', 'chief'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// Petit serveur de fichiers statiques
function serveur() {
  return http.createServer((req, res) => {
    const p = path.join(RACINE, decodeURIComponent(req.url.split(/[?#]/)[0]).replace(/\/$/, '/index.html'));
    if (!p.startsWith(RACINE) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  }).listen(8800);
}

// Écrans capturés : [nom, code exécuté dans l'appli]
const ECRANS = [
  ['ouverture', null],
  ['equipe-semaine', "showTab('Team');cur='2026-12-01';mode='w';render()"],
  ['equipe-mois', "mode='m';render()"],
  ['fiche-jour', "mode='w';render();openDay('2026-12-02')"],
  ['case', "$('dDay').close();openCell('2026-12-02','d1')"],
  ['mon-planning-semaine', "$('dCell').close();showTab('Me');meW='2026-11-30';U.mv='w';renderMe()"],
  ...['A', 'B', 'C', 'D', 'E'].map(v => ['vue-' + v, `U.wv='${v}';renderMe()`]),
  ['mon-planning-mois', "U.mv='m';meM='2026-12';renderMe()"],
  ['reglages', "showTab('Set');document.querySelectorAll('details').forEach(d=>d.open=true)"],
  ['chat', "showTab('Chat')"],
  ['echanges', "showTab('Me');openSwL()"]
];

async function capturerRole(navigateur, role) {
  const contexte = await navigateur.newContext({ ...devices['iPhone 13'] });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  await installerSimulateur(contexte, page, role);
  await page.goto('http://localhost:8800/index.html');
  await page.waitForTimeout(1500);
  const dossier = path.join(SORTIE, role);
  fs.mkdirSync(dossier, { recursive: true });
  let n = 0;
  const capturer = async nom => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(dossier, `${String(++n).padStart(2, '0')}-${nom}.png`), fullPage: true });
  };
  for (const [nom, code] of ECRANS) {
    try {
      if (code) await page.evaluate(c => window.__E(c), code);
      await capturer(nom);
    } catch (e) {
      erreurs.push(nom + ' : ' + e.message.split('\n')[0]);
    }
  }
  // mode sombre
  await page.evaluate(() => window.__E("$('dSwL').close()"));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => window.__E("showTab('Team');render()"));
  await capturer('sombre');
  await contexte.close();
  return erreurs;
}

(async () => {
  const srv = serveur();
  const navigateur = await chromium.launch();
  let ko = 0;
  // un rôle après l'autre : en parallèle, le rendu des polices peut varier d'un pixel
  for (const role of ROLES) {
    const erreurs = await capturerRole(navigateur, role);
    console.log(role.padEnd(10), erreurs.length ? 'ERREURS : ' + erreurs.join(' | ') : 'ok');
    ko += erreurs.length;
  }
  await navigateur.close();
  srv.close();
  console.log('Captures dans', SORTIE);
  process.exit(ko ? 1 : 0);
})();
