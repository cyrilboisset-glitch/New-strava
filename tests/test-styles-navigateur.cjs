// Les 20 styles dans l'appli complète (Chromium à 390 px), données fabriquées : choix, toutes les pages,
// aucune erreur, aucun débordement, textes lisibles, fluidité, choix gardé, animations coupées.
// node tests/test-styles-navigateur.cjs [premier] [dernier]   (captures dans tests/captures/styles-*)
const { chromium } = require('playwright');
const fs = require('fs'); const http = require('http'); const path = require('path');
const RACINE = path.resolve(__dirname, '..'); const CAPTURES = path.join(__dirname, 'captures'); fs.mkdirSync(CAPTURES, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const serveur = () => new Promise((ok) => { const s = http.createServer((q, r) => { const c = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RACINE, c.endsWith('/') ? `${c}index.html` : c); if (!f.startsWith(RACINE) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(0, '127.0.0.1', () => ok(s)); });
let echecs = 0; const verif = (nom, ok, info = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${!ok && info ? ` — ${info}` : ''}`); if (!ok) echecs++; };
const debut = Number(process.argv[2] ?? 0); const fin = Number(process.argv[3] ?? 20);
const BLANC = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/uX7fwAJlAPpv2wB6QAAAABJRU5ErkJggg==', 'base64');

// Textes trop peu contrastés avec leur fond (couleurs unies seulement) dans la page affichée
const auditer = () => {
  const lire = (c) => { const m = c.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; } const s = c.match(/^color\(srgb ([^)]+)\)/); if (s) { const v = s[1].split(/[ /]+/).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; } return null; };
  const lum = (c) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const pb = new Map();
  for (const e of document.querySelectorAll('main *, .barre *, .onglets *, .pied *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.closest('svg, [hidden], .leaflet-container, .vue3d, .mannequin, .sortie-voile, .carte-fond, .pastille-photo, .repere-trace, .scene, option')) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const st = getComputedStyle(e); const c = lire(st.color); if (!c || c[3] < 0.2 || st.visibility === 'hidden') continue;
    let fond = [...lire(getComputedStyle(document.body).backgroundColor)]; const pile = []; for (let p = e; p; p = p.parentElement) { const b = lire(getComputedStyle(p).backgroundColor); if (b && b[3] > 0) { pile.push(b); if (b[3] === 1) break; } }
    for (const b of pile.reverse()) fond = fond.map((v, i) => (i < 3 ? v * (1 - b[3]) + b[i] * b[3] : 1));
    const [a, b] = [lum(c.slice(0, 3)), lum(fond.slice(0, 3))].sort((x, y) => y - x); const k = (a + 0.05) / (b + 0.05); const grand = parseFloat(st.fontSize) >= 18.6;
    if (k < (grand ? 2.6 : 3.4)) pb.set(`.${String(e.className).split(' ')[0] || e.tagName}`, `${k.toFixed(1)} « ${e.textContent.trim().slice(0, 18)} »`);
  }
  return [...pb].map(([a, b]) => `${a} ${b}`);
};

(async () => {
  const { fauxGpx } = await import('./fausse-archive.mjs'); const F = await import('./faux-styles.mjs'); const { STYLES } = await import('../js/styles.js');
  const srv = await serveur(); const base = `http://127.0.0.1:${srv.address().port}/`; const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', timezoneId: 'Europe/Paris', locale: 'fr-FR', serviceWorkers: 'block' });
  await ctx.route(/tile\.openstreetmap/, (r) => r.fulfill({ contentType: 'image/png', body: BLANC })); await ctx.route(/overpass-api|nominatim|brouter\.de|open-meteo/, (r) => r.abort());
  const page = await ctx.newPage(); const erreurs = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (/Scène|Aperçu/.test(m.text())) erreurs.push(m.text()); });
  await page.goto(base); await page.setInputFiles('#champ-fichier', { name: 'sortie.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(fauxGpx()) }); await page.waitForSelector('a.sortie[data-id]');
  const maintenant = Date.now(); const autres = F.fausseAnnee(maintenant - 864e5 * 2);
  await page.evaluate(async ({ autres, objectifs, maintenant }) => { const db = await import('./js/db.js'); const [s] = await db.toutesLesSorties(); await db.completerSortie(s.id, () => ({ sport: 2, sousSport: 7, nomSport: 'Vélo de route', nom: 'Montée de Chamrousse', debut: maintenant - 36e5 * 5 })); for (const x of autres) await db.enregistrerSortie(x, null); await db.ecrireReglage('objectifs', objectifs); await db.ecrireReglage('poidsKg', 95.4); }, { autres, objectifs: F.fauxObjectifs, maintenant });
  await page.reload(); await page.waitForSelector('a.sortie[data-id]');
  const nb = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).length); verif(`sorties fabriquées (${nb})`, nb > 100, String(nb));
  verif('style d’origine : aucun tableau, aucun changement', await page.evaluate(() => !document.documentElement.dataset.style && document.getElementById('scene-accueil').hidden));

  const stable = () => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 60)); for (let i = 0; i < 60 && document.documentElement.dataset.transition; i++) await new Promise((r) => setTimeout(r, 50)); });
  const debord = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (debut === 0) {
    await page.click('#btn-style'); await page.waitForSelector('#dialogue-styles'); await page.waitForTimeout(700);
    verif('21 choix', (await page.locator('.style-tuile').count()) === 21);
    await page.screenshot({ path: path.join(CAPTURES, 'styles-choix.png') });
    await page.click('[data-style-cle="cockpit"]'); await page.waitForTimeout(900);
    verif('toucher un style l’applique tout de suite', await page.evaluate(() => document.documentElement.dataset.style === 'cockpit' && document.querySelector('[data-style-cle="cockpit"]').getAttribute('aria-pressed') === 'true'));
    await page.click('#dialogue-styles [data-fermer]'); await page.reload(); await page.waitForSelector('#scene-accueil canvas');
    verif('style gardé après fermeture', await page.evaluate(() => document.documentElement.dataset.style === 'cockpit'));
  }
  const idDetail = await page.evaluate(async () => (await (await import('./js/db.js')).toutesLesSorties()).sort((a, b) => b.debut - a.debut)[0].id);
  const resume = [];
  for (const s of STYLES.slice(Math.max(1, debut), fin + 1)) {
    const pb = []; await page.evaluate(() => { location.hash = ''; }); await stable();
    await page.evaluate(async (c) => { await (await import('./js/apparence.js')).changerStyle(c); window.scrollTo(0, 0); }, s.cle);
    await page.waitForSelector('#scene-accueil canvas'); await page.waitForTimeout(2600);
    const voir = async (nom, bas = 0) => { const d = await debord(); if (d > 0) pb.push(`${nom} déborde de ${d}px`); for (const t of await page.evaluate(auditer)) pb.push(`${nom} ${t}`); await page.screenshot({ path: path.join(CAPTURES, `styles-${String(s.n).padStart(2, '0')}-${nom}.png`) }); void bas; };
    await voir('accueil');
    const ips = await page.evaluate(() => new Promise((r) => { let n = 0; const a = performance.now(); const f = () => { n++; if (performance.now() - a > 1200) r(n / 1.2); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    await page.evaluate(() => window.scrollTo(0, 620)); await page.waitForTimeout(1500); await voir('liste');
    await page.evaluate((id) => { location.hash = `sortie=${encodeURIComponent(id)}`; }, idDetail); await stable(); await page.waitForSelector('#scene-sortie canvas'); await page.waitForTimeout(600);
    await page.evaluate(() => { document.getElementById('scene-sortie').scrollIntoView(); window.scrollBy(0, -90); }); await page.waitForTimeout(1800); await voir('sortie');
    if (s.n === Math.max(1, debut)) {
      const b = await page.locator('#scene-sortie canvas').boundingBox(); await page.mouse.move(b.x + 100, b.y + 120); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 120); await page.mouse.up();
      verif('le doigt sur le tableau déplace le curseur des courbes', await page.evaluate(() => /km ·/.test(document.querySelector('.courbes-position')?.textContent ?? '') && !document.querySelector('.courbe .curseur').hidden));
    }
    await page.evaluate(() => { location.hash = 'progres'; }); await stable(); await page.waitForSelector('#scene-progres canvas'); await page.waitForTimeout(2400); await voir('progres');
    for (const h of ['profil', 'traces']) { await page.evaluate((x) => { location.hash = x; }, h); await stable(); await page.waitForTimeout(1300); await voir(h); }
    resume.push(ips); verif(`${s.n}. ${s.nom} (${ips.toFixed(0)} images/s)`, pb.length === 0, [...new Set(pb)].join(' | '));
  }
  if (debut === 0) {
    await page.evaluate(() => { location.hash = ''; }); await stable();
    await page.evaluate(async () => (await import('./js/apparence.js')).changerNiveau('aucune')); await page.waitForTimeout(500);
    const immobile = await page.evaluate(async () => { const c = document.querySelector('#scene-accueil canvas'); const a = c.toDataURL(); await new Promise((r) => setTimeout(r, 600)); return a === c.toDataURL() && a.length > 5000; }); verif('niveau Aucune : tableau dessiné mais immobile', immobile);
    await page.evaluate(async () => { const a = await import('./js/apparence.js'); await a.changerNiveau('maximum'); await a.changerScenes(false); }); verif('tableaux masqués par la case', await page.evaluate(() => document.getElementById('scene-accueil').hidden));
    await page.evaluate(async () => { const a = await import('./js/apparence.js'); await a.changerScenes(true); await a.changerStyle('origine'); }); await page.waitForTimeout(300);
    verif('retour au style d’origine : tout est remis', await page.evaluate(() => !document.documentElement.dataset.style && !document.documentElement.dataset.theme && !document.documentElement.style.getPropertyValue('--fond') && document.getElementById('scene-accueil').hidden));
  }
  verif('aucune erreur JavaScript', erreurs.length === 0, [...new Set(erreurs)].slice(0, 6).join(' | '));
  await nav.close(); srv.close(); console.log(echecs ? `${echecs} échec(s)` : '0 échec'); process.exit(echecs ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
