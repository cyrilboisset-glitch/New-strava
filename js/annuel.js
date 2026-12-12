// Comparatif annuel (sans navigateur, testé dans Node) : kilométrage cumulé de chaque année superposé,
// dénivelé par mois, FTP estimée par année, bilan année par année depuis la première sortie.
// Jours : heure locale, 0 = 1er janvier.
import { distanceCompteeM, denivelePosCompteM } from './sortie.js';

const JOUR_MS = 86400000;
const debutJour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const debutAnnee = (annee) => new Date(annee, 0, 1).getTime();

/** Nombre de jours d'une année (365 ou 366) */
export const joursDeLAnnee = (annee) => Math.round((debutAnnee(annee + 1) - debutAnnee(annee)) / JOUR_MS);
/** Numéro du jour dans l'année (0 = 1er janvier) pour un instant */
export const jourDeLAnnee = (t) => Math.round((debutJour(t) - debutAnnee(new Date(t).getFullYear())) / JOUR_MS);
/** Date (ms, minuit local) du jour j d'une année */
export const dateDuJour = (annee, j) => new Date(annee, 0, 1 + j).getTime();

/** Années de la première sortie à l'année en cours (même sans sortie) */
export function anneesDepuisLeDebut(sorties, maintenantMs = Date.now()) {
  if (!sorties.length) return [];
  const premiere = new Date(sorties.reduce((m, s) => Math.min(m, s.debut), Infinity)).getFullYear();
  const derniere = new Date(maintenantMs).getFullYear();
  const res = [];
  for (let a = premiere; a <= derniere; a++) res.push(a);
  return res;
}

const delAnnee = (s, annee) => new Date(s.debut).getFullYear() === annee;

/**
 * Kilométrage cumulé jour après jour : cumulKm[j] = km depuis le 1er janvier jusqu'au jour j inclus.
 * Pour l'année en cours, null après aujourd'hui. Un workout virtuel ne compte pas de km.
 * @returns {{annee, cumulKm: (number|null)[], totalKm: number}}
 */
export function courbeKmAnnee(sorties, annee, maintenantMs = Date.now()) {
  const n = joursDeLAnnee(annee);
  const parJour = new Array(n).fill(0);
  for (const s of sorties) if (delAnnee(s, annee)) parJour[jourDeLAnnee(s.debut)] += distanceCompteeM(s) / 1000;
  const dernier = new Date(maintenantMs).getFullYear() === annee ? jourDeLAnnee(maintenantMs) : (new Date(maintenantMs).getFullYear() < annee ? -1 : n - 1);
  const cumulKm = [];
  let c = 0;
  for (let j = 0; j < n; j++) { c += parJour[j]; cumulKm.push(j <= dernier ? c : null); }
  return { annee, cumulKm, totalKm: c };
}

/** Km cumulés au jour j (si la courbe s'arrête avant : son dernier cumul) */
export function kmAuJour(courbe, j) {
  const v = courbe.cumulKm[Math.min(j, courbe.cumulKm.length - 1)];
  if (v != null) return v;
  for (let k = Math.min(j, courbe.cumulKm.length - 1); k >= 0; k--) if (courbe.cumulKm[k] != null) return courbe.cumulKm[k];
  return null;
}

/** Dénivelé positif de chaque mois (12 valeurs, en m) */
export function denivelesParMois(sorties, annee) {
  const mois = new Array(12).fill(0);
  for (const s of sorties) if (delAnnee(s, annee)) mois[new Date(s.debut).getMonth()] += denivelePosCompteM(s);
  return mois;
}

/** Km de chaque mois (12 valeurs) */
export function kmParMois(sorties, annee) {
  const mois = new Array(12).fill(0);
  for (const s of sorties) if (delAnnee(s, annee)) mois[new Date(s.debut).getMonth()] += distanceCompteeM(s) / 1000;
  return mois;
}

/**
 * FTP estimée jour après jour : la dernière estimation connue est gardée jusqu'à la suivante.
 * null avant la toute première estimation et (année en cours) après aujourd'hui.
 * @param {{tMs, ftpW}[]} points  historiqueFtp() dans l'ordre du temps
 */
export function ftpQuotidienne(points, annee, maintenantMs = Date.now()) {
  const n = joursDeLAnnee(annee);
  const res = new Array(n).fill(null);
  if (!points.length) return res;
  const fin = new Date(maintenantMs).getFullYear() === annee ? jourDeLAnnee(maintenantMs) : (new Date(maintenantMs).getFullYear() < annee ? -1 : n - 1);
  let k = -1;
  for (let j = 0; j <= fin; j++) {
    const finDuJour = dateDuJour(annee, j) + JOUR_MS;
    while (k + 1 < points.length && points[k + 1].tMs < finDuJour) k++;
    res[j] = k >= 0 ? points[k].ftpW : null;
  }
  return res;
}

