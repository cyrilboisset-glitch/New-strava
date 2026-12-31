// Service worker : appli utilisable hors ligne + réception des fichiers
// partagés depuis Gadgetbridge (menu Partager d'Android).
// Changer VERSION à chaque mise en ligne pour que le téléphone se mette à jour.
import { deposerPartage } from './js/db.js';

const VERSION = '0.43.0';
const CACHE = `mes-sorties-${VERSION}`;
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest',
  'css/app.css', 'css/styles.css',
  'js/app.js', 'js/db.js', 'js/fit.js', 'js/import.js', 'js/sortie.js', 'js/strava.js', 'js/trace.js',
  'js/analyse.js', 'js/detail.js', 'js/fichier.js', 'js/format.js', 'js/profil.js', 'js/reglages.js',
  'js/icones.js', 'js/progres.js', 'js/sauvegarde.js', 'js/stats.js', 'js/velos.js', 'js/vue3d.js', 'js/segments.js', 'js/segments-calc.js',
  'js/carte-statique.js', 'js/couleurs-trace.js', 'js/objectifs.js', 'js/poids.js', 'js/poids-ui.js', 'js/parcours.js', 'js/puissance-estimee.js',
  'js/routage.js', 'js/traces.js', 'js/vent.js', 'js/pression-pneus.js', 'js/saisie.js', 'js/course-vct.js', 'js/course-ui.js', 'js/saisie-ui.js', 'js/sauvegarde-auto.js', 'js/sauvegarde-auto-ui.js', 'js/lieux.js', 'js/image-sortie.js', 'js/partage-sortie.js', 'js/mannequin.js', 'js/photos.js', 'js/photos-ui.js', 'js/recap.js', 'js/recap-ui.js', 'js/transmission.js', 'js/transmission-ui.js', 'js/transmission-usage.js', 'js/transmission-segments.js', 'js/annuel.js', 'js/annuel-ui.js', 'js/apk.js', 'js/carres.js', 'js/montage.js', 'js/montage-rendu.js', 'js/montage-video.js', 'js/montage-ui.js', 'js/rognage.js', 'js/rognage-ui.js', 'js/mise-a-jour.js', 'js/trace-main.js', 'js/trace-main-ui.js', 'vendor/mp4-muxer.mjs',
  'js/styles.js', 'js/styles-ui.js', 'js/apparence.js', 'js/mouvements.js', 'js/anim-calc.js', 'js/anim-acteurs.js', 'js/anim-blocs.js', 'js/scene.js', 'js/scene-pages.js', 'js/scenes.js', 'js/scenes-donnees.js', 'js/scenes-outils.js', 'js/scenes-1.js', 'js/scenes-2.js', 'js/scenes-3.js', 'js/scenes-4.js',
  'vendor/jszip.min.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'fonts/barlow-condensed-latin-500-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2',
  'fonts/space-grotesk-latin-500-normal.woff2',
  'fonts/space-grotesk-latin-700-normal.woff2',
  // polices des styles
  'fonts/anton-latin-400-normal.woff2',
  'fonts/archivo-black-latin-400-normal.woff2',
  'fonts/archivo-latin-500-normal.woff2',
  'fonts/archivo-latin-700-normal.woff2',
  'fonts/chakra-petch-latin-600-normal.woff2',
  'fonts/chakra-petch-latin-700-normal.woff2',
  'fonts/dseg7-classic-700-normal.woff2',
  'fonts/figtree-latin-500-normal.woff2',
  'fonts/figtree-latin-700-normal.woff2',
  'fonts/figtree-latin-800-normal.woff2',
  'fonts/ibm-plex-mono-latin-500-normal.woff2',
  'fonts/ibm-plex-mono-latin-600-normal.woff2',
  'fonts/ibm-plex-sans-condensed-latin-500-normal.woff2',
  'fonts/ibm-plex-sans-condensed-latin-600-normal.woff2',
  'fonts/instrument-sans-latin-500-normal.woff2',
  'fonts/instrument-sans-latin-600-normal.woff2',
  'fonts/manrope-latin-600-normal.woff2',
  'fonts/manrope-latin-800-normal.woff2',
  'fonts/outfit-latin-500-normal.woff2',
  'fonts/outfit-latin-600-normal.woff2',
  'fonts/overpass-latin-500-normal.woff2',
  'fonts/overpass-latin-700-normal.woff2',
  'fonts/overpass-latin-900-normal.woff2',
  'fonts/oxanium-latin-600-normal.woff2',
  'fonts/oxanium-latin-700-normal.woff2',
  'fonts/plus-jakarta-sans-latin-500-normal.woff2',
  'fonts/plus-jakarta-sans-latin-700-normal.woff2',
  'fonts/red-hat-display-latin-800-normal.woff2',
  'fonts/red-hat-display-latin-900-normal.woff2',
  'fonts/red-hat-text-latin-500-normal.woff2',
  'fonts/red-hat-text-latin-700-normal.woff2',
  'fonts/saira-condensed-latin-600-normal.woff2',
  'fonts/saira-condensed-latin-700-normal.woff2',
  'fonts/share-tech-mono-latin-400-normal.woff2',
  'fonts/sora-latin-500-normal.woff2',
  'fonts/sora-latin-700-normal.woff2',
  'fonts/syne-latin-700-normal.woff2',
  'fonts/syne-latin-800-normal.woff2',
  'fonts/tomorrow-latin-500-normal.woff2',
  'fonts/tomorrow-latin-600-normal.woff2',
  'fonts/urbanist-latin-600-normal.woff2',
  'fonts/urbanist-latin-800-normal.woff2',
  'icons/icone-192.png', 'icons/icone-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' : toujours la version du serveur, jamais une copie
  // gardée par le navigateur (sinon une ancienne page pourrait revenir)
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const cle of await caches.keys()) if (cle !== CACHE) await caches.delete(cle);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  if (e.request.method === 'POST' && url.pathname.endsWith('/partage')) {
    e.respondWith((async () => {
      const formulaire = await e.request.formData();
      for (const f of formulaire.getAll('fichiers')) {
        if (f && typeof f.arrayBuffer === 'function') await deposerPartage(f.name, await f.arrayBuffer());
      }
      return Response.redirect(new URL('./?partage=1', self.registration.scope).href, 303);
    })());
    return;
  }

  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const enCache = await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    if (enCache) return enCache;
    try {
      return await fetch(e.request);
    } catch {
      if (e.request.mode === 'navigate') return caches.match('index.html');
      throw new Error('Hors ligne');
    }
  })());
});
