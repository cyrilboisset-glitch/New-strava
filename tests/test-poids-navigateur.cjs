// Suivi du poids dans l'appli complète (Chromium à 390 px), données fabriquées.
// Lancer depuis la racine du dépôt : node tests/test-poids-navigateur.cjs (captures dans tests/captures/)
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const RACINE = path.resolve(__dirname, '..');
const CAPTURES = path.join(__dirname, 'captures');
fs.mkdirSync(CAPTURES, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
function serveur() {
  return new Promise((resoudre) => {
    const s = http.createServer((req, res) => {
      const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const fichier = path.join(RACINE, chemin.endsWith('/') ? chemin + 'index.html' : chemin);
      if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier)] ?? 'application/octet-stream' });
      fs.createReadStream(fichier).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => resoudre(s));
  });
}

let echecs = 0;
const verif = (nom, ok, info = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${!ok && info ? ' — ' + info : ''}`); if (!ok) echecs++; };

// Attend qu'une condition calculée dans la page (fonction async) soit vraie
async function attendre(page, f, arg, ms = 20000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await page.evaluate(f, arg)) return true;
    await page.waitForTimeout(250);
  }
  throw new Error(`attente dépassée : ${f.toString().slice(0, 120)}`);
}

(async () => {
  const { fauxGpx } = await import('./fausse-archive.mjs');
  const srv = await serveur();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', timezoneId: 'Europe/Paris', locale: 'fr-FR', serviceWorkers: 'block' });
  await ctx.route(/openstreetmap|overpass|nominatim/, (r) => r.abort());
  const erreursConsole = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => erreursConsole.push(e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/`);
  await page.setInputFiles('#champ-fichier', { name: 'sortie.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(fauxGpx().replace(/<power>.*?<\/power>/g, '')) });
  await page.waitForSelector('a.sortie[data-id]');
  // le faux GPX n'a pas de sport : vélo de route, dehors
  await page.evaluate(async () => { const db = await import('./js/db.js'); for (const s of await db.toutesLesSorties()) await db.completerSortie(s.id, () => ({ sport: 2, sousSport: 7, nomSport: 'Vélo de route' })); });

  // ---- Suivi du poids : saisie depuis l'accueil, objectif, courbes, W/kg, rappel, sauvegarde ----
  {
    const il = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const lire = (cle) => page.evaluate(async (c) => (await import('./js/db.js')).lireReglage(c), cle);
    await page.evaluate(async () => { const db = await import('./js/db.js'); await db.ecrireReglage('poidsKg', 98); await db.ecrireReglage('pression', { ...(await db.lireReglage('pression')), poidsPiloteKg: 98 }); location.hash = ''; });
    await page.waitForSelector('#accueil:not([hidden]) .poids-mini');
    await page.click('.poids-mini');
    await page.waitForSelector('dialog.pesee[open]');
    verif('pesée : le dernier poids est proposé', (await page.inputValue('.pesee input[name="kg"]')) === '98,0');
    await page.click('.pesee [data-pas="-0.1"]'); await page.click('.pesee [data-pas="-0.1"]');
    verif('pesée : − enlève 100 g', (await page.inputValue('.pesee input[name="kg"]')) === '97,8');
    await page.fill('.pesee input[name="kg"]', '9');
    await page.click('.pesee button[type="submit"]');
    verif('pesée : poids impossible refusé', await page.isVisible('.pesee [data-erreur]'));
    await page.fill('.pesee input[name="kg"]', '99,5');
    await page.fill('.pesee input[name="jour"]', il(40));
    await page.check('.pesee input[name="rappel"]');
    await page.click('.pesee button[type="submit"]');
    await attendre(page, async () => ((await (await import('./js/db.js')).lireReglage('pesees')) ?? []).length === 1);
    await page.waitForSelector('#rappel-poids:not([hidden])');
    verif('pesée ancienne (40 jours) : le rappel de la semaine s\'affiche', (await page.textContent('#rappel-poids')).includes('il y a 40 jours'));
    await page.click('[data-peser-tard]');
    await page.waitForSelector('#rappel-poids', { state: 'hidden' });
    verif('rappel reporté à demain', (await lire('rappelPoids')).reporteLe === il(0));
    await page.evaluate(async (js) => { const p = await import('./js/profil.js'); for (const [j, kg] of js) await p.enregistrerPesee(kg, j); }, [[il(33), 99], [il(20), 98.2], [il(12), 97.4], [il(5), 96.9], [il(0), 96.5]]);
    await attendre(page, () => document.querySelector('.poids-mini-val')?.textContent.startsWith('96,5'));
    verif('accueil : dernière pesée et évolution', /aujourd'hui/.test(await page.textContent('.poids-mini')) && /−\d,\d kg/.test(await page.textContent('.poids-mini')), await page.textContent('.poids-mini'));
    verif('le poids réglé et celui du pilote (pneus) suivent', (await lire('poidsKg')) === 96.5 && (await lire('pression')).poidsPiloteKg === 96.5, JSON.stringify([await lire('poidsKg'), await lire('pression')]));
    await attendre(page, async () => {
      const { estimationPossible } = await import('./js/puissance-estimee.js');
      const l = (await (await import('./js/db.js')).toutesLesSorties()).filter(estimationPossible);
      return l.length > 0 && l.every((s) => s.puissanceEstimee.poidsKg % 0.5 === 0 && s.puissanceEstimee.poidsKg <= 99.5);
    });
    const est = await page.evaluate(async () => {
      const { estimationPossible } = await import('./js/puissance-estimee.js');
      return (await (await import('./js/db.js')).toutesLesSorties()).filter(estimationPossible).map((s) => s.puissanceEstimee.poidsKg);
    });
    verif('puissance estimée refaite avec le poids de l\'époque', est.length > 0 && est.every((k) => k >= 96.5), est.join(' '));

    await page.click('#onglet-progres');
    await page.waitForSelector('#bloc-poids .poids-ligne');
    const bloc = async () => (await page.textContent('#bloc-poids')).replace(/\s+/g, ' ');
    verif('Progrès : courbe du poids, moyenne 7 j', /Dernière ?96,5 ?kg/.test(await bloc()) && /Moyenne 7 j ?96,7/.test(await bloc()), (await bloc()).slice(0, 300));
    await page.locator('.poids-graph').first().click({ position: { x: 300, y: 60 } });
    verif('toucher la courbe : date, pesée, moyenne', /moyenne 7 j/.test(await page.textContent('#bloc-poids [data-poids-position]')));
    await (await page.$('#bloc-poids')).screenshot({ path: path.join(CAPTURES, 'poids.png') });
    await page.click('#bloc-poids [data-valeur="wkg"]');
    await page.click('#bloc-poids [data-valeur="tout"]');
    verif('vue W/kg affichée', /W\/kg|au moins deux sorties/.test(await bloc()));
    await page.click('#bloc-poids [data-valeur="entrainement"]');
    await page.click('#bloc-poids [data-valeur="j90"]');
    await page.waitForSelector('#bloc-poids .poids-barre', { state: 'attached' });
    verif('poids et entraînement : courbe et barres, mêmes dates', (await page.$$('#bloc-poids .poids-graph')).length === 2);
    await page.evaluate(() => { document.querySelector('#bloc-poids [data-repli="poids-gain"]').open = true; });
    await page.click('#bloc-poids [data-valeur="5"]');
    verif('gain en montée avec −5 kg', /Avec −5 kg/.test(await bloc()) && /−\d+ s/.test(await bloc()), (await bloc()).slice(-400));
    await (await page.$('#bloc-poids')).screenshot({ path: path.join(CAPTURES, 'poids-entrainement.png') });

    await page.click('[data-obj="ajouter"]');
    await page.selectOption('.objectif-form select[name="type"]', 'poids');
    verif('objectif de poids en kg', (await page.textContent('.objectif-form .unite-objectif')) === 'kg');
    await page.selectOption('.objectif-form select[name="periode"]', 'annee');
    await page.fill('.objectif-form input[name="cible"]', '92.5');
    await page.click('.objectif-form button[type="submit"]');
    await attendre(page, () => /Poids · \d{4}/.test(document.querySelector('#bloc-objectifs').textContent));
    const oPoids = await page.$$eval('#bloc-objectifs .objectif', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ')).find((x) => x.includes('Poids ·')));
    verif('objectif de poids : moyenne, prévu, objectif, reste', /Poids \(moyenne 7 j\) : 96,7 kg.*Prévu à ce jour : 9\d,\d kg.*Objectif : 92,5 kg.*reste 4,2 kg/.test(oPoids), oPoids);

    await page.evaluate(() => { document.querySelector('#bloc-poids [data-repli="poids-liste"]').open = true; });
    page.once('dialog', (d) => d.accept());
    await page.click('#bloc-poids [data-pesee-suppr]');
    await attendre(page, async () => (await (await import('./js/db.js')).lireReglage('pesees')).length === 5);
    verif('pesée supprimée : le poids réglé revient à la précédente', (await lire('poidsKg')) === 96.9);
    const index = await page.evaluate(async () => {
      const { blob } = await (await import('./js/sauvegarde.js')).creerSauvegarde();
      return JSON.parse(await (await JSZip.loadAsync(blob)).file('sauvegarde-mes-sorties.json').async('string')).reglages;
    });
    verif('sauvegarde : pesées et rappel', index.pesees.length === 5 && index.rappelPoids.actif === true);
  }

  // Profil : changer le poids ajoute une pesée du jour ; enregistrer sans le changer n'ajoute rien
  {
    const pesees = () => page.evaluate(async () => (await import('./js/db.js')).lireReglage('pesees'));
    await page.click('#onglet-profil');
    await page.waitForSelector('#champ-poids');
    await page.click('#btn-enregistrer');
    await page.waitForTimeout(400);
    verif('Profil : même poids, pas de nouvelle pesée', (await pesees()).length === 5);
    await page.fill('#champ-poids', '95.8');
    await page.click('#btn-enregistrer');
    await attendre(page, async () => (await (await import('./js/db.js')).lireReglage('pesees')).length === 6);
    verif('Profil : nouveau poids = pesée du jour', (await pesees()).at(-1).kg === 95.8);
  }

  verif('aucune erreur dans la console', erreursConsole.length === 0, erreursConsole.join(' | '));
  await browser.close();
  srv.close();
  console.log(`\n${echecs} échec(s)`);
  process.exit(echecs ? 1 : 0);
})();
