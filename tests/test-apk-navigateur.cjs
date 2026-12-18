// L'appli « version APK » dans Chromium avec un FAUX pont Android (`GoatoutNatif`) : vérifie le côté web
// (js/apk.js) : dossier de sauvegarde gardé « côté Android », sauvegarde automatique écrite par morceaux,
// enregistrement dans Téléchargements, partage, fichiers reçus, et surtout : données effacées -> sauvegarde
// retrouvée et proposée au démarrage. Le code Java (android/…/MainActivity.java) n'est PAS testé ici.
// Lancer : node tests/test-apk-navigateur.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const RACINE = path.resolve(__dirname, '..');
const JSZip = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', fs.readFileSync(path.join(RACINE, 'vendor/jszip.min.js'), 'utf8'))(module, module.exports);
  return module.exports;
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

let echecs = 0;
const verif = (nom, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — ${detail}`}`); if (!ok) echecs++; };

// Le faux pont : état gardé dans localStorage (il survit au rechargement, comme le vrai côté Android)
function fauxPont() {
  const lire = () => JSON.parse(localStorage.getItem('faux') || '{"dossiers":{},"prefs":{},"telechargements":[],"partages":[],"recus":[]}');
  const ecrire = (e) => localStorage.setItem('faux', JSON.stringify(e));
  const flux = {};
  const b64 = (u8) => { let s = ''; for (const c of u8) s += String.fromCharCode(c); return btoa(s); };
  const dec = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const concat = (parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const r = new Uint8Array(n); let o = 0; for (const p of parts) { r.set(p, o); o += p.length; } return r; };
  window.GoatoutNatif = {
    choisirDossier(id, role) {
      const e = lire(); e.prefs[role] = { uri: `content://faux/${role}`, nom: 'GOATout (faux)' }; e.dossiers[e.prefs[role].uri] ??= {}; ecrire(e);
      setTimeout(() => window.__natifRepondre(id, JSON.stringify(e.prefs[role])), 5);
    },
    dossierMemorise(role) { const p = lire().prefs[role]; return p ? JSON.stringify(p) : ''; },
    permissionDossier() { return true; },
    lister(uri) { const d = lire().dossiers[uri] || {}; return JSON.stringify(Object.entries(d).map(([nom, v]) => ({ nom, dossier: false, taille: dec(v).length, modif: 1000 }))); },
    urlFichier(uri, nom) { return (lire().dossiers[uri] || {})[nom] ? `https://faux.test/saf/${encodeURIComponent(uri)}/${encodeURIComponent(nom)}` : ''; },
    supprimer(uri, nom) { const e = lire(); const ok = !!(e.dossiers[uri] || {})[nom]; if (ok) delete e.dossiers[uri][nom]; ecrire(e); return ok; },
    ouvrirEcriture(uri, nom) { const id = `f${Math.random()}`; flux[id] = { type: 'dossier', uri, nom, parts: [] }; return id; },
    ecrire(id, t) { flux[id].parts.push(dec(t)); return true; },
    fermerEcriture(id) {
      const f = flux[id]; delete flux[id]; const e = lire(); const octets = concat(f.parts);
      if (f.type === 'dossier') { e.dossiers[f.uri][f.nom] = b64(octets); }
      else if (f.type === 'telechargement') e.telechargements.push({ nom: f.nom, taille: octets.length });
      else if (f.type === 'partage') e.partages.push({ nom: f.nom, taille: octets.length });
      ecrire(e); return 'ok';
    },
    enregistrerDebut(nom) { const id = `t${Math.random()}`; flux[id] = { type: 'telechargement', nom, parts: [] }; return id; },
    partagerDebut(nom) { const id = `p${Math.random()}`; flux[id] = { type: 'partage', nom, parts: [] }; return id; },
    partager(noms, types, titre, texte) { const e = lire(); e.dernierPartage = { noms: JSON.parse(noms), titre, texte }; ecrire(e); },
    partagesRecus() { const e = lire(); const r = e.recus; e.recus = []; ecrire(e); return JSON.stringify(r); },
    partageLu() {},
    // mise à jour : APK installée build 120, publiée build 125 ; la 1re installation demande l'autorisation
    versionInstallee() { return JSON.stringify({ code: 120, nom: '0.39.29' }); },
    verifierMiseAJour(id) {
      const e = lire(); e.majVerifs = (e.majVerifs || 0) + 1; ecrire(e);
      setTimeout(() => window.__natifRepondre(id, JSON.stringify({ versionCode: 125, versionName: '0.39.30', date: '2026-12-18T10:00:00Z' })), 5);
    },
    installerMiseAJour(id) {
      const e = lire();
      if (!e.majAutorisee) { e.majAutorisee = true; ecrire(e); setTimeout(() => window.__natifRepondre(id, '{"etat":"autorisation"}'), 5); return; }
      setTimeout(() => window.__majProgression?.(40), 5);
      setTimeout(() => window.__majProgression?.(100), 10);
      setTimeout(() => { const f = lire(); f.majInstallee = true; ecrire(f); window.__natifRepondre(id, '{"etat":"installation"}'); }, 30);
    },
  };
  const fetchOrigine = window.fetch.bind(window);
  window.fetch = async (url, ...reste) => {
    const u = String(url);
    if (u.startsWith('https://faux.test/saf/')) {
      const [uri, nom] = u.slice('https://faux.test/saf/'.length).split('/').map(decodeURIComponent);
      return new Response(dec(lire().dossiers[uri][nom]));
    }
    if (u.includes('/partage/')) return new Response(dec(lire().contenuRecu));
    return fetchOrigine(url, ...reste);
  };
  window.__fauxLire = lire;
}

