// Carrés explorés, comme StatHunter (sans navigateur : calculs seulement).
// Le monde est découpé en tuiles de la carte au zoom 14 (≈ 1,5 km de côté en France).
// Une tuile est « vue » dès qu'une sortie passe dedans. On compte :
//  - les tuiles vues ;
//  - le carré maximum : le plus grand bloc N × N de tuiles toutes vues ;
//  - le cluster : le plus grand groupe de tuiles vues qui se touchent par un côté.
// Les sorties ne gardent que 160 points : on relie ces points par des segments droits,
// donc une tuile frôlée dans un virage peut être comptée en trop ou en moins (± 1 tuile
// sur le bord d'un parcours).
import { versPixels } from './carte-statique.js';
import { estWorkoutVirtuel } from './sortie.js';

export const ZOOM_CARRES = 14;
const TAILLE = 256;
const N = 2 ** ZOOM_CARRES; // 16 384 tuiles de large
const PAS_PX = 64; // un point tous les 64 pixels (¼ de tuile) le long d'un segment
const SAUT_MAXI_PX = 9000; // plus loin (≈ 60 km) : saut du GPS, pas un vrai déplacement
const RAYON_DEPART_DEG = 0.003; // ≈ 300 m : départs regroupés pour trouver « chez moi »

/** Numéro de tuile [x, y] d'un point */
export function numeroTuile(lat, lon) {
  const [px, py] = versPixels(lat, lon, ZOOM_CARRES);
  return [Math.min(N - 1, Math.max(0, Math.floor(px / TAILLE))), Math.min(N - 1, Math.max(0, Math.floor(py / TAILLE)))];
}

/** Identifiant d'une tuile (un nombre, pour garder des ensembles légers) */
export const cleTuile = (x, y) => x * N + y;
export const decoderTuile = (cle) => [Math.floor(cle / N), cle % N];

/** Tuile d'un point, sous forme d'identifiant */
export const tuileDe = (lat, lon) => cleTuile(...numeroTuile(lat, lon));

/** Tuiles traversées par une trace [[lat, lon], …] (points reliés par des segments droits) */
export function tuilesDuTrace(trace, ensemble = new Set()) {
  if (!Array.isArray(trace) || trace.length < 1) return ensemble;
  let precedent = null;
  for (const p of trace) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) { precedent = null; continue; }
    const px = versPixels(p[0], p[1], ZOOM_CARRES);
    const ajouter = (x, y) => {
      const tx = Math.floor(x / TAILLE); const ty = Math.floor(y / TAILLE);
      if (tx >= 0 && tx < N && ty >= 0 && ty < N) ensemble.add(cleTuile(tx, ty));
    };
    ajouter(px[0], px[1]);
    if (precedent) {
      const dx = px[0] - precedent[0]; const dy = px[1] - precedent[1];
      const d = Math.hypot(dx, dy);
      if (d <= SAUT_MAXI_PX) {
        const n = Math.ceil(d / PAS_PX);
        for (let i = 1; i < n; i++) ajouter(precedent[0] + (dx * i) / n, precedent[1] + (dy * i) / n);
      }
    }
    precedent = px;
  }
  return ensemble;
}

/** Une sortie compte-t-elle ? (avec une trace, et pas un workout de home trainer au faux GPS) */
export const sortieCompte = (s) => Array.isArray(s?.trace) && s.trace.length >= 2 && !s.sansTrace && !estWorkoutVirtuel(s);

/** Tuiles vues par l'ensemble des sorties */
export function tuilesVisitees(sorties) {
  const ensemble = new Set();
  for (const s of sorties ?? []) if (sortieCompte(s)) tuilesDuTrace(s.trace, ensemble);
  return ensemble;
}

/**
 * Nombre de tuiles, carré maximum et cluster.
 * @returns {{nb: number, carre: {cote: number, x0: number, y0: number}, cluster: number}}
 */
export function statsCarres(ensemble) {
  const nb = ensemble.size;
  if (!nb) return { nb: 0, carre: { cote: 0, x0: 0, y0: 0 }, cluster: 0 };
  // Carré maximum : programmation dynamique sur les seules tuiles vues, rangées par ligne
  const tuiles = [...ensemble].map(decoderTuile).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cote = new Map();
  let meilleur = { cote: 0, x0: 0, y0: 0 };
  for (const [x, y] of tuiles) {
    const c = 1 + Math.min(cote.get(cleTuile(x - 1, y)) ?? 0, cote.get(cleTuile(x, y - 1)) ?? 0, cote.get(cleTuile(x - 1, y - 1)) ?? 0);
    cote.set(cleTuile(x, y), c);
    if (c > meilleur.cote) meilleur = { cote: c, x0: x - c + 1, y0: y - c + 1 };
  }
  // Cluster : parcours en largeur, par les côtés
  const vu = new Set();
  let grand = 0;
  for (const depart of ensemble) {
    if (vu.has(depart)) continue;
    let taille = 0;
    const pile = [depart];
    vu.add(depart);
    while (pile.length) {
      const [x, y] = decoderTuile(pile.pop());
      taille++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = cleTuile(x + dx, y + dy);
        if (x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N && ensemble.has(k) && !vu.has(k)) { vu.add(k); pile.push(k); }
      }
    }
    if (taille > grand) grand = taille;
  }
  return { nb, carre: meilleur, cluster: grand };
}

/** Coins d'un bloc de tuiles : [[nord, ouest], [sud, est]] (pour Leaflet) */
export function boiteTuiles(x, y, largeur = 1, hauteur = 1) {
  const lon = (tx) => (tx / N) * 360 - 180;
  const lat = (ty) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / N))) * 180) / Math.PI;
  return [[lat(y), lon(x)], [lat(y + hauteur), lon(x + largeur)]];
}

/**
 * Départ habituel : l'endroit d'où partent le plus de sorties (départs à ≈ 300 m regroupés).
 * @returns {{lat: number, lon: number, nb: number} | null}
 */
export function departHabituel(sorties) {
  const cases = new Map();
  for (const s of sorties ?? []) {
    if (!sortieCompte(s)) continue;
    const [lat, lon] = s.trace[0];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const k = `${Math.round(lat / RAYON_DEPART_DEG)}/${Math.round(lon / RAYON_DEPART_DEG)}`;
    const c = cases.get(k) ?? { nb: 0, lat: 0, lon: 0 };
    c.nb++; c.lat += lat; c.lon += lon;
    cases.set(k, c);
  }
  let meilleur = null;
  for (const c of cases.values()) if (!meilleur || c.nb > meilleur.nb) meilleur = c;
  if (!meilleur) return null;
  return { lat: Math.round((meilleur.lat / meilleur.nb) * 1e5) / 1e5, lon: Math.round((meilleur.lon / meilleur.nb) * 1e5) / 1e5, nb: meilleur.nb };
}

/**
 * Points du tracé après un toucher sur la carte.
 * Premier point d'un tracé, dans une tuile jamais vue, avec « chez moi » connu : le
 * départ est chez moi, le point touché devient le point suivant.
 * @returns {{points: [number, number][], depuisDomicile: boolean}}
 */
export function pointsApresToucher(points, clic, domicile, visitees) {
  const suite = { points: [...points, clic], depuisDomicile: false };
  if (points.length || !domicile || !visitees) return suite;
  const tuileClic = tuileDe(clic[0], clic[1]);
  if (visitees.has(tuileClic)) return suite;
  if (tuileClic === tuileDe(domicile.lat, domicile.lon)) return suite; // déjà chez moi : rien à relier
  return { points: [[domicile.lat, domicile.lon], clic], depuisDomicile: true };
}
