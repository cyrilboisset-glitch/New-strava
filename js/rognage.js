// Raccourcir une activité (comme « Rogner » sur Strava), sans navigateur.
//
// Le fichier d'origine n'est jamais modifié : la sortie garde `rognage` = { debutMs, finMs, avant }, les
// heures du nouveau départ et de la nouvelle arrivée. Tout ce qui relit le fichier (détail, segments,
// efforts, puissance estimée, vitesses, export GPX) passe par `appliquerRognage`, et le résumé de la sortie
// (distance, temps, D+, moyennes, trace de la liste) est recalculé sur les seuls points gardés. `avant`
// garde le résumé d'origine pour pouvoir revenir à l'activité complète.
import { resumerTrace } from './trace.js';

/** Champs du résumé recalculés sur les points gardés (et remis tels quels en revenant à l'activité complète) */
export const CHAMPS_RESUME = [
  'debut', 'dureeChronoS', 'dureeTotaleS', 'distanceM', 'denivelePosM', 'vitesseMoyMs', 'puissanceMoyW', 'puissanceNormW',
  'puissanceMaxW', 'tss', 'facteurIntensite', 'fcMoy', 'fcMax', 'cadenceMoy', 'calories', 'temperatureMoy', 'nbPoints', 'nbTours', 'trace',
];

// Calculs à refaire en arrière-plan quand les points changent
const A_REFAIRE = { effortsW: null, effortsV: null, puissanceEstimee: null, vitesses: null, segmentsVus: -1, segmentsAuto: null };

const ms = (r) => (r.horodatage instanceof Date ? r.horodatage.getTime() : null);

/** Points horodatés du fichier, dans l'ordre du temps (ceux sans heure ne peuvent pas être placés) */
export const pointsDates = (records) => records.filter((r) => ms(r) != null).sort((a, b) => a.horodatage - b.horodatage);

/**
 * Les points gardés, entre debutMs et finMs compris. La distance du fichier (cumulée depuis le vrai
 * départ) est remise à zéro au nouveau départ. Copies : les points d'origine ne sont pas touchés.
 */
export function rognerRecords(records, rognage) {
  if (!rognage) return records;
  const garde = pointsDates(records).filter((r) => ms(r) >= rognage.debutMs && ms(r) <= rognage.finMs);
  const d0 = garde.find((r) => typeof r.distanceM === 'number')?.distanceM ?? 0;
  return garde.map((r) => (typeof r.distanceM === 'number' ? { ...r, distanceM: Math.max(0, r.distanceM - d0) } : { ...r }));
}

/**
 * Applique le rognage au fichier relu : points, tours commencés dans la partie gardée, événements jusqu'à
 * l'arrivée (ceux d'avant le départ donnent les vitesses en place au nouveau départ).
 * @param {{records: object[], tours: object[], evenements: object[]}} lu
 */
export function appliquerRognage(lu, rognage) {
  if (!rognage) return lu;
  const dans = (d) => d instanceof Date && d.getTime() >= rognage.debutMs && d.getTime() <= rognage.finMs;
  return {
    ...lu,
    records: rognerRecords(lu.records, rognage),
    tours: (lu.tours ?? []).filter((t) => dans(t.debut ?? t.horodatage)),
    evenements: (lu.evenements ?? []).filter((e) => !(e.horodatage instanceof Date) || e.horodatage.getTime() <= rognage.finMs),
  };
}

/** Résumé d'origine de la sortie (le tout premier, si elle a déjà été raccourcie) */
export function resumeOrigine(s) {
  if (s.rognage?.avant) return s.rognage.avant;
  return Object.fromEntries(CHAMPS_RESUME.map((c) => [c, s[c] ?? null]));
}

/**
 * Champs à écrire pour raccourcir la sortie `s` entre les points d'indices i0 et i1 de `recordsComplets`
 * (le fichier entier, sans rognage). Si l'on garde tout : retour à l'activité complète.
 */
