// Raccourcir une activité (comme « Rogner » sur Strava), sans navigateur.
//
// Le fichier d'origine n'est jamais modifié : la sortie garde `rognage` = { debutMs, finMs, avant }, les
// heures du nouveau départ et de la nouvelle arrivée. Tout ce qui relit le fichier (détail, segments,
// efforts, puissance estimée, vitesses, export GPX) passe par `appliquerRognage`, et le résumé de la sortie
// (distance, temps, D+, moyennes, trace de la liste) est recalculé sur les seuls points gardés. `avant`
// garde le résumé d'origine pour pouvoir revenir à l'activité complète.
//
// Rallonger (sorties à pied dehors, v0.39.32) : `rognage.ajoutDebut` / `rognage.ajoutFin` = morceau tracé à
// la main avant le départ enregistré (jusqu'au vrai départ) ou après l'arrivée : { points (placés, dans le
// sens de la marche, sans le point de jonction), coords (itinéraire [lat, lon, alt?] jusqu'à / depuis la
// jonction), profil, distanceM, vitesseMs, dureeS }. Le temps ajouté = distance ÷ vitesse moyenne mesurée
// sur la partie enregistrée gardée ; les points ajoutés reçoivent des heures réparties à cette vitesse.
import { resumerTrace } from './trace.js';
import { distanceM as ecartM } from './routage.js';

/** Champs du résumé recalculés sur les points gardés (et remis tels quels en revenant à l'activité complète) */
export const CHAMPS_RESUME = [
  'debut', 'dureeChronoS', 'dureeTotaleS', 'distanceM', 'denivelePosM', 'vitesseMoyMs', 'puissanceMoyW', 'puissanceNormW',
  'puissanceMaxW', 'tss', 'facteurIntensite', 'fcMoy', 'fcMax', 'cadenceMoy', 'calories', 'temperatureMoy', 'nbPoints', 'nbTours', 'trace',
];

// Calculs à refaire en arrière-plan quand les points changent
const A_REFAIRE = { effortsW: null, effortsV: null, puissanceEstimee: null, vitesses: null, segmentsVus: -1, segmentsAuto: null };

/** Version de l'aperçu (trace de la liste) des sorties rallongées : les plus anciennes sont refaites au démarrage */
export const VERSION_APERCU = 2;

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

/** Points de la partie enregistrée gardée + points des morceaux ajoutés à la main (avec leurs heures) */
export function recordsRognes(records, rognage) {
  if (!rognage) return records;
  const garde = rognerRecords(records, rognage);
  if (!garde.length || (!rognage.ajoutDebut && !rognage.ajoutFin)) return garde;
  const avecDistance = garde.some((r) => typeof r.distanceM === 'number');
  const premier = garde[0];
  const dernier = garde.at(-1);
  const synthese = (c, tMs, dM, v) => {
    const p = { horodatage: new Date(Math.round(tMs)), lat: c[0], lon: c[1], vitesseMs: v, ajoute: true };
    if (typeof c[2] === 'number') p.altitudeM = c[2];
    if (avecDistance) p.distanceM = dM;
    return p;
  };
  const avant = [];
  const a = rognage.ajoutDebut;
  let decalageM = 0;
  if (a?.coords?.length > 1 && a.vitesseMs > 0) {
    const cumuls = cumulsCoords(a.coords);
    const total = cumuls.at(-1);
    decalageM = total;
    a.coords.forEach((c, j) => {
      const resteM = total - cumuls[j];
      if (resteM < 0.5) return; // la jonction : c'est le premier point enregistré
      // heures réparties selon la distance sur la durée gardée (le départ tombe pile dureeS avant le 1er point)
      const s = a.dureeS > 0 ? (resteM / total) * a.dureeS : resteM / a.vitesseMs;
      avant.push(synthese(c, ms(premier) - s * 1000, cumuls[j], a.vitesseMs));
    });
  }
  const milieu = decalageM && avecDistance
    ? garde.map((r) => (typeof r.distanceM === 'number' ? { ...r, distanceM: r.distanceM + decalageM } : r))
    : garde;
  const apres = [];
  const f = rognage.ajoutFin;
  if (f?.coords?.length > 1 && f.vitesseMs > 0) {
    const cumuls = cumulsCoords(f.coords);
    const dFin = milieu.findLast((r) => typeof r.distanceM === 'number')?.distanceM ?? 0;
    f.coords.forEach((c, j) => {
      if (cumuls[j] < 0.5) return; // la jonction : c'est le dernier point enregistré
      const s = f.dureeS > 0 ? (cumuls[j] / cumuls.at(-1)) * f.dureeS : cumuls[j] / f.vitesseMs;
      apres.push(synthese(c, ms(dernier) + s * 1000, dFin + cumuls[j], f.vitesseMs));
    });
  }
  return [...avant, ...milieu, ...apres];
}