/**
 * FTP estimée de chaque année (de la première estimation à aujourd'hui) : moyenne dans l'année
 * (au jour le jour, en gardant la dernière estimation), maximum, minimum, valeur de début et de fin.
 * @returns {{annee, moyenneW, maxW, minW, debutW, finW, evolutionW, nbPoints, serie}[]}
 */
export function ftpParAnnee(points, maintenantMs = Date.now()) {
  if (!points.length) return [];
  const premiere = new Date(points[0].tMs).getFullYear();
  const derniere = new Date(maintenantMs).getFullYear();
  const res = [];
  let precedenteFin = null;
  for (let a = premiere; a <= derniere; a++) {
    const serie = ftpQuotidienne(points, a, maintenantMs);
    const v = serie.filter((x) => x != null);
    if (!v.length) continue;
    const debutW = v[0];
    const finW = v[v.length - 1];
    res.push({
      annee: a, serie,
      moyenneW: v.reduce((s, x) => s + x, 0) / v.length,
      maxW: Math.max(...v), minW: Math.min(...v), debutW, finW,
      evolutionW: precedenteFin != null ? finW - precedenteFin : finW - debutW,
      nbPoints: points.filter((p) => new Date(p.tMs).getFullYear() === a).length,
    });
    precedenteFin = finW;
  }
  return res;
}

/**
 * Bilan de chaque année depuis la première sortie.
 * Pour l'année en cours : distanceMemeDatePrecedenteM = ce que l'année d'avant avait fait au même jour.
 * @returns {{annee, enCours, n, distanceM, denivelePosM, dureeS, joursActifs, vitesseKmh, plusLongueM, plusGrosDenivelePosM,
 *   moisKm, meilleurMois, distanceMemeDatePrecedenteM?, vs: {distance, denivele, duree}|null}[]}
 */
export function bilanAnnuel(sorties, maintenantMs = Date.now()) {
  const annees = anneesDepuisLeDebut(sorties, maintenantMs);
  const courant = new Date(maintenantMs).getFullYear();
  const res = [];
  for (const annee of annees) {
    const delaannee = sorties.filter((s) => delAnnee(s, annee));
    const jours = new Set(delaannee.map((s) => debutJour(s.debut)));
    let distanceM = 0; let denivelePosM = 0; let dureeS = 0; let dureeAvecKmS = 0; let plusLongueM = 0; let plusGros = 0;
    for (const s of delaannee) {
      const d = distanceCompteeM(s);
      const dp = denivelePosCompteM(s);
      const t = s.dureeChronoS ?? s.dureeTotaleS ?? 0;
      distanceM += d; denivelePosM += dp; dureeS += t;
      if (d > 0) dureeAvecKmS += t;
      plusLongueM = Math.max(plusLongueM, d);
      plusGros = Math.max(plusGros, dp);
    }
    const moisKm = kmParMois(sorties, annee);
    const meilleurMois = moisKm.some((x) => x > 0) ? moisKm.indexOf(Math.max(...moisKm)) : null;
    const ligne = {
      annee, enCours: annee === courant, n: delaannee.length, distanceM, denivelePosM, dureeS,
      joursActifs: jours.size, vitesseKmh: dureeAvecKmS > 0 ? (distanceM / dureeAvecKmS) * 3.6 : null,
      plusLongueM, plusGrosDenivelePosM: plusGros, moisKm, meilleurMois, vs: null,
    };
    const prec = res[res.length - 1];
    if (prec && prec.annee === annee - 1) {
      const pct = (a, b) => (b > 0 ? ((a - b) / b) * 100 : null);
      if (ligne.enCours) {
        // comparaison « au même jour » avec l'année d'avant
        const j = jourDeLAnnee(maintenantMs);
        const cp = courbeKmAnnee(sorties, annee - 1, maintenantMs);
        const avant = (kmAuJour(cp, j) ?? 0) * 1000;
        ligne.distanceMemeDatePrecedenteM = avant;
        ligne.vs = { distance: pct(distanceM, avant), denivele: null, duree: null, memeDate: true };
      } else {
        ligne.vs = { distance: pct(distanceM, prec.distanceM), denivele: pct(denivelePosM, prec.denivelePosM), duree: pct(dureeS, prec.dureeS), memeDate: false };
      }
    }
    res.push(ligne);
  }
  return res;
}