export function champsRognage(s, recordsComplets, i0, i1, { nbTours = 0 } = {}) {
  const pts = pointsDates(recordsComplets);
  const a = Math.max(0, Math.min(i0, i1));
  const b = Math.min(pts.length - 1, Math.max(i0, i1));
  if (pts.length < 2 || b - a < 1) throw new Error('il faut garder au moins deux points');
  if (a === 0 && b === pts.length - 1) return champsActiviteComplete(s);
  const rognage = { debutMs: ms(pts[a]), finMs: ms(pts[b]) };
  const garde = rognerRecords(pts, rognage);
  const r = resumerTrace(garde, { id: s.id, sport: s.sport, sousSport: s.sousSport, nomSport: s.nomSport });
  const avant = resumeOrigine(s);
  const champs = { ...A_REFAIRE, rognage: { ...rognage, avant } };
  for (const c of CHAMPS_RESUME) champs[c] = r[c] ?? null;
  // ce que le fichier ne permet pas de recalculer : calories au prorata du temps ; TSS recalculé avec la FTP
  if (avant.calories && avant.dureeTotaleS) champs.calories = Math.round(avant.calories * Math.min(1, r.dureeTotaleS / avant.dureeTotaleS));
  champs.tss = null;
  champs.facteurIntensite = null;
  champs.nbTours = nbTours;
  return champs;
}

/** Champs à écrire pour revenir à l'activité complète (résumé d'origine remis) */
export function champsActiviteComplete(s) {
  if (!s.rognage) return {};
  return { ...A_REFAIRE, ...s.rognage.avant, rognage: null };
}

/** Indices (dans les points horodatés du fichier entier) du départ et de l'arrivée actuels */
export function indicesRognage(recordsComplets, rognage) {
  const pts = pointsDates(recordsComplets);
  if (!rognage) return [0, pts.length - 1];
  let i0 = pts.findIndex((r) => ms(r) >= rognage.debutMs);
  let i1 = pts.length - 1;
  while (i1 > 0 && ms(pts[i1]) > rognage.finMs) i1--;
  if (i0 < 0) i0 = 0;
  return [i0, Math.max(i0 + 1, i1)];
}

/**
 * Chiffres de la partie gardée pour l'écran (sans tout recalculer) : distance, temps écoulé, D+.
 * `cumuls` vient de `cumulsPoints` (calculé une fois pour tout le fichier).
 */
export function apercuRognage(cumuls, i0, i1) {
  return {
    distanceM: Math.max(0, cumuls.distanceM[i1] - cumuls.distanceM[i0]),
    dureeS: Math.max(0, (cumuls.tMs[i1] - cumuls.tMs[i0]) / 1000),
    denivelePosM: Math.round(Math.max(0, cumuls.dplusM[i1] - cumuls.dplusM[i0])),
    debutMs: cumuls.tMs[i0],
    finMs: cumuls.tMs[i1],
  };
}

const RAYON_TERRE_M = 6371000;
function distanceGps(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_TERRE_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cumuls à chaque point (temps, distance, D+ avec paliers de 2 m) pour l'aperçu pendant le glissement */
export function cumulsPoints(recordsComplets) {
  const pts = pointsDates(recordsComplets);
  const avecDistance = pts.filter((r) => typeof r.distanceM === 'number').length > pts.length / 2;
  const tMs = [];
  const distanceM = [];
  const dplusM = [];
  let cumul = 0;
  let prec = null;
  let dplus = 0;
  let ref = null;
  for (const r of pts) {
    if (avecDistance) { if (typeof r.distanceM === 'number') cumul = Math.max(cumul, r.distanceM); }
    else if (typeof r.lat === 'number') { if (prec) cumul += distanceGps(prec, r); prec = r; }
    if (typeof r.altitudeM === 'number') {
      if (ref == null) ref = r.altitudeM;
      else if (r.altitudeM - ref >= 2) { dplus += r.altitudeM - ref; ref = r.altitudeM; } else if (r.altitudeM < ref) ref = r.altitudeM;
    }
    tMs.push(ms(r));
    distanceM.push(cumul);
    dplusM.push(dplus);
  }
  return { tMs, distanceM, dplusM };
}

/** Point GPS le plus proche d'une position, entre les indices min et max (pour déplacer un repère sur la carte) */
export function indicePlusProche(recordsComplets, lat, lon, min = 0, max = Infinity) {
  const pts = pointsDates(recordsComplets);
  let meilleur = -1;
  let dMin = Infinity;
  for (let i = Math.max(0, min); i <= Math.min(max, pts.length - 1); i++) {
    const p = pts[i];
    if (typeof p.lat !== 'number') continue;
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < dMin) { dMin = d; meilleur = i; }
  }
  return meilleur;
}