function cumulsCoords(coords) {
  const l = [0];
  for (let i = 1; i < coords.length; i++) l.push(l[i - 1] + ecartM(coords[i - 1], coords[i]));
  return l;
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
    records: recordsRognes(lu.records, rognage),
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
export function champsRognage(s, recordsComplets, i0, i1, { nbTours = 0, ajoutDebut = null, ajoutFin = null } = {}) {
  const pts = pointsDates(recordsComplets);
  const a = Math.max(0, Math.min(i0, i1));
  const b = Math.min(pts.length - 1, Math.max(i0, i1));
  if (pts.length < 2 || b - a < 1) throw new Error('il faut garder au moins deux points');
  const debut = ajoutValide(ajoutDebut);
  const fin = ajoutValide(ajoutFin);
  if (a === 0 && b === pts.length - 1 && !debut && !fin) return champsActiviteComplete(s);
  const rognage = { debutMs: ms(pts[a]), finMs: ms(pts[b]) };
  if (debut || fin) {
    const v = vitesseMesuree(pts, rognage.debutMs, rognage.finMs);
    if (!(v > 0)) throw new Error('vitesse moyenne inconnue : impossible d\'en déduire le temps ajouté');
    const complet = (aj) => {
      const distance = cumulsCoords(aj.coords).at(-1);
      return { ...aj, distanceM: Math.round(distance), vitesseMs: Math.round(v * 1000) / 1000, dureeS: Math.round(distance / v) };
    };
    if (debut) rognage.ajoutDebut = complet(debut);
    if (fin) rognage.ajoutFin = complet(fin);
    rognage.versionApercu = VERSION_APERCU;
  }
  const garde = recordsRognes(pts, rognage);
  const r = resumerTrace(garde, { id: s.id, sport: s.sport, sousSport: s.sousSport, nomSport: s.nomSport });
  const avant = resumeOrigine(s);
  const champs = { ...A_REFAIRE, rognage: { ...rognage, avant } };
  for (const c of CHAMPS_RESUME) champs[c] = r[c] ?? null;
  // ce que le fichier ne permet pas de recalculer : calories au prorata du temps ; TSS recalculé avec la FTP
  if (avant.calories && avant.dureeTotaleS) champs.calories = Math.round(avant.calories * (r.dureeTotaleS / avant.dureeTotaleS));
  champs.tss = null;
  champs.facteurIntensite = null;
  champs.nbTours = nbTours;
  return champs;
}

// Morceau ajouté utilisable : au moins deux points d'itinéraire et une vraie longueur ; coordonnées arrondies
function ajoutValide(aj) {
  if (!aj?.coords || aj.coords.length < 2) return null;
  const coords = aj.coords.map((c) => (typeof c[2] === 'number'
    ? [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6, Math.round(c[2] * 10) / 10]
    : [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]));
  if (cumulsCoords(coords).at(-1) < 1) return null;
  return { points: (aj.points ?? []).map(([la, lo]) => [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6]), coords, profil: aj.profil ?? 'droit' };
}

/**
 * Vitesse moyenne mesurée (m/s) sur la partie enregistrée gardée, celle affichée pour la sortie : distance ÷
 * temps en mouvement (sinon ÷ temps écoulé). Sert à déduire le temps des morceaux ajoutés à la main.
 */
export function vitesseMesuree(recordsComplets, debutMs, finMs) {
  const garde = rognerRecords(pointsDates(recordsComplets), { debutMs, finMs });
  if (garde.length < 2) return null;
  const r = resumerTrace(garde, { id: 'v' });
  if (r.vitesseMoyMs > 0) return r.vitesseMoyMs;
  return r.distanceM && r.dureeTotaleS ? r.distanceM / r.dureeTotaleS : null;
}

/**
 * Altitudes d'un itinéraire ajouté recalées sur l'altitude enregistrée au point de jonction (l'altitude du
 * GPS / baromètre et celle de la carte diffèrent souvent de quelques mètres : sans ça, faux dénivelé).
 * `cote` : 'debut' (la jonction est le dernier point) ou 'fin' (le premier).
 */
export function recalerAltitudes(coords, altitudeJonctionM, cote) {
  const j = cote === 'debut' ? coords.at(-1) : coords[0];
  if (typeof altitudeJonctionM !== 'number' || typeof j?.[2] !== 'number') return coords;
  const d = altitudeJonctionM - j[2];
  return coords.map((c) => (typeof c[2] === 'number' ? [c[0], c[1], c[2] + d] : c));
}

/** L'aperçu d'une sortie rallongée est-il à refaire ? */
export const apercuARefaire = (s) => !!(s.rognage?.ajoutDebut || s.rognage?.ajoutFin) && s.rognage.versionApercu !== VERSION_APERCU;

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