(async () => {
  const { fauxGpx } = await import('./fausse-archive.mjs');
  const serveur = await new Promise((r) => {
    const s = http.createServer((req, res) => {
      const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(RACINE, chemin.endsWith('/') ? chemin + 'index.html' : chemin);
      if (!f.startsWith(RACINE) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => r(s));
  });
  const URL_APPLI = `http://127.0.0.1:${serveur.address().port}/`;
  const navigateur = await chromium.launch();
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'allow' });
  await ctx.route(/tile\.openstreetmap|openstreetmap\.org/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.addInitScript(fauxPont);
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const dialogues = [];
  page.on('dialog', (d) => { dialogues.push(d.message()); d.accept(); });

  await page.goto(URL_APPLI);
  await page.waitForSelector('#accueil');
  verif('showDirectoryPicker défini par apk.js', await page.evaluate(() => typeof showDirectoryPicker === 'function'));
  const regs = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  verif('pas de service worker dans l\'APK', regs === 0, String(regs));

  // Import d'une sortie
  await page.setInputFiles('#champ-fichier', { name: 'sortie.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(fauxGpx()) });
  await page.waitForSelector('a.sortie[data-id]', { timeout: 30000 });
  verif('sortie importée', (await page.$$('a.sortie[data-id]')).length === 1);

  // Dossier de sauvegarde : choisi, écrit par morceaux, relu
  await page.click('#onglet-profil');
  await page.waitForSelector('#bloc-sauvegarde-auto [data-a="choisir"], [data-a="choisir"]');
  await page.click('[data-a="choisir"]');
  await page.waitForFunction(() => Object.keys(window.__fauxLire().dossiers['content://faux/goatout-sauvegardes'] || {}).some((n) => /^goatout-sauvegarde-.*\.zip$/.test(n)), null, { timeout: 30000 });
  const etat = await page.evaluate(() => window.__fauxLire());
  const nomZip = Object.keys(etat.dossiers['content://faux/goatout-sauvegardes']).find((n) => n.endsWith('.zip'));
  verif('sauvegarde automatique écrite dans le dossier', !!nomZip, JSON.stringify(Object.keys(etat.dossiers)));
  const zip = await JSZip.loadAsync(Buffer.from(etat.dossiers['content://faux/goatout-sauvegardes'][nomZip], 'base64'));
  verif('le zip écrit est un zip de sauvegarde valide', !!zip.file('sauvegarde-mes-sorties.json'));
  verif('pas de fichier temporaire resté dans le dossier', Object.keys(etat.dossiers['content://faux/goatout-sauvegardes']).every((n) => !n.endsWith('.part')));
  // plusieurs fichiers (un par année) : le Profil se redessine à la fin de la sauvegarde
  await page.waitForFunction(() => document.body.textContent.includes('GOATout (faux)'), null, { timeout: 30000 }).catch(() => {});
  verif('Profil : dossier choisi affiché', (await page.textContent('body')).includes('GOATout (faux)'));

  // Enregistrer dans Téléchargements
  await page.click('#btn-sauvegarder');
  await page.waitForFunction(() => window.__fauxLire().telechargements.length > 0, null, { timeout: 30000 });
  const tel = (await page.evaluate(() => window.__fauxLire())).telechargements[0];
  verif('« Exporter une sauvegarde » : enregistré dans Téléchargements', /^goatout-sauvegarde-.*\.zip$/.test(tel.nom) && tel.taille > 100, JSON.stringify(tel));

  // Partager
  await page.evaluate(() => navigator.share({ files: [new File(['<gpx/>'], 'trace.gpx', { type: 'application/gpx+xml' })], title: 'Ma trace' }));
  const part = await page.evaluate(() => window.__fauxLire());
  verif('navigator.share : fichier passé au menu d\'Android', part.dernierPartage?.noms?.[0] === 'trace.gpx' && part.dernierPartage.titre === 'Ma trace' && part.partages[0].taille === 6, JSON.stringify(part.dernierPartage));
  verif('navigator.canShare vrai', await page.evaluate(() => navigator.canShare({ files: [] })));

  // Données effacées (comme une perte de stockage de la WebView) : l'appli propose de remettre la sauvegarde
  await page.evaluate(() => new Promise((ok, ko) => { const r = indexedDB.deleteDatabase('mes-sorties'); r.onsuccess = ok; r.onerror = ko; r.onblocked = ok; }));
  await page.goto('about:blank');
  dialogues.length = 0;
  await page.goto(URL_APPLI);
  await page.waitForSelector('a.sortie[data-id]', { timeout: 40000 });
  verif('après effacement : la sauvegarde est proposée', dialogues.some((d) => d.includes('sauvegarde a été trouvée') && d.includes('GOATout (faux)')), JSON.stringify(dialogues));
  verif('après effacement : la sortie est revenue', (await page.$$('a.sortie[data-id]')).length === 1);

  // Fichier reçu par « Partager » (arrive sans que la page ait rien demandé)
  await page.evaluate((gpx) => {
    const e = window.__fauxLire();
    e.contenuRecu = btoa(unescape(encodeURIComponent(gpx)));
    e.recus = [{ nom: 'partage.gpx', jeton: 'j1' }];
    localStorage.setItem('faux', JSON.stringify(e));
    window.__natifPartageNouveau();
  }, fauxGpx({ debutMs: Date.UTC(2025, 6, 4, 7), nom: 'Reçu', lon: 6 }));
  await page.waitForFunction(() => document.querySelectorAll('a.sortie[data-id]').length === 2, null, { timeout: 30000 });
  verif('fichier reçu par Partager : importé', true);

  // Bouton de mise à jour (Profil)
  await page.waitForFunction(() => (window.__fauxLire().majVerifs || 0) >= 1, null, { timeout: 15000 }).catch(() => {});
  verif('démarrage : nouvelle version cherchée une fois', (await page.evaluate(() => window.__fauxLire().majVerifs)) >= 1);
  await page.goto(URL_APPLI + '#reglages');
  await page.waitForSelector('#btn-maj', { timeout: 20000 });
  verif('Profil : version installée de l\'APK affichée', /0\.39\.29 \(build n° 120\)/.test(await page.textContent('#bloc-maj')), await page.textContent('#bloc-maj'));
  await page.click('#btn-maj');
  await page.waitForSelector('#btn-maj-installer', { timeout: 10000 });
  verif('Vérifier : nouvelle version proposée', /0\.39\.30.*build n° 125/.test(await page.textContent('#maj-etat')));
  await page.click('#btn-maj-installer');
  await page.waitForFunction(() => /Autorise GOATout/.test(document.querySelector('#maj-texte').textContent), null, { timeout: 10000 });
  verif('1re installation : autorisation d\'Android expliquée', true);
  await page.click('#btn-maj-installer');
  await page.waitForFunction(() => /Mettre à jour/.test(document.querySelector('#maj-texte').textContent), null, { timeout: 10000 });
  verif('Installer : installateur d\'Android lancé', (await page.evaluate(() => window.__fauxLire().majInstallee)) === true);
  await page.screenshot({ path: 'tests/captures/apk-mise-a-jour.png' });

  verif('aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
  await navigateur.close();
  serveur.close();
  console.log(echecs ? `\n${echecs} échec(s)` : '\n0 échec(s)');
  process.exit(echecs ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
