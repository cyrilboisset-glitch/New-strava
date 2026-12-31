// Animations des blocs de données dans l'appli complète (Chromium à 390 px), données fabriquées :
// un point devant chaque bloc, allumé / éteint, choix gardé, données intactes après coup, pas de débordement.
// node tests/test-anim-navigateur.cjs [style] [progres|sortie|profil|traces|segment|choix]   (sans page : tout ; captures dans tests/captures/anim-*)
// À lancer page par page en parallèle.
const { chromium } = require('playwright');
const fs = require('fs'); const http = require('http'); const path = require('path');
const RACINE = path.resolve(__dirname, '..'); const CAPTURES = path.join(__dirname, 'captures'); fs.mkdirSync(CAPTURES, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const serveur = () => new Promise((ok) => { const s = http.createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RACINE, c.endsWith('/') ? `${c}index.html` : c); if (!f.startsWith(RACINE) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(0, '127.0.0.1', () => ok(s)); });
let echecs = 0; const verif = (nom, ok, info = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${!ok && info !== '' ? ` — ${info}` : ''}`); if (!ok) echecs++; };
const style = process.argv[2] ?? 'origine'; const seule = process.argv[3];
const BLANC = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/uX7fwAJlAPpv2wB6QAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const F = await import('./faux-styles.mjs');
  // sortie en boucle avec relief, puissance, cœur et cadence : tous les blocs du détail ont des données
  const t0 = Date.now() - 36e5 * 5; const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="StravaGPX" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Sortie</name><type>cycling</type><trkseg>${F.fauxPoints(2400).map((p, i) => `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}"><ele>${p.altitudeM.toFixed(1)}</ele><time>${new Date(t0 + i * 3000).toISOString()}</time><extensions><power>${Math.round(p.puissanceW)}</power><gpxtpx:TrackPointExtension><gpxtpx:hr>${Math.round(p.fc)}</gpxtpx:hr><gpxtpx:cad>${Math.round(p.cadence)}</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('')}</trkseg></trk></gpx>`;
  const srv = await serveur(); const base = `http://127.0.0.1:${srv.address().port}/`; const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', timezoneId: 'Europe/Paris', locale: 'fr-FR', serviceWorkers: 'block' });
  await ctx.route(/tile\.openstreetmap/, (r) => r.fulfill({ contentType: 'image/png', body: BLANC })); await ctx.route(/overpass-api|nominatim|brouter\.de|open-meteo/, (r) => r.abort());
  const page = await ctx.newPage(); const erreurs = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (/^Animation|Scène/.test(m.text())) erreurs.push(m.text()); });
  await page.addInitScript(() => { window.mvt = 0; const a = Element.prototype.animate; Element.prototype.animate = function (...x) { if (this.closest('.page')) window.mvt++; return a.apply(this, x); }; });
  await page.goto(base); await page.setInputFiles('#champ-fichier', { name: 'sortie.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) }); await page.waitForSelector('a.sortie[data-id]');
  const maintenant = Date.now(); const autres = F.fausseAnnee(maintenant - 864e5 * 2);
  await page.evaluate(async ({ autres, objectifs, maintenant, style }) => {
    const db = await import('./js/db.js'); const [s] = await db.toutesLesSorties();
    const jour = (n) => { const d = new Date(maintenant - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await db.ecrireReglage('velos', [{ id: 'v1', nom: 'Og evkin', plateaux: [34, 50], cassetteRoute: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34], largeurReelleMm: 30, parDefaut: true }]);
    await db.completerSortie(s.id, () => ({ sport: 2, sousSport: 7, nomSport: 'Vélo de route', nom: 'Montée de Chamrousse', debut: maintenant - 36e5 * 5, veloId: 'v1' })); for (const x of autres) await db.enregistrerSortie({ ...x, effortsV: 2 }, null);
    await db.ecrireReglage('objectifs', objectifs); await db.ecrireReglage('poidsKg', 95.4); await db.ecrireReglage('pesees', Array.from({ length: 12 }, (_, i) => ({ j: jour(80 - i * 7), kg: Math.round((98 - i * 0.22 + (i % 3) * 0.3) * 10) / 10 })));
    const tr = autres.at(-1).trace; const alt = tr.map((p, i) => [p[0], p[1], 300 + 180 * Math.sin(i / 25)]);
    await db.ecrireReglage('traces', [{ id: 't1', nom: 'Boucle du Vercors', distanceM: 31000, denivelePosM: 420, apercu: tr, modifieLe: 1 }]); await db.ecrireReglage('trace:t1', { id: 't1', nom: 'Boucle du Vercors', profil: 'fastbike', points: [tr[0], tr[80]], coords: alt, distanceM: 31000, denivelePosM: 420, importe: true });
    await db.ecrireReglage('styleAppli', style);
  }, { autres, objectifs: F.fauxObjectifs, maintenant, style });
  await page.reload(); await page.waitForSelector('a.sortie[data-id]'); await page.waitForTimeout(3500);
  const id = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).sort((a, b) => b.debut - a.debut)[0].id);
  const reglage = (c) => page.evaluate(async (x) => (await import('./js/db.js')).lireReglage(x), c);
  const aller = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(500); for (let i = 0; i < 40 && await page.evaluate(() => !!document.documentElement.dataset.transition); i++) await page.waitForTimeout(50); await page.waitForSelector('.page:not([hidden]) .anim-page'); await page.waitForTimeout(1800); };
  const texte = () => page.evaluate(() => { const p = document.querySelector('.page:not([hidden])').cloneNode(true); for (const e of p.querySelectorAll('.anim-toile, .leaflet-container')) e.remove(); return p.textContent.replace(/\s+/g, ' '); });
  const points = () => page.evaluate(() => [...document.querySelectorAll('.page:not([hidden]) .point-anim[data-anim]')].map((b) => [b.dataset.anim, b.getAttribute('aria-checked')]));

  // ---- Chaque page : des points partout, tout s'anime, rien ne déborde, les données reviennent intactes ----
  const pages = [['progres', 'progres', ['mes-objectifs', 'bilan', 'forme-et-fatigue', 'ftp-estimee-dans-le-temps', 'poids', 'repli-poids-gain', 'records-de-puissance', 'bloc-records-courbe-de-puissance', 'recapitulatif-de-l-annee']],
    ['sortie', `sortie=${encodeURIComponent(id)}`, ['entete', 'repli-chiffres', 'repli-courbes', 'repli-transmission', 'puissances']], ['profil', 'profil', ['puissance', 'velos']], ['traces', 'traces', ['mes-traces']], ['segment', null, ['entete']]];
  for (const [nom, hash, attendus] of pages) {
    if (seule && seule !== nom) continue;
    await aller(hash ?? `segment=${encodeURIComponent((await reglage('segments'))[0].id)}`);
    if (nom === 'traces') { await page.click('#mes-traces [data-t="ouvrir"]:text("Ouvrir")'); await page.waitForTimeout(1200); attendus.push('trace-en-cours'); }
    await page.evaluate(() => { for (const d of document.querySelectorAll('.page:not([hidden]) details.repli')) d.open = true; }); await page.waitForTimeout(900);
    const p = await points(); const cles = p.map(([c]) => c); const manque = attendus.filter((c) => !cles.includes(c));
    verif(`${nom} : ${p.length} blocs ont leur point`, manque.length === 0, `manque ${manque.join(', ')} ; vu ${cles.join(', ')}`);
    verif(`${nom} : tout est éteint au départ`, p.every(([, e]) => e === 'false') && await page.locator('.page:not([hidden]) .anim-toile').count() === 0);
    const avant = await texte(); const ouverts = await page.locator('.page:not([hidden]) details[open]').count();
    await page.click('.page:not([hidden]) .anim-page .point-anim'); verif(`${nom} : un toucher allume toute la page`, (await points()).every(([, e]) => e === 'true'));
    const hauteur = await page.evaluate(() => document.documentElement.scrollHeight); const immobiles = new Set(); const vus = new Set(); let deborde = 0; let n = 0; let mvt = 0; const ips = [];
    for (let y = 0; y < hauteur; y += 560) {
      await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(2100);
      deborde = Math.max(deborde, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
      await page.screenshot({ path: path.join(CAPTURES, `anim-${style}-${nom}-${n++}.png`) });
      const r = await page.evaluate(async () => {
        const mouvements = window.mvt; window.mvt = 0; const l = [...document.querySelectorAll('.page:not([hidden]) .anim-toile')].filter((c) => { const b = c.getBoundingClientRect(); return b.top > 40 && b.bottom < innerHeight - 70 && b.height; });
        const avant = l.map((c) => c.toDataURL()); let im = 0; const t0 = performance.now(); await new Promise((ok) => { const f = () => { im++; if (performance.now() - t0 > 500) ok(); else requestAnimationFrame(f); }; f(); });
        return { mouvements, ips: im * 2, l: l.map((c, i) => [c.parentElement.className || c.parentElement.id, avant[i] !== c.toDataURL()]) };
      });
      mvt += r.mouvements; ips.push(r.ips); for (const [c, bouge] of r.l) { vus.add(c); if (bouge) immobiles.delete(c); else if (!immobiles.has(c)) immobiles.add(c); }
    }
    verif(`${nom} : les graphiques bougent (${vus.size} sortes, ${mvt} mouvements, ${Math.min(...ips)} à ${Math.max(...ips)} images/s)`, (vus.size > 0 || mvt > 0) && [...immobiles].length <= vus.size / 2, [...immobiles].join(' | '));
    verif(`${nom} : rien ne déborde`, deborde <= 0, `${deborde}px`);
    await page.click('.page:not([hidden]) .anim-page .point-anim'); await page.waitForTimeout(1700);
    const apres = await texte(); let i = 0; while (i < avant.length && avant[i] === apres[i]) i++;
    verif(`${nom} : éteint, toutes les données sont intactes`, avant === apres, `« ${avant.slice(Math.max(0, i - 30), i + 40)} » / « ${apres.slice(Math.max(0, i - 30), i + 40)} »`);
    verif(`${nom} : plus aucune toile, aucun bloc plié ou déplié`, await page.locator('.page:not([hidden]) .anim-toile').count() === 0 && await page.locator('.page:not([hidden]) details[open]').count() === ouverts && await page.evaluate(() => !document.querySelector('.anim-lecture') && ![...document.querySelectorAll('svg')].some((s) => s.style.clipPath)));
  }

  if (!seule || seule === 'choix') {
  // ---- Un seul bloc, dans un titre repliable, puis la valeur lue au passage ----
  await aller(`sortie=${encodeURIComponent(id)}`);
  const courbes = page.locator('[data-repli="courbes"]'); const etaitOuvert = await courbes.evaluate((d) => d.open);
  const pt = page.locator('.point-anim[data-anim="repli-courbes"]'); await pt.scrollIntoViewIfNeeded();
  const b = await pt.boundingBox(); verif('point facile à toucher (44 px)', b.width >= 44 && b.height >= 44, JSON.stringify(b));
  await pt.click(); verif('le point allume sans plier le bloc', await pt.getAttribute('aria-checked') === 'true' && await courbes.evaluate((d) => d.open) === etaitOuvert && await page.locator('.anim-page .point-anim').last().getAttribute('aria-checked') !== null);
  verif('point de la page à moitié plein', await page.locator('#page-detail .anim-page .point-anim').getAttribute('aria-checked') === 'mixed');
  await page.evaluate(() => { document.querySelector('.courbes').scrollIntoView(); window.scrollBy(0, -80); }); await page.waitForTimeout(3500);
  const lu = await page.locator('#page-detail .courbes-position').first().textContent(); verif('la valeur affichée suit la comète', /km · /.test(lu), lu);
  const z = await page.locator('#page-detail .courbe-zone').first().boundingBox(); await page.mouse.click(z.x + z.width / 2, z.y + 50); await page.waitForTimeout(700);
  const doigt = await page.locator('#page-detail .courbes-position').first().textContent(); await page.waitForTimeout(1500);
  verif('le doigt a la priorité : la valeur touchée reste', doigt === await page.locator('#page-detail .courbes-position').first().textContent() && /km · /.test(doigt) && await page.evaluate(() => getComputedStyle(document.querySelector('.courbe .curseur')).opacity === '1'), doigt);
  await page.waitForTimeout(300); verif('choix enregistré', (await reglage('animBlocs'))?.['sortie/repli-courbes'] === true);
  await page.reload(); await page.waitForSelector('.point-anim[data-anim="repli-courbes"]'); await page.waitForTimeout(500);
  verif('choix gardé après fermeture', await page.getAttribute('.point-anim[data-anim="repli-courbes"]', 'aria-checked') === 'true' && await page.getAttribute('.point-anim[data-anim="puissances"]', 'aria-checked') === 'false');
  await page.focus('.point-anim[data-anim="puissances"]'); await page.keyboard.press('Space'); verif('au clavier aussi', await page.getAttribute('.point-anim[data-anim="puissances"]', 'aria-checked') === 'true');

  // ---- Musculation : le mannequin bat, et toucher un muscle marche toujours ----
  await page.evaluate(async () => { await (await import('./js/db.js')).enregistrerSortie({ id: 'muscu1', source: 'manuel', sansTrace: true, debut: Date.now() - 864e5, fin: Date.now() - 828e5, sport: 10, sousSport: 20, nomSport: 'Musculation', nom: 'Séance', dureeChronoS: 3600, dureeMouvementS: 3600, muscles: { pecs: 'p', triceps: 's' } }, null); });
  await aller('sortie=muscu1'); await page.click('#page-detail .anim-page .point-anim'); await page.evaluate(() => { for (const d of document.querySelectorAll('#page-detail details')) d.open = true; document.querySelector('#page-detail .mannequin').scrollIntoView({ block: 'center' }); window.mvt = 0; }); await page.waitForTimeout(2600);
  verif('mannequin animé', await page.evaluate(() => window.mvt) > 14, String(await page.evaluate(() => window.mvt)));
  await page.locator('#page-detail .mz[data-m="epaules"] path').first().dispatchEvent('click'); await page.waitForTimeout(500); verif('muscle choisi pendant l’animation', await page.locator('#page-detail .mz[data-m="epaules"][data-etat="p"]').count() > 0);

  // ---- Progrès redessiné par l'appli : les points reviennent ; courbes par année ----
  await aller('progres'); await page.click('.anim-page .point-anim:visible'); await page.click('[data-segments="vue"] [data-valeur="courbes"]'); await page.waitForTimeout(400);
  verif('courbes par année : point ajouté et allumé', await page.getAttribute('.anim-titre .point-anim', 'aria-checked') === 'true');
  await page.evaluate(() => { document.querySelector('#bloc-bilans').scrollIntoView(); window.scrollBy(0, -80); }); await page.waitForTimeout(3200); await page.screenshot({ path: path.join(CAPTURES, `anim-${style}-annees.png`) });

  // ---- Tout allumer dans 🎨, niveau Aucune ----
  await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(900); await page.click('#btn-style'); await page.click('[data-points="oui"]'); await page.waitForTimeout(300);
  verif('🎨 Animer tous les blocs', Object.keys(await reglage('animBlocs')).length === 5); await page.screenshot({ path: path.join(CAPTURES, `anim-${style}-fenetre.png`) });
  await page.click('[data-niveau="aucune"]'); await page.click('#dialogue-styles [data-fermer]'); await aller('progres');
  verif('niveau Aucune : rien ne bouge, les points restent', await page.locator('.anim-toile').count() === 0 && (await points()).length > 5);
  await page.evaluate(async () => (await import('./js/apparence.js')).changerNiveau('maximum'));
  const s = await page.evaluate(async () => { const { creerSauvegarde } = await import('./js/sauvegarde.js'); const r = await creerSauvegarde(); const z = await JSZip.loadAsync(r.blob); return (await z.file('sauvegarde-mes-sorties.json').async('string')).includes('"animBlocs"'); });
  verif('dans la sauvegarde', s);
  }
  verif('aucune erreur', erreurs.length === 0, [...new Set(erreurs)].slice(0, 6).join(' | '));
  await nav.close(); srv.close(); console.log(echecs ? `${echecs} échec(s)` : '0 échec'); process.exit(echecs ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
