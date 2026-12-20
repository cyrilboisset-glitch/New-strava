// Parcours tracé à la main pour une activité saisie sans fichier (sans navigateur, testé dans Node :
// tests/test-trace-main.mjs). Le parcours (points placés + itinéraire calculé) devient un fichier GPX
// gardé avec la sortie : carte, profil, carrés et export GPX marchent comme pour une sortie importée.
// Le temps saisi est réparti régulièrement le long du parcours (vitesse constante) : les heures de
// passage ne sont pas vraies, donc pas de segments ni de puissance estimée sur ces sorties.
import { familleSortie } from './sortie.js';
import { gpxDepuisSortie, longueurTrace, denivele, distanceM } from './routage.js';

// Profils de calcul d'itinéraire (BRouter) proposés pour tracer une activité
export const PROFILS_ACTIVITE = {
  'hiking-mountain': 'À pied (chemins et sentiers)',
  fastbike: 'Vélo de route',
  trekking: 'Vélo (petites routes et chemins)',
  droit: 'Ligne droite (sans calcul)',
};

const A_PIED = new Set(['sport-1', 'sport-11', 'sport-17', 'chien']);

/** Un tracé a-t-il du sens pour ce type ? (pas en salle : musculation, entraînement, home trainer, tapis…) */
export function peutTracer(type) {
  const s = { sport: type.sport, sousSport: type.sousSport ?? 0, nomSport: type.nomSport };
  const cle = familleSortie(s).cle;
  if (['musculation', 'sport-10', 'velo-virtuel', 'balle', 'escalade'].includes(cle)) return false;
  if (cle === 'sport-1' && s.sousSport === 1) return false; // tapis de course
  return true;
}

/** Profil d'itinéraire proposé d'office selon le type d'activité */
export function profilParDefaut(type) {
  const s = { sport: type.sport, sousSport: type.sousSport ?? 0, nomSport: type.nomSport };
  const cle = familleSortie(s).cle;
  if (A_PIED.has(cle)) return 'hiking-mountain';
  if (cle === 'sport-2') return /vtt|gravel|montagne|chemin/i.test(s.nomSport ?? '') ? 'trekking' : 'fastbike';
  return 'droit';
}

/** Distance et dénivelé d'un tracé ([lat, lon, ele|null][]) ; dénivelé null sans altitude */
export function chiffresTrace(coords) {
  const dn = denivele(coords);
  return { distanceM: longueurTrace(coords), denivelePosM: dn.avecAltitude ? Math.round(dn.plus) : null };
}

/**
 * Points du parcours avec une heure : le temps saisi réparti selon la distance (vitesse constante).
 * @returns {{lat, lon, altitudeM, tS}[]}
 */
export function pointsDates(coords, dureeS) {
  const total = longueurTrace(coords) || 1;
  let cumul = 0;
  return coords.map((c, i) => {
    if (i) cumul += distanceM(coords[i - 1], c);
    return { lat: c[0], lon: c[1], altitudeM: typeof c[2] === 'number' ? c[2] : null, tS: Math.round((cumul / total) * dureeS) };
  });
}

/** Fichier GPX de l'activité : le parcours avec les heures réparties sur la durée */
export function gpxActivite(nom, coords, debutMs, dureeS, { velo = false } = {}) {
  return gpxDepuisSortie(nom, pointsDates(coords, dureeS), debutMs, { velo });
}

/**
 * Champs à ajouter au résumé d'une saisie quand un parcours est tracé (voir resumerSaisie).
 * @param {{points: [number, number][], profil: string, coords: [number, number, number|null][]}} parcours
 */
export function champsParcours(parcours) {
  const { distanceM: d, denivelePosM } = chiffresTrace(parcours.coords);
  const pas = Math.max(1, Math.ceil(parcours.coords.length / 159));
  const trace = [];
  for (let i = 0; i < parcours.coords.length; i += pas) trace.push(parcours.coords[i]);
  if (trace.at(-1) !== parcours.coords.at(-1)) trace.push(parcours.coords.at(-1));
  return {
    sansTrace: false,
    traceDessinee: true,
    parcoursMain: { points: parcours.points.map(([la, lo]) => [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6]), profil: parcours.profil },
    distanceM: Math.round(d),
    denivelePosM,
    trace: trace.map(([la, lo]) => [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5]),
  };
}

/** Résumé texte : « 12,4 km · 230 m D+ » */
export function texteParcours(distanceM, denivelePosM) {
  const km = (distanceM / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return `${km} km${denivelePosM != null ? ` · ${Math.round(denivelePosM).toLocaleString('fr-FR')} m D+` : ''}`;
}
