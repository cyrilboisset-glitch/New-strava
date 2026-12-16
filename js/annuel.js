// Comparatif annuel (sans navigateur, testé dans Node) : kilométrage cumulé de chaque année superposé,
// dénivelé par mois, FTP estimée par année, bilan année par année depuis la première sortie.
// Jours : heure locale, 0 = 1er janvier.
import { distanceCompteeM, denivelePosCompteM } from './sortie.js';

/** Les grandeurs cumulables d'une sortie (un workout virtuel n'a ni km ni D+) */
export const GRANDEURS = {
  distance: { nom: 'Distance', unite: 'km', dec: 0, valeur: (s) => distanceCompteeM(s) / 1000 },
  temps: { nom: 'Temps', unite: 'h', dec: 0, valeur: (s) => (s.dureeChronoS ?? s.dureeTotaleS ?? 0) / 3600 },
  denivele: { nom: 'Dénivelé', unite: 'm', dec: 0, valeur: (s) => denivelePosCompteM(s) },
};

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
 * Total cumulé jour après jour pour une grandeur (distance en km, temps en h, dénivelé en m) :
 * cumul[j] = total depuis le 1er janvier jusqu'au jour j inclus. Pour l'année en cours, null après aujourd'hui.
 * @returns {{annee, cumul: (number|null)[], total: number}}
 */
export function courbeAnnee(sorties, annee, maintenantMs, grandeur = 'distance') {
  const valeur = GRANDEURS[grandeur].valeur;
  const n = joursDeLAnnee(annee);
  const parJour = new Array(n).fill(0);
  for (const s of sorties) if (delAnnee(s, annee)) parJour[jourDeLAnnee(s.debut)] += valeur(s);
  const courant = new Date(maintenantMs).getFullYear();
  const dernier = courant === annee ? jourDeLAnnee(maintenantMs) : (courant < annee ? -1 : n - 1);
  const cumul = [];
  let c = 0;
  for (let j = 0; j < n; j++) { c += parJour[j]; cumul.push(j <= dernier ? c : null); }
  return { annee, cumul, total: c };
}

/** Cumul au jour j (si la courbe s'arrête avant : son dernier cumul) */
export function cumulAuJour(courbe, j) {
  for (let k = Math.min(j, courbe.cumul.length - 1); k >= 0; k--) if (courbe.cumul[k] != null) return courbe.cumul[k];
  return null;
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
 * FTP estimée sur une période (semaine, mois, année) : moyenne des FTP de chaque jour (la dernière
 * estimation connue est gardée jusqu'à la suivante), maximum, valeur du premier et du dernier jour.
 * null si aucune estimation n'existe encore sur la période (ou si elle est dans le futur).
 */
export function ftpDePeriode(points, debutMs, finMs, maintenantMs = Date.now()) {
  if (!points.length) return null;
  const valeurs = [];
  let k = -1;
  const limite = Math.min(finMs, debutJour(maintenantMs) + JOUR_MS);
  for (let j = debutJour(debutMs); j < limite; j = debutJour(j + JOUR_MS * 1.5)) {
    const finDuJour = j + JOUR_MS;
    while (k + 1 < points.length && points[k + 1].tMs < finDuJour) k++;
    if (k >= 0) valeurs.push(points[k].ftpW);
  }
  if (!valeurs.length) return null;
  return {
    moyenneW: valeurs.reduce((a, v) => a + v, 0) / valeurs.length,
    maxW: Math.max(...valeurs), minW: Math.min(...valeurs), debutW: valeurs[0], finW: valeurs[valeurs.length - 1],
  };
}
