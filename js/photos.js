// Photos des activités : réduites (1 600 px de côté au plus, JPEG) et gardées sur le
// téléphone avec la sortie, dans le magasin « fichiers » de la base (id
// « photo:<sortie>:<n> ») ; la sortie garde la liste (`sortie.photos`) avec la date de
// prise de vue et la place sur le parcours (EXIF : position GPS, sinon heure).
// La photo d'origine reste dans la galerie du téléphone.
// Les fonctions de calcul (en haut) marchent sans navigateur (tests).
import { lireExif, placerPhoto } from './image-sortie.js';
import { ecrireFichier, effacerFichier, lireFichier, lireSortie, completerSortie } from './db.js';

export const PHOTOS_MAXI_SORTIE = 30;
export const COTE_MAXI_PX = 1600;
export const QUALITE_JPEG = 0.85;

/** Taille réduite : le plus grand côté ramené à `maxi` (jamais agrandie). */
export function dimensionsReduites(l, h, maxi = COTE_MAXI_PX) {
  if (!(l > 0) || !(h > 0)) return { l: 0, h: 0 };
  const k = Math.min(1, maxi / Math.max(l, h));
  return { l: Math.max(1, Math.round(l * k)), h: Math.max(1, Math.round(h * k)) };
}

/**
 * Ce qu'on garde d'une photo : date de prise de vue, position EXIF et place sur le
 * parcours (point le plus proche si la position est à ≤ 300 m, sinon par l'heure).
 * @param {{dateMs, lat, lon}} exif
 * @param {{tS, lat?, lon?, distanceM}[]} pts  points de la sortie (vide : sans trace)
 */
export function infoPhoto(exif, pts, debutMs) {
  const place = pts.length ? placerPhoto(exif, pts, debutMs) : { i: null, dansSortie: false, distanceM: null };
  const p = place.i != null ? pts[place.i] : null;
  return {
    priseMs: exif.dateMs ?? null,
    latExif: exif.lat ?? null,
    lonExif: exif.lon ?? null,
    dansSortie: place.dansSortie,
    lat: typeof p?.lat === 'number' ? p.lat : null,
    lon: typeof p?.lon === 'number' ? p.lon : null,
    distanceM: place.distanceM ?? null,
  };
}

/** Ordre d'affichage : celles du parcours dans l'ordre des km, puis les autres par date. */
export function ordonnerPhotos(photos) {
  const t = (p) => p.priseMs ?? p.ajouteeMs ?? 0;
  return [...photos].sort((a, b) => (Number(!!b.dansSortie) - Number(!!a.dansSortie))
    || (a.dansSortie && b.dansSortie ? (a.distanceM ?? 0) - (b.distanceM ?? 0) : 0)
    || t(a) - t(b) || (a.n ?? 0) - (b.n ?? 0));
}

/** Numéro libre pour une nouvelle photo (jamais réutilisé tant que la photo existe). */
export const prochainNumero = (photos) => photos.reduce((m, p) => Math.max(m, p.n ?? 0), 0) + 1;
export const idPhoto = (sortieId, n) => `photo:${sortieId}:${n}`;

/** Texte court de la place d'une photo. */
export function textePlace(p, km) {
  if (!p.dansSortie) return p.priseMs ? 'hors de la sortie' : '';
  return p.distanceM != null ? `km ${km(p.distanceM)}` : 'pendant la sortie';
}

// ---- Navigateur ------------------------------------------------------------------------

/** Réduit une image (l'orientation EXIF est appliquée par le navigateur). */
async function reduireImage(fichier) {
  const img = await createImageBitmap(fichier);
  const { l, h } = dimensionsReduites(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = l; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, l, h);
  img.close?.();
  const blob = await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('image vide'))), 'image/jpeg', QUALITE_JPEG));
  return { octets: await blob.arrayBuffer(), l, h };
}

/**
 * Ajoute des photos à une sortie.
 * @returns {Promise<{photos: object[], ajoutees: number, erreurs: string[], tropDePhotos: boolean}>}
 */
export async function ajouterPhotos(sortieId, fichiers, pts, debutMs, progression = () => {}) {
  const s = await lireSortie(sortieId);
  const deja = s?.photos ?? [];
  const place = Math.max(0, PHOTOS_MAXI_SORTIE - deja.length);
  const nouvelles = [];
  const erreurs = [];
  let n = prochainNumero(deja);
  const aFaire = fichiers.slice(0, place);
  for (const f of aFaire) {
    progression(`Photo ${nouvelles.length + erreurs.length + 1} / ${aFaire.length}…`);
    try {
      const exif = lireExif(await f.slice(0, 256 * 1024).arrayBuffer());
      const { octets, l, h } = await reduireImage(f);
      const id = idPhoto(sortieId, n);
      await ecrireFichier({ id, octets, format: 'jpg', type: 'image/jpeg' });
      nouvelles.push({ id, n: n++, largeur: l, hauteur: h, ajouteeMs: Date.now(), ...infoPhoto(exif, pts, debutMs) });
    } catch (e) {
      console.warn('Photo', f.name, e);
      erreurs.push(f.name);
    }
  }
  let photos = deja;
  if (nouvelles.length) {
    await completerSortie(sortieId, (x) => { photos = ordonnerPhotos([...(x.photos ?? []), ...nouvelles]); return { photos }; });
  }
  return { photos, ajoutees: nouvelles.length, erreurs, tropDePhotos: fichiers.length > place };
}

export async function supprimerPhoto(sortieId, photoId) {
  let photos = [];
  await completerSortie(sortieId, (x) => { photos = (x.photos ?? []).filter((p) => p.id !== photoId); return { photos }; });
  await effacerFichier(photoId);
  const url = urls.get(photoId);
  if (url) { URL.revokeObjectURL(url); urls.delete(photoId); }
  return photos;
}

// Adresses des photos affichées (libérées en quittant la sortie)
const urls = new Map();
export async function urlPhoto(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await lireFichier(id);
  if (!f?.octets) return null;
  const url = URL.createObjectURL(new Blob([f.octets], { type: f.type ?? 'image/jpeg' }));
  urls.set(id, url);
  return url;
}
export function libererPhotos() {
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear();
}

/** Image prête à dessiner (image à partager, récapitulatif de l'année). */
export async function imagePhoto(id) {
  const f = await lireFichier(id);
  if (!f?.octets) return null;
  return createImageBitmap(new Blob([f.octets], { type: f.type ?? 'image/jpeg' }));
}
