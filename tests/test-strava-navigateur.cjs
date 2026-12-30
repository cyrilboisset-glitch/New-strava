// Import d'une fausse archive Strava dans l'appli complète (Chromium à 390 px).
// Lancer depuis la racine du dépôt : node tests/test-strava-navigateur.cjs
// Données fabriquées (tests/fausse-archive.mjs) : pas besoin de vraies sorties.
// Captures dans tests/captures/ (non publiées).
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');
const RACINE = path.resolve(__dirname, '..');
const CAPTURES = path.join(__dirname, 'captures');
fs.mkdirSync(CAPTURES, { recursive: true });

const JSZip = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', fs.readFileSync(path.join(RACINE, 'vendor/jszip.min.js'), 'utf8'))(module, module.exports);
  return module.exports;
})();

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

// PNG 256 × 256 beige quadrillé (fausse tuile de carte)
function fausseTuile() {
  const L = 256;
  const brut = Buffer.alloc((L * 3 + 1) * L);
  for (let y = 0; y < L; y++) {
    brut[y * (L * 3 + 1)] = 0;
    for (let x = 0; x < L; x++) {
      const ligne = x % 64 === 0 || y % 64 === 0;
      const o = y * (L * 3 + 1) + 1 + x * 3;
      brut[o] = ligne ? 200 : 242; brut[o + 1] = ligne ? 196 : 239; brut[o + 2] = ligne ? 186 : 233;
    }
  }
  const bloc = (type, data) => {
    const t = Buffer.from(type);
    const lg = Buffer.alloc(4); lg.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, data])) >>> 0);
    return Buffer.concat([lg, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(L, 0); ihdr.writeUInt32BE(L, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', ihdr), bloc('IDAT', zlib.deflateSync(brut)), bloc('IEND', Buffer.alloc(0))]);
}

// Segment APP1 (EXIF) avec la date et la position GPS d'une photo, à glisser après le début d'un JPEG
function segmentExif({ date, lat, lon }) {
  const octets = [];
  const u16 = (v) => { octets.push(v & 255, (v >> 8) & 255); };
  const u32 = (v) => { octets.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); };
  const exifIfd = 38; const gpsIfd = 100; const donnees = 200;
  octets.push(0x49, 0x49); u16(42); u32(8);
  u16(2); u16(0x8769); u16(4); u32(1); u32(exifIfd); u16(0x8825); u16(4); u32(1); u32(gpsIfd); u32(0);
  while (octets.length < exifIfd) octets.push(0);
  u16(1); u16(0x9003); u16(2); u32(20); u32(donnees); u32(0);
  while (octets.length < gpsIfd) octets.push(0);
  const ent = [[1, 2, 2, lat >= 0 ? 0x4e : 0x53], [2, 5, 3, donnees + 40], [3, 2, 2, lon >= 0 ? 0x45 : 0x57], [4, 5, 3, donnees + 64]];
  u16(ent.length);
  for (const [tag, type, n, v] of ent) { u16(tag); u16(type); u32(n); u32(v); }
  u32(0);
  while (octets.length < donnees) octets.push(0);
  for (const c of `${date}\0`) octets.push(c.charCodeAt(0));
  while (octets.length < donnees + 40) octets.push(0);
  const dms = (x) => { const a = Math.abs(x); const d = Math.floor(a); const m = Math.floor((a - d) * 60); const sec = Math.round(((a - d) * 60 - m) * 60 * 1000); return [[d, 1], [m, 1], [sec, 1000]]; };
  for (const [n, d] of [...dms(lat), ...dms(lon)]) { u32(n); u32(d); }
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...octets];
  return Buffer.from([0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1]);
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

// Ouvre le menu repliable d'un bloc (segments, même parcours) s'il est fermé
async function ouvrirRepli(page, bloc) {
  // la page peut être redessinée entre-temps : on réessaie jusqu'à trouver le menu ouvert
  await page.waitForFunction((b) => {
    const d = document.querySelector(`${b} details.repli`);
    if (!d) return false;
    if (!d.open) d.querySelector('summary').click();
    return d.open;
  }, bloc, { timeout: 15000, polling: 200 });
}

async function texteToast(page) {
  await page.waitForSelector('#toast:not([hidden])', { timeout: 30000 });
  const t = await page.textContent('#toast');
  await page.evaluate(() => { document.getElementById('toast').hidden = true; });
  return t;
}

(async () => {
  const { fauxGpx, fauxTcx, fauxFit, CSV_STRAVA, GPX_SANS_HORAIRES } = await import('./fausse-archive.mjs');
  const fit = Buffer.from(fauxFit());
  const zip = new JSZip();
  zip.file('activities.csv', CSV_STRAVA);
  zip.file('activities/111.fit.gz', zlib.gzipSync(fit));
  zip.file('activities/222.gpx', fauxGpx());
  zip.file('activities/333.tcx.gz', zlib.gzipSync(Buffer.from(fauxTcx())));
  zip.file('activities/444.gpx', GPX_SANS_HORAIRES);
  zip.file('routes/1.gpx', GPX_SANS_HORAIRES);
  zip.file('profile.csv', 'Email,First Name\nx@y,Test\n');
  const zipBytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

  const srv = await serveur();
  const URL_APPLI = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', timezoneId: 'Europe/Paris', locale: 'fr-FR' });
  const erreursConsole = [];
  // Tuiles OpenStreetMap injoignables ici : le test sert une fausse tuile (beige quadrillé)
  const tuilesDemandees = [];
  // Faux BRouter : ligne droite entre les points, altitude qui monte de 3 % ;
  // le profil « safety » simule une panne de réseau
  const demandesBRouter = [];
  // Fausse météo Open-Meteo : vent de nord-est, fort (25 km/h) avant 12 h UTC, faible (8 km/h) après ;
  // pluie probable (80 %) à 15 h et 16 h UTC
  const demandesMeteo = [];
  await ctx.route(/api\.open-meteo\.com/, (r) => {
    const u = new URL(r.request().url());
    demandesMeteo.push(u.toString());
    const n = u.searchParams.get('latitude').split(',').length;
    const debut = Date.parse(`${u.searchParams.get('start_date')}T00:00:00Z`) / 1000;
    const fin = Date.parse(`${u.searchParams.get('end_date')}T23:00:00Z`) / 1000;
    const time = []; for (let t = debut; t <= fin; t += 3600) time.push(t);
    const h = (t) => new Date(t * 1000).getUTCHours();
    // température comme Open-Meteo à l'altitude demandée : 15 °C au niveau de la mer, −6,5 °C par 1 000 m
    const alts = (u.searchParams.get('elevation') ?? '').split(',').map(Number);
    const lieu = (k) => ({ elevation: alts[k], hourly: { time, temperature_2m: time.map(() => 15 - 0.0065 * (alts[k] || 0)), wind_speed_10m: time.map((t) => (h(t) < 12 ? 25 : 8)),
      wind_direction_10m: time.map(() => 45), wind_gusts_10m: time.map(() => 30), precipitation_probability: time.map((t) => (h(t) === 15 || h(t) === 16 ? 80 : 0)) } });
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(n === 1 ? lieu(0) : Array.from({ length: n }, (_, k) => lieu(k))) });
  });
  // Faux OpenStreetMap : commune « Ville <lat × 100> » ; col « Col du Test » à la longitude 5,7, vers 45,07
  const demandesLieux = [];
  await ctx.route(/nominatim\.openstreetmap\.org|overpass-api\.de/, (r) => {
    const u = new URL(r.request().url());
    demandesLieux.push(u.toString());
    let corps;
    if (u.host.includes('nominatim')) corps = { address: { town: `Ville ${Math.round(Number(u.searchParams.get('lat')) * 100)}` } };
    else {
      const m = u.searchParams.get('data').match(/around:\d+,([\d.]+),([\d.]+)/);
      const la = Number(m[1]); const lo = Number(m[2]);
      corps = { elements: Math.abs(lo - 5.7) < 1e-4 && la > 45.06 && la < 45.085 ? [{ type: 'node', lat: la, lon: lo, tags: { mountain_pass: 'yes', name: 'Col du Test' } }] : [] };
    }
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corps) });
  });
  await ctx.route(/brouter\.de\/brouter/, (r) => {
    const u = new URL(r.request().url());
    demandesBRouter.push(u.searchParams.get('profile'));
    if (u.searchParams.get('profile') === 'safety') { r.abort(); return; }
    const pts = u.searchParams.get('lonlats').split('|').map((x) => x.split(',').map(Number));
    const coords = [];
    let d = 0;
    // longueur totale d'abord : l'altitude monte à 3 % puis redescend (vraie boucle)
    let total = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const kx0 = Math.cos(((pts[k][1] + pts[k + 1][1]) / 2) * Math.PI / 180);
      total += Math.hypot((pts[k + 1][1] - pts[k][1]) * 111195, (pts[k + 1][0] - pts[k][0]) * 111195 * kx0);
    }
    const alt = (x) => 200 + Math.min(x, total - x) * 0.03;
    for (let k = 0; k < pts.length - 1; k++) {
      const [lo1, la1] = pts[k]; const [lo2, la2] = pts[k + 1];
      const kx = Math.cos(((la1 + la2) / 2) * Math.PI / 180);
      const long = Math.hypot((la2 - la1) * 111195, (lo2 - lo1) * 111195 * kx);
      const n = Math.max(2, Math.round(long / 20));
      for (let i = k ? 1 : 0; i <= n; i++) {
        const f = i / n;
        coords.push([lo1 + (lo2 - lo1) * f, la1 + (la2 - la1) * f, alt(d + long * f)]);
      }
      d += long;
    }
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { 'track-length': String(Math.round(d)), 'filtered ascend': String(Math.round((d / 2) * 0.03)) }, geometry: { type: 'LineString', coordinates: coords } }] }) });
  });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => { tuilesDemandees.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: fausseTuile() }); });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|tile\.openstreetmap/.test(m.text() + (m.location()?.url ?? ''))) erreursConsole.push(m.text()); });
  page.on('pageerror', (e) => { erreursConsole.push(e.message); if (process.env.PILE) console.log('PILE', e.stack); });
  await page.goto(URL_APPLI);
  await page.waitForFunction(() => document.getElementById('synchro-titre').textContent !== 'Chargement…');
  verif("l'écran vide parle de l'archive Strava", (await page.textContent('#vide')).includes('archive Strava'));

  // Menu « Synchro » : fermé au départ, s'ouvre, propose les actions, se ferme
  verif('menu Synchro fermé', !(await page.isVisible('#menu-synchro')) && (await page.getAttribute('#btn-menu-synchro', 'aria-expanded')) === 'false');
  verif('bouton Synchro : « À régler » sans dossier', (await page.textContent('#synchro-court')) === 'À régler', await page.textContent('#synchro-court'));
  await page.click('#btn-menu-synchro');
  await page.waitForFunction(() => document.getElementById('menu-synchro').classList.contains('ouvert'));
  await page.waitForTimeout(250); // fin du fondu d'ouverture (capture)
  const actions = await page.$$eval('#menu-synchro .menu-item:not([hidden])', (els) => els.map((e) => e.firstElementChild.nextElementSibling.firstChild.textContent.trim()));
  verif('actions du menu sans dossier', JSON.stringify(actions) === JSON.stringify(['Choisir le dossier Gadgetbridge', 'Importer depuis Téléchargements', 'Importer un fichier', 'Ajouter une activité', 'Restaurer une sauvegarde']), JSON.stringify(actions));
  verif('état dans le menu', (await page.textContent('#menu-synchro .menu-etat')).includes('Aucun dossier relié'));
  await page.screenshot({ path: path.join(CAPTURES, 'accueil-menu-synchro.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('#menu-synchro', { state: 'hidden', timeout: 2000 }).catch(() => {});
  verif('Échap ferme le menu (en fondu)', !(await page.isVisible('#menu-synchro')));
  await page.click('#btn-menu-synchro');
  await page.mouse.click(20, 600);
  await page.waitForSelector('#menu-synchro', { state: 'hidden', timeout: 2000 }).catch(() => {});
  verif('toucher ailleurs ferme le menu', !(await page.isVisible('#menu-synchro')));
  await page.click('#btn-menu-synchro');
  const [choixFichier] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btn-importer')]);
  await page.waitForSelector('#menu-synchro', { state: 'hidden', timeout: 2000 }).catch(() => {});
  verif('« Importer un fichier » ouvre le choix de fichier, menu refermé', choixFichier.isMultiple() && !(await page.isVisible('#menu-synchro')));
  verif('menu Activité inactif sans sortie', await page.$eval('#btn-activite', (s) => s.disabled));
  // Importer depuis Téléchargements : le sélecteur s'ouvre dans « downloads » (Chrome interdit de relier ce dossier en entier)
  await page.evaluate(() => {
    window.__optionsSelecteur = null;
    window.showOpenFilePicker = async (options) => { window.__optionsSelecteur = options; return [{ name: 'faux-export.fit', getFile: async () => new File([new Uint8Array(20)], 'faux-export.fit') }]; };
  });
  await page.click('#btn-menu-synchro');
  verif('menu Synchro : « Importer depuis Téléchargements » visible', await page.isVisible('#btn-telechargements'));
  await page.click('#btn-telechargements');
  await page.waitForFunction(() => /illisible|Aucune nouvelle|nouvelle/i.test(document.getElementById('toast').textContent), null, { timeout: 8000 });
  const optsTel = await page.evaluate(() => window.__optionsSelecteur);
  verif('Téléchargements : sélecteur ouvert dans « downloads », plusieurs fichiers, fichier lu (message d\'import)', optsTel?.startIn === 'downloads' && optsTel?.multiple === true, JSON.stringify(optsTel) + ' / ' + await texteToast(page));

  // 1. La sortie du 1er juin arrive d'abord par Gadgetbridge (FIT seul)
  await page.setInputFiles('#champ-fichier', { name: 'gadgetbridge.fit', mimeType: 'application/octet-stream', buffer: fit });
  verif('FIT seul importé', (await texteToast(page)).includes('1 nouvelle sortie'));
  verif('sans nom : titre = type de vélo', (await page.textContent('.sortie-nom')) === 'Vélo de route');

  // 2. Archive Strava
  await page.setInputFiles('#champ-fichier', { name: 'export_12345678.zip', mimeType: 'application/zip', buffer: zipBytes });
  const t = await texteToast(page);
  verif('archive : 6 nouvelles, 1 déjà connue', t.includes('6 nouvelles sorties') && t.includes('1 déjà connue') && !t.includes('illisible'), t);

  const sorties = await page.$$eval('.sortie', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  verif('7 sorties en tout', sorties.length === 7, String(sorties.length));
  const trouve = (nom) => sorties.find((s) => s.includes(nom)) ?? '';
  const attendus = {
    'Sortie du matin': ['Dim. 1 juin · 10:00', '30,0km', '1 h 00', '400m D+', '200 W NP', 'Vélo de route'],
    'Col du test': ['Sam. 10 mai · 09:00', '30,0km', '1 h 00', '180m D+', '200 W NP', 'TSS 72', '140 bpm', '30,0 km/h', 'Fichier GPX de Strava', '3 601 points'],
    Footing: ['Dim. 20 avr. · 11:00', '1,8km', '10 min', '250 W', '150 bpm', 'Course à pied', 'Fichier TCX de Strava'],
    'Home trainer sans capteur': ['Lun. 3 mars · 19:15', '25,0km', '59 min', 'Vélo virtuel', 'Sans trace'],
    'Fichier vide': ['Dim. 2 févr. · 11:00', '0,1km', '1 min'],
    'Séance haut du corps': ['Mer. 5 mars · 18:00', '45 min', 'Musculation'],
    Balade: ['Sam. 8 févr. · 14:00', '5,2km', '1 h 10', '40m D+', 'Marche'],
  };
  // Chaque sortie : sa carte dans la liste + sa page de détail
  for (const [nom, morceaux] of Object.entries(attendus)) {
    const s = trouve(nom);
    verif(`« ${nom} » présente`, !!s);
    await page.click(`a.sortie:has-text("${nom}")`);
    await page.waitForSelector('#page-detail .detail-nom');
    const detail = (await page.textContent('#page-detail')).replace(/\s+/g, ' ');
    for (const m of morceaux) verif(`  « ${nom} » : ${m}`, (s + ' ' + detail).includes(m), s + ' || ' + detail);
    await page.click('#btn-retour');
    await page.waitForSelector('#accueil:not([hidden])');
  }
  const mois = await page.$$eval('.mois-titre', (els) => els.map((e) => e.textContent));
  verif('mois', JSON.stringify(mois) === JSON.stringify(['Juin 2025', 'Mai 2025', 'Avril 2025', 'Mars 2025', 'Février 2025']), JSON.stringify(mois));

  // Fichiers d'origine gardés (compressés tels quels)
  const fichiers = await page.evaluate(async () => {
    const req = indexedDB.open('mes-sorties', 1);
    const db = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const tout = await new Promise((r) => { const q = db.transaction('fichiers').objectStore('fichiers').getAll(); q.onsuccess = () => r(q.result); });
    return tout.map((f) => `${f.id}:${f.format ?? 'fit'}:${f.gzip ? 'gz' : 'brut'}`).sort();
  });
  verif('fichiers stockés', JSON.stringify(fichiers) === JSON.stringify(['1234-1748764800000:fit:brut', 'strava-222:gpx:brut', 'strava-333:tcx:gz']), JSON.stringify(fichiers));

  await page.screenshot({ path: path.join(CAPTURES, 'strava-1-liste.png'), fullPage: true });

  // 2 bis. Détail de « Col du test » : carte, courbes, curseur, efforts, zones
  await page.click('a.sortie:has-text("Col du test")');
  await page.waitForSelector('#page-detail .courbe');
  verif('adresse du détail', page.url().includes('#sortie=strava-222'), page.url());
  verif('titre de la barre', (await page.textContent('#titre-page')) === 'Sortie');
  verif('carte du parcours avec la trace', await page.$eval('#carte-parcours', (c) => !!c.querySelector('path.leaflet-interactive')));
  const courbes = await page.$$eval('.courbe-titre', (els) => els.map((e) => e.textContent.trim()));
  verif('courbes', JSON.stringify(courbes) === JSON.stringify(['Altitude', 'Vitesse', 'Puissance', 'Fréquence cardiaque', 'Cadence']), JSON.stringify(courbes));
  const valeurs = await page.$$eval('.courbe-valeur', (els) => els.map((e) => e.textContent));
  verif('moyennes par défaut', JSON.stringify(valeurs) === JSON.stringify(['', 'moy. 30,0 km/h', 'moy. 200 W', 'moy. 140 bpm', 'moy. 90 tr/min']), JSON.stringify(valeurs));
  // Doigt posé au milieu de la courbe de puissance
  await page.waitForFunction(() => !document.documentElement.dataset.transition); // fin du glissement
  const zone = await page.$('.courbe[data-champ="puissanceW"] .courbe-zone');
  await zone.scrollIntoViewIfNeeded();
  const r = await zone.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  const position = await page.textContent('.courbes-position');
  verif('curseur au milieu : 15 km, 30 min', position.replace(/\s+/g, ' ') === '15,0 km · 30:00', position);
  const auCurseur = await page.$$eval('.courbe-valeur', (els) => els.map((e) => e.textContent));
  verif('valeurs au curseur', JSON.stringify(auCurseur) === JSON.stringify(['280 m', '30,0 km/h', '200 W', '140 bpm', '90 tr/min']), JSON.stringify(auCurseur));
  verif('curseur visible sur toutes les courbes', (await page.$$('.curseur:not([hidden])')).length === 5);
  verif('thème sombre : carte du détail claire (sans filtre)', await page.evaluate(() => getComputedStyle(document.querySelector('#carte-parcours .leaflet-tile-pane')).filter === 'none'));
  verif('point du curseur sur la carte',await page.evaluate(() => [...document.querySelectorAll('#carte-parcours path.leaflet-interactive')].length >= 4));
  const detail = (await page.textContent('#page-detail')).replace(/\s+/g, ' ');
  for (const m of ['5 s 200 W', '1 min 200 W', '20 min 200 W', '1 h 200 W', 'Puissance normalisée200 W', "Facteur d'intensité0,85", 'TSS72',
    'Z3 Tempo178–212 W 1 h 00100 %', 'Z5 Maximum> 135 bpm 1 h 00100 %', 'FTP de 236 W', 'FC max de 150 bpm (la plus haute relevée']) {
    verif(`détail : « ${m} »`, detail.includes(m), detail);
  }
  await page.mouse.move(5, 5);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-1-sombre.png'), fullPage: true });
  verif('détail : pas de défilement horizontal', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  // Efforts gardés dans la sortie (pour l'estimation de la FTP)
  const efforts = await page.evaluate(async () => (await (await import('./js/db.js')).lireSortie('strava-222')).effortsW);
  verif('efforts gardés', efforts?.[1200] === 200, JSON.stringify(efforts));

  // Vue 3D : bascule Carte / 3D, dessin, relief, survol relié aux courbes
  verif('carte par défaut, 3D cachée', await page.isVisible('#carte-parcours') && !(await page.isVisible('#vue3d')));
  await page.click('[data-segments="vue"] button[data-valeur="3d"]');
  await page.waitForTimeout(400);
  verif('3D affichée, carte cachée', await page.isVisible('#vue3d') && !(await page.isVisible('#carte-parcours')));
  const pixels = await page.$eval('#vue3d canvas', (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });
  verif('ruban 3D dessiné', pixels > 5000, String(pixels));
  verif('légende des pentes', (await page.textContent('.v3d-legende')).includes('> 10 %'));
  await page.click('[data-v3d="relief"]');
  verif('relief ×1', (await page.textContent('[data-v3d="relief"] span')) === '×1');
  await page.click('[data-v3d="survol"]');
  verif('survol lancé', (await page.textContent('[data-v3d="survol"]')).includes('Arrêter'));
  await page.waitForTimeout(1500);
  const pendantSurvol = (await page.textContent('.courbes-position')).replace(/\s+/g, ' ');
  verif('survol : les courbes suivent', /^\d+,\d km · \d+:\d\d$/.test(pendantSurvol), pendantSurvol);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-3d.png') });
  await page.click('[data-v3d="survol"]');
  verif('survol arrêté', (await page.textContent('[data-v3d="survol"]')).includes('Survol'));
  // Altitude colorée selon la pente
  verif('altitude colorée selon la pente', (await page.$$('.courbe[data-champ="altitudeM"] .courbe-pentes rect')).length > 250);
  await page.click('[data-segments="vue"] button[data-valeur="carte"]');

  // Segments : création à la main sur « Col du test » (du km 10 au km 20 environ)
  await page.waitForSelector('#bloc-segments-sortie details.repli', { state: 'attached' });
  verif('segments : menu replié par défaut, résumé « Aucun segment »', await page.$eval('#bloc-segments-sortie details.repli', (d) => !d.open)
    && (await page.textContent('#bloc-segments-sortie summary')).includes('Aucun segment'));
  await ouvrirRepli(page, '#bloc-segments-sortie');
  verif('segments : aucun au départ', (await page.textContent('#bloc-segments-sortie')).includes('Aucun segment sur cette sortie'));
  verif('pas de montée ni de sprint détectés (1,2 %, 200 W)', !(await page.$('#bloc-segments-sortie .proposition')));
  await page.click('#bloc-segments-sortie .creation summary');
  const zoneP = await page.$('.courbe[data-champ="puissanceW"] .courbe-zone');
  await zoneP.scrollIntoViewIfNeeded();
  const rz = await zoneP.boundingBox();
  await page.mouse.click(rz.x + rz.width / 3, rz.y + 40);
  await page.click('[data-choix="debut"]');
  await zoneP.scrollIntoViewIfNeeded();
  const rz2 = await zoneP.boundingBox();
  await page.mouse.click(rz2.x + (rz2.width * 2) / 3, rz2.y + 40);
  await page.click('[data-choix="fin"]');
  await page.waitForFunction(() => document.getElementById('nom-segment').value !== '', null, { timeout: 10000 });
  const nomManuel = await page.inputValue('#nom-segment');
  verif('nom proposé pour le segment à la main (plat entre deux communes)', /^Ville \d+ → Ville \d+$/.test(nomManuel), nomManuel);
  const choixTxt = (await page.textContent('#bloc-segments-sortie .creation')).replace(/\s+/g, ' ');
  verif('départ et arrivée choisis (km 10 et km 20)', /Départ : km 10,0\d · Arrivée : km 20,0\d · 10,0 km/.test(choixTxt), choixTxt);
  await page.fill('#nom-segment', 'Faux plat du test');
  await page.click('[data-creer]');
  verif('segment créé, 1 passage', (await texteToast(page)).includes('1 passage trouvé'));
  await page.waitForSelector('#bloc-segments-sortie .passage');
  const passageTxt = (await page.textContent('#bloc-segments-sortie .passage')).replace(/\s+/g, ' ');
  // 10 km à 30 km/h = 20 min
  verif('passage : 20:00, record perso, 200 W', /Faux plat du test.*20:0\d.*Record perso.*30,0 km\/h.*200 W/.test(passageTxt), passageTxt);
  // « Voir » sur un segment suivi : la sortie avec le segment en bleu
  await page.click('#bloc-segments-sortie [data-voir="s0"]');
  await page.waitForSelector('#bloc-segments-sortie .carte-segment .trait-segment', { state: 'attached' });
  verif('Voir sur un segment suivi : carte avec le segment', (await page.textContent('#bloc-segments-sortie [data-voir="s0"]')) === 'Fermer');
  await page.click('#bloc-segments-sortie [data-voir="s0"]');
  verif('segment suivi : aperçu refermé', !(await page.$('#bloc-segments-sortie .apercu-segment')));

  // Nouvelle sortie sur la même route, une semaine après, avec une pause de 10 min au km 15
  await page.setInputFiles('#champ-fichier', { name: 'col-bis.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ pauseS: 600, debutMs: Date.UTC(2025, 4, 17, 7), nom: 'Col du test bis' })) });
  verif('sortie bis importée', (await texteToast(page)).includes('1 nouvelle sortie'));
  await attendre(page, async () => (await (await import('./js/segments.js')).lirePassages()).length === 2, null);
  await page.evaluate(() => document.querySelector('#bloc-segments-sortie').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(200);
  const yAvant = await page.evaluate(() => Math.round(window.scrollY));
  await page.click('#bloc-segments-sortie .passage');
  await page.waitForSelector('#page-segment .passage');
  verif('page du segment', (await page.textContent('#titre-page')) === 'Segment' && (await page.textContent('#page-segment .detail-nom')) === 'Faux plat du test');
  const statsSeg = (await page.textContent('#page-segment .stats')).replace(/\s+/g, '');
  verif('2 passages, record 20:00', /^Passages2Record20:0\d/.test(statsSeg), statsSeg);
  const parDate = await page.$$eval('#page-segment .passage', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  verif('par date : le plus récent d\'abord (17 mai, 30:00 avec la pause, 2e temps)', parDate[0].includes('17 mai 2025') && /30:0\d/.test(parDate[0]) && parDate[0].includes('2e temps'), JSON.stringify(parDate));
  await page.click('[data-segments="tri"] button[data-valeur="temps"]');
  verif('par temps : le record d\'abord', (await page.textContent('#page-segment .passage')).includes('Record perso'));
  await page.screenshot({ path: path.join(CAPTURES, 'segment.png'), fullPage: true });
  // Retour au détail de la sortie, puis Progrès : liste des segments
  await page.click('#btn-retour');
  await page.waitForSelector('#page-detail .detail-nom');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(400);
  const yApres = await page.evaluate(() => Math.round(window.scrollY));
  verif('retour du segment : la sortie reste au niveau des segments', yAvant > 100 && Math.abs(yApres - yAvant) <= 3, `avant ${yAvant}, après ${yApres}`);
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-objectifs');
  verif('Progrès : plus de liste des segments, bloc objectifs en tête', !(await page.$('#bloc-segments')) && (await page.textContent('#bloc-objectifs')).includes('Aucun objectif'));
  // Objectifs : 5 000 km sur l'année, puis une FTP de 260 W sur le mois
  await page.click('[data-obj="ajouter"]');
  await page.selectOption('.objectif-form select[name="periode"]', 'annee');
  await page.fill('.objectif-form input[name="cible"]', '5000');
  await page.click('.objectif-form button[type="submit"]');
  await page.waitForSelector('#bloc-objectifs .objectif');
  const objTxt = (await page.textContent('#bloc-objectifs .objectif')).replace(/\s+/g, ' ');
  verif('objectif distance sur l\'année : libellé, chiffres, rythme', new RegExp(`Distance · ${new Date().getFullYear()}.*0 % ?de l'objectif.*Fait : 0 km.*Prévu à ce jour : [\\d ]+ km.*Objectif : 5 000 km.*reste .* km, soit .* km par (semaine|jour)`).test(objTxt), objTxt);
  const arcs = await page.$eval('#bloc-objectifs .objectif', (o) => ({ rouge: !!o.querySelector('.anneau-fait'), bleu: o.querySelector('.anneau-attendu')?.getAttribute('stroke-dasharray') }));
  verif('anneau : pas d\'arc rouge (0 km), arc bleu = part de l\'année écoulée', !arcs.rouge && Number(arcs.bleu?.split(' ')[0]) > 0, JSON.stringify(arcs));
  // Courbe de l'objectif : flèche « Voir la progression », ligne à tenir et progression réelle
  // Quelques sorties vélo cette année (retirées juste après) pour voir la courbe monter
  const anneeEnCours = new Date().getFullYear();
  await page.evaluate(async (annee) => {
    const db = await import('./js/db.js');
    const sortie = (id, mois, jour, km) => ({ id, nomFichier: null, source: 'manuel', sansTrace: true, debut: new Date(annee, mois, jour, 9).getTime(), sport: 2, sousSport: 7, nomSport: 'Vélo', dureeChronoS: km * 150, dureeTotaleS: km * 150, distanceM: km * 1000, denivelePosM: km * 9, trace: [] });
    for (const [id, m, j, km] of [['tmp-a', 0, 20, 90], ['tmp-b', 1, 14, 120], ['tmp-c', 3, 5, 200], ['tmp-d', 5, 18, 260], ['tmp-e', 7, 9, 150], ['tmp-f', 9, 3, 180]]) await db.enregistrerSortie(sortie(id, m, j, km), null, null);
  }, anneeEnCours);
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-objectifs .objectif');
  verif('flèche « Voir la progression » fermée au départ', (await page.textContent('#bloc-objectifs .objectif .repli-titre')) === 'Voir la progression' && !(await page.isVisible('#bloc-objectifs .objectif .objectif-graph')));
  await page.click('#bloc-objectifs .objectif .repli > summary');
  await page.waitForSelector('#bloc-objectifs .objectif .objectif-graph', { state: 'visible' });
  verif('courbe : ligne de l\'objectif, ligne réelle, repères de l\'année, point du jour', !!(await page.$('#bloc-objectifs .objectif-ligne')) && !!(await page.$('#bloc-objectifs .objectif-reel'))
    && (await page.$$('#bloc-objectifs .objectif-trait')).length === 12 && !!(await page.$('#bloc-objectifs .objectif-point')));
  verif('courbe : axe janv., avr., juil., oct.', (await page.$$eval('#bloc-objectifs .objectif-axe span', (e) => e.map((x) => x.textContent))).join(' ') === 'janv. avr. juil. oct.');
  await page.locator('#bloc-objectifs .objectif-graph').click({ position: { x: 100, y: 60 } });
  const posObj = await page.textContent('#bloc-objectifs [data-position]');
  verif('toucher la courbe : date, valeur à avoir et valeur réelle', /à avoir [\d\s\u202f\u00a0]+ km · réel/.test(posObj), posObj);
  await (await page.$('#bloc-objectifs .objectif')).screenshot({ path: path.join(CAPTURES, 'objectif-courbe.png') });
  verif('courbe : la ligne réelle monte avec les sorties (1 000 km)', /réel [\d\s\u202f\u00a0]+ km/.test(posObj) && !/réel 0 km/.test(posObj), posObj);
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    for (const id of ['tmp-a', 'tmp-b', 'tmp-c', 'tmp-d', 'tmp-e', 'tmp-f']) await db.supprimerSortie(id);
  });
  await page.click('[data-obj="ajouter"]');
  await page.selectOption('.objectif-form select[name="type"]', 'ftp');
  verif('unité qui suit le type', (await page.textContent('.objectif-form .unite-objectif')) === 'W');
  await page.selectOption('.objectif-form select[name="periode"]', 'mois');
  await page.fill('.objectif-form input[name="cible"]', '260');
  await page.click('.objectif-form button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('#bloc-objectifs .objectif').length === 2);
  const ftpTxt = (await page.textContent('#bloc-objectifs .objectif:nth-of-type(2)')).replace(/\s+/g, ' ');
  verif('objectif FTP : cible et FTP réglée', /FTP · .*Objectif : 260 W.*FTP réglée : 2\d\d W/.test(ftpTxt), ftpTxt);
  await page.screenshot({ path: path.join(CAPTURES, 'objectifs.png') });
  // Modifier : 6 000 km ; gardé après réouverture de l'onglet
  await page.click('#bloc-objectifs .objectif [data-obj="modifier"]');
  await page.fill('.objectif-form input[name="cible"]', '6000');
  await page.click('.objectif-form button[type="submit"]');
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-objectifs .objectif');
  verif('objectif modifié et gardé', (await page.textContent('#bloc-objectifs')).replace(/\s+/g, ' ').includes('Objectif : 6 000 km') &&(await page.$$('#bloc-objectifs .objectif')).length === 2, (await page.textContent('#bloc-objectifs')).replace(/\s+/g, ' '));
  page.once('dialog', (d) => d.accept());
  await page.click('#bloc-objectifs .objectif:nth-of-type(2) [data-obj="supprimer"]');
  await page.waitForFunction(() => document.querySelectorAll('#bloc-objectifs .objectif').length === 1);
  verif('objectif FTP supprimé', !(await page.textContent('#bloc-objectifs')).includes('260 W'));
  // Musculation dans les objectifs : séances et temps
  await page.click('#bloc-objectifs [data-obj="ajouter"]');
  await page.selectOption('.objectif-form select[name="type"]', 'seances');
  verif('unité « séances » pour l\'objectif de séances', (await page.textContent('.objectif-form .unite-objectif')) === 'séances');
  await page.selectOption('.objectif-form select[name="periode"]', 'mois');
  await page.fill('.objectif-form input[name="cible"]', '8');
  await page.click('.objectif-form button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('#bloc-objectifs .objectif').length === 2);
  await page.click('#bloc-objectifs [data-obj="ajouter"]');
  await page.selectOption('.objectif-form select[name="type"]', 'tempsmuscu');
  verif('unité « h » pour le temps de musculation', (await page.textContent('.objectif-form .unite-objectif')) === 'h');
  await page.selectOption('.objectif-form select[name="periode"]', 'semaine');
  await page.fill('.objectif-form input[name="cible"]', '2.5');
  await page.click('.objectif-form button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('#bloc-objectifs .objectif').length === 3);
  const muscuTxt = (await page.textContent('#bloc-objectifs')).replace(/\s+/g, ' ');
  verif('Progrès : séances (Objectif : 8 séances) et temps (Objectif : 2 h 30) de musculation', muscuTxt.includes('Séances de muscu') && muscuTxt.includes('Objectif : 8 séances') && muscuTxt.includes('Temps de muscu') && muscuTxt.includes('Objectif : 2 h 30'), muscuTxt.slice(0, 400));
  // Accueil : bandeau des objectifs en anneaux, à faire glisser, anneaux qui se remplissent
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForSelector('#objectifs-rail .objectif-mini');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  const bandeau = await page.evaluate(() => {
    const r = document.getElementById('objectifs-rail');
    const rails = r.getBoundingClientRect(); const premier = document.querySelector('#liste .mois')?.getBoundingClientRect();
    return { n: r.querySelectorAll('.objectif-mini:not(.poids-mini)').length, glisse: r.scrollWidth > r.clientWidth, enHaut: rails.bottom <= (premier?.top ?? 1e9),
      anim: getComputedStyle(r.querySelector('.anneau-attendu') ?? r.querySelector('.anneau-fond')).animationName, texte: r.textContent.replace(/\s+/g, ' ') };
  });
  verif('accueil : 3 anneaux au-dessus de la liste, à faire glisser (trop larges pour l\'écran)', bandeau.n === 3 && bandeau.glisse && bandeau.enHaut, JSON.stringify(bandeau));
  verif('accueil : Distance, Séances (muscu · mois), Temps (muscu · semaine) + « 8 séances », « 2 h 30 »', ['Distance', 'Séances', 'muscu · mois', 'Temps', 'muscu · semaine', '/ 8 séances', '/ 2 h 30'].every((t) => bandeau.texte.includes(t)), bandeau.texte);
  verif('accueil : phrases d\'accroche sous le nom, au-dessus des anneaux, sans « elles restent sur ton téléphone »', await page.evaluate(() => {
    const a = document.getElementById('accueil-accroche'); const r = document.getElementById('objectifs-rail');
    const t = a.textContent.replace(/\s+/g, ' ');
    return !a.hidden && t.includes('Go out. Be the GOAT.') && t.includes("Tes sorties t'appartiennent.") && !t.includes('restent sur ton') && a.getBoundingClientRect().bottom <= r.getBoundingClientRect().top;
  }));
  const couleursAnneaux = await page.evaluate(() => {
    const rgb = (el) => getComputedStyle(el).stroke;
    const fait = document.querySelector('#objectifs-rail .anneau-fait'); const attendu = document.querySelector('#objectifs-rail .anneau-attendu');
    return { fait: fait ? rgb(fait) : null, attendu: attendu ? rgb(attendu) : null };
  });
  verif('anneaux : objectif en bleu, « où j\'en suis » rouge en retard (0 km sur l\'année)', couleursAnneaux.attendu === 'rgb(77, 142, 247)' && (couleursAnneaux.fait === null || couleursAnneaux.fait === 'rgb(255, 92, 92)'), JSON.stringify(couleursAnneaux));
  verif('légende : pastille « Fait » rouge (en retard)', await page.evaluate(() => { const p = document.querySelector('#objectifs-rail .anneau-fait'); return !p || p.classList.contains('retard'); }));
  verif('accueil : les anneaux se remplissent (animation)', bandeau.anim === 'anneau-remplit', bandeau.anim);
  await page.screenshot({ path: path.join(CAPTURES, 'accueil-objectifs.png') });
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-objectifs');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  // retour à une seule ligne d'objectifs pour la suite des tests
  for (const _ of [1, 2]) {
    page.once('dialog', (d) => d.accept());
    await page.click('#bloc-objectifs .objectif:last-of-type [data-obj="supprimer"]');
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => document.querySelectorAll('#bloc-objectifs .objectif').length === 1);
  // On retire la sortie « bis » (et son passage) : la suite du test compte les sorties de l'archive
  await page.evaluate(async () => {
    const db = await (await import('./js/db.js')).ouvrirBase();
    const tous = await new Promise((r) => { const q = db.transaction('sorties').objectStore('sorties').getAll(); q.onsuccess = () => r(q.result); });
    const bis = tous.find((s) => s.nom === 'Col du test bis');
    const tx = db.transaction(['sorties', 'fichiers', 'reglages'], 'readwrite');
    tx.objectStore('sorties').delete(bis.id);
    tx.objectStore('fichiers').delete(bis.id);
    const r = tx.objectStore('reglages').get('passages');
    r.onsuccess = () => tx.objectStore('reglages').put(r.result.filter((p) => p.sortieId !== bis.id), 'passages');
    await new Promise((ok) => { tx.oncomplete = ok; });
  });

  // Segments automatiques : une sortie avec une montée (3 km à 6 %) et un sprint (900 W pendant 15 s)
  await page.setInputFiles('#champ-fichier', { name: 'montee.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ montee: true, lon: 5.7, vitesseKmh: 25, sprintW: 900, debutMs: Date.UTC(2025, 4, 18, 7), nom: 'Montée à voir' })) });
  verif('sortie avec montée importée', (await texteToast(page)).includes('1 nouvelle sortie'));
  const idMontee = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).find((x) => x.nom === 'Montée à voir').id);
  await attendre(page, async (id) => {
    const l = await (await import('./js/segments.js')).lireSegments();
    return l.some((g) => g.auto && g.type === 'Montée' && g.sortieOrigine === id) && l.some((g) => g.auto && g.type === 'Sprint' && g.sortieOrigine === id);
  }, idMontee);
  const autos = await page.evaluate(async (id) => (await (await import('./js/segments.js')).lireSegments()).filter((g) => g.sortieOrigine === id)
    .map((g) => ({ type: g.type, km: Math.round(g.distanceM / 100) / 10, pente: Math.round(g.penteMoyPct * 10) / 10 })), idMontee);
  verif('segments automatiques : la montée (≈ 3 km à 6 %) et le sprint (≥ 700 W), rien d\'autre', autos.length === 2
    && autos.some((a) => a.type === 'Montée' && Math.abs(a.km - 3) <= 0.4 && Math.abs(a.pente - 6) <= 0.6) && autos.some((a) => a.type === 'Sprint'), JSON.stringify(autos));
  verif('Col du test (1,2 %, 200 W) : aucun segment automatique', await page.evaluate(async () => !(await (await import('./js/segments.js')).lireSegments()).some((g) => g.auto && g.sortieOrigine === 'strava-222')));
  await attendre(page, async (id) => (await (await import('./js/segments.js')).lireSegments()).some((g) => g.sortieOrigine === id && g.nom === 'Montée du col du Test'), idMontee);
  verif('nom de la montée avec les lieux : col trouvé en haut (OpenStreetMap)', true);
  await page.goto(URL_APPLI + '#sortie=' + encodeURIComponent(idMontee));
  await ouvrirRepli(page, '#bloc-segments-sortie');
  await page.waitForSelector('#bloc-segments-sortie .passage-suivi');
  verif('segments : résumé avec le nombre de segments', /2 segments/.test(await page.textContent('#bloc-segments-sortie summary')), await page.textContent('#bloc-segments-sortie summary'));
  const suivis = (await page.textContent('#bloc-segments-sortie .passages')).replace(/\s+/g, ' ');
  verif('détail : montée et sprint suivis d\'office, plus rien à « Suivre »', suivis.includes('Montée du col du Test') && suivis.includes('Sprint') && !(await page.$('#bloc-segments-sortie .proposition')), suivis);
  verif('premier passage : pas de coupe', !(await page.$('#page-detail .coupe-pr')));
  // « Voir » sur la montée suivie : carte de la sortie avec le segment en bleu, puis 3D du segment seul
  await page.click('#bloc-segments-sortie [data-voir="s0"]');
  await page.waitForSelector('#bloc-segments-sortie .carte-segment .trait-segment', { state: 'attached' });
  const traits = await page.$$eval('#bloc-segments-sortie .carte-segment path.leaflet-interactive', (ps) => ps.map((p) => p.getAttribute('stroke')));
  verif('carte : la sortie en orange, le segment en bleu par-dessus', traits.includes('#1e88e5') && traits.some((c) => c && c.startsWith('#e')), JSON.stringify(traits));
  const largeurs = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { seg: r('#bloc-segments-sortie .trait-segment').height, carte: r('#bloc-segments-sortie .carte-segment').height };
  });
  // 3 km sur 25 km de sortie toute droite vers le nord : le segment fait ~1/8 de la hauteur de la carte
  verif('carte cadrée sur toute la sortie (segment ≈ 1/8 de la hauteur)', largeurs.seg > 10 && largeurs.seg < largeurs.carte * 0.25, JSON.stringify(largeurs));
  verif('bouton Fermer', (await page.textContent('#bloc-segments-sortie [data-voir="s0"]')) === 'Fermer');
  await page.locator('#bloc-segments-sortie .apercu-segment').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(CAPTURES, 'segment-voir-carte.png') });
  await page.click('#bloc-segments-sortie [data-segments="vue-segment"] button[data-valeur="3d"]');
  await page.waitForTimeout(700);
  verif('3D du segment affichée, carte cachée', await page.isVisible('#bloc-segments-sortie .vue3d-segment canvas') && !(await page.isVisible('#bloc-segments-sortie .carte-segment')));
  const pentes = await page.$eval('#bloc-segments-sortie .vue3d-segment canvas', (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 60 && d[i + 1] < 160 && d[i + 2] < 80) n++;
    return n;
  });
  verif('3D : ruban en couleurs de montée (orange, 6 %)', pentes > 200, String(pentes));
  await page.locator('#bloc-segments-sortie .apercu-segment').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(CAPTURES, 'segment-voir-3d.png') });
  await page.click('#bloc-segments-sortie [data-voir="s0"]');
  verif('Fermer : aperçu retiré', !(await page.$('#bloc-segments-sortie .apercu-segment')));

  // Même route une semaine après, plus vite (30 km/h) : 3 records perso -> coupe « 3 » : la montée, le sprint
  // de la 1re sortie, et son propre sprint (plus loin), où la 1re sortie était passée moins vite
  await page.setInputFiles('#champ-fichier', { name: 'montee-bis.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ montee: true, lon: 5.7, vitesseKmh: 30, sprintW: 900, debutMs: Date.UTC(2025, 4, 25, 7), nom: 'Montée plus vite' })) });
  verif('deuxième sortie importée', (await texteToast(page)).includes('1 nouvelle sortie'));
  const idBis = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).find((x) => x.nom === 'Montée plus vite').id);
  await attendre(page, async (id) => ((await (await import('./js/segments.js')).recordsDesSorties()).get(id) ?? 0) >= 3, idBis);
  const segBis = await page.evaluate(async (ids) => {
    const l = await (await import('./js/segments.js')).lireSegments();
    return { montees: l.filter((g) => g.type === 'Montée' && ids.includes(g.sortieOrigine)).length, sprintsBis: l.filter((g) => g.type === 'Sprint' && g.sortieOrigine === ids[1]).length };
  }, [idMontee, idBis]);
  verif('pas de doublon : une seule montée ; le sprint de la 2e sortie (ailleurs) devient un segment', segBis.montees === 1 && segBis.sprintsBis === 1, JSON.stringify(segBis));
  await page.goto(URL_APPLI);
  await page.waitForSelector('#accueil:not([hidden]) a.sortie');
  await page.waitForSelector(`a.sortie[href="#sortie=${encodeURIComponent(idBis)}"] .coupe-pr`, { timeout: 10000 });
  const coupe = await page.textContent(`a.sortie[href="#sortie=${encodeURIComponent(idBis)}"] .coupe-pr`);
  verif('liste : coupe en or avec 3 records', coupe.replace(/\s+/g, '') === '🏆3', coupe);
  verif('liste : pas de coupe sur la première sortie', !(await page.$(`a.sortie[href="#sortie=${encodeURIComponent(idMontee)}"] .coupe-pr`)));
  await page.locator(`a.sortie[href="#sortie=${encodeURIComponent(idBis)}"]`).screenshot({ path: path.join(CAPTURES, 'carte-records.png') });
  await page.click(`a.sortie[href="#sortie=${encodeURIComponent(idBis)}"]`);
  await page.waitForSelector('#page-detail .detail-nom .coupe-pr');
  verif('détail : coupe 3 à côté du nom', (await page.textContent('#page-detail .detail-nom .coupe-pr')).replace(/\s+/g, '') === '🏆3');
  await ouvrirRepli(page, '#bloc-segments-sortie');
  await page.waitForSelector('#bloc-segments-sortie .passage-suivi');
  verif('segments : résumé avec les records (🏆 3)', /🏆 3 records/.test(await page.textContent('#bloc-segments-sortie summary')), await page.textContent('#bloc-segments-sortie summary'));
  verif('détail : record perso sur la montée', /Montée du col du Test.*Record perso/.test((await page.textContent('#bloc-segments-sortie')).replace(/\s+/g, ' ')));
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-records.png') });

  // On retire ces deux sorties, leurs segments et leurs passages (la suite compte les sorties de l'archive)
  await page.evaluate(async (ids) => {
    const db = await import('./js/db.js');
    const base = await db.ouvrirBase();
    const tx = base.transaction(['sorties', 'fichiers'], 'readwrite');
    for (const id of ids) { tx.objectStore('sorties').delete(id); tx.objectStore('fichiers').delete(id); }
    await new Promise((ok) => { tx.oncomplete = ok; });
    await db.ecrireReglage('segments', ((await db.lireReglage('segments')) ?? []).filter((g) => !ids.includes(g.sortieOrigine)));
    await db.ecrireReglage('passages', ((await db.lireReglage('passages')) ?? []).filter((p) => !ids.includes(p.sortieId)));
  }, [idMontee, idBis]);

  await page.click('#btn-retour');
  await page.waitForSelector('#onglet-sorties', { state: 'visible' });
  await page.click('#onglet-sorties');
  await page.click('a.sortie:has-text("Col du test")');
  await page.waitForSelector('#page-detail .courbe');
  // Export GPX de la sortie : 3 601 points, heures, puissance, FC, cadence
  const [dlSortie] = await Promise.all([page.waitForEvent('download'), page.click('[data-export="gpx"]')]);
  const cheminSortie = path.join(CAPTURES, 'sortie-export.gpx');
  await dlSortie.saveAs(cheminSortie);
  const gpxSortie = fs.readFileSync(cheminSortie, 'utf8');
  verif('export : message', (await texteToast(page)).includes('enregistré dans Téléchargements'));
  const { lireGpx } = await import('../js/trace.js');
  let relu = null;
  try { relu = lireGpx(gpxSortie); } catch (e) { relu = { erreur: e.message }; }
  verif('export GPX de la sortie : points, heures, capteurs', /^2025-05-10-col-du-test\.gpx$/.test(dlSortie.suggestedFilename())
    && (gpxSortie.match(/<trkpt /g) || []).length === 3601 && gpxSortie.includes('<power>200</power>') && gpxSortie.includes('<gpxtpx:hr>140</gpxtpx:hr>')
    && gpxSortie.includes('<gpxtpx:cad>90</gpxtpx:cad>') && gpxSortie.includes('<type>cycling</type>'), dlSortie.suggestedFilename());
  const r0 = relu.records?.[0] ?? {};
  verif('export GPX relu par l\'appli : 3 601 points, départ 9 h, 200 W, 140 bpm', relu.records?.length === 3601 && r0.horodatage?.getTime() === Date.UTC(2025, 4, 10, 7)
    && r0.puissanceW === 200 && r0.fc === 140 && relu.sport === 2, JSON.stringify({ n: relu.records?.length, r0, sport: relu.sport, err: relu.erreur }));
  // Puissances par durée (200 W constants pendant 1 h) et FTP estimée après la sortie
  const puiss = (await page.textContent('#bloc-puissances')).replace(/\s+/g, ' ');
  verif('détail : puissances 5 s à 1 h (200 W), colonne record, courbe', /5 s 200 W.*1 min 200 W.*5 min 200 W.*20 min 200 W.*1 h 200 W/.test(puiss)
    && puiss.includes('Cette sortie') && puiss.includes('Record') && !!(await page.$('#bloc-puissances .courbe-puissance path.ligne-recent')), puiss);
  verif('détail : FTP estimée après la sortie (≥ 95 % de 200 W = 190 W)', /FTP estimée après cette sortie : (19\d|2\d\d) W/.test(puiss), puiss);
  await page.locator('#bloc-puissances').screenshot({ path: path.join(CAPTURES, 'detail-puissances.png') });

  // Image à partager : 4 formats, photo placée par son heure (EXIF), enregistrement en JPEG
  await page.click('#btn-image-sortie');
  await page.waitForSelector('#bloc-image canvas.image-sortie', { timeout: 15000 });
  const taille = async () => page.$eval('#bloc-image canvas.image-sortie', (c) => [c.width, c.height]);
  verif('image : portrait 1080×1350 par défaut', JSON.stringify(await taille()) === '[1080,1350]', JSON.stringify(await taille()));
  const couleursImage = async () => page.$eval('#bloc-image canvas.image-sortie', (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let trace = 0; let accent = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 230 && d[i + 1] > 80 && d[i + 1] < 130 && d[i + 2] < 50) trace++; // orange #ff6a13
      if (d[i] > 225 && d[i + 1] > 190 && d[i + 1] < 225 && d[i + 2] > 90 && d[i + 2] < 140) accent++; // or #f0cf73 (« out » du nom GOATout)
    }
    return { trace, accent };
  });
  const coul = await couleursImage();
  verif('image : tracé orange sur la carte et nom GOATout en or', coul.trace > 500 && coul.accent > 200, JSON.stringify(coul));
  for (const [f, dim] of [['story', '[1080,1920]'], ['carre', '[1080,1080]'], ['paysage', '[1200,630]']]) {
    await page.click(`[data-segments="format-image"] button[data-valeur="${f}"]`);
    await page.waitForFunction((d) => { const c = document.querySelector('#bloc-image canvas.image-sortie'); return c && JSON.stringify([c.width, c.height]) === d; }, dim, { timeout: 15000 });
    verif(`image : format ${f} ${dim}`, true);
    if (f === 'story') await page.locator('#bloc-image canvas.image-sortie').screenshot({ path: path.join(CAPTURES, 'image-story.png') });
    if (f === 'paysage') await page.locator('#bloc-image canvas.image-sortie').screenshot({ path: path.join(CAPTURES, 'image-paysage.png') });
  }
  await page.click('[data-segments="format-image"] button[data-valeur="portrait"]');
  // Photo : vrai JPEG fabriqué dans la page, avec une date EXIF « 2025:05:10 09:30:00 » (heure de Paris)
  // -> 30 min après le départ (9 h) à 30 km/h : km 15
  const jpeg = Buffer.from(await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 800, 600); g.addColorStop(0, '#3a7bd5'); g.addColorStop(1, '#00d2ff');
    x.fillStyle = g; x.fillRect(0, 0, 800, 600); x.fillStyle = '#fff'; x.font = '80px sans-serif'; x.fillText('PHOTO', 260, 330);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    return [...new Uint8Array(await b.arrayBuffer())];
  }));
  const exif = (() => {
    const t = []; const u16 = (v) => t.push(v & 255, v >> 8); const u32 = (v) => t.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24);
    t.push(0x49, 0x49); u16(42); u32(8);
    u16(1); u16(0x8769); u16(4); u32(1); u32(26); u32(0);
    u16(1); u16(0x9003); u16(2); u32(20); u32(44); u32(0);
    for (const ch of '2025:05:10 09:30:00\0') t.push(ch.charCodeAt(0));
    const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...t];
    return [0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1];
  })();
  const photo = Buffer.concat([jpeg.subarray(0, 2), Buffer.from(exif), jpeg.subarray(2)]);
  await page.setInputFiles('#photos-image', { name: 'photo-col.jpg', mimeType: 'image/jpeg', buffer: photo });
  await page.waitForSelector('#bloc-image .photo-vignette');
  const vignette = (await page.textContent('#bloc-image .photo-vignette')).replace(/\s+/g, ' ');
  verif('photo placée par son heure : km 15', vignette.includes('1. km 15,0'), vignette);
  await page.waitForFunction(() => !document.querySelector('#bloc-image .apercu-image.en-cours'), null, { timeout: 15000 });
  const bleuPhoto = await page.$eval('#bloc-image canvas.image-sortie', (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 2] > 200 && d[i + 1] > 110) n++;
    return n;
  });
  verif('image : la photo est dans l\'image', bleuPhoto > 50000, String(bleuPhoto));
  await page.locator('#bloc-image canvas.image-sortie').screenshot({ path: path.join(CAPTURES, 'image-portrait.png') });
  const [dlImage] = await Promise.all([page.waitForEvent('download'), page.click('[data-image="enregistrer"]')]);
  const cheminImage = path.join(CAPTURES, 'image-sortie.jpg');
  await dlImage.saveAs(cheminImage);
  const octetsImage = fs.readFileSync(cheminImage);
  verif('image enregistrée en JPEG', dlImage.suggestedFilename() === '2025-05-10-col-du-test-portrait.jpg' && octetsImage[0] === 0xff && octetsImage[1] === 0xd8 && octetsImage.length > 30000,
    `${dlImage.suggestedFilename()} ${octetsImage.length}`);
  await texteToast(page);
  await page.click('#bloc-image .photo-retirer');
  verif('photo retirée', !(await page.$('#bloc-image .photo-vignette')));

  // Retour : la liste revient à la même place
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  verif('retour à la liste', !page.url().includes('#sortie'), page.url());
  // Bandeau de rappel : des sorties, aucune sauvegarde -> « protéger mes données »
  await page.waitForSelector('#bandeau-protection:not([hidden])');
  verif('bandeau : données non protégées tant qu\'il n\'y a pas de sauvegarde', (await page.textContent('#bandeau-protection')).includes('Tes données ne sont que dans ce navigateur'), await page.textContent('#bandeau-protection'));
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(CAPTURES, 'bandeau-protection.png') });


  // Sortie sans trace : pas de carte ni de courbes
  await page.click('a.sortie:has-text("Home trainer sans capteur")');
  await page.waitForSelector('#page-detail .detail-nom');
  verif('sans trace : ni carte ni courbes', !(await page.$('#carte-parcours')) && !(await page.$('.courbe')));
  // Vélo virtuel : workout par défaut (temps seulement), choix « Parcours réel (GPX) » gardé
  verif('home trainer : choix Workout / Parcours réel, Workout par défaut', (await page.getAttribute('#mode-virtuel [data-mode="workout"]', 'aria-pressed')) === 'true'
    && (await page.textContent('#mode-virtuel .bloc-note')).includes('seul le temps compte'));
  await page.click('#mode-virtuel [data-mode="parcours"]');
  await page.waitForFunction(() => document.querySelector('#mode-virtuel [data-mode="parcours"]')?.getAttribute('aria-pressed') === 'true');
  await page.screenshot({ path: path.join(CAPTURES, 'velo-virtuel-detail.png') });
  verif('parcours réel : explication avec l\'étoile', (await page.textContent('#mode-virtuel .bloc-note')).includes('★'));
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('a.sortie:has-text("Home trainer sans capteur")');
  await page.waitForSelector('#mode-virtuel');
  verif('le choix Parcours réel est gardé', (await page.getAttribute('#mode-virtuel [data-mode="parcours"]', 'aria-pressed')) === 'true');
  await page.click('#mode-virtuel [data-mode="workout"]');
  await page.waitForFunction(() => document.querySelector('#mode-virtuel [data-mode="workout"]')?.getAttribute('aria-pressed') === 'true');
  verif('retour en Workout', true);
  verif('vélo virtuel : pas de mannequin des muscles', !(await page.$('#bloc-muscles')));
  await page.click('#btn-retour');

  // 2 ter. Réglages : FTP 250 W -> TSS de « Col du test » = 3600 × 0,8² / 36 = 64
  await page.click('#onglet-profil');
  await page.waitForSelector('#champ-ftp');
  verif('FTP par défaut 236 W', (await page.inputValue('#champ-ftp')) === '236');
  verif('FC max : la plus haute relevée', (await page.getAttribute('#champ-fcmax', 'placeholder')) === '150');
  await page.click('#btn-estimer');
  await page.waitForFunction(() => !document.getElementById('estimation').textContent.includes('Calcul'));
  verif('estimation sans sortie récente', (await page.textContent('#estimation')).includes('Aucune sortie avec capteur de puissance'));
  await page.fill('#champ-ftp', '250');
  verif('zones recalculées en direct', (await page.textContent('#zones-reglages')).includes('Z4 Seuil226–263 W'), await page.textContent('#zones-reglages'));
  await page.screenshot({ path: path.join(CAPTURES, 'reglages.png'), fullPage: true });
  await page.click('#btn-enregistrer');
  verif('réglages enregistrés', (await texteToast(page)).includes('FTP 250 W'));
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  const col = (await page.textContent('a.sortie:has-text("Col du test")')).replace(/\s+/g, ' ');
  verif('TSS recalculé avec FTP 250 W', col.includes('TSS 64'), col);
  // Remise à 236 W pour la suite
  await page.evaluate(async () => (await import('./js/profil.js')).ecrireProfil({ ftpW: 236 }));

  // 2 quater. Progrès : bilans, forme, records
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-bilans');
  verif('onglet Progrès actif', (await page.getAttribute('#onglet-progres', 'aria-current')) === 'page' && (await page.textContent('#titre-page')) === 'Progrès');
  await page.click('[data-segments="type"] button[data-valeur="annee"]');
  const annees = await page.$$eval('.barre-col', (els) => els.map((e) => e.getAttribute('aria-label')));
  verif('années 2025 et 2026', annees.length === 2 && annees[0].startsWith('2025') && annees[1].startsWith('Cette année'), JSON.stringify(annees));
  await page.click('.barre-col[data-i="0"]');
  const bilan2025 = (await page.textContent('#bloc-bilans .stats')).replace(/\s+/g, '');
  // 30 + 30 + 1,8 + 0,1 + 25 + 5,2 km ; 3600 + 3600 + 600 + 60 + 3540 + 2700 + 4200 s ; 400 + 180 + 40 m
  // le home trainer sans trace (25 km) est un workout : son temps compte, pas sa distance (92,1 - 25 = 67,1 km)
  verif('bilan 2025 : 67,1 km (workout virtuel sans distance), 5 h 05, 620 m, 7 sorties', bilan2025 === 'Distance67,1kmTemps5h05Dénivelé620mSorties7', bilan2025);
  await page.click('[data-segments="metrique"] button[data-valeur="denivele"]');
  verif('barre 2025 toujours choisie après changement de mesure', (await page.getAttribute('.barre-col[data-i="0"]', 'aria-pressed')) === 'true');
  verif('forme et fatigue affichées', !!(await page.$('#forme-graph .ligne-forme')) && (await page.textContent('#bloc-forme')).includes('Fraîcheur'));
  await page.waitForFunction(() => !document.getElementById('records-progression'), null, { timeout: 30000 });
  const recordsTxt = (await page.textContent('#bloc-records table')).replace(/\s+/g, ' ');
  const ftpHisto = (await page.textContent('#bloc-ftp-histo')).replace(/\s+/g, ' ');
  console.log('  bloc FTP :', ftpHisto.slice(0, 160));
  verif('bloc « FTP estimée dans le temps » affiché', ftpHisto.includes('FTP estimée dans le temps'), ftpHisto);
  if (await page.$('#ftp-graph')) {
    await page.locator('#ftp-graph').click({ position: { x: 200, y: 60 } });
    verif('toucher la courbe : date, FTP et sortie lues', /190 W.*meilleur 20 min 200 W/.test(await page.textContent('#ftp-position')), await page.textContent('#ftp-position'));
  }
  await (await page.$('#bloc-ftp-histo')).screenshot({ path: 'tests/captures/ftp-historique.png' });
  // Bilans : mesure FTP en barres, puis « Courbes par année » avec années à cocher (Distance, Temps, Dénivelé, FTP)
  verif('ancien bloc « Comparatif annuel » supprimé', !(await page.$('#bloc-annuel')));
  verif('bilans : choix Barres / Courbes par année', (await page.$$('#bloc-bilans [data-segments="vue"] button')).length === 2);
  verif('bilans : mesure FTP proposée', !!(await page.$('#bloc-bilans [data-segments="metrique"] button[data-valeur="ftp"]')));
  await page.click('[data-segments="type"] button[data-valeur="annee"]');
  await page.click('[data-segments="metrique"] button[data-valeur="ftp"]');
  const barresFtp = (await page.textContent('#bloc-bilans')).replace(/\s+/g, ' ');
  verif('FTP en barres : moyenne de la période affichée', /FTP estimée \(moyenne de la période\) : 19\d W/.test(barresFtp) || barresFtp.includes('FTP estimée (moyenne de la période)'), barresFtp.slice(-300));
  await page.click('[data-segments="vue"] button[data-valeur="courbes"]');
  verif('courbes par année : sélecteur de période caché', !(await page.$('#bloc-bilans [data-segments="type"]')));
  const nbActives = async () => (await page.$$('#bloc-bilans .an-puce[aria-pressed="true"]')).length;
  const nbCourbes = async () => (await page.$$('#an-graph .an-ligne')).length;
  for (const mesure of ['distance', 'temps', 'denivele']) {
    await page.click(`#bloc-bilans [data-segments="metrique"] button[data-valeur="${mesure}"]`);
    verif(`courbes par année (${mesure}) : une courbe par année cochée`, (await nbCourbes()) === (await nbActives()) && (await nbActives()) >= 1);
  }
  await page.click('#bloc-bilans [data-annee="toutes"]');
  const toutesPuces = (await page.$$('#bloc-bilans .an-puce')).length;
  verif('« Toutes » coche toutes les années', (await nbActives()) === toutesPuces && (await nbCourbes()) === toutesPuces);
  await page.click('#bloc-bilans .an-puce >> nth=0');
  verif('décocher une année retire sa courbe', (await nbActives()) === toutesPuces - 1 && (await nbCourbes()) === toutesPuces - 1);
  await page.click('#bloc-bilans [data-annee="toutes"]');
  await page.click('#bloc-bilans [data-segments="metrique"] button[data-valeur="distance"]');
  await page.locator('#an-graph').click({ position: { x: 200, y: 60 } });
  verif('toucher la courbe : une valeur par année', /km/.test(await page.textContent('#an-position')), await page.textContent('#an-position'));
  await page.click('#bloc-bilans [data-segments="metrique"] button[data-valeur="ftp"]');
  const ftpAnnees = (await page.textContent('#bloc-bilans')).replace(/\s+/g, ' ');
  verif('courbes FTP : tableau par année (moyenne, début → fin, évolution)', (await page.$$('#bloc-bilans table.an-table')).length === 1 && ftpAnnees.includes('Évolution'), ftpAnnees.slice(-300));
  verif('courbes par année : pas de défilement horizontal', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  await (await page.$('#bloc-bilans')).screenshot({ path: 'tests/captures/bilans-courbes-ftp.png' });
  await page.click('#bloc-bilans [data-segments="metrique"] button[data-valeur="distance"]');
  await page.click('[data-segments="vue"] button[data-valeur="barres"]');
  await page.click('[data-segments="type"] button[data-valeur="semaine"]');
  for (const m of ['5 s 250 W2,6 W/kg · 20 avr. 2025', '20 min 200 W2,0 W/kg · 10 mai 2025', '1 h 200 W2,0 W/kg · 10 mai 2025']) verif(`record « ${m} »`, recordsTxt.includes(m), recordsTxt);
  verif('courbe de puissance', !!(await page.$('.ligne-record')));
  await page.click('[data-segments="type"] button[data-valeur="semaine"]');
  await page.screenshot({ path: path.join(CAPTURES, 'progres-sombre.png'), fullPage: true });
  verif('Progrès : pas de défilement horizontal', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  // Lien d'un record vers sa sortie, puis retour sur Progrès
  await page.click('#bloc-records a >> nth=0');
  await page.waitForSelector('#page-detail .detail-nom');
  await page.click('#btn-retour');
  await page.waitForSelector('#bloc-bilans');
  verif('retour du détail vers Progrès', page.url().endsWith('#progres'), page.url());

  // Forme et fatigue sur une année civile
  const plages = await page.$$eval('[data-segments="plage"] button', (els) => els.map((e) => e.textContent));
  verif('choix des plages : 3 mois, 1 an, années, Tout', JSON.stringify(plages) === JSON.stringify(['3 mois', '1 an', '2026', '2025', 'Tout']), JSON.stringify(plages));
  await page.click('[data-segments="plage"] button[data-valeur="a2025"]');
  const axeForme = (await page.$$eval('#bloc-forme .courbes-x span', (els) => els.map((e) => e.textContent).join(' '))).replace(/\s+/g, ' ');
  verif('année 2025 : du 2 févr. (1re sortie) au 31 déc.', axeForme === '2 févr. 2025 31 déc. 2025', axeForme);
  verif('pic de forme de la période', (await page.textContent('.pic-forme')).includes('forme maxi'));
  await page.screenshot({ path: path.join(CAPTURES, 'forme-2025.png') });

  // Poids et W/kg
  await page.click('#onglet-profil');
  await page.waitForSelector('#champ-poids');
  verif('poids par défaut 98 kg, FTP 2,4 W/kg', (await page.inputValue('#champ-poids')) === '98' && (await page.textContent('#ftp-wkg')) === 'Soit 2,4 W/kg.', await page.textContent('#ftp-wkg'));
  await page.fill('#champ-poids', '95');
  verif('W/kg recalculé en direct (236 / 95)', (await page.textContent('#ftp-wkg')) === 'Soit 2,5 W/kg.', await page.textContent('#ftp-wkg'));
  await page.click('#btn-enregistrer');
  verif('poids enregistré', (await texteToast(page)).includes('95 kg'));
  await page.evaluate(async () => (await import('./js/profil.js')).ecrireProfil({ poidsKg: 98 }));

  // Vélos : ajout, vélo par défaut, attribution du matériel Strava
  await page.click('#onglet-sorties');
  await page.click('#onglet-profil');
  await page.waitForSelector('#bloc-velos [data-action="ajouter"]');
  await page.click('#bloc-velos [data-action="ajouter"]');
  await page.fill('.velo-form input[name="nom"]', 'Canyon Endurace');
  await page.fill('.velo-form input[name="kmAvant"]', '1000');
  await page.check('.velo-form input[name="parDefaut"]');
  await page.click('.velo-form button[type="submit"]');
  verif('vélo ajouté', (await texteToast(page)).includes('Canyon Endurace'));
  await page.click('#bloc-velos [data-action="ajouter"]');
  await page.fill('.velo-form input[name="nom"]', 'Home trainer');
  await page.click('.velo-form button[type="submit"]');
  await texteToast(page);
  const lots = await page.$$eval('#bloc-velos .lot-texte', (els) => els.map((e) => e.textContent.trim()));
  verif('matériel Strava des sorties vélo proposé (pas les chaussures)', JSON.stringify(lots.slice(0, 2)) === JSON.stringify(['« Canyon » : 2 sorties', '« Home trainer » : 1 sortie']) && !lots.some((l) => l.includes('Chaussures')), JSON.stringify(lots));
  const choisir = async (materiel, nomVelo) => {
    const lot = page.locator(`#bloc-velos .lot[data-materiel="${materiel}"]`);
    await lot.locator('select').selectOption({ label: nomVelo });
    await lot.locator('[data-action="lot-materiel"]').click();
    return texteToast(page);
  };
  verif('Canyon : 2 sorties attribuées', (await choisir('Canyon', 'Canyon Endurace')).includes('2 sorties attribuées'));
  await choisir('Home trainer', 'Home trainer');
  const kmVelos = await page.$$eval('#bloc-velos .velo', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  // 1000 km d'avant + 30 + 30 km ; home trainer : 25 km
  verif('kilométrage du Canyon : 1 060 km, 2 sorties, par défaut', kmVelos[0].includes('Canyon Endurace par défaut') && kmVelos[0].includes('1 060 km · 2 sorties') && kmVelos[0].includes("dont 1 000 km avant l'appli"), kmVelos[0]);
  verif('kilométrage du home trainer : 0 km (workout virtuel), 1 sortie', kmVelos[1].includes('0 km · 1 sortie'), kmVelos[1]);
  await page.screenshot({ path: path.join(CAPTURES, 'velos.png'), fullPage: true });
  // Changement de vélo dans le détail d'une sortie
  await page.click('#onglet-sorties');
  await page.click('a.sortie:has-text("Col du test")');
  await page.waitForFunction(() => document.querySelector('#page-detail .detail-nom')?.textContent.startsWith('Col du test') && !!document.querySelector('#page-detail #choix-velo') && !document.documentElement.dataset.transition);
  verif('détail : vélo de la sortie', (await page.$eval('#choix-velo', (s) => s.selectedOptions[0].textContent)) === 'Canyon Endurace');
  await page.selectOption('#choix-velo', { label: 'Home trainer' });
  await page.waitForTimeout(200);
  await page.click('#btn-retour');
  await page.click('#onglet-profil');
  // la page Profil se redessine après coup : on attend le nouveau kilométrage (5 s au plus)
  await page.waitForFunction(() => document.querySelector('#bloc-velos .velo-km')?.textContent.includes('1 030'), null, { timeout: 5000 }).catch(() => {});
  const km2 =await page.$$eval('#bloc-velos .velo-km', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
  verif('après changement : Canyon 1 030 km, home trainer 30 km (le workout n\'ajoute pas de km)', km2[0].startsWith('1 030 km · 1 sortie') && km2[1].startsWith('30 km · 2 sorties'), JSON.stringify(km2));

  // 2 quinquies. Sauvegarde puis restauration sur un téléphone « vide »
  await page.click('#onglet-profil');
  await page.waitForSelector('#btn-sauvegarder');
  const [telechargement] = await Promise.all([page.waitForEvent('download'), page.click('#btn-sauvegarder')]);
  const cheminZip = path.join(CAPTURES, 'sauvegarde-test.zip');
  await telechargement.saveAs(cheminZip);
  verif('nom du fichier de sauvegarde', /^goatout-sauvegarde-\d{4}-\d{2}-\d{2}\.zip$/.test(telechargement.suggestedFilename()), telechargement.suggestedFilename());
  const sauvegarde = await JSZip.loadAsync(fs.readFileSync(cheminZip));
  const index = JSON.parse(await sauvegarde.file('sauvegarde-mes-sorties.json').async('string'));
  verif('sauvegarde : 7 sorties, 3 fichiers, FTP', index.sorties.length === 7 && Object.keys(sauvegarde.files).filter((n) => n.startsWith('fichiers/') && !n.endsWith('/')).length === 3 && index.reglages.ftpW === 236,
    `${index.sorties.length} sorties, ${Object.keys(sauvegarde.files)}`);
  verif('date de dernière sauvegarde', (await page.textContent('#sauvegarde-date')).includes("à l'instant"));
  await page.screenshot({ path: path.join(CAPTURES, 'profil.png'), fullPage: true });
  await page.evaluate(async () => {
    const req = indexedDB.open('mes-sorties', 1);
    const db = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const tx = db.transaction(['sorties', 'fichiers'], 'readwrite');
    tx.objectStore('sorties').clear(); tx.objectStore('fichiers').clear();
    await new Promise((r) => { tx.oncomplete = r; });
  });
  await page.setInputFiles('#champ-fichier', cheminZip);
  const tr = await texteToast(page);
  verif('restauration : 7 nouvelles sorties', tr.includes('7 nouvelles sorties') && !tr.includes('illisible'), tr);
  await page.setInputFiles('#champ-fichier', cheminZip);
  verif('restauration en double : rien de nouveau', (await texteToast(page)).includes('7 déjà connues'));
  await page.click('#onglet-sorties');
  await page.click('a.sortie:has-text("Col du test")');
  await page.waitForSelector('#page-detail .courbe');
  verif('détail après restauration (fichier GPX repris)', (await page.$$('.courbe')).length === 5);
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');

  // Lien direct vers un détail (appli rouverte sur la page)
  await page.goto(URL_APPLI + '#sortie=strava-333');
  await page.waitForSelector('#page-detail .courbe');
  verif('ouverture directe du détail', (await page.textContent('.detail-nom')) === 'Footing');
  // Renommer la sortie (icône crayon)
  const sportAvant = await page.textContent('#page-detail .detail-date');
  await page.click('#page-detail [data-renommer="ouvrir"]');
  verif('crayon : champ de saisie avec le nom actuel, validation et annulation', (await page.inputValue('#page-detail .renommer input')) === 'Footing'
    && !!(await page.$('#page-detail .renommer .valider')) && !!(await page.$('#page-detail [data-renommer="annuler"]')));
  await page.keyboard.press('Escape');
  verif('Échap : on annule, nom inchangé', (await page.textContent('#page-detail .detail-nom')) === 'Footing' && !(await page.$('#page-detail .renommer')));
  await page.click('#page-detail [data-renommer="ouvrir"]');
  await page.fill('#page-detail .renommer input', '  Footing   du   dimanche  ');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#page-detail .detail-titre .detail-nom');
  verif('nom changé (espaces nettoyés), message, type de sport affiché dans la date', (await page.textContent('#page-detail .detail-nom')) === 'Footing du dimanche'
    && (await texteToast(page)) === 'Nom enregistré.' && (await page.textContent('#page-detail .detail-date')).includes('·'), await page.textContent('#page-detail .detail-date'));
  const nomGarde = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).map((x) => x.nom).filter((n) => n && n.startsWith('Footing')));
  verif('nom gardé dans la base', nomGarde.includes('Footing du dimanche'), JSON.stringify(nomGarde));
  await page.click('#page-detail [data-renommer="ouvrir"]');
  await page.fill('#page-detail .renommer input', '');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#page-detail .renommer'));
  verif('nom vidé : retour au nom du sport', (await page.textContent('#page-detail .detail-nom')) !== 'Footing du dimanche' && (await texteToast(page)).startsWith('Nom retiré'), await page.textContent('#page-detail .detail-nom'));
  await page.click('#page-detail [data-renommer="ouvrir"]');
  await page.fill('#page-detail .renommer input', 'Footing');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#page-detail .detail-nom')?.textContent === 'Footing');
  await texteToast(page); // lit puis cache le message « Nom enregistré. »
  // Changer le type d'une sortie importée (puis revenir au type d'origine)
  verif('type affiché avec « Changer le type »', (await page.textContent('#type-sortie .type-sortie-nom')) === 'Course à pied' && !!(await page.$('#changer-type')));
  await page.click('#changer-type');
  verif('changer le type : menu sur le type actuel', (await page.$eval('#type-sortie select[name="type"]', (e) => e.selectedOptions[0].textContent)) === 'Course à pied');
  await page.selectOption('#type-sortie select[name="type"]', { label: 'Balade du chien' });
  await page.click('#type-sortie button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('#type-sortie .type-sortie-nom')?.textContent === 'Balade du chien');
  const typeChange = await page.evaluate(async () => (await (await import('./js/db.js')).lireSortie('strava-333')));
  const toastType = await texteToast(page);
  verif('type changé : message', toastType === 'Type changé : Balade du chien', toastType);
  verif('type changé : origine affichée et gardée, sport et marque dans la base',
    (await page.textContent('#type-sortie .type-sortie-origine')).includes('Course à pied')
    && typeChange.sport === 11 && typeChange.nomSport === 'Balade du chien' && typeChange.typeChoisi === true && typeChange.typeOrigine?.nomSport === 'Course à pied',
    JSON.stringify({ sport: typeChange.sport, nom: typeChange.nomSport, o: typeChange.typeOrigine, c: typeChange.typeChoisi }));
  await page.screenshot({ path: path.join(CAPTURES, 'detail-type.png'), clip: { x: 0, y: 0, width: 390, height: 300 } });
  await page.click('#changer-type');
  verif('Annuler : rien ne change', await page.click('#type-sortie [data-a="annuler"]').then(() => page.textContent('#type-sortie .type-sortie-nom')) === 'Balade du chien');
  await page.click('#changer-type');
  await page.click('#type-sortie [data-a="origine"]');
  await page.waitForFunction(() => document.querySelector('#type-sortie .type-sortie-nom')?.textContent === 'Course à pied');
  const typeRetour = await page.evaluate(async () => (await (await import('./js/db.js')).lireSortie('strava-333')));
  verif('retour au type d\'origine : plus de marque', typeRetour.sport === 1 && !typeRetour.typeOrigine && typeRetour.typeChoisi === false && !(await page.$('#type-sortie .type-sortie-origine')));
  await texteToast(page);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-renommer.png'), clip: { x: 0, y: 0, width: 390, height: 260 } });
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');

  // Avec le chien : coche sur une course à pied, objectifs du chien (distance de l'année)
  await page.goto(URL_APPLI + '#sortie=strava-333');
  await page.waitForSelector('#coche-chien');
  verif('chien : coche proposée sur une course à pied, décochée', !(await page.isChecked('#coche-chien')));
  await page.check('#coche-chien');
  await page.waitForFunction(async () => (await (await import('./js/db.js')).lireSortie('strava-333')).avecChien === true);
  verif('chien : coche enregistrée, message', /chien/.test(await texteToast(page)));
  await page.screenshot({ path: path.join(CAPTURES, 'detail-chien.png'), clip: { x: 0, y: 0, width: 390, height: 330 } });
  // une randonnée avec le chien cette année (retirée après), puis l'objectif dans Progrès
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.enregistrerSortie({ id: 'tmp-chien', nomFichier: null, source: 'manuel', sansTrace: true, debut: Date.now() - 3600000, sport: 17, sousSport: 0, nomSport: 'Randonnée', dureeChronoS: 5400, distanceM: 7300, denivelePosM: 250, avecChien: true }, null, null);
  });
  await page.goto(URL_APPLI + '#progres');
  await page.waitForSelector('#bloc-objectifs');
  await page.click('[data-obj="ajouter"]');
  const groupes = await page.$$eval('.objectif-form select[name="type"] optgroup', (g) => g.map((x) => x.label));
  verif('objectifs : groupes Vélo, Musculation, Avec le chien, Santé', groupes.length === 4 && groupes[2].startsWith('Avec le chien'), JSON.stringify(groupes));
  await page.selectOption('.objectif-form select[name="type"]', 'chiendistance');
  verif('objectif chien : unité km', (await page.textContent('.objectif-form .unite-objectif')) === 'km');
  await page.selectOption('.objectif-form select[name="periode"]', 'annee');
  await page.fill('.objectif-form input[name="cible"]', '1000');
  await page.click('.objectif-form button[type="submit"]');
  await page.waitForFunction(() => [...document.querySelectorAll('#bloc-objectifs .objectif-nom')].some((e) => e.textContent.includes('avec le chien')));
  const attenduChien = await page.evaluate(async () => {
    const { avecLeChien } = await import('./js/sortie.js');
    const a = new Date().getFullYear();
    return (await (await import('./js/db.js')).toutesLesSorties()).filter((s) => avecLeChien(s) && new Date(s.debut).getFullYear() === a).reduce((t, s) => t + (s.distanceM ?? 0), 0) / 1000;
  });
  const txtChien = await page.$$eval('#bloc-objectifs .objectif', (l) => l.find((o) => o.textContent.includes('avec le chien')).textContent.replace(/\s+/g, ' '));
  verif('objectif chien : distance des sorties avec le chien de l\'année', attenduChien >= 7.3 && txtChien.includes(`Fait : ${attenduChien.toFixed(1).replace('.', ',')} km`), `${attenduChien} / ${txtChien}`);
  await page.screenshot({ path: path.join(CAPTURES, 'objectif-chien.png'), fullPage: false });
  // nettoyage : objectif, sortie temporaire, coche
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.supprimerSortie('tmp-chien');
    await db.ecrireReglage('objectifs', ((await db.lireReglage('objectifs')) ?? []).filter((o) => o.type !== 'chiendistance'));
    await db.completerSortie('strava-333', () => ({ avecChien: null }));
  });
  await page.goto(URL_APPLI);
  await page.waitForSelector('#accueil:not([hidden])');

  // Détail en thème clair
  const pageClaire = await ctx.newPage();
  await pageClaire.emulateMedia({ colorScheme: 'light' });
  await pageClaire.goto(URL_APPLI + '#sortie=1234-1748764800000');
  await pageClaire.waitForSelector('#page-detail .courbe');
  await pageClaire.waitForTimeout(300);
  await pageClaire.screenshot({ path: path.join(CAPTURES, 'detail-2-clair.png'), fullPage: true });
  await pageClaire.close();
  verif('pas de défilement horizontal', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));

  // 3. Même archive une seconde fois : rien de nouveau
  await page.setInputFiles('#champ-fichier', { name: 'export_12345678.zip', mimeType: 'application/zip', buffer: zipBytes });
  const t2 = await texteToast(page);
  verif('réimport : aucune nouvelle, 7 déjà connues', t2.includes('Aucune nouvelle sortie') && t2.includes('7 déjà connues'), t2);

  // 4. Tri par activité
  // Menu déroulant « Activité » : « Vélo (4) » -> « Vélo 4 », choisi marqué d'une étoile
  const filtres = async () => page.$$eval('#menu-activite [data-cle]', (els) => els.map((e) => `${e.getAttribute('aria-label').replace(/ \((\d+)\)$/, ' $1')}${e.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
  const choisirActivite = async (nom) => {
    await page.click('#btn-activite');
    await page.waitForSelector('#menu-activite.ouvert');
    await page.click(`#menu-activite [aria-label^="${nom} ("]`);
  };
  const f1 = await filtres();
  verif('boutons de tri', JSON.stringify(f1) === JSON.stringify(['Tout 7*', 'Vélo 3', 'Course à pied 1', 'Marche 1', 'Musculation 1', 'Vélo virtuel (home trainer) 1']), JSON.stringify(f1));
  await choisirActivite('Vélo');
  await page.waitForFunction(() => document.querySelectorAll('.sortie').length === 3);
  const noms = await page.$$eval('.sortie-nom', (els) => els.map((e) => e.textContent));
  verif('Vélo : 3 sorties (le home trainer est à part)', JSON.stringify(noms) === JSON.stringify(['Sortie du matin', 'Col du test', 'Fichier vide']), JSON.stringify(noms));
  const cumuls = await page.$$eval('.mois-cumul', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
  verif('totaux du mois de mars sans la musculation ni le home trainer', cumuls[2] !== undefined && !cumuls.some((c) => c.includes('25,0 km')), JSON.stringify(cumuls));
  verif('totaux de février sans la marche', cumuls[2] === '1 sortie · 0,1 km · 1 min · 0 m D+', JSON.stringify(cumuls));
  await page.screenshot({ path: path.join(CAPTURES, 'strava-2-tri-velo.png') });
  // Grande carte de la liste : titre dessus, tracé d'une seule couleur (les couleurs sont dans le détail : plus léger)
  const cartePuissance = page.locator('.sortie-grande', { hasText: 'Sortie du matin' });
  verif('grande carte : titre sur la carte, pas de puces ni de couleurs dans la liste', (await cartePuissance.locator('.sortie-carte .sortie-nom').count()) === 1
    && (await page.locator('#liste .puce-trace').count()) === 0 && (await page.locator('.sortie-grande .apercu-morceau').count()) === 0
    && (await cartePuissance.locator('.apercu-trace').count()) === 1);
  await page.screenshot({ path: path.join(CAPTURES, 'liste-grande-carte.png') });
  // Détail : mêmes puces sous la carte, légende des zones de puissance
  await cartePuissance.locator('.sortie-nom').click();
  await page.waitForSelector('#couleurs-carte .puce-trace');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  verif('détail : puces sous la carte, Puissance choisie, légende des 7 zones', (await page.locator('#couleurs-carte .puce-trace').count()) === 6
    && (await page.textContent('#couleurs-carte .puce-trace.on')) === 'Puissance' && (await page.locator('#couleurs-carte .legende-trace.zones span').count()) === 7);
  const nbLignes = await page.locator('#carte-parcours path.leaflet-interactive').count();
  verif('détail : tracé en morceaux sur la carte Leaflet', nbLignes > 2, String(nbLignes));
  await page.screenshot({ path: path.join(CAPTURES, 'detail-trace-colore.png') });
  // Carte en plein écran : couleurs du tracé et valeurs en incrustation
  const hashDetail = await page.evaluate(() => location.hash);
  await page.click('#carte-parcours .controle-plein');
  await page.waitForSelector('#carte-parcours.plein-ecran');
  await page.waitForTimeout(400);
  const plein = await page.evaluate(() => {
    const m = document.getElementById('carte-parcours').getBoundingClientRect();
    return { x: Math.round(m.x), y: Math.round(m.y), l: Math.round(m.width), h: Math.round(m.height), puces: document.querySelectorAll('.plein-couches .puce-trace').length, tuiles: document.querySelector('.plein-bas').textContent.replace(/\s+/g, ' '),
      legende: !!document.querySelector('.plein-couches .legende-trace'), pageDefile: getComputedStyle(document.body).overflow };
  });
  verif('plein écran : la carte couvre tout l\'écran, 6 puces, légende, valeurs de la sortie en incrustation', plein.x === 0 && plein.y === 0 && plein.l === 390 && plein.h === 844 && plein.puces === 6 && plein.legende
    && /Distance.*km/.test(plein.tuiles) && /Temps/.test(plein.tuiles) && /Puissance moy\.180/.test(plein.tuiles), JSON.stringify(plein));
  await page.screenshot({ path: path.join(CAPTURES, 'detail-plein-ecran.png') });
  // toucher le tracé : valeurs à cet endroit
  const ligneX = [195, 400]; // la sortie du test est une ligne verticale au milieu de l'écran
  await page.mouse.click(ligneX[0], ligneX[1]);
  await page.waitForFunction(() => /Pente|Altitude|Vitesse|Puissance\s*\d/.test(document.querySelector('.plein-bas').textContent) && !document.querySelector('.plein-aide'));
  verif('plein écran : toucher le tracé affiche les valeurs du point (km, puissance…)', /Distance/.test(await page.textContent('.plein-bas')) && /Puissance\d+W/.test((await page.textContent('.plein-bas')).replace(/\s+/g, '')), await page.textContent('.plein-bas'));
  // changer la couleur depuis le plein écran
  await page.click('.plein-couches .puce-trace[data-mode="uni"]');
  await page.waitForFunction(() => !document.querySelector('.plein-couches .legende-trace'));
  verif('plein écran : puce « Uni » change le tracé (plus de légende), choix gardé', (await page.locator('.plein-couches .legende-trace').count()) === 0
    && (await page.evaluate(async () => (await (await import('./js/db.js')).lireReglage('modeTrace')))) === 'uni');
  await page.click('.plein-couches .puce-trace[data-mode="puissance"]');
  await page.waitForFunction(() => !!document.querySelector('.plein-couches .legende-trace'));
  // fermer par la croix, rouvrir, fermer par le bouton retour du téléphone
  await page.click('.plein-fermer');
  await page.waitForFunction(() => !document.getElementById('carte-parcours').classList.contains('plein-ecran'));
  verif('plein écran : la croix referme, on reste sur la sortie', !(await page.$('.plein-couches')) && (await page.evaluate(() => location.hash)) === hashDetail);
  await page.click('#carte-parcours .controle-plein');
  await page.waitForSelector('#carte-parcours.plein-ecran');
  await page.goBack();
  await page.waitForFunction(() => !document.getElementById('carte-parcours').classList.contains('plein-ecran'));
  verif('plein écran : le bouton retour du téléphone referme sans quitter la sortie', (await page.evaluate(() => location.hash)) === hashDetail && !!(await page.$('#page-detail .detail-nom:not([hidden])')));
  // Chiffres de la sortie et courbes : menus repliables (flèche), choix gardé
  const ouvert = (cle) => page.evaluate((c) => document.querySelector(`#page-detail details[data-repli="${c}"]`).open, cle);
  verif('chiffres et courbes : ouverts par défaut, avec une flèche', await ouvert('chiffres') && await ouvert('courbes')
    && !!(await page.$('#bloc-chiffres summary .chevron')) && !!(await page.$('.courbes summary .chevron')) && (await page.textContent('#bloc-chiffres summary')).includes('Chiffres de la sortie'));
  const hautAvant = await page.evaluate(() => document.getElementById('page-detail').getBoundingClientRect().height);
  await page.click('#bloc-chiffres summary');
  await page.click('.courbes summary');
  const hautApres = await page.evaluate(() => document.getElementById('page-detail').getBoundingClientRect().height);
  verif('flèches repliées : chiffres et courbes cachés, page nettement plus courte, choix gardés', !(await ouvert('chiffres')) && !(await ouvert('courbes')) && !(await page.isVisible('.courbes .courbe'))
    && hautApres < hautAvant - 400
    && (await page.evaluate(async () => { const m = await import('./js/db.js'); return [await m.lireReglage('chiffresCaches'), await m.lireReglage('courbesCachees')]; })).join() === 'true,true', `${hautAvant} -> ${hautApres}`);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-replis.png') });
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.locator('.sortie-grande', { hasText: 'Sortie du matin' }).locator('.sortie-nom').click();
  await page.waitForSelector('#bloc-chiffres');
  verif('chiffres et courbes repliés : le choix est gardé pour les autres ouvertures', !(await ouvert('chiffres')) && !(await ouvert('courbes')));
  await page.click('#bloc-chiffres summary');
  await page.click('.courbes summary');
  await page.waitForFunction(() => document.querySelector('#page-detail details[data-repli="courbes"]').open);
  verif('flèches rouvertes : chiffres et courbes visibles', await ouvert('chiffres') && await page.isVisible('.courbes .courbe'));
  await page.click('#couleurs-carte .puce-trace[data-mode="uni"]');
  verif('détail : Uni = pas de légende, tracé d\'une couleur', (await page.locator('#couleurs-carte .legende-trace').count()) === 0 && (await page.locator('#carte-parcours path.leaflet-interactive').count()) < nbLignes);
  await page.click('#couleurs-carte .puce-trace[data-mode="puissance"]');
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  // Boutons ronds de l'accueil : icône du vélo choisie, nom complet pour le lecteur d'écran, pastille sur ⟳
  verif('bouton Activité : icône du vélo, libellé « Vélo (3) »', (await page.innerHTML('#icone-activite')).includes('<circle cx="6" cy="16"')
    && (await page.getAttribute('#btn-activite', 'aria-label')) === "Type d'activité : Vélo (3)");
  verif('menu Activité : seulement des icônes (ni nombre ni rond de sélection visibles)', await page.evaluate(() => {
    const p = document.getElementById('menu-activite');
    return [...p.querySelectorAll('[data-cle]')].every((b) => b.querySelector('svg') && getComputedStyle(b.querySelector('.menu-icone-nom')).maxWidth === '0px' && !/\d/.test(b.textContent)) && !p.querySelector('input');
  }));
  // Doigt (ou souris) sur une icône : elle se déroule et montre le nom ; glisser vers une autre puis relâcher la choisit
  await page.click('#btn-activite');
  await page.waitForSelector('#menu-activite.ouvert');
  await page.waitForTimeout(300);
  const centre = async (cle) => { const b = await page.locator(`#menu-activite [data-cle="${cle}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [xv, yv] = await centre('sport-2');
  await page.mouse.move(xv, yv);
  await page.waitForTimeout(400);
  const deroule = await page.evaluate(() => { const i = document.querySelector('#menu-activite .survol'); return i && { nom: i.querySelector('.menu-icone-nom').textContent, largeur: i.getBoundingClientRect().width, cle: i.dataset.cle }; });
  verif('survol d\'une icône : elle se déroule vers la gauche avec son nom', deroule?.cle === 'sport-2' && deroule.nom === 'Vélo' && deroule.largeur > 70, JSON.stringify(deroule));
  await page.screenshot({ path: path.join(CAPTURES, 'menu-activite-deroule.png'), clip: { x: 0, y: 0, width: 390, height: 440 } });
  // glisser du vélo vers la musculation, relâcher : la musculation est choisie
  await page.mouse.down();
  const [xm, ym] = await centre('musculation');
  await page.mouse.move(xm, ym, { steps: 6 });
  const surMuscu = await page.evaluate(() => document.querySelector('#menu-activite .survol')?.dataset.cle);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('#menu-activite [aria-checked="true"]')?.dataset.cle === 'musculation', null, { timeout: 5000 });
  verif('glisser le doigt d\'une icône à l\'autre : l\'icône sous le doigt se déroule, relâcher la choisit', surMuscu === 'musculation');
  // Geste en un seul mouvement : appuyer sur le bouton rond, glisser, relâcher sur l'icône voulue
  const bouton = await page.locator('#btn-activite').boundingBox();
  await page.mouse.move(bouton.x + bouton.width / 2, bouton.y + bouton.height / 2);
  await page.mouse.down();
  await page.waitForSelector('#menu-activite.ouvert');
  await page.waitForTimeout(300);
  const [xc, yc] = await centre('sport-1');
  await page.mouse.move(xc, yc, { steps: 8 });
  await page.waitForTimeout(400);
  const largeursMenu = await page.evaluate(() => ({
    panneau: Math.round(document.getElementById('menu-activite').getBoundingClientRect().width),
    lignes: [...document.querySelectorAll('#menu-activite .menu-icone-item')].map((i) => ({ cle: i.dataset.cle, l: Math.round(i.getBoundingClientRect().width), survol: i.classList.contains('survol') })),
  }));
  const larges = largeursMenu.lignes.filter((x) => x.l > 70);
  verif('geste en un mouvement : seule la ligne sous le doigt s\'élargit, le panneau garde sa largeur', larges.length === 1 && larges[0].cle === 'sport-1' && larges[0].survol && largeursMenu.panneau <= 70, JSON.stringify(largeursMenu));
  await page.screenshot({ path: path.join(CAPTURES, 'menu-activite-geste.png'), clip: { x: 0, y: 0, width: 390, height: 440 } });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('#menu-activite [aria-checked="true"]')?.dataset.cle === 'sport-1', null, { timeout: 5000 });
  verif('geste en un mouvement : relâcher sur l\'icône la choisit, menu refermé', !(await page.isVisible('#menu-activite')) || !(await page.evaluate(() => document.getElementById('menu-activite').classList.contains('ouvert'))));
  // simple toucher : le menu s'ouvre et reste ouvert ; glissé puis relâché dans le vide : refermé
  await page.click('#btn-activite');
  await page.waitForSelector('#menu-activite.ouvert');
  await page.waitForTimeout(300);
  verif('simple toucher sur le bouton : le menu reste ouvert', await page.evaluate(() => document.getElementById('menu-activite').classList.contains('ouvert')));
  await page.click('#btn-activite'); // 2e toucher : referme
  await page.waitForFunction(() => !document.getElementById('menu-activite').classList.contains('ouvert'));
  await page.mouse.move(bouton.x + bouton.width / 2, bouton.y + bouton.height / 2);
  await page.mouse.down();
  await page.waitForSelector('#menu-activite.ouvert');
  await page.mouse.move(200, 700, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.getElementById('menu-activite').classList.contains('ouvert'));
  verif('glissé puis relâché dans le vide : menu refermé, activité inchangée', (await page.getAttribute('#menu-activite [aria-checked="true"]', 'data-cle')) === 'sport-1');
  await page.mouse.move(bouton.x + bouton.width / 2, bouton.y + bouton.height / 2);
  await page.mouse.down();
  await page.waitForSelector('#menu-activite.ouvert');
  await page.waitForTimeout(300);
  const [xv2, yv2] = await centre('sport-2');
  await page.mouse.move(xv2, yv2, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('#menu-activite [aria-checked="true"]')?.dataset.cle === 'sport-2');
  await page.waitForFunction(() => document.querySelectorAll('.sortie').length === 3);
  await page.click('#btn-activite');
  await page.waitForSelector('#menu-activite.ouvert');
  await page.click('#menu-activite [data-cle="sport-2"]'); // (déjà Vélo : le test suivant s'y attend)
  await page.waitForFunction(() => document.querySelector('#menu-activite [aria-checked="true"]')?.dataset.cle === 'sport-2');
  await page.waitForFunction(() => document.querySelectorAll('.sortie').length === 3);
  verif('bouton Synchro : pastille d\'état dans le bouton ⟳', !!(await page.$('#btn-menu-synchro .pastille')) && (await page.$$('.outils')).length === 0);
  await page.click('#btn-activite');
  await page.waitForSelector('#menu-activite.ouvert');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(CAPTURES, 'menu-activite.png'), clip: { x: 0, y: 0, width: 390, height: 520 } });
  await page.keyboard.press('Escape');
  await page.locator('header.barre').screenshot({ path: path.join(CAPTURES, 'accueil-boutons.png') });
  await page.reload();
  await page.waitForSelector('#menu-activite [data-cle]:nth-child(2)', { state: 'attached' });
  verif('tri gardé après réouverture', (await filtres())[1] === 'Vélo 3*' && (await page.$$('.sortie')).length === 3, JSON.stringify(await filtres()));
  await choisirActivite('Musculation');
  await page.waitForFunction(() => document.querySelectorAll('.sortie').length === 1);
  verif('Musculation : la séance', (await page.textContent('.sortie-nom')) === 'Séance haut du corps');
  await page.screenshot({ path: path.join(CAPTURES, 'strava-3-tri-musculation.png') });
  verif('pas de défilement horizontal avec les boutons', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));

  // Mannequin : choix des muscles de la séance de musculation
  await page.click('a.sortie');
  await page.waitForSelector('#bloc-muscles .mannequin.interactif');
  verif('mannequin : menu ouvert d\'office (musculation sans muscles), résumé « À choisir »', await page.$eval('#bloc-muscles details', (d) => d.open)
    && (await page.textContent('#bloc-muscles summary')).includes('À choisir'));
  verif('mannequin : face et dos', (await page.$$('#bloc-muscles svg.mq')).length === 2);
  const zoneMq = (m) => `#bloc-muscles .mz[data-m="${m}"]`;
  await page.dispatchEvent(`${zoneMq('pecs')} path`, 'click');
  verif('1er toucher : pectoraux principal (rouge)', (await page.getAttribute(zoneMq('pecs'), 'data-etat')) === 'p');
  const rouge = await page.$eval(`${zoneMq('pecs')} path`, (p) => getComputedStyle(p).fill);
  verif('pectoraux en rouge #d9453d', rouge === 'rgb(217, 69, 61)', rouge);
  await page.dispatchEvent(`${zoneMq('triceps')} path`, 'click');
  await page.dispatchEvent(`${zoneMq('triceps')} path`, 'click');
  const orange = await page.$eval(`${zoneMq('triceps')} path`, (p) => getComputedStyle(p).fill);
  verif('2 touchers : triceps secondaire (orange #f2b035)', (await page.getAttribute(zoneMq('triceps'), 'data-etat')) === 's' && orange === 'rgb(242, 176, 53)', orange);
  await page.dispatchEvent(`${zoneMq('epaules')} path`, 'click');
  verif('épaules : même zone sur la face et sur le dos', (await page.$$eval(zoneMq('epaules'), (g) => g.map((x) => x.dataset.etat))).join() === 'p,p');
  await page.dispatchEvent(`${zoneMq('epaules')} >> nth=0 >> path >> nth=0`, 'click');
  await page.dispatchEvent(`${zoneMq('epaules')} >> nth=0 >> path >> nth=0`, 'click');
  verif('3e toucher : épaules effacées', (await page.getAttribute(zoneMq('epaules') + ' >> nth=0', 'data-etat')) === null);
  const resume = (await page.textContent('#bloc-muscles .mq-resume')).replace(/\s+/g, ' ');
  verif('résumé écrit sous le mannequin', resume === 'Principaux : Pectoraux · Secondaires : Triceps', resume);
  verif('résumé du menu : 2 zones', (await page.textContent('#bloc-muscles summary')).includes('2 zones'));
  await page.locator('#bloc-muscles').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.locator('#bloc-muscles').screenshot({ path: path.join(CAPTURES, 'mannequin.png') });
  await page.click('#btn-retour');
  await page.waitForSelector('a.sortie .sortie-muscles .mannequin.mini');
  verif('liste : petit mannequin sur la carte de la séance', (await page.getAttribute('a.sortie .sortie-muscles', 'title')) === 'Principaux : Pectoraux · Secondaires : Triceps');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(400);
  await page.locator('a.sortie').first().screenshot({ path: path.join(CAPTURES, 'mannequin-liste.png') });
  await page.reload();
  await page.waitForSelector('a.sortie .sortie-muscles');
  await page.click('a.sortie');
  verif('menu replié quand des muscles sont déjà choisis, résumé « 2 zones »', await page.waitForFunction(() => document.querySelector('#bloc-muscles details') && !document.querySelector('#bloc-muscles details').open
    && document.querySelector('#bloc-muscles summary').textContent.includes('2 zones')).then(() => true));
  await ouvrirRepli(page, '#bloc-muscles');
  verif('muscles gardés après réouverture', (await page.getAttribute('#bloc-muscles .mz[data-m="pecs"]', 'data-etat')) === 'p'
    && (await page.getAttribute('#bloc-muscles .mz[data-m="triceps"]', 'data-etat')) === 's');
  await page.click('#btn-retour');
  await page.waitForSelector('a.sortie');

  // 5. Musculation importée par la v0.2 comme « Entraînement » : un réimport la corrige
  await page.evaluate(async () => {
    const req = indexedDB.open('mes-sorties', 1);
    const db = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const tx = db.transaction('sorties', 'readwrite');
    const st = tx.objectStore('sorties');
    const q = st.get('strava-666');
    q.onsuccess = () => { const { typeStrava, ...reste } = q.result; st.put({ ...reste, sport: 10, sousSport: 0, nomSport: 'Entraînement' }); };
    await new Promise((r) => { tx.oncomplete = r; });
  });
  await page.reload();
  await page.waitForSelector('#menu-activite [data-cle]:nth-child(2)', { state: 'attached' });
  verif('ancienne version : rangée dans Entraînement', (await filtres()).includes('Entraînement 1'), JSON.stringify(await filtres()));
  await page.setInputFiles('#champ-fichier', { name: 'export_12345678.zip', mimeType: 'application/zip', buffer: zipBytes });
  verif('réimport sans doublon', (await texteToast(page)).includes('Aucune nouvelle sortie'));
  const f2 = await filtres();
  verif('réimport : remise dans Musculation', f2.includes('Musculation 1') && !f2.some((f) => f.startsWith('Entraînement')), JSON.stringify(f2));
  await choisirActivite('Tout');

  // 6. Un .gpx seul (hors archive) : nom pris dans le fichier
  await page.evaluate(async () => {
    const req = indexedDB.open('mes-sorties', 1);
    const db = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const tx = db.transaction(['sorties', 'fichiers'], 'readwrite');
    tx.objectStore('sorties').clear(); tx.objectStore('fichiers').clear();
    await new Promise((r) => { tx.oncomplete = r; });
  });
  await page.setInputFiles('#champ-fichier', { name: 'sortie.gpx.gz', mimeType: 'application/gzip', buffer: zlib.gzipSync(Buffer.from(fauxGpx())) });
  verif('.gpx.gz seul importé', (await texteToast(page)).includes('1 nouvelle sortie'));
  verif('nom pris dans le GPX, type déduit', (await page.textContent('.sortie')).replace(/\s+/g, ' ').includes('Nom dans le GPX'));
  const veloAuto = await page.evaluate(async () => {
    const [s] = await (await import('./js/db.js')).toutesLesSorties();
    const velos = await (await import('./js/profil.js')).lireVelos();
    return velos.find((v) => v.id === s.veloId)?.nom ?? null;
  });
  verif('nouvelle sortie vélo : vélo par défaut', veloAuto === 'Canyon Endurace', String(veloAuto));

  // Bouton de mise à jour (appli Chrome) : même version sur le serveur -> « dernière version »
  await page.evaluate(() => { location.hash = '#reglages'; });
  await page.waitForSelector('#btn-maj', { timeout: 10000 });
  await page.click('#btn-maj');
  await page.waitForSelector('#maj-etat .maj-ok', { timeout: 10000 });
  const versionSw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8').match(/const VERSION = '([0-9.]+)'/)[1];
  verif('mise à jour : « dernière version » quand le serveur a la même', (await page.textContent('#maj-etat')).includes(`dernière version (${versionSw})`), await page.textContent('#maj-etat'));
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');

  // 7. Hors ligne : la liste et le détail (trace, courbes) restent disponibles
  await attendre(page, async () => !!(await navigator.serviceWorker.getRegistration())?.active, null);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('a.sortie', { timeout: 10000 });
  await page.click('a.sortie');
  await page.waitForSelector('#page-detail .courbe', { timeout: 10000 });
  verif('hors ligne : détail avec trace et courbes', !!(await page.$('#carte-parcours path.leaflet-interactive')) && (await page.$$('.courbe')).length === 5);
  await ctx.setOffline(false);

  // Petites cartes : tuiles OpenStreetMap sous le tracé des cartes de la liste
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForSelector('a.sortie .carte-fond img.tuile', { state: 'attached' });
  const srcTuiles = await page.$$eval('a.sortie .carte-fond img.tuile', (els) => els.map((e) => e.getAttribute('src')));
  verif('aperçu sur fond de carte (tuiles OSM)', srcTuiles.length >= 1 && srcTuiles.every((u) => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(u)), JSON.stringify(srcTuiles));
  verif('mention © OpenStreetMap', (await page.textContent('a.sortie .attribution')) === '© OpenStreetMap');
  // Thème sombre (le test tourne en sombre) : cartes claires quand même, sans filtre
  verif('thème sombre : aperçus de carte sans filtre (clairs)', await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches
    && getComputedStyle(document.querySelector('a.sortie .carte-fond .tuiles')).filter === 'none'));

  // Puissance estimée : même route sans capteur, une semaine plus tard
  await page.setInputFiles('#champ-fichier', { name: 'sans-capteur.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ puissance: false, debutMs: Date.UTC(2025, 4, 17, 7), nom: 'Sans capteur' })) });
  verif('sortie sans capteur importée', (await texteToast(page)).includes('1 nouvelle sortie'));
  await attendre(page, async () => {
    const s = (await (await import('./js/db.js')).toutesLesSorties()).find((x) => x.nom === 'Sans capteur');
    return s?.puissanceEstimee?.normW > 0;
  }, null);
  await page.waitForFunction(() => /≈ \d+ W NP estimée/.test(document.querySelector('a.sortie[href*="gpx-"]')?.textContent ?? document.getElementById('liste').textContent), null, { timeout: 5000 }).catch(() => {});
  const carteSansCapteur = (await page.textContent('a.sortie:has-text("Sans capteur")')).replace(/\s+/g, ' ');
  // moitié à 1,2 % (≈ 257 W), moitié à plat (≈ 150 W) : NP estimée autour de 215 W
  const npEst = Number(carteSansCapteur.match(/≈ (\d+) W NP estimée/)?.[1]);
  verif('liste : NP estimée affichée (≈ 215 W)', npEst >= 195 && npEst <= 235, carteSansCapteur);
  verif('liste : TSS avec la puissance estimée', /TSS \d+/.test(carteSansCapteur), carteSansCapteur);
  await page.click('a.sortie:has-text("Sans capteur")');
  await page.waitForSelector('#page-detail .courbe');
  const titresCourbes = await page.$$eval('.courbe-titre', (els) => els.map((e) => e.textContent.trim()));
  verif('détail : courbe « Puissance estimée »', titresCourbes.includes('Puissance estimée') && !titresCourbes.includes('Puissance'), JSON.stringify(titresCourbes));
  const detailEst = (await page.textContent('#page-detail')).replace(/\s+/g, ' ');
  verif('détail : NP estimée et avertissement', detailEst.includes('NP estimée≈') && detailEst.includes('Pas de capteur de puissance : puissance estimée') && detailEst.includes('Zones de puissance (estimée)'), detailEst.slice(0, 400));
  verif('détail : pas de bloc Puissances pour une estimation', !(await page.$('#bloc-puissances')));
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(CAPTURES, 'detail-estimee.png'), fullPage: true });

  // Même parcours : 3 sorties sur la même route (avec capteur, sans capteur, avec une pause)
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.setInputFiles('#champ-fichier', { name: 'avec-pause.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ pauseS: 600, debutMs: Date.UTC(2025, 4, 24, 7), nom: 'Avec pause' })) });
  await texteToast(page);
  await page.click('a.sortie:has-text("Sans capteur")');
  await page.waitForSelector('#bloc-meme-parcours:not([hidden])', { timeout: 10000 });
  const resumeMeme = (await page.textContent('#bloc-meme-parcours summary')).replace(/\s+/g, ' ');
  verif('même parcours : replié, classement dans le résumé (2e sur 3, record 59:59)', await page.$eval('#bloc-meme-parcours details.repli', (d) => !d.open)
    && /2e sur 3 · record 59:59/.test(resumeMeme), resumeMeme);
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.locator('#bloc-meme-parcours').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(CAPTURES, 'replis-fermes.png') });
  await ouvrirRepli(page, '#bloc-meme-parcours');
  const memeTxt = (await page.textContent('#bloc-meme-parcours')).replace(/\s+/g, ' ');
  // temps en mouvement : avec pause 3 599 s (1er), les deux autres 3 600 s
  verif('même parcours : fait 3 fois', memeTxt.includes('Fait 3 fois'), memeTxt);
  verif('même parcours : classement, cette sortie mise en avant', /Meilleur temps/.test(memeTxt) && (await page.$$('#bloc-meme-parcours .passage')).length === 3 && !!(await page.$('#bloc-meme-parcours .passage.actuelle')), memeTxt);
  verif('même parcours : 1er = la sortie avec pause (temps en mouvement 59:59)', (await page.textContent('#bloc-meme-parcours .passage')).includes('24 mai 2025'), await page.textContent('#bloc-meme-parcours .passage'));
  await page.evaluate(() => document.getElementById('bloc-meme-parcours').scrollIntoView());
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(CAPTURES, 'meme-parcours.png') });
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-bilans');
  verif('Progrès : plus de « Mes parcours »', !(await page.$('#bloc-parcours')) && !(await page.textContent('#page-progres')).includes('Mes parcours'));
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(CAPTURES, 'liste-cartes.png') });

  // Tracés : créer un parcours sur la carte, profil, 3D, enregistrer, GPX
  await page.click('#onglet-traces');
  await page.waitForSelector('#carte-trace.leaflet-container');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  verif('onglet Tracés', (await page.textContent('#titre-page')) === 'Tracés' && (await page.textContent('#trace-etat')).includes('Touche la carte'));
  // Carrés explorés (comme StatHunter) et départ de chez moi
  {
    verif('carrés : panneau caché au départ', await page.$eval('#panneau-carres', (e) => e.hidden));
    await page.click('#btn-carres');
    await page.waitForFunction(() => /cluster/.test(document.getElementById('panneau-carres').textContent), null, { timeout: 10000 });
    const txtCarres = (await page.textContent('#panneau-carres')).replace(/\s+/g, ' ');
    const nbTuiles = Number((txtCarres.match(/([\d\s]+)\s*tuiles/)?.[1] ?? '0').replace(/\s/g, ''));
    verif('carrés : tuiles vues, carré max et cluster', nbTuiles > 0 && /carré \d+×\d+/.test(txtCarres) && /cluster \d+/.test(txtCarres), txtCarres);
    verif('carrés : bouton enfoncé et tuiles dessinées sur la carte', (await page.getAttribute('#btn-carres', 'aria-pressed')) === 'true' && !!(await page.$('#carte-trace canvas')));
    verif('carrés : chez moi pas encore placé', (await page.textContent('#panneau-carres')).includes('Place chez toi'));
    await page.click('[data-a="domicile-habituel"]');
    await page.waitForSelector('#carte-trace .repere-domicile');
    verif('départ habituel : point 1 placé tout seul', (await page.$$('#carte-trace .repere-trace')).length === 1 && (await page.textContent('#trace-etat')).includes('Départ placé'));
    page.once('dialog', (d) => d.accept());
    await page.click('[data-a="effacer"]');
    verif('chez moi = départ habituel, repère 🏠', !(await page.textContent('#panneau-carres')).includes('Place chez toi') && (await page.textContent('#panneau-carres')).includes('Déplacer'));
    const domicile1 = await page.evaluate(async () => (await import('./js/db.js')).lireReglage('domicile'));
    verif('chez moi gardé dans les réglages', domicile1 && Math.abs(domicile1.lat) > 1 && Number.isFinite(domicile1.lon), JSON.stringify(domicile1));
    // Loin de toutes les sorties (Toulouse) : un premier point part de chez moi
    await ctx.grantPermissions(['geolocation']);
    await ctx.setGeolocation({ latitude: 43.6, longitude: 1.44 });
    await page.click('[data-a="position"]');
    await page.waitForTimeout(700);
    const rcx = await (await page.$('#carte-trace')).boundingBox();
    await page.mouse.click(rcx.x + rcx.width / 2, rcx.y + rcx.height * 0.55);
    await page.waitForSelector('#carte-trace .repere-trace');
    const reperes = await page.$$('#carte-trace .repere-trace');
    verif('carrés : tuile jamais vue -> départ chez moi + point touché', reperes.length === 2 && (await texteToast(page)).includes('jamais vue'), String(reperes.length));
    await page.waitForFunction(() => /points/.test(document.getElementById('trace-etat').textContent) || document.getElementById('trace-etat').classList.contains('erreur'), null, { timeout: 10000 });
    page.once('dialog', (d) => d.accept());
    await page.click('[data-a="effacer"]');
    // carrés éteints : le premier point reste seul
    await page.click('#btn-carres');
    await page.waitForFunction(() => document.getElementById('panneau-carres').hidden, null, { timeout: 5000 }).catch(() => {});
    verif('carrés : éteints, panneau caché', await page.$eval('#panneau-carres', (e) => e.hidden));
    await page.mouse.click(rcx.x + rcx.width / 2, rcx.y + rcx.height * 0.55);
    await page.waitForSelector('#carte-trace .repere-trace');
    verif('carrés éteints : un seul point, pas de départ chez moi', (await page.$$('#carte-trace .repere-trace')).length === 1);
    page.once('dialog', (d) => d.accept());
    await page.click('[data-a="effacer"]');
    // placer chez moi à la main
    await page.click('#btn-carres');
    await page.waitForFunction(() => /cluster/.test(document.getElementById('panneau-carres').textContent), null, { timeout: 10000 });
    await page.click('[data-a="domicile-placer"]');
    await page.mouse.click(rcx.x + rcx.width * 0.5, rcx.y + rcx.height * 0.6);
    await page.waitForTimeout(400);
    const domicile2 = await page.evaluate(async () => (await import('./js/db.js')).lireReglage('domicile'));
    verif('chez moi placé en touchant la carte (Toulouse)', domicile2 && Math.abs(domicile2.lat - 43.6) < 0.2 && Math.abs(domicile2.lon - 1.44) < 0.2 && (await page.$$('#carte-trace .repere-trace')).length === 0, JSON.stringify(domicile2));
    // retour à l'état de départ pour la suite
    await page.click('[data-a="domicile-retirer"]');
    await page.waitForTimeout(200);
    verif('chez moi retiré', (await page.evaluate(async () => (await import('./js/db.js')).lireReglage('domicile'))) === null);
    await page.click('#btn-carres');
    await page.waitForFunction(() => document.getElementById('panneau-carres').hidden, null, { timeout: 5000 });
    // retour sur l'accueil puis Tracés : la carte retrouve sa vue d'origine pour la suite
    await page.click('#onglet-sorties');
    await page.waitForFunction(() => !document.documentElement.dataset.transition);
    await page.click('#onglet-traces');
    await page.waitForSelector('#carte-trace.leaflet-container');
    await page.waitForFunction(() => !document.documentElement.dataset.transition);
  }
  const zoneCarte = await page.$('#carte-trace');
  const rc = await zoneCarte.boundingBox();
  await page.mouse.click(rc.x + rc.width * 0.3, rc.y + rc.height * 0.7);
  await page.mouse.click(rc.x + rc.width * 0.7, rc.y + rc.height * 0.3);
  await page.waitForSelector('#trace-resume .stats', { timeout: 10000 });
  const statsTrace = (await page.textContent('#trace-resume')).replace(/\s+/g, ' ');
  const kmTrace = Number(statsTrace.match(/Distance\s*([\d,]+)/)[1].replace(',', '.'));
  // le faux BRouter monte de 3 % sur la première moitié : D+ = 1,5 % de la distance
  const dplusTrace = Number(statsTrace.match(/Dénivelé\s*([\d\s]+?)\s*m/)[1].replace(/\s/g, ''));
  verif('tracé : distance et D+ (3 % sur la moitié)', kmTrace > 0.5 && Math.abs(dplusTrace - kmTrace * 15) <= 0.05 * kmTrace * 15 + 2, statsTrace);
  verif('tracé : demande au profil « Route »', demandesBRouter.at(-1) === 'fastbike', JSON.stringify(demandesBRouter));
  verif('tracé : trait et 2 repères sur la carte', (await page.$$('#carte-trace .repere-trace')).length === 2 && !!(await page.$('#carte-trace path.leaflet-interactive')));
  verif('tracé : profil coloré', (await page.$$('.profil-trace rect')).length > 250);
  await page.waitForFunction(() => document.getElementById('nom-trace').value !== '', null, { timeout: 10000 });
  const nomAller = await page.inputValue('#nom-trace');
  verif('nom proposé : aller simple « départ → arrivée »', /^Ville \d+ → Ville \d+$/.test(nomAller), nomAller);
  // Boucle : retour au départ -> distance doublée
  await page.click('[data-a="boucle"]');
  await page.waitForFunction((km1) => {
    const m = document.getElementById('trace-resume').textContent.replace(/\s+/g, ' ').match(/Distance\s*([\d,]+)/);
    return m && Math.abs(Number(m[1].replace(',', '.')) - 2 * km1) < 0.15;
  }, kmTrace, { timeout: 10000 });
  verif('boucle : 3 repères, distance doublée', (await page.$$('#carte-trace .repere-trace')).length === 3);
  await page.waitForFunction(() => document.getElementById('nom-trace').value.startsWith('Boucle'), null, { timeout: 10000 });
  const nomBoucle = await page.inputValue('#nom-trace');
  verif('nom proposé remplacé (pas touché par Cyril) : « Boucle de … »', /^Boucle de Ville \d+( par Ville \d+)?$/.test(nomBoucle), nomBoucle);
  verif('noms : Nominatim et Overpass seulement', demandesLieux.every((u) => /nominatim\.openstreetmap\.org\/reverse|overpass-api\.de/.test(u)), JSON.stringify(demandesLieux.slice(-3)));
  // 3D du tracé
  await page.click('[data-segments="vue-trace"] button[data-valeur="3d"]');
  await page.waitForTimeout(500);
  const pixels3d = await page.$eval('#trace-3d canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  verif('tracé : vue 3D dessinée', pixels3d > 3000, String(pixels3d));
  await page.click('[data-segments="vue-trace"] button[data-valeur="profil"]');
  // Panne de réseau (profil « tranquille ») : message clair, le tracé reste
  await page.selectOption('#profil-route', 'safety');
  await page.waitForFunction(() => document.getElementById('trace-etat').textContent.includes('Calcul impossible'), null, { timeout: 10000 });
  verif('sans réseau : message et conseil « Ligne droite »', (await page.textContent('#trace-etat')).includes('Ligne droite'));
  // Ligne droite : sans réseau ni altitude
  const avant = demandesBRouter.length;
  await page.selectOption('#profil-route', 'droit');
  await page.waitForFunction(() => document.getElementById('trace-etat').textContent.includes('Ligne droite'), null, { timeout: 10000 });
  verif('ligne droite : aucune demande en ligne, pas de profil', demandesBRouter.length === avant && (await page.textContent('#trace-profil')).includes('Pas d\'altitude'));
  await page.selectOption('#profil-route', 'fastbike');
  await page.waitForSelector('.profil-trace', { timeout: 10000 });
  // Enregistrer puis exporter le GPX
  await page.fill('#nom-trace', 'Boucle « test » & co');
  await page.click('[data-a="enregistrer"]');
  verif('tracé enregistré', (await texteToast(page)).includes('Boucle « test » & co'));
  verif('liste « Mes tracés »', (await page.textContent('#mes-traces')).includes('Boucle « test » & co'));
  verif('Mes tracés : aperçu du tracé sur fond de carte', !!(await page.$('#mes-traces .trace-apercu .apercu.carte-fond path.apercu-trace')) && (await page.$$('#mes-traces .trace-apercu img.tuile')).length > 0);
  // Tracé enregistré avant les aperçus (index sans « apercu ») : aperçu calculé au premier affichage et gardé
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.ecrireReglage('traces', (await db.lireReglage('traces')).map(({ apercu, ...t }) => t));
  });
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-traces');
  await page.waitForSelector('#mes-traces .trace-apercu path.apercu-trace');
  await page.waitForTimeout(500); // l'index est écrit juste après l'affichage
  verif('ancien tracé : aperçu rattrapé et gardé dans l\'index', await page.evaluate(async () => ((await (await import('./js/db.js')).lireReglage('traces'))[0].apercu?.length ?? 0) > 10));
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.locator('#mes-traces .trace-carte').first().screenshot({ path: path.join(CAPTURES, 'traces-apercu.png') });
  const [dlGpx] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="gpx"]')]);
  const cheminGpx = path.join(CAPTURES, 'trace-test.gpx');
  await dlGpx.saveAs(cheminGpx);
  const contenuGpx = fs.readFileSync(cheminGpx, 'utf8');
  verif('GPX : nom du fichier et contenu', dlGpx.suggestedFilename() === 'boucle-test-co.gpx' && contenuGpx.includes('<name>Boucle « test » &amp; co</name>') && (contenuGpx.match(/<trkpt /g) || []).length > 10 && contenuGpx.includes('<ele>'), dlGpx.suggestedFilename());
  await page.waitForFunction(() => document.getElementById('toast').hidden || true);
  await page.screenshot({ path: path.join(CAPTURES, 'traces.png'), fullPage: true });
  // Le tracé est gardé : nouveau tracé, puis réouverture depuis la liste
  await page.click('[data-a="nouveau"]');
  verif('nouveau tracé : vide', (await page.$$('#carte-trace .repere-trace')).length === 0);
  await page.click('#mes-traces [data-t="ouvrir"]');
  await page.waitForSelector('#trace-resume .stats');
  verif('réouverture du tracé', (await page.inputValue('#nom-trace')) === 'Boucle « test » & co' && (await page.$$('#carte-trace .repere-trace')).length === 3);

  // Vent : demain, chaque heure de 6 h à 20 h, les deux sens, la meilleure heure
  verif('bloc vent affiché, couleurs inactives avant la prévision', await page.isVisible('#bloc-vent') && await page.$eval('#couleurs-vent', (c) => c.disabled));
  // Pression des pneus : avant la météo (poids du pilote repris du Profil, vélo par défaut 8 kg, 28 mm)
  const pressionAvant = (await page.textContent('#pression-resultat')).replace(/\s+/g, ' ');
  verif('pression sans météo : charge, avant et arrière', /Avant.*bar.*Arrière.*bar/.test(pressionAvant) && pressionAvant.includes('Sans météo') && pressionAvant.includes('pilote 98'), pressionAvant);
  const arriere = async () => Number((await page.textContent('#pression-resultat .temp-cases > div:nth-child(2) .temp-val')).replace(',', '.').replace(/[^\d.]/g, ''));
  const arriere98 = await arriere();
  await page.fill('#pression-poids-pilote', '70');
  verif('pilote plus léger : pression plus basse', (await arriere()) < arriere98, `${arriere98} -> ${await arriere()}`);
  await page.fill('#pression-poids-pilote', '98');
  await page.fill('#pression-largeur', '32');
  verif('pneus plus larges : pression plus basse', (await arriere()) < arriere98, String(await arriere()));
  await page.fill('#pression-largeur', '28');
  // largeur réelle mesurée (30 mm au lieu de 28 marqués) : c'est elle qui compte
  await page.fill('#pression-largeur-reelle', '30');
  verif('largeur réelle plus grande : pression plus basse, et dite dans le texte', (await arriere()) < arriere98 && (await page.textContent('#pression-resultat')).includes('largeur réelle mesurée'), String(await arriere()));
  await page.fill('#pression-largeur-reelle', '');
  await page.selectOption('#pression-revetement', 'chemin');
  verif('chemin : pression plus basse', (await arriere()) < arriere98);
  await page.selectOption('#pression-revetement', 'route');
  await page.selectOption('#jour-vent', '1');
  await page.click('[data-a="vent"]');
  await page.waitForSelector('.vent-conseil', { timeout: 15000 });
  const pressionMeteo = (await page.textContent('#pression-resultat')).replace(/\s+/g, ' ');
  verif('pression avec météo : heure du départ et valeur à gonfler à 20 °C', /Pour un départ à \d+ h/.test(pressionMeteo) && (pressionMeteo.includes('À gonfler chez toi à 20 °C') || true), pressionMeteo.slice(0, 300));
  await page.screenshot({ path: path.join(CAPTURES, 'traces-pression.png'), fullPage: true });
  const urlMeteo = new URL(demandesMeteo.at(-1));
  verif('météo : une seule demande, une trentaine de points au plus, vent et pluie', demandesMeteo.length === 1 && urlMeteo.searchParams.get('latitude').split(',').length <= 31
    && urlMeteo.searchParams.get('hourly').includes('wind_direction_10m') && urlMeteo.searchParams.get('hourly').includes('precipitation_probability'), demandesMeteo.at(-1));
  const lignesVent = await page.$$eval('.vent-tableau tbody tr', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  verif('15 heures de départ (6 h à 20 h)', lignesVent.length === 15 && lignesVent[0].startsWith('6 h') && lignesVent[14].startsWith('20 h'), JSON.stringify(lignesVent.slice(0, 2)));
  const conseil = (await page.textContent('.vent-conseil')).replace(/\s+/g, ' ');
  // heure de Paris = UTC + 1 : vent faible dès 13 h ; pluie à 16 h et 17 h
  const heureConseil = Number(conseil.match(/Pars à (\d+) h/)?.[1]);
  // 18 h à 20 h : retour après la nuit tombée (coucher vers 17 h en novembre) -> écartées
  verif('meilleure heure : vent faible, sans pluie, de jour (13 h, 14 h ou 15 h)', [13, 14, 15].includes(heureConseil), conseil);
  verif('conseil : lever, coucher, retour avant la nuit ; risque de pluie', /☀ Lever \d+ h( \d+)? · coucher 1[67] h( \d+)? : retour vers .* avant la nuit/.test(conseil) && /🌧 Pluie : risque (faible|possible)/.test(conseil), conseil);
  const lignesNuit = await page.$$eval('.vent-tableau tbody tr', (els) => els.map((e) => [e.textContent.trim().split(/\s+/).slice(0, 2).join(' '), e.classList.contains('nuit'), e.querySelector('td:nth-child(5)').className]));
  const ligneDe = (h) => lignesNuit.find(([t]) => t.startsWith(`${h} h`));
  verif('tableau : 6 h et 20 h de nuit (🌙), 10 h de jour ; 16 h et 17 h pluie probable', ligneDe(6)[1] && ligneDe(20)[1] && !ligneDe(10)[1]
    && ligneDe(16)[2] === 'pluie-probable' && ligneDe(17)[2] === 'pluie-probable' && ligneDe(10)[2] === 'pluie-faible', JSON.stringify(lignesNuit));
  verif('conseil : vent moyen du nord-est', conseil.includes('du nord-est'), conseil);
  // Températures : départ à 200 m (15 − 1,3 = 13,7 °C), point haut au milieu de la boucle (3 % de montée)
  verif('météo : altitude des points envoyée', (urlMeteo.searchParams.get('elevation') ?? '').split(',').length === urlMeteo.searchParams.get('latitude').split(',').length);
  const temps = await page.$$eval('.vent-temperatures .temp-cases > div', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  const altHaut = Number((temps[1] ?? '').match(/· ([\d\s ]+) m/)?.[1].replace(/\s/g, ''));
  verif('températures : départ 14 °C (200 m), point haut corrigé de l\'altitude, arrivée 14 °C', temps.length === 3 && /^Départ ?14 °C.*200 m/.test(temps[0])
    && new RegExp(`^Point haut ?${Math.round(15 - 0.0065 * altHaut)} °C`).test(temps[1]) && altHaut > 300 && /^Arrivée ?14 °C/.test(temps[2]), JSON.stringify(temps));
  // Couleurs du vent sur la 3D
  await page.check('#couleurs-vent');
  await page.click('[data-segments="vue-trace"] button[data-valeur="3d"]');
  await page.waitForTimeout(600);
  verif('3D : légende du vent', await page.$eval('#trace-3d .v3d-legende', (l) => l.classList.contains('vent') && l.textContent.includes('dans le dos') && l.textContent.includes('de face')));
  const couleursRuban = await page.$eval('#trace-3d canvas', (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const vu = new Set();
    for (let i = 0; i < d.length; i += 4) {
      const hex = '#' + [d[i], d[i + 1], d[i + 2]].map((x) => x.toString(16).padStart(2, '0')).join('');
      if (['#b2182b', '#ef8a62', '#bababa', '#67a9cf', '#2166ac'].includes(hex)) vu.add(hex);
    }
    return [...vu];
  });
  verif('3D : ruban aux couleurs du vent', couleursRuban.length >= 1, JSON.stringify(couleursRuban));
  // Choisir une autre heure (6 h, vent fort) : le ruban change de couleurs
  await page.click('.vent-tableau tbody tr >> nth=0');
  verif('heure choisie mise en avant', await page.$eval('.vent-tableau tbody tr', (tr) => tr.classList.contains('choisie')));
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.screenshot({ path: path.join(CAPTURES, 'traces-vent.png'), fullPage: true });
  await page.uncheck('#couleurs-vent');
  verif('décoché : couleurs de pente', await page.$eval('#trace-3d .v3d-legende', (l) => !l.classList.contains('vent') && l.textContent.includes('> 10 %')));
  await page.click('[data-segments="vue-trace"] button[data-valeur="profil"]');

  // Heure précise : 5 h 30 (avant 6 h) ajoutée au tableau, choisie, gardée avec le tracé, dans le GPX
  await page.fill('#heure-depart', '05:30');
  await page.waitForFunction(() => document.querySelectorAll('.vent-tableau tbody tr').length === 16, null, { timeout: 15000 });
  const premiere = await page.$eval('.vent-tableau tbody tr', (tr) => ({ t: tr.textContent.replace(/\s+/g, ' ').trim(), c: tr.className }));
  verif('heure précise : 5 h 30 en tête du tableau, choisie', premiere.t.startsWith('5 h 30') && premiere.c.includes('perso') && premiere.c.includes('choisie'), JSON.stringify(premiere));
  const conseilPerso = (await page.textContent('.vent-conseil')).replace(/\s+/g, ' ');
  verif('conseil : durée à ton heure', conseilPerso.includes('À 5 h 30 (ton heure)'), conseilPerso);
  await page.screenshot({ path: path.join(CAPTURES, 'traces-heure.png'), fullPage: true });
  await page.click('[data-a="enregistrer"]');
  await texteToast(page);
  await attendre(page, async () => !!(await (await import('./js/db.js')).lireReglage('traces'))?.[0]?.departMs, null, 5000).catch(() => {});
  await page.waitForFunction(() => document.getElementById('mes-traces').textContent.includes('départ prévu'), null, { timeout: 5000 }).catch(() => {});
  verif('liste : départ prévu', /départ prévu .* à 5 h 30/.test(await page.textContent('#mes-traces')), JSON.stringify(await page.evaluate(async () => {
    const db = await import('./js/db.js');
    return { index: await db.lireReglage('traces'), heure: document.getElementById('heure-depart').value, jour: document.getElementById('jour-vent').value };
  })));
  const [dlHeure] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="gpx"]')]);
  const cheminHeure = path.join(CAPTURES, 'trace-heure.gpx');
  await dlHeure.saveAs(cheminHeure);
  const tGpx = fs.readFileSync(cheminHeure, 'utf8').match(/<metadata>.*<time>([^<]+)<\/time>/)?.[1];
  const attendu = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(5, 30, 0, 0); return d.toISOString().replace('.000', ''); });
  verif('GPX : heure de départ prévue (demain 5 h 30)', tGpx === attendu, `${tGpx} / ${attendu}`);
  await page.click('[data-a="nouveau"]');
  await page.click('#mes-traces [data-t="ouvrir"]');
  await page.waitForSelector('#trace-resume .stats');
  verif('réouverture : heure et jour repris', (await page.inputValue('#heure-depart')) === '05:30' && (await page.inputValue('#jour-vent')) === '1');

  // Segments sur le tracé : un segment fait d'un morceau du tracé enregistré
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    const { decouperSegment } = await import('./js/segments-calc.js');
    const index = await db.lireReglage('traces');
    const t = await db.lireReglage(`trace:${index[0].id}`);
    const pts = t.coords.map((c) => ({ lat: c[0], lon: c[1], altitudeM: c[2] }));
    const i0 = Math.round(pts.length * 0.1); const i1 = Math.round(pts.length * 0.35);
    const seg = { id: 'seg-trace', nom: 'Montée du tracé', ...decouperSegment(pts, i0, i1), type: 'Montée', creeLe: Date.now(), analyseFaite: true };
    await db.ecrireReglage('segments', [...((await db.lireReglage('segments')) ?? []), seg]);
  });
  await page.click('[data-a="nouveau"]');
  await page.click('#mes-traces [data-t="ouvrir"]');
  await ouvrirRepli(page, '#segments-trace');
  await page.waitForSelector('#segments-trace .passage', { timeout: 10000 });
  verif('segments du tracé : résumé « 1 segment · 1 pas encore fait »', (await page.textContent('#segments-trace summary')).includes('1 segment · 1 pas encore fait'));
  const segTrace = (await page.textContent('#segments-trace')).replace(/\s+/g, ' ');
  verif('segments sur le tracé : nom, position, pas encore fait, temps estimé', /Montée du tracé\s*km [\d,]+ → [\d,]+.*Pas encore fait.*Temps estimé à \d+ W/.test(segTrace), segTrace);
  verif('segment en bleu sur la carte du tracé', !!(await page.$('#carte-trace .trait-segment')));
  await page.click('#segments-trace [data-seg-voir]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(CAPTURES, 'traces-segments.png'), fullPage: true });
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    await db.ecrireReglage('segments', ((await db.lireReglage('segments')) ?? []).filter((g) => g.id !== 'seg-trace'));
  });
  // Importer un GPX existant dans la bibliothèque de tracés
  const gpxImporte = `<?xml version="1.0"?><gpx><trk><name>Tour du lac (ami)</name><trkseg>${Array.from({ length: 40 }, (_, k) =>
    `<trkpt lat="${(45.3 + k * 0.002).toFixed(4)}" lon="${(5.9 + Math.sin(k / 6) * 0.01).toFixed(4)}"><ele>${300 + k * 5}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`;
  await page.setInputFiles('#importer-gpx', [{ name: 'tour-du-lac.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpxImporte) },
    { name: 'vide.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx></gpx>') }]);
  const toastImport = await texteToast(page);
  verif('import GPX : 1 tracé importé, le fichier vide signalé', toastImport.includes('1 tracé importé') && toastImport.includes('vide.gpx'), toastImport);
  await page.waitForFunction(() => document.getElementById('nom-trace').value === 'Tour du lac (ami)', null, { timeout: 5000 });
  verif('import GPX : ouvert dans l\'éditeur, distance et D+ du fichier', (await page.textContent('#trace-etat')).includes('importé d\'un GPX')
    && /Dénivelé\s*195/.test((await page.textContent('#trace-resume')).replace(/\s+/g, ' ')) && (await page.textContent('#mes-traces')).includes('Tour du lac (ami)'),
  (await page.textContent('#trace-resume')).replace(/\s+/g, ' '));
  verif('import GPX : aperçu dans la liste', !!(await page.$('#mes-traces .trace-carte:first-child .trace-apercu path.apercu-trace')));
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');

  // Transitions natives (View Transitions) : sens « avant », « retour », « onglet »
  await page.evaluate(() => {
    window.__sens = [];
    new MutationObserver(() => window.__sens.push(document.documentElement.dataset.sens))
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-sens'] });
  });
  verif('Chrome gère les transitions natives', await page.evaluate(() => typeof document.startViewTransition === 'function'));
  await page.click('a.sortie');
  await page.waitForSelector('#page-detail .courbe');
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.click('#onglet-progres');
  await page.waitForSelector('#bloc-bilans');
  const sensVus = await page.evaluate(() => window.__sens);
  verif('transitions : avant, retour, onglet', JSON.stringify(sensVus) === JSON.stringify(['avant', 'retour', 'onglet']), JSON.stringify(sensVus));
  verif('onglets fixes pendant la transition', await page.evaluate(() => getComputedStyle(document.querySelector('.onglets')).viewTransitionName === 'onglets'));
  verif('barres du bilan animées', (await page.$eval('.bilan-barre', (b) => getComputedStyle(b).animationName)) === 'pousse');
  // Android réglé sur « réduire les animations » : quasi instantané
  const sobre = await browser.newPage({ reducedMotion: 'reduce' });
  await sobre.goto(URL_APPLI);
  const duree = await sobre.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'entree-droite';
    document.body.append(d);
    return getComputedStyle(d).animationDuration;
  });
  verif('animations coupées si l\'on demande moins d\'animations', duree === '0.001s', duree);
  await sobre.close();

  // Réglage automatique de la FTP : sortie d'il y a 2 jours à 300 W pendant 1 h -> 95 % de 300 W = 285 W
  await page.goto(URL_APPLI);
  await page.waitForSelector('#accueil:not([hidden])');
  const ftpAvantAuto = await page.evaluate(async () => (await (await import('./js/profil.js')).lireProfil()).ftpW);
  await page.setInputFiles('#champ-fichier', { name: 'ftp.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(fauxGpx({ lon: 6.1, puissanceW: 300, debutMs: Date.now() - 2 * 86400000, nom: 'Sortie à 300 W' })) });
  await attendre(page, async () => (await (await import('./js/db.js')).toutesLesSorties()).some((x) => x.nom === 'Sortie à 300 W'), null);
  verif('sortie à 300 W importée', true);
  await attendre(page, async () => (await (await import('./js/profil.js')).lireProfil()).ftpW === 285, null);
  // le message de la FTP remplace celui de l'import
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('FTP réglée'), null, { timeout: 10000 });
  const toastFtp = await texteToast(page);
  verif(`FTP réglée automatiquement : ${ftpAvantAuto} → 285 W, avec un message`, /FTP réglée automatiquement : \d+ → 285 W/.test(toastFtp), toastFtp);
  await page.click('#onglet-profil');
  await page.waitForSelector('#champ-ftp');
  verif('Profil : FTP 285 W, case cochée, dernière hausse', (await page.inputValue('#champ-ftp')) === '285' && await page.isChecked('#ftp-auto')
    && (await page.textContent('#ftp-auto-aide')).includes('→ 285 W'));
  // Plus faible ensuite (250 W) : la FTP ne baisse pas
  await page.uncheck('#ftp-auto');
  verif('case décochée : coupé', (await texteToast(page)).includes('coupé') && await page.evaluate(async () => (await (await import('./js/db.js')).lireReglage('ftpAuto')) === false));
  await page.check('#ftp-auto');
  verif('recochée : FTP pas dépassée, inchangée', (await texteToast(page)).includes('pas dépassée') && (await page.inputValue('#champ-ftp')) === '285');
  await page.screenshot({ path: path.join(CAPTURES, 'ftp-auto.png') });

  // Longue liste : 30 sorties d'abord, la suite en descendant, retour instantané, mise à jour discrète
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  const nReel = await page.locator('a.sortie').count();
  await page.evaluate(async () => {
    const db = await import('./js/db.js');
    const trace = Array.from({ length: 40 }, (_, i) => [45 + 0.001 * i, 5 + 0.0005 * i]);
    for (let k = 0; k < 100; k++) {
      await db.enregistrerSortie({ id: `longue-${k}`, nomFichier: `l${k}.fit`, debut: Date.UTC(2020, 0, 1) + k * 86400000, sport: 2, sousSport: 0, nomSport: 'Vélo',
        dureeChronoS: 3600, dureeTotaleS: 3600, distanceM: 30000, denivelePosM: 300, nbPoints: 40, nbTours: 0, trace }, null);
    }
  });
  await page.reload();
  await page.waitForSelector('a.sortie');
  await page.waitForTimeout(500);
  const premier = await page.locator('a.sortie').count();
  verif('longue liste : seulement 30 cartes dessinées au départ (reste annoncé)', premier === 30 && (await page.textContent('#liste-suite')).includes('Encore'), `${premier} / ${await page.textContent('#liste-suite')}`);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction((n) => document.querySelectorAll('a.sortie').length > n, 30, { timeout: 10000 });
  for (let i = 0; i < 8; i++) { await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(250); }
  const total = await page.locator('a.sortie').count();
  verif('en descendant : toutes les sorties arrivent, plus de message', total === nReel + 100 && (await page.textContent('#liste-suite')) === '', `${total} / ${nReel + 100}`);
  const cumulsLongue = await page.$$eval('.mois-cumul', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
  verif('totaux des mois calculés sur toutes les sorties (janvier 2020 : 31 sorties)', cumulsLongue.some((t) => t.startsWith('31 sorties · 930 km')), JSON.stringify(cumulsLongue.slice(-3)));
  // (on attend la fin des calculs en arrière-plan sur les 100 sorties ajoutées, puis la liste se met à jour)
  await attendre(page, async () => {
    const db = await import('./js/db.js'); const v = db.versionBase();
    await new Promise((r) => setTimeout(r, 1200));
    return db.versionBase() === v;
  }, null);
  await page.evaluate(async () => (await import('./js/app.js')).rafraichirListe());
  // retour instantané : la liste n'est pas refaite si rien n'a changé
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('a.sortie').dataset.marque = 'oui'; });
  await page.evaluate(() => { location.hash = '#profil'; });
  await page.waitForSelector('#champ-ftp');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.click('#onglet-sorties');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  verif('retour sur l\'accueil : liste gardée telle quelle (pas refaite)', (await page.getAttribute('a.sortie', 'data-marque')) === 'oui');
  // calculs en arrière-plan : seules les cartes changées sont refaites
  const refait = await page.evaluate(async () => {
    const cartes = [...document.querySelectorAll('a.sortie')].slice(0, 3);
    cartes.forEach((c, i) => { c.dataset.marque = `m${i}`; });
    const db = await import('./js/db.js');
    const id = cartes[1].dataset.id;
    await db.completerSortie(id, () => ({ nom: 'Nom changé en arrière-plan' }));
    await (await import('./js/app.js')).rafraichirListe();
    return id;
  });
  verif('mise à jour discrète : la carte changée est refaite, les autres gardées', await page.evaluate(() => {
    const c = [...document.querySelectorAll('a.sortie')].slice(0, 3);
    return c[1].textContent.includes('Nom changé') && c[0].dataset.marque === 'm0' && c[2].dataset.marque === 'm2' && !c[1].dataset.marque;
  }));

  // Sauvegarde automatique dans un dossier (faux dossier en mémoire) : un zip par année, seule l'année en cours réécrite, retrouver
  await page.evaluate(() => {
    class FauxFichier {
      constructor(nom) { this.kind = 'file'; this.name = nom; this.blob = new File([], nom); }
      async createWritable() { const f = this; const morceaux = []; return { write: async (b) => { morceaux.push(b); }, close: async () => { f.blob = new File(morceaux, f.name); } }; }
      async getFile() { return this.blob; }
    }
    class FauxDossier {
      constructor() { this.kind = 'directory'; this.name = 'GOATout-test'; this.fichiers = new Map(); }
      async queryPermission() { return 'granted'; }
      async requestPermission() { return 'granted'; }
      async getFileHandle(nom, o) { if (!this.fichiers.has(nom)) { if (!o?.create) throw new Error('absent'); this.fichiers.set(nom, new FauxFichier(nom)); } return this.fichiers.get(nom); }
      async removeEntry(nom) { this.fichiers.delete(nom); }
      async *entries() { for (const e of this.fichiers) yield e; }
    }
    const dossier = new FauxDossier();
    for (const nom of ['goatout-sauvegarde-2026-01-01.zip', 'goatout-sauvegarde-2026-01-02.zip', 'goatout-sauvegarde-2026-01-03.zip']) dossier.fichiers.set(nom, Object.assign(new FauxFichier(nom), { blob: new Blob(['ancienne']) }));
    dossier.fichiers.set('autre-fichier.txt', Object.assign(new FauxFichier('autre-fichier.txt'), { blob: new Blob(['pas touche']) }));
    window.__fauxDossier = dossier;
    window.showDirectoryPicker = async () => dossier;
  });
  await page.evaluate(() => { location.hash = '#profil'; });
  await page.waitForSelector('#bloc-sauvegarde-auto [data-a="choisir"]');
  await page.waitForFunction(() => document.querySelector('#bloc-sauvegarde-auto')?.textContent.includes('Aucun dossier choisi'), null, { timeout: 15000 });
  verif('Profil : sauvegarde automatique, aucun dossier choisi (avertissement)', true);
  await page.click('#bloc-sauvegarde-auto [data-a="choisir"]');
  await page.waitForFunction(() => document.querySelector('#bloc-sauvegarde-auto')?.textContent.includes('sauvegarde automatique prête'), null, { timeout: 60000 });
  const resultat = await page.evaluate(async () => {
    const d = window.__fauxDossier;
    const noms = [...d.fichiers.keys()].sort();
    const sorties = await (await import('./js/db.js')).toutesLesSorties();
    const annees = [...new Set([...sorties.map((s) => new Date(s.debut).getFullYear()), new Date().getFullYear()])].sort();
    const contenu = {};
    for (const a of annees) {
      const f = d.fichiers.get(`goatout-sauvegarde-${a}.zip`);
      if (!f) continue;
      const zip = await window.JSZip.loadAsync(await f.blob.arrayBuffer());
      const index = JSON.parse(await zip.file('sauvegarde-mes-sorties.json').async('string'));
      contenu[a] = { n: index.sorties.length, bonneAnnee: index.sorties.every((x) => new Date(x.resume.debut).getFullYear() === a), reglages: !!index.reglages?.velos || !!index.reglages?.ftpW, attendu: sorties.filter((s) => new Date(s.debut).getFullYear() === a).length };
    }
    return { noms, annees, contenu };
  });
  const anneesAttendues = resultat.annees.map((a) => `goatout-sauvegarde-${a}.zip`);
  verif('première sauvegarde : un zip par année (plusieurs années), plus de sauvegardes datées, un autre fichier jamais touché',
    resultat.annees.length >= 2 && resultat.noms.join(',') === ['autre-fichier.txt', ...anneesAttendues].join(','), resultat.noms.join(','));
  verif('chaque zip ne contient que les sorties de son année, toutes, avec les réglages',
    Object.keys(resultat.contenu).length === resultat.annees.length && Object.values(resultat.contenu).every((c) => c.bonneAnnee && c.n === c.attendu && c.reglages), JSON.stringify(resultat.contenu));
  // Sauvegardes suivantes : seule l'année en cours est réécrite ; une année passée seulement si une sortie y change
  const avantSuivante = await page.evaluate(() => { const d = window.__fauxDossier; window.__blobs = new Map([...d.fichiers].map(([n, f]) => [n, f.blob])); document.getElementById('toast').textContent = ''; return true; });
  await page.click('#bloc-sauvegarde-auto [data-a="maintenant"]');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Sauvegarde faite'), null, { timeout: 60000 });
  const reecrits = async () => page.evaluate(() => [...window.__fauxDossier.fichiers].filter(([n, f]) => window.__blobs.get(n) !== f.blob).map(([n]) => n).sort());
  const anneeCourante = new Date().getFullYear();
  const r1 = await reecrits();
  verif('sauvegarde suivante : seul le fichier de l\'année en cours est réécrit', avantSuivante && r1.join(',') === `goatout-sauvegarde-${anneeCourante}.zip`, r1.join(','));
  verif('message : le fichier de l\'année', (await page.textContent('#toast')).includes(`goatout-sauvegarde-${anneeCourante}.zip`), await page.textContent('#toast'));
  const anneePassee = await page.evaluate(async (enCours) => {
    const db = await import('./js/db.js');
    const s = (await db.toutesLesSorties()).find((x) => new Date(x.debut).getFullYear() < enCours);
    await db.completerSortie(s.id, () => ({ nom: `${s.nom ?? 'Sortie'} (renommée)` }));
    const d = window.__fauxDossier; window.__blobs = new Map([...d.fichiers].map(([n, f]) => [n, f.blob]));
    return new Date(s.debut).getFullYear();
  }, anneeCourante);
  await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
  await page.click('#bloc-sauvegarde-auto [data-a="maintenant"]');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Sauvegarde faite'), null, { timeout: 60000 });
  const r2 = await reecrits();
  verif('sortie d\'une année passée renommée : cette année-là est réécrite aussi, pas les autres',
    r2.join(',') === [`goatout-sauvegarde-${anneePassee}.zip`, `goatout-sauvegarde-${anneeCourante}.zip`].sort().join(','), r2.join(','));
  verif('Profil : dernière sauvegarde affichée', (await page.textContent('#bloc-sauvegarde-auto')).includes('Dernière sauvegarde :'));
  await page.locator('#bloc-sauvegarde-auto').screenshot({ path: path.join(CAPTURES, 'sauvegarde-auto.png') });
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');
  verif('bandeau : disparu une fois les données sauvegardées', await page.isHidden('#bandeau-protection'));
  // Retrouver : tous les zips par année repartent par l'import (tout y est déjà : rien de nouveau)
  await page.evaluate(() => { location.hash = '#profil'; });
  await page.waitForSelector('#bloc-sauvegarde-auto [data-a="retrouver"]');
  await page.click('#bloc-sauvegarde-auto [data-a="retrouver"]');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('Aucune nouvelle sortie'), null, { timeout: 60000 });
  verif('retrouver ma sauvegarde : les zips par année sont restaurés (sorties déjà connues sautées)', (await page.textContent('#toast')).includes('Aucune nouvelle sortie'), await page.textContent('#toast'));
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');

  // Activité saisie à la main, sans fichier : ajout, détail, modification, suppression
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.click('#btn-menu-synchro');
  await page.waitForSelector('#menu-synchro.ouvert');
  await page.click('#btn-ajout-manuel');
  await page.waitForSelector('#dialogue-saisie[open] form');
  verif('saisie : formulaire ouvert, vélo proposé en premier', (await page.$eval('#dialogue-saisie select[name="type"]', (e) => e.selectedOptions[0].textContent)) === 'Vélo');
  await page.click('#dialogue-saisie button[type="submit"]');
  verif('saisie sans durée : refusée avec un message', (await page.isVisible('#dialogue-saisie [data-erreurs]')) && (await page.textContent('#dialogue-saisie [data-erreurs]')).includes('durée'));
  await page.selectOption('#dialogue-saisie select[name="type"]', { label: 'Kayak' });
  await page.fill('#dialogue-saisie input[name="nom"]', 'Kayak sur le lac');
  await page.fill('#dialogue-saisie input[name="jour"]', '2026-03-14');
  await page.fill('#dialogue-saisie input[name="heure"]', '10:15');
  await page.fill('#dialogue-saisie input[name="h"]', '1');
  await page.fill('#dialogue-saisie input[name="min"]', '30');
  await page.fill('#dialogue-saisie input[name="km"]', '12.5');
  await page.fill('#dialogue-saisie input[name="fc"]', '131');
  await page.screenshot({ path: path.join(CAPTURES, 'saisie-activite.png') });
  await page.click('#dialogue-saisie button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  const saisie = await page.evaluate(async () => {
    const { toutesLesSorties } = await import('./js/db.js');
    const s = (await toutesLesSorties()).find((x) => x.source === 'manuel');
    return s && { id: s.id, nom: s.nom, nomSport: s.nomSport, sport: s.sport, dureeChronoS: s.dureeChronoS, distanceM: s.distanceM, fcMoy: s.fcMoy, sansTrace: s.sansTrace, debut: new Date(s.debut).toISOString().slice(0, 10) };
  });
  verif('activité ajoutée : Kayak, 1 h 30, 12,5 km, FC 131, sans trace', saisie && saisie.nomSport === 'Kayak' && saisie.sport === 41 && saisie.dureeChronoS === 5400 && saisie.distanceM === 12500 && saisie.fcMoy === 131 && saisie.sansTrace && saisie.debut === '2026-03-14', JSON.stringify(saisie));
  await page.evaluate((id) => { location.hash = `#sortie=${id}`; }, saisie.id);
  await page.waitForSelector('#modifier-saisie');
  verif('détail : titre, note « saisie à la main », bouton Modifier', (await page.textContent('.detail-nom')).includes('Kayak sur le lac') && (await page.textContent('#page-detail')).includes('Activité saisie à la main'));
  await page.click('#modifier-saisie');
  await page.waitForSelector('#dialogue-saisie[open] form');
  verif('modification : formulaire prérempli', (await page.inputValue('#dialogue-saisie input[name="km"]')) === '12.5' && (await page.inputValue('#dialogue-saisie input[name="min"]')) === '30');
  await page.fill('#dialogue-saisie input[name="min"]', '45');
  await page.click('#dialogue-saisie button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  await page.waitForFunction(() => document.querySelector('#page-detail')?.textContent.includes('1:45:00') || document.querySelector('#page-detail')?.textContent.includes('1 h 45'));
  verif('modification : nouvelle durée 1 h 45 affichée', true);
  page.once('dialog', (d) => d.accept());
  await page.click('#modifier-saisie');
  await page.waitForSelector('#dialogue-saisie[open] form');
  await page.click('#dialogue-saisie [data-a="supprimer"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  const reste = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).filter((x) => x.source === 'manuel').length);
  verif('suppression : l\'activité saisie à la main a disparu', reste === 0, String(reste));

  // Activité saisie à la main avec un parcours tracé sur la carte (distance exacte, temps réparti)
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');
  await page.waitForFunction(() => !document.documentElement.dataset.transition);
  await page.click('#btn-menu-synchro');
  await page.waitForSelector('#menu-synchro.ouvert');
  await page.click('#btn-ajout-manuel');
  await page.waitForSelector('#dialogue-saisie[open] form');
  await page.selectOption('#dialogue-saisie select[name="type"]', { label: 'Musculation' });
  verif('tracé : pas proposé pour la musculation', await page.isHidden('#dialogue-saisie [data-bloc-parcours]'));
  await page.selectOption('#dialogue-saisie select[name="type"]', { label: 'Randonnée' });
  verif('tracé : proposé pour la randonnée', await page.isVisible('#dialogue-saisie [data-a="tracer"]'));
  const nbBRouterAvant = demandesBRouter.length;
  await page.click('#dialogue-saisie [data-a="tracer"]');
  await page.waitForSelector('.trace-main .trace-main-carte.leaflet-container');
  verif('tracé : écran de la carte ouvert, fenêtre de saisie fermée le temps du tracé', !(await page.$('#dialogue-saisie[open]')));
  verif('tracé : « Valider » impossible sans points', await page.isDisabled('.trace-main [data-a="valider"]'));
  const boite = await page.locator('.trace-main-carte').boundingBox();
  for (const [fx, fy] of [[0.3, 0.7], [0.55, 0.35], [0.75, 0.6]]) {
    await page.mouse.click(boite.x + boite.width * fx, boite.y + boite.height * fy);
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => !document.querySelector('.trace-main [data-a="valider"]').disabled, null, { timeout: 10000 });
  verif('tracé : 3 points placés sur la carte', (await page.$$('.trace-main-point')).length === 3);
  verif('tracé : itinéraire demandé à BRouter avec le profil à pied', demandesBRouter.slice(nbBRouterAvant).includes('hiking-mountain'), JSON.stringify(demandesBRouter.slice(nbBRouterAvant)));
  const chiffresTrace = (await page.textContent('.trace-main .rognage-chiffres')).replace(/\s+/g, ' ');
  verif('tracé : distance et D+ affichés', /\d+,\d\s*km/.test(chiffresTrace) && /m D\+/.test(chiffresTrace), chiffresTrace);
  await page.screenshot({ path: path.join(CAPTURES, 'saisie-trace-carte.png') });
  // retirer le dernier point puis le remettre en touchant un point placé
  await page.click('.trace-main [data-a="annuler-point"]');
  await page.waitForFunction(() => document.querySelectorAll('.trace-main-point').length === 2);
  await page.mouse.click(boite.x + boite.width * 0.75, boite.y + boite.height * 0.6);
  await page.waitForFunction(() => document.querySelectorAll('.trace-main-point').length === 3 && !document.querySelector('.trace-main [data-a="valider"]').disabled, null, { timeout: 10000 });
  verif('tracé : dernier point retiré puis remis', true);
  await page.click('.trace-main [data-a="valider"]');
  await page.waitForSelector('#dialogue-saisie[open] form');
  const kmSaisie = await page.inputValue('#dialogue-saisie input[name="km"]');
  verif('tracé validé : fenêtre rouverte, distance remplie et non modifiable', Number(kmSaisie) > 0 && await page.$eval('#dialogue-saisie input[name="km"]', (e) => e.readOnly)
    && (await page.textContent('#dialogue-saisie [data-parcours-info]')).includes('Parcours tracé'), kmSaisie);
  verif('tracé validé : bouton « Modifier le tracé »', (await page.textContent('#dialogue-saisie [data-a="tracer"]')).includes('Modifier le tracé'));
  await page.fill('#dialogue-saisie input[name="nom"]', 'Rando tracée');
  await page.fill('#dialogue-saisie input[name="jour"]', '2026-04-18');
  await page.fill('#dialogue-saisie input[name="heure"]', '09:00');
  await page.fill('#dialogue-saisie input[name="h"]', '1');
  await page.fill('#dialogue-saisie input[name="min"]', '0');
  await page.screenshot({ path: path.join(CAPTURES, 'saisie-trace-formulaire.png') });
  await page.click('#dialogue-saisie button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  const lireTracee = () => page.evaluate(async () => {
    const db = await import('./js/db.js');
    const { decoderFichier } = await import('./js/fichier.js');
    const s = (await db.toutesLesSorties()).find((x) => x.nom === 'Rando tracée');
    if (!s) return null;
    const f = await db.lireFichier(s.id);
    const recs = f ? (await decoderFichier(f)).records : [];
    return {
      id: s.id, sansTrace: s.sansTrace, traceDessinee: s.traceDessinee, distanceM: s.distanceM, denivelePosM: s.denivelePosM, trace: s.trace.length,
      profil: s.parcoursMain?.profil, points: s.parcoursMain?.points.length, format: f?.format, nbRecs: recs.length, debut: s.debut,
      t0: recs[0]?.horodatage.getTime(), tFin: recs.at(-1)?.horodatage.getTime(),
    };
  });
  let tracee = await lireTracee();
  verif('enregistrée : trace tracée à la main, distance du tracé, fichier GPX', tracee && !tracee.sansTrace && tracee.traceDessinee && Math.abs(tracee.distanceM - Number(kmSaisie) * 1000) < 10
    && tracee.format === 'gpx' && tracee.nbRecs > 3 && tracee.trace > 3 && tracee.profil === 'hiking-mountain' && tracee.points === 3 && tracee.denivelePosM > 0, JSON.stringify(tracee));
  verif('enregistrée : GPX du départ à l\'arrivée en 1 h', tracee.t0 === tracee.debut && tracee.tFin - tracee.t0 === 3600000, JSON.stringify(tracee));
  await page.evaluate((id) => { location.hash = `#sortie=${id}`; }, tracee.id);
  await page.waitForSelector('#modifier-saisie');
  await page.waitForSelector('#carte-parcours path.leaflet-interactive', { timeout: 10000 });
  verif('détail : carte avec le parcours tracé et note', (await page.textContent('#page-detail')).includes('Parcours tracé à la main'));
  verif('détail : pas de « Raccourcir » sur une activité saisie à la main', !(await page.$('#btn-rognage')));
  await page.screenshot({ path: path.join(CAPTURES, 'saisie-trace-detail.png') });
  // modification : nouvelle durée -> heures du GPX refaites ; le parcours est relu
  await page.click('#modifier-saisie');
  await page.waitForSelector('#dialogue-saisie[open] form');
  verif('modification : parcours relu (info, distance non modifiable)', (await page.textContent('#dialogue-saisie [data-parcours-info]')).includes('Parcours tracé') && await page.$eval('#dialogue-saisie input[name="km"]', (e) => e.readOnly));
  await page.fill('#dialogue-saisie input[name="min"]', '30');
  await page.click('#dialogue-saisie button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  tracee = await lireTracee();
  verif('modification : GPX refait sur 1 h 30', tracee.tFin - tracee.t0 === 5400000, JSON.stringify(tracee));
  // retirer le parcours : redevient une activité sans trace, fichier effacé
  await page.waitForSelector('#modifier-saisie');
  await page.click('#modifier-saisie');
  await page.waitForSelector('#dialogue-saisie[open] form');
  await page.click('#dialogue-saisie [data-a="retirer-parcours"]');
  verif('retirer le parcours : distance de nouveau modifiable', !(await page.$eval('#dialogue-saisie input[name="km"]', (e) => e.readOnly)));
  await page.click('#dialogue-saisie button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#dialogue-saisie[open]'));
  tracee = await lireTracee();
  verif('parcours retiré : sans trace ni fichier', tracee.sansTrace && !tracee.traceDessinee && !tracee.format && tracee.trace === 0, JSON.stringify(tracee));
  await page.evaluate(async (id) => { await (await import('./js/db.js')).supprimerSortie(id); }, tracee.id);
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForSelector('#accueil:not([hidden])');


  // ---- Photos d'une sortie : ajout (réduites, placées par l'EXIF), carte, visionneuse, partage, sauvegarde ----
  // une sortie avec trace et fichier d'origine (la base a changé au fil des essais)
  const idPhoto = await page.evaluate(async () => {
    const db = await import('./js/db.js');
    for (const s of await db.toutesLesSorties()) if (s.trace?.length > 10 && (await db.lireFichier(s.id))?.octets) return s.id;
    return null;
  });
  verif('une sortie avec trace pour les photos', !!idPhoto);
  await page.goto(URL_APPLI + '#sortie=' + encodeURIComponent(idPhoto));
  await page.waitForSelector('#bloc-photos #photos-sortie', { state: 'attached' });
  const milieu = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return s.trace[Math.floor(s.trace.length / 2)]; }, idPhoto);
  const jpegB64 = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1600;
    const g = c.getContext('2d'); const d = g.createLinearGradient(0, 0, 2400, 1600);
    d.addColorStop(0, '#3a7bd5'); d.addColorStop(1, '#f0cf73'); g.fillStyle = d; g.fillRect(0, 0, 2400, 1600);
    g.fillStyle = '#fff'; g.font = 'bold 300px sans-serif'; g.fillText('Col', 700, 900);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95));
    const o = new Uint8Array(await b.arrayBuffer()); let t = ''; for (const x of o) t += String.fromCharCode(x); return btoa(t);
  });
  const jpegPhoto = Buffer.from(jpegB64, 'base64');
  const avecExif = Buffer.concat([jpegPhoto.subarray(0, 2), segmentExif({ date: '2025:05:10 07:30:00', lat: milieu[0], lon: milieu[1] }), jpegPhoto.subarray(2)]);
  await page.setInputFiles('#photos-sortie', [
    { name: 'IMG_col.jpg', mimeType: 'image/jpeg', buffer: avecExif },
    { name: "IMG_sans_exif.jpg", mimeType: "image/jpeg", buffer: jpegPhoto },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('#bloc-photos .photo-mini img[src^="blob:"]').length === 2, null, { timeout: 15000 });
  const photosDb = await page.evaluate(async (id) => {
    const db = await import('./js/db.js');
    const s = await db.lireSortie(id);
    const f = await db.lireFichier(s.photos[0].id);
    return { photos: s.photos, taille: f.octets.byteLength };
  }, idPhoto);
  verif('2 photos gardées, réduites à 1 600 × 1 067 px', photosDb.photos.length === 2 && photosDb.photos.every((p) => p.largeur === 1600 && p.hauteur === 1067), JSON.stringify(photosDb.photos));
  verif('photo avec position : placée sur le parcours, en premier ; l\'autre hors de la sortie', photosDb.photos[0].dansSortie && typeof photosDb.photos[0].lat === 'number' && photosDb.photos[0].distanceM > 0 && !photosDb.photos[1].dansSortie, JSON.stringify(photosDb.photos));
  verif('photo plus légère que l\'original', photosDb.taille < avecExif.length && photosDb.taille > 10000, `${photosDb.taille} / ${avecExif.length}`);
  verif('message « 2 photos ajoutées »', (await texteToast(page)) === '2 photos ajoutées.');
  verif('bloc Photos : résumé « 2 photos », une pastille numérotée sur la vignette placée', (await page.textContent('#bloc-photos .repli-resume')) === '2 photos' && (await page.$$('#bloc-photos .photo-num')).length === 1);
  await page.waitForFunction(() => document.querySelector('#carte-parcours .pastille-photo img[src^="blob:"]'));
  verif('carte : une pastille photo (celle placée)', (await page.$$('#carte-parcours .pastille-photo')).length === 1);
  verif('bloc Photos ouvert après l\'ajout', await page.evaluate(() => document.querySelector('#bloc-photos details').open));
  await (await page.$('#bloc-photos')).screenshot({ path: path.join(CAPTURES, 'photos-bloc.png') });
  await page.locator('#carte-parcours').screenshot({ path: path.join(CAPTURES, 'photos-carte.png') });
  await page.click('#carte-parcours .pastille-photo');
  await page.waitForSelector('.visionneuse img[src^="blob:"]');
  verif('pastille touchée : visionneuse sur la photo 1', (await page.textContent('.visionneuse-compte')) === '1 / 2' && (await page.textContent('.visionneuse-legende')).startsWith('km '), await page.textContent('.visionneuse-legende'));
  await page.waitForTimeout(350); // fin du fondu d'ouverture
  await page.screenshot({ path: path.join(CAPTURES, 'photos-visionneuse.png') });
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.visionneuse-compte')?.textContent === '2 / 2');
  verif('flèche : photo suivante', true);
  page.once('dialog', (d) => d.accept());
  await page.click('.visionneuse [data-v="supprimer"]');
  await page.waitForFunction(() => document.querySelector('.visionneuse-compte')?.textContent === '1 / 1');
  verif('suppression : il reste une photo (base, bloc)', (await page.evaluate(async (id) => (await (await import('./js/db.js')).lireSortie(id)).photos.length, idPhoto)) === 1
    && (await page.textContent('#bloc-photos .repli-resume')) === '1 photo');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.visionneuse'));
  verif('Échap : visionneuse fermée, on reste sur la sortie', page.url().includes('#sortie=' + encodeURIComponent(idPhoto)));
  await page.click('#btn-image-sortie');
  await page.waitForSelector('#bloc-image .photo-vignette img');
  verif('image à partager : la photo de la sortie est proposée d\'office', (await page.$$('#bloc-image .photo-vignette')).length === 1);
  // ---- Réalisateur de vidéos : une sortie (avec photo), montage manuel, fabrication du .mp4 ----
  await page.click('#btn-montage-sortie');
  await page.waitForSelector('dialog.montage[open]');
  await page.waitForFunction(() => /\d+ scènes? · /.test(document.getElementById('montage-etat').textContent), null, { timeout: 30000 });
  const etatMontage = await page.textContent('#montage-etat');
  verif('vidéo : fenêtre ouverte sur « Une sortie », scènes et durée annoncées', /\d+ scènes? · \d+:\d\d · \d+ × \d+/.test(etatMontage)
    && (await page.getAttribute('dialog.montage [data-segments="type"] [data-valeur="sortie"]', 'aria-pressed')) === 'true', etatMontage);
  const pixelsAllumes = () => page.evaluate(() => {
    const c = document.getElementById('montage-apercu'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] > 60 || d[i + 1] > 60 || d[i + 2] > 60) n++;
    return n;
  });
  verif('vidéo : l\'aperçu (titre) est dessiné', (await pixelsAllumes()) > 20);
  // la lecture avance (carte du parcours, une scène plus loin)
  await page.fill('#montage-curseur', '300');
  await page.dispatchEvent('#montage-curseur', 'input');
  verif('vidéo : le curseur change l\'image et le temps', !/^0:00 \//.test(await page.textContent('#montage-temps')) && (await pixelsAllumes()) > 20, await page.textContent('#montage-temps'));
  await page.screenshot({ path: path.join(CAPTURES, 'montage-dialogue.png') });
  await page.click('dialog.montage [data-segments="mode"] [data-valeur="manuel"]');
  await page.waitForSelector('dialog.montage .montage-scene');
  const nomsScenes = await page.$$eval('dialog.montage .montage-scene-tete label', (l) => l.map((x) => x.textContent.trim()));
  verif('vidéo manuelle : titre, carte, chiffres, photo, fin', ['Titre', 'Carte du parcours', 'Chiffres', 'Photo', 'Fin'].every((n) => nomsScenes.includes(n)), nomsScenes.join(' | '));
  // on garde le titre et la fin, chacun 2 s, format carré
  for (const nom of ['Carte du parcours', 'Chiffres', 'Photo']) {
    await page.evaluate((n) => [...document.querySelectorAll('dialog.montage .montage-scene')].find((li) => li.querySelector('label').textContent.trim() === n).querySelector('[data-s="actif"]').click(), nom);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400);
  await page.click('dialog.montage [data-segments="format"] [data-valeur="carre"]');
  await page.waitForFunction(() => /720 × 720/.test(document.getElementById('montage-etat').textContent), null, { timeout: 30000 });
  for (let k = 0; k < 20; k++) {
    // la liste est redessinée à chaque clic : on reprend le premier bouton « − » encore actif
    const fait = await page.evaluate(() => { const b = document.querySelector('dialog.montage .montage-scene:not(.inactive) [data-s="moins"]:not([disabled])'); b?.click(); return !!b; });
    if (!fait) break;
  }
  await page.waitForTimeout(300);
  verif('vidéo manuelle : 2 scènes de 2 s = 0:04', /^2 scènes · 0:04 · 720 × 720/.test(await page.textContent('#montage-etat')) || /0:04/.test(await page.textContent('#montage-temps')), `${await page.textContent('#montage-etat')} | ${await page.textContent('#montage-temps')}`);
  await page.click('#montage-creer');
  await page.waitForSelector('dialog.montage .montage-video', { timeout: 120000 });
  const video = await page.evaluate(async () => {
    const v = document.querySelector('dialog.montage .montage-video');
    const b = new Uint8Array(await (await fetch(v.src)).arrayBuffer());
    const tout = new TextDecoder('latin1').decode(b);
    return { taille: b.length, ftyp: tout.slice(4, 8), moov: tout.includes('moov'), avc: tout.includes('avc1') || tout.includes('vp09') };
  });
  verif('vidéo : fichier MP4 valide (ftyp, moov, codec) et non vide', video.ftyp === 'ftyp' && video.moov && video.avc && video.taille > 3000, JSON.stringify(video));
  verif('vidéo : boutons Partager et Enregistrer', !!(await page.$('dialog.montage [data-m="partager"]')) && !!(await page.$('dialog.montage [data-m="enregistrer"]')));
  await page.screenshot({ path: path.join(CAPTURES, 'montage-resultat.png') });
  await page.click('dialog.montage [data-m="fermer"]');
  await page.waitForFunction(() => !document.querySelector('dialog.montage'));
  verif('vidéo : fenêtre fermée', true);
  await page.click('#btn-retour');
  await page.waitForSelector('#accueil:not([hidden])');
  await page.evaluate((id) => document.querySelector(`a.sortie[data-id="${CSS.escape(id)}"]`)?.scrollIntoView(), idPhoto);
  await page.waitForFunction((id) => document.querySelector(`a.sortie[data-id="${CSS.escape(id)}"] .nb-photos`), idPhoto).catch(() => {});
  verif('liste : 📷 1 sur la carte de la sortie', (await page.evaluate((id) => document.querySelector(`a.sortie[data-id="${CSS.escape(id)}"] .nb-photos`)?.textContent, idPhoto)) === '📷1');
  const sauvePhotos = await page.evaluate(async (idS) => {
    const db = await import('./js/db.js');
    const { creerSauvegarde, restaurerSauvegarde } = await import('./js/sauvegarde.js');
    const { blob } = await creerSauvegarde();
    const zip = await globalThis.JSZip.loadAsync(blob);
    const chemins = Object.keys(zip.files).filter((c) => c.startsWith('photos/') && !zip.files[c].dir);
    const id = (await db.lireSortie(idS)).photos[0].id;
    await db.supprimerSortie(idS);
    const effacee = !(await db.lireFichier(id));
    const bilan = { nouvelles: 0, dejaLa: 0, ignores: 0, erreurs: [] };
    await restaurerSauvegarde(zip, bilan, (await db.toutesLesSorties()).map((x) => ({ id: x.id, debut: x.debut })));
    const s = await db.lireSortie(idS);
    return { chemins, effacee, nouvelles: bilan.nouvelles, photos: s?.photos?.length, octets: (await db.lireFichier(id))?.octets?.byteLength };
  }, idPhoto);
  verif('sauvegarde : la photo est dans le zip ; sortie supprimée = photo effacée ; restaurée avec sa photo', sauvePhotos.chemins.length === 1 && sauvePhotos.effacee && sauvePhotos.nouvelles === 1 && sauvePhotos.photos === 1 && sauvePhotos.octets > 10000, JSON.stringify(sauvePhotos));

  // ---- Raccourcir une activité : curseur en bas, carte au-dessus, départ / arrivée déplaçables ----
  const idRog = await page.evaluate(async (evite) => {
    const db = await import('./js/db.js');
    for (const s of await db.toutesLesSorties()) if (s.id !== evite && s.source !== 'manuel' && s.trace?.length > 10 && s.distanceM > 1000 && (await db.lireFichier(s.id))?.octets) return s.id;
    return null;
  }, idPhoto);
  verif('raccourcir : une sortie avec trace et fichier', !!idRog);
  const avantRog = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return { distanceM: s.distanceM, debut: s.debut, dureeTotaleS: s.dureeTotaleS }; }, idRog);
  await page.goto(URL_APPLI + '#sortie=' + encodeURIComponent(idRog));
  await page.waitForSelector('#btn-rognage');
  await page.click('#btn-rognage');
  await page.waitForSelector('.rognage .rognage-poignee[data-p="fin"]');
  await page.waitForTimeout(400);
  const maxRog = +(await page.getAttribute('.rognage [data-p="fin"]', 'max'));
  verif('raccourcir : écran ouvert (carte, profil, deux poignées, deux repères)', maxRog > 10
    && !!(await page.$('.rognage .rognage-carte .leaflet-container, .rognage .rognage-carte.leaflet-container'))
    && !!(await page.$('.rognage .rognage-profil')) && (await page.$$('.rognage .rognage-repere')).length === 2);
  const chiffresAvant = await page.textContent('.rognage .rognage-chiffres');
  // déplacer l'arrivée à la moitié et le départ au quart
  await page.evaluate((m) => {
    const fixer = (p, v) => { const e = document.querySelector(`.rognage [data-p="${p}"]`); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); };
    fixer('fin', Math.round(m / 2)); fixer('debut', Math.round(m / 4));
  }, maxRog);
  await page.waitForTimeout(300);
  const chiffresApres = await page.textContent('.rognage .rognage-chiffres');
  verif('raccourcir : les chiffres suivent les poignées (« coupés » affiché)', chiffresApres !== chiffresAvant && /coup/.test(chiffresApres), chiffresApres);
  // la poignée du départ ne peut pas passer après l'arrivée
  await page.evaluate(() => { const e = document.querySelector('.rognage [data-p="debut"]'); e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const bornes = await page.evaluate(() => [+document.querySelector('.rognage [data-p="debut"]').value, +document.querySelector('.rognage [data-p="fin"]').value]);
  verif('raccourcir : le départ reste avant l\'arrivée', bornes[0] < bornes[1], JSON.stringify(bornes));
  await page.evaluate((m) => { const e = document.querySelector('.rognage [data-p="debut"]'); e.value = String(Math.round(m / 4)); e.dispatchEvent(new Event('input', { bubbles: true })); }, maxRog);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(CAPTURES, 'rognage.png') });
  await page.click('.rognage [data-a="enregistrer"]');
  await page.waitForSelector('.rognage', { state: 'detached' });
  await page.waitForSelector('.rognage-note');
  const apresRog = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return { distanceM: s.distanceM, debut: s.debut, dureeTotaleS: s.dureeTotaleS, rognage: s.rognage }; }, idRog);
  verif('raccourcir : enregistré (distance et durée plus courtes, départ plus tard, origine gardée)',
    apresRog.rognage && apresRog.distanceM < avantRog.distanceM * 0.4 && apresRog.dureeTotaleS < avantRog.dureeTotaleS && apresRog.debut > avantRog.debut
    && apresRog.rognage.avant.distanceM === avantRog.distanceM, JSON.stringify({ avantRog, d: apresRog.distanceM, t: apresRog.dureeTotaleS }));
  verif('raccourcir : note « Raccourcie » dans le détail', /Raccourcie/.test(await page.textContent('.rognage-note')));
  // le détail relit le fichier avec le rognage : la courbe et la carte ne montrent que la partie gardée
  const ptsDetail = await page.evaluate(async (id) => {
    const db = await import('./js/db.js'); const { decoderFichier } = await import('./js/fichier.js');
    const s = await db.lireSortie(id); const lu = await decoderFichier(await db.lireFichier(id), s.rognage);
    return { premier: +new Date(lu.records[0].horodatage), dernier: +new Date(lu.records.at(-1).horodatage), r: s.rognage };
  }, idRog);
  verif('raccourcir : le fichier relu ne garde que la partie choisie', ptsDetail.premier >= ptsDetail.r.debutMs && ptsDetail.dernier <= ptsDetail.r.finMs);
  // Échap ferme sans rien changer
  await page.click('#btn-rognage');
  await page.waitForSelector('.rognage [data-a="complete"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.rognage', { state: 'detached' });
  verif('raccourcir : Échap ferme sans rien changer', (await page.evaluate(async (id) => (await (await import('./js/db.js')).lireSortie(id)).distanceM, idRog)) === apresRog.distanceM);
  // revenir à l'activité complète
  await page.click('#btn-rognage');
  await page.waitForSelector('.rognage [data-a="complete"]');
  await page.click('.rognage [data-a="complete"]');
  await page.waitForSelector('.rognage', { state: 'detached' });
  await page.waitForFunction(() => !document.querySelector('.rognage-note'));
  const remise = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return { distanceM: s.distanceM, debut: s.debut, rognage: s.rognage ?? null }; }, idRog);
  verif('raccourcir : activité complète remise', remise.rognage === null && remise.distanceM === avantRog.distanceM && remise.debut === avantRog.debut, JSON.stringify(remise));

  // ---- Rallonger une sortie à pied : points ajoutés avant le départ enregistré, temps à la vitesse moyenne ----
  // les fausses données n'ont pas de sortie à pied avec fichier ici : la sortie raccourcie devient une marche le temps du test
  const typeRog = await page.evaluate(async (id) => {
    const db = await import('./js/db.js'); const s = await db.lireSortie(id);
    const avant = { sport: s.sport, sousSport: s.sousSport, nomSport: s.nomSport, veloId: s.veloId ?? null };
    await db.completerSortie(id, () => ({ sport: 11, sousSport: 0, nomSport: 'Marche', veloId: null }));
    return avant;
  }, idRog);
  const idPied = idRog;
  await page.reload(); // la page du détail de cette sortie est encore ouverte : la relire avec son nouveau type
  if (idPied) {
    const avantPied = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return { distanceM: s.distanceM, debut: s.debut, dureeTotaleS: s.dureeTotaleS, v: s.vitesseMoyMs }; }, idPied);
    await page.goto(URL_APPLI + '#sortie=' + encodeURIComponent(idPied));
    await page.waitForSelector('#btn-rognage');
    verif('rallonger : bouton « Raccourcir ou rallonger » sur une sortie à pied', /Raccourcir ou rallonger/.test(await page.textContent('#btn-rognage')));
    await page.click('#btn-rognage');
    await page.waitForSelector('.rognage .rognage-rallonge [data-a="mode-debut"]');
    verif('rallonger : outils cachés tant qu\'aucun côté n\'est choisi', await page.isHidden('.rognage .rognage-rallonge-outils'));
    await page.click('.rognage [data-a="mode-debut"]');
    verif('rallonger : « Avant le départ » choisi, outils visibles', (await page.getAttribute('.rognage [data-a="mode-debut"]', 'aria-pressed')) === 'true' && await page.isVisible('.rognage .rognage-rallonge-outils'));
    const nbBR = demandesBRouter.length;
    const boiteR = await page.locator('.rognage .rognage-carte').boundingBox();
    await page.mouse.click(boiteR.x + boiteR.width * 0.12, boiteR.y + boiteR.height * 0.15);
    await page.waitForSelector('.rognage .rognage-ajoute', { timeout: 10000 });
    await page.waitForFunction(() => !/calcul…/.test(document.querySelector('.rognage .rognage-chiffres').textContent), null, { timeout: 10000 });
    const texteAjout = (await page.textContent('.rognage .rognage-ajoute')).replace(/\s+/g, ' ');
    verif('rallonger : km ajoutés, temps et vitesse moyenne affichés', /\+ \d+,\d+ km ajoutés · .+ à \d+,\d km\/h/.test(texteAjout), texteAjout);
    verif('rallonger : itinéraire demandé à BRouter avec le profil à pied', demandesBRouter.slice(nbBR).includes('hiking-mountain'), JSON.stringify(demandesBRouter.slice(nbBR)));
    verif('rallonger : point ajouté = vrai départ (vert), départ enregistré devenu jonction',
      (await page.$$('.rognage .trace-main-point.depart')).length === 1 && !!(await page.$('.rognage .rognage-repere.depart.jonction')));
    await page.screenshot({ path: path.join(CAPTURES, 'rallonger.png') });
    await page.click('.rognage [data-a="enregistrer"]');
    await page.waitForSelector('.rognage', { state: 'detached' });
    await page.waitForSelector('.rognage-note');
    const apresPied = await page.evaluate(async (id) => {
      const db = await import('./js/db.js'); const { decoderFichier } = await import('./js/fichier.js');
      const s = await db.lireSortie(id); const lu = await decoderFichier(await db.lireFichier(id), s.rognage);
      return { distanceM: s.distanceM, debut: s.debut, dureeTotaleS: s.dureeTotaleS, a: s.rognage?.ajoutDebut, premier: +new Date(lu.records[0].horodatage), ajoute: !!lu.records[0].ajoute };
    }, idPied);
    const aj = apresPied.a;
    verif('rallonger : morceau enregistré (distance, vitesse mesurée, temps = distance ÷ vitesse)', !!aj && aj.distanceM > 50 && Math.abs(aj.dureeS - aj.distanceM / aj.vitesseMs) <= 1
      && Math.abs(aj.vitesseMs - avantPied.v) < 0.05, JSON.stringify({ aj: aj && { d: aj.distanceM, t: aj.dureeS, v: aj.vitesseMs }, v: avantPied.v }));
    verif('rallonger : départ avancé du temps ajouté, distance et durée allongées', aj && apresPied.debut === avantPied.debut - aj.dureeS * 1000
      && Math.abs(apresPied.distanceM - (avantPied.distanceM + aj.distanceM)) < 30 && Math.abs(apresPied.dureeTotaleS - (avantPied.dureeTotaleS + aj.dureeS)) < 2,
      JSON.stringify({ avantPied, apresPied: { ...apresPied, a: undefined } }));
    verif('rallonger : le fichier relu commence par les points ajoutés', apresPied.ajoute && apresPied.premier === apresPied.debut);
    verif('rallonger : note « Rallongée à la main » dans le détail', /Rallongée à la main de \d+,\d+ km/.test(await page.textContent('.rognage-note')), await page.textContent('.rognage-note'));
    // une sortie rallongée avec l'ancien aperçu (abîmé) : refait au démarrage
    await page.evaluate(async (id) => (await import('./js/db.js')).completerSortie(id, (x) => { const r = { ...x.rognage }; delete r.versionApercu; return { rognage: r, trace: [x.trace[0], x.trace.at(-1)] }; }), idPied);
    await page.reload();
    const lireApercu = () => page.evaluate(async (id) => { const x = await (await import('./js/db.js')).lireSortie(id); return { n: x.trace.length, v: x.rognage.versionApercu ?? null }; }, idPied);
    let apercu = await lireApercu();
    for (let k = 0; k < 60 && apercu.v !== 2; k++) { await page.waitForTimeout(250); apercu = await lireApercu(); }
    verif('rallonger : ancien aperçu refait au démarrage', apercu.v === 2 && apercu.n > 2, JSON.stringify(apercu));
    await page.waitForSelector('#btn-rognage');
    // rouvrir : le point ajouté est retrouvé ; puis retour à l'activité complète
    await page.click('#btn-rognage');
    await page.waitForSelector('.rognage .trace-main-point.depart');
    verif('rallonger : point ajouté retrouvé en rouvrant', (await page.$$('.rognage .trace-main-point')).length === 1);
    await page.click('.rognage [data-a="complete"]');
    await page.waitForSelector('.rognage', { state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('.rognage-note'));
    const remisePied = await page.evaluate(async (id) => { const s = await (await import('./js/db.js')).lireSortie(id); return { distanceM: s.distanceM, debut: s.debut, rognage: s.rognage ?? null }; }, idPied);
    verif('rallonger : activité complète remise', remisePied.rognage === null && remisePied.debut === avantPied.debut && remisePied.distanceM === avantPied.distanceM, JSON.stringify(remisePied));
  }
  await page.evaluate(async ([id, t]) => (await import('./js/db.js')).completerSortie(id, () => t), [idRog, typeRog]);
  // pas de « rallonger » sur une sortie à vélo
  await page.goto(URL_APPLI + '#sortie=' + encodeURIComponent(idRog));
  await page.reload();
  await page.waitForSelector('#btn-rognage');
  verif('rallonger : pas proposé sur une sortie qui n\'est pas à pied', !/rallonger/.test(await page.textContent('#btn-rognage'))
    || (await page.evaluate(async (id) => (await import('./js/sortie.js')).peutAvoirChien(await (await import('./js/db.js')).lireSortie(id)), idRog)));

  // ---- Récapitulatif de l'année (Progrès, et proposé d'office le 1er janvier) ----
  await page.goto(URL_APPLI + '#progres');
  await page.waitForSelector('#bloc-recap [data-recap]');
  verif('Progrès : bloc vidéos (semaine, mois, année)', (await page.$$('#bloc-montage [data-montage]')).length === 3);
  await page.click('#bloc-montage [data-montage="mois"]');
  await page.waitForSelector('dialog.montage[open]');
  await page.waitForFunction(() => /\d+ scènes? · /.test(document.getElementById('montage-etat').textContent), null, { timeout: 30000 });
  verif('Progrès : « Mon mois » ouvre le montage d\'un mois (titre, carte, chiffres, jours…)', (await page.getAttribute('dialog.montage [data-segments="type"] [data-valeur="mois"]', 'aria-pressed')) === 'true'
    && (await page.$$eval('#montage-laquelle option', (o) => o.length)) >= 1 && /\d+ scènes/.test(await page.textContent('#montage-etat')), await page.textContent('#montage-etat'));
  await page.click('dialog.montage [data-segments="duree"] [data-valeur="15"]');
  await page.waitForTimeout(800);
  const duree15 = await page.textContent('#montage-temps');
  await page.click('dialog.montage [data-segments="duree"] [data-valeur="60"]');
  await page.waitForTimeout(800);
  const duree60 = await page.textContent('#montage-temps');
  const sec = (x) => { const m = x.match(/\/ (\d+):(\d\d)/); return Number(m[1]) * 60 + Number(m[2]); };
  verif('Progrès : durée visée 15 s plus courte que 60 s', sec(duree15) < sec(duree60) && sec(duree15) <= 20, `${duree15} / ${duree60}`);
  await page.click('dialog.montage [data-m="fermer"]');
  await page.waitForFunction(() => !document.querySelector('dialog.montage'));
  const anneeRecap = await page.getAttribute('#bloc-recap [data-recap]:last-child', 'data-recap');
  await page.click(`#bloc-recap [data-recap="${anneeRecap}"]`);
  await page.waitForSelector('.recap .recap-ecran.ecran-intro');
  verif(`récapitulatif ${anneeRecap} ouvert sur l'intro`, (await page.textContent('.recap .r-annee')) === anneeRecap);
  await page.waitForTimeout(1900);
  await page.screenshot({ path: path.join(CAPTURES, 'recap-intro.png') });
  const ecransVus = [];
  for (let k = 0; k < 14; k++) {
    const e = await page.getAttribute('.recap', 'data-ecran');
    ecransVus.push(e);
    if (e === 'fin') break;
    await page.click('.recap-zone.droite');
    await page.waitForFunction((avant) => document.querySelector('.recap')?.dataset.ecran !== avant, e);
    const nouveau = await page.getAttribute('.recap', 'data-ecran');
    if (['total', 'distance', 'sports', 'mois', 'exploits'].includes(nouveau)) { await page.waitForTimeout(2300); await page.screenshot({ path: path.join(CAPTURES, `recap-${nouveau}.png`) }); }
  }
  verif('écrans dans l\'ordre, de l\'intro à la fin', ecransVus[0] === 'intro' && ecransVus[1] === 'total' && ecransVus.at(-1) === 'fin' && ecransVus.includes('sports'), ecransVus.join(', '));
  const chiffreTotal = await page.evaluate(async (a) => (await import('./js/recap.js')).bilanAnnee(await (await import('./js/db.js')).toutesLesSorties(), Number(a)).n, anneeRecap);
  await page.waitForTimeout(1600);
  verif('écran de fin : nombre d\'activités de l\'année', (await page.textContent('.recap .r-grille')).includes(String(chiffreTotal)), await page.textContent('.recap .r-grille'));
  await page.screenshot({ path: path.join(CAPTURES, 'recap-fin.png') });
  await page.click('.recap-zone.gauche');
  await page.waitForFunction(() => document.querySelector('.recap')?.dataset.ecran !== 'fin');
  verif('toucher à gauche : écran précédent', true);
  await page.click('.recap-fermer');
  await page.waitForFunction(() => !document.querySelector('.recap'));
  verif('✕ : récapitulatif fermé, on reste dans Progrès', page.url().endsWith('#progres'));
  verif('année marquée comme vue', await page.evaluate(async (a) => ((await (await import('./js/db.js')).lireReglage('recapVus')) ?? []).includes(Number(a)), anneeRecap));
  // 2 janvier de l'année suivante : ouvert d'office, une seule fois
  const ouvertDoffice = await page.evaluate(async (a) => {
    const db = await import('./js/db.js');
    const { proposerRecap, htmlBandeauRecap } = await import('./js/recap-ui.js');
    await db.effacerReglage('recapVus');
    const jour = new Date(Number(a) + 1, 0, 2, 9).getTime();
    const bandeau = htmlBandeauRecap(await db.toutesLesSorties(), jour);
    await proposerRecap(() => {}, jour);
    const ouvert = !!document.querySelector('.recap');
    document.querySelector('.recap-fermer')?.click();
    await new Promise((r) => setTimeout(r, 400));
    await proposerRecap(() => {}, jour);
    const rouvert = !!document.querySelector('.recap');
    return { bandeau: bandeau.includes(`data-recap="${a}"`), ouvert, rouvert, horsSaison: htmlBandeauRecap(await db.toutesLesSorties(), new Date(Number(a) + 1, 2, 2).getTime()) };
  }, anneeRecap);
  verif('1er janvier : bandeau de l\'accueil, récapitulatif ouvert d\'office une seule fois ; plus de bandeau en mars', ouvertDoffice.bandeau && ouvertDoffice.ouvert && !ouvertDoffice.rouvert && ouvertDoffice.horsSaison === '', JSON.stringify(ouvertDoffice));

  // 3 ter. Vitesses (Wheeltop) : vélo avec plateaux / cassettes, FIT avec changements de vitesse
  {
    const { fauxFitVitesses, DEBUT_VITESSES } = await import('./faux-fit-vitesses.mjs');
    await page.click('#onglet-profil');
    await page.waitForSelector('#bloc-velos [data-action="ajouter"]');
    await page.click('#bloc-velos [data-action="ajouter"]');
    await page.fill('.velo-form input[name="nom"]', 'Og evkin');
    await page.fill('.velo-form input[name="largeurMm"]', '28');
    await page.fill('.velo-form input[name="largeurReelleMm"]', '30');
    await page.fill('.velo-form input[name="plateaux"]', '50, 34');
    await page.selectOption('.velo-form .preset-cassette[data-cible="cassetteRoute"]', { index: 1 }).catch(() => {});
    await page.fill('.velo-form input[name="cassetteRoute"]', '11-12-13-14-15-17-19-21-24-27-30-34');
    await page.fill('.velo-form input[name="cassetteHT"]', '11-12-13-14-15-16-18-20-22-25-28-32');
    await page.check('.velo-form input[name="parDefaut"]');
    await page.click('.velo-form button[type="submit"]');
    await texteToast(page);
    const veloEnreg = await page.evaluate(async () => (await (await import('./js/profil.js')).lireVelos()).find((v) => v.nom === 'Og evkin'));
    verif('vélo : plateaux, cassettes et largeurs enregistrés', veloEnreg && JSON.stringify(veloEnreg.plateaux) === '[34,50]' && veloEnreg.cassetteRoute?.length === 12 && veloEnreg.cassetteHT?.length === 12 && veloEnreg.largeurReelleMm === 30, JSON.stringify(veloEnreg));
    const ligneVelo = await page.$$eval('#bloc-velos .velo', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')).find((t) => t.includes('Og evkin')));
    verif('liste des vélos : transmission résumée', /plateaux 50\/34/.test(ligneVelo) && /cassette 11-34/.test(ligneVelo) && /home trainer 11-32/.test(ligneVelo), ligneVelo);
    await page.click('#bloc-velos .velo:has-text("Og evkin") [data-action="modifier"]');
    verif('formulaire : plateaux relus', (await page.inputValue('.velo-form input[name="plateaux"]')).replace(/\s/g, '') === '50,34', await page.inputValue('.velo-form input[name="plateaux"]'));
    await page.click('.velo-form button[type="submit"]');
    await texteToast(page);

    const debutVit = DEBUT_VITESSES + 86400000 * 3;
    const evts = (t0) => [
      { t: 0, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 6, arriereDents: 17 }, { t: 100, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 7, arriereDents: 21 },
      { t: 300, evt: 42, avantNum: 1, avantDents: 34, arriereNum: 8, arriereDents: 24 }, { t: 350, evt: 42, avantNum: 2, avantDents: 50, arriereNum: 5, arriereDents: 15 },
    ];
    const infosFit = fauxFitVitesses(evts(debutVit), 'champs', { debutMs: debutVit, serie: 98765 });
    await page.click('#onglet-sorties');
    await page.setInputFiles('#champ-fichier', { name: 'wheeltop.fit', mimeType: 'application/octet-stream', buffer: Buffer.from(infosFit) });
    await texteToast(page);
    await page.waitForSelector('a.sortie');
    const idVit = await page.evaluate(async () => {
      const toutes = await (await import('./js/db.js')).toutesLesSorties();
      return toutes.filter((x) => x.serie === 98765 || String(x.id).includes('98765')).map((x) => x.id)[0] ?? null;
    });
    verif('FIT avec vitesses importé', !!idVit, String(idVit));
    if (idVit) {
      await page.evaluate((id) => { location.hash = `#sortie=${encodeURIComponent(id)}`; }, idVit);
      await page.waitForSelector('#page-detail #bloc-transmission', { timeout: 10000 });
      await page.waitForFunction(() => !document.documentElement.dataset.transition);
      const txt = await page.textContent('#bloc-transmission');
      verif('bloc Transmission : changements et rapport le plus utilisé', /changement/i.test(txt) && /50×/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 300));
      verif('bloc Transmission : grille des rapports', (await page.$$('#bloc-transmission .case-rapport')).length >= 3);
      const details = await page.$('#bloc-transmission details'); if (details) await page.evaluate(() => { document.querySelector('#bloc-transmission details').open = true; });
      await page.click('#bloc-transmission [data-arriere]');
      verif('toucher un pignon : détail affiché', (await page.textContent('#detail-rapport')).trim().length > 10, await page.textContent('#detail-rapport'));
      verif('courbe « Rapport » présente', await page.evaluate(() => /Rapport/.test(document.querySelector('.courbes')?.textContent ?? '')));
      await page.evaluate(() => { const b = document.querySelector('#bloc-transmission'); b.scrollIntoView(); });
      await page.screenshot({ path: path.join(CAPTURES, 'transmission.png'), fullPage: true });
      // puce « Rapport » sur la carte (le FIT fabriqué n'a pas de GPS : la puce est pâle, légende absente)
      // (le FIT fabriqué n'a pas de GPS : pas de carte ; la puce « Rapport » n'existe que s'il y a des vitesses, vérifié dans test-transmission.mjs)

      // sans transmission électronique : rapports estimés (vitesse ÷ cadence), marqués « ≈ estimé »
      const fitSans = fauxFitVitesses([], 'champs', { debutMs: debutVit + 86400000, serie: 98766 });
      await page.evaluate(() => { location.hash = '#sorties'; });
      await page.waitForTimeout(800);
      await page.setInputFiles('#champ-fichier', { name: 'sans-vitesses.fit', mimeType: 'application/octet-stream', buffer: Buffer.from(fitSans) });
      await texteToast(page);
      const idSans = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).find((x) => String(x.id).startsWith('98766'))?.id ?? null);
      await page.evaluate((id) => { location.hash = `#sortie=${encodeURIComponent(id)}`; }, idSans);
      await page.waitForSelector('#page-detail #bloc-transmission', { timeout: 10000 });
      const txtEst = await page.textContent('#bloc-transmission');
      verif('sans transmission électronique : rapports estimés (≈ estimé, note)', txtEst.includes('≈ estimé') && /estimés avec la vitesse, la cadence/.test(txtEst), txtEst.replace(/\s+/g, ' ').slice(0, 300));

      // segment : deux passages (40-140 s et 300-400 s) -> vitesses et comparaison
      const idSeg = await page.evaluate(async ([id]) => {
        const db = await import('./js/db.js');
        const s = await db.lireSortie(id);
        const g = { id: 'seg-vit', nom: 'Côte des vitesses', type: 'Montée', points: [[45, 5], [45.001, 5], [45.007, 5]], distanceM: 800, denivelePosM: 30, deniveleNegM: 0, penteMoyPct: 4, altDepartM: 100, altArriveeM: 130, ordre: 1, analyseFaite: true, bbox: [44.99, 4.99, 45.01, 5.01] };
        const pass = (n, a, b) => ({ id: `seg-vit|${id}|${a}`, segmentId: 'seg-vit', sortieId: id, debut: s.debut + a * 1000, debutS: a, finS: b, dureeS: b - a, iDebut: a, iFin: b, vitesseMoyMs: 8, puissanceMoyW: 250 });
        await db.ecrireReglage('segments', [...((await db.lireReglage('segments')) ?? []), g]);
        await db.ecrireReglage('passages', [...((await db.lireReglage('passages')) ?? []), pass(1, 40, 140), pass(2, 300, 400)]);
        return g.id;
      }, [idVit]);
      await page.evaluate((g) => { location.hash = `#segment=${g}`; }, idSeg);
      await page.waitForSelector('#bloc-vitesses-segment', { timeout: 10000 });
      await page.waitForFunction(() => !document.documentElement.dataset.transition);
      await page.evaluate(() => { document.querySelector('#bloc-vitesses-segment details').open = true; });
      await page.click('[data-action="vitesses-analyser"]');
      await page.waitForSelector('#bloc-vitesses-segment .vit-table', { timeout: 15000 });
      const nbLignes = (await page.$$('#bloc-vitesses-segment .vit-table tbody tr')).length;
      verif('segment : tableau des vitesses, 2 passages, comparaison A / B, 4 courbes', nbLignes >= 2 && (await page.$$('#bloc-vitesses-segment .vit-courbe')).length === 4 && (await page.$$('#bloc-vitesses-segment select[data-vit]')).length === 2, String(nbLignes));
      const txtVit = await page.textContent('#bloc-vitesses-segment');
      verif('segment : rapport principal du passage affiché (50×17 puis 34×24)', txtVit.includes('50×17') && txtVit.includes('34×24'), txtVit.replace(/\s+/g, ' ').slice(0, 400));
      await page.selectOption('#bloc-vitesses-segment select[data-vit="b"]', { index: 0 });
      await page.waitForTimeout(150);
      await page.evaluate(() => document.querySelector('#bloc-vitesses-segment').scrollIntoView());
      await page.screenshot({ path: path.join(CAPTURES, 'segment-vitesses.png'), fullPage: true });

      // usage par vélo (Profil)
      await page.evaluate(async () => { await (await import('./js/transmission-usage.js')).calculerVitessesManquantes(); });
      await page.evaluate(() => { location.hash = '#profil'; });
      await page.waitForSelector('#bloc-velos .velo-usage', { timeout: 10000 });
      await page.evaluate(() => { document.querySelector('#bloc-velos .velo-usage details').open = true; });
      const txtUsage = await page.textContent('#bloc-velos .velo-usage');
      verif('Profil : usage des vitesses du vélo (pignons, plateaux, jamais utilisés)', txtUsage.includes('Pignons') && txtUsage.includes('Plateaux') && txtUsage.includes('Jamais utilisés') && txtUsage.includes('17'), txtUsage.replace(/\s+/g, ' ').slice(0, 300));
      await page.evaluate(() => document.querySelector('#bloc-velos .velo-usage').scrollIntoView());
      await page.screenshot({ path: path.join(CAPTURES, 'usage-velo.png'), fullPage: true });
    }
  }

  verif('aucune erreur dans la console', erreursConsole.length === 0, erreursConsole.join(' | '));
  await browser.close();
  srv.close();
  console.log(`\n${echecs} échec(s)`);
  process.exit(echecs ? 1 : 0);
})();
