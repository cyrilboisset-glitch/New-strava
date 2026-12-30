// Suivi du poids (sans navigateur, testé dans Node) : pesées datées, moyenne sur 7 jours,
// poids à une date, W/kg dans le temps, temps gagné en montée, poids et entraînement.
// Une pesée = { j: 'AAAA-MM-JJ', kg } ; une seule par jour ; réglage `pesees`, trié par date.
import { MODELE } from './puissance-estimee.js';
import { vitessePourPuissance } from './routage.js';
import { debutPeriode } from './stats.js';

const JOUR_MS = 86400000;
export const JOURS_MOYENNE = 7;
export const POIDS_MINI_KG = 30;
export const POIDS_MAXI_KG = 250;
export const JOURS_RAPPEL = 7;

const deux = (n) => String(n).padStart(2, '0');
export const jourDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; };
/** Début du jour (heure locale) d'une date « AAAA-MM-JJ » */
export const msDuJour = (j) => { const [a, m, d] = j.split('-').map(Number); return new Date(a, m - 1, d).getTime(); };
const arrondi = (v, pas = 0.1) => Math.round(v / pas) * pas;
const dixieme = (v) => Math.round(v * 10) / 10;

/** « 95,4 » ou « 95.4 » -> 95.4 ; null si ce n'est pas un poids plausible */
export function lirePoids(texte) {
  const kg = dixieme(Number(String(texte).trim().replace(',', '.')));
  return kg >= POIDS_MINI_KG && kg <= POIDS_MAXI_KG ? kg : null;
}

/** Ajoute une pesée ; celle du même jour est remplacée */
export function ajouterPesee(pesees, j, kg) {
  return [...pesees.filter((p) => p.j !== j), { j, kg }].sort((a, b) => (a.j < b.j ? -1 : 1));
}

const lissees = new WeakMap();
/** Pesées avec leur date en ms et la moyenne des 7 jours qui finissent ce jour-là : { j, kg, tMs, moyKg } */
export function lisser(pesees) {
  if (!pesees?.length) return [];
  if (lissees.has(pesees)) return lissees.get(pesees);
  const pts = pesees.map((p) => ({ ...p, tMs: msDuJour(p.j) }));
  let bas = 0;
  let somme = 0;
  pts.forEach((p, i) => {
    somme += p.kg;
    // un peu moins de 7 jours pleins : supporte les changements d'heure
    while (pts[bas].tMs <= p.tMs - (JOURS_MOYENNE - 0.5) * JOUR_MS) somme -= pts[bas++].kg;
    p.moyKg = somme / (i - bas + 1);
  });
  lissees.set(pesees, pts);
  return pts;
}

/**
 * Poids à une date : entre deux pesées, ligne droite entre leurs moyennes ; avant la première
 * pesée, la première ; après la dernière, la dernière. null sans pesée.
 */
export function poidsA(pesees, tMs) {
  const pts = lisser(pesees);
  if (!pts.length) return null;
  if (tMs <= pts[0].tMs) return pts[0].moyKg;
  for (let i = 1; i < pts.length; i++) {
    if (tMs <= pts[i].tMs) {
      const a = pts[i - 1]; const b = pts[i];
      return a.moyKg + ((b.moyKg - a.moyKg) * (tMs - a.tMs)) / (b.tMs - a.tMs);
    }
  }
  return pts[pts.length - 1].moyKg;
}

/** Poids du cycliste à la date d'une sortie : pesées, sinon le poids réglé dans Profil */
export const poidsDe = (profil, tMs) => (profil.pesees?.length ? dixieme(poidsA(profil.pesees, tMs)) : profil.poidsKg);

/** Même chose au demi-kilo, pour la puissance estimée : une pesée de plus ne fait pas tout recalculer */
export const poidsEstimation = (profil, tMs) => (profil.pesees?.length ? arrondi(poidsA(profil.pesees, tMs), 0.5) : profil.poidsKg);

/**
 * Évolution sur les `jours` derniers jours (moyennes sur 7 jours) ; depuis la première pesée si elle est plus récente.
 * @returns {{ecartKg: number, jours: number} | null}  null s'il n'y a pas au moins 5 jours d'écart
 */
export function variation(pesees, jours, maintenantMs = Date.now()) {
  const pts = lisser(pesees);
  if (pts.length < 2) return null;
  const fin = pts[pts.length - 1];
  const debutMs = Math.max(pts[0].tMs, maintenantMs - jours * JOUR_MS);
  const nb = Math.round((fin.tMs - debutMs) / JOUR_MS);
  if (nb < 5) return null;
  return { ecartKg: dixieme(fin.moyKg - poidsA(pesees, debutMs)), jours: nb };
}

/** Faut-il rappeler de se peser ? (rappel activé et dernière pesée d'il y a 7 jours ou plus) */
export function rappelAMontrer(pesees, rappel, maintenantMs = Date.now()) {
  if (!rappel?.actif) return false;
  if (rappel.reporteLe === jourDe(maintenantMs)) return false; // « Plus tard » : pas avant demain
  const derniere = pesees?.at(-1);
  if (!derniere) return true;
  return Math.round((msDuJour(jourDe(maintenantMs)) - msDuJour(derniere.j)) / JOUR_MS) >= JOURS_RAPPEL;
}

/**
 * W/kg dans le temps : chaque point de la FTP estimée divisé par le poids à la même date.
 * `suppose` : avant la première pesée, le poids n'est pas connu (la première, ou celui de Profil).
 * @param {{tMs: number, ftpW: number}[]} pointsFtp  historiqueFtp()
 */
export function historiqueWkg(pointsFtp, profil) {
  const premiere = profil.pesees?.length ? msDuJour(profil.pesees[0].j) : Infinity;
  return pointsFtp.map((p) => {
    const kg = poidsDe(profil, p.tMs);
    return { tMs: p.tMs, ftpW: p.ftpW, kg, wkg: p.ftpW / kg, suppose: p.tMs < premiere };
  });
}

/** Puissance (W) pour rouler à `vMs` sur une pente régulière, sans vent (même modèle que la puissance estimée) */
export function puissancePour(vMs, pente, masseKg, m = MODELE) {
  const th = Math.atan(pente);
  return ((masseKg * m.g * (m.crr * Math.cos(th) + Math.sin(th)) * vMs) + 0.5 * m.rhoKgM3 * m.cda * vMs ** 3) / m.rendement;
}

/**
 * Temps gagné sur une montée avec `kgEnMoins` kilos de moins, à puissance égale : on retrouve la
 * puissance qui donne le temps réalisé (pente moyenne, sans vent), puis le temps avec la masse en moins.
 * @returns {{puissanceW: number, nouveauS: number, gainS: number, gainPct: number}}
 */
export function gainMontee({ distanceM, penteMoyPct, dureeS }, poidsKg, kgEnMoins, m = MODELE) {
  const pente = penteMoyPct / 100;
  const masse = poidsKg + m.masseVeloKg;
  const puissanceW = puissancePour(distanceM / dureeS, pente, masse, m);
  const nouveauS = distanceM / vitessePourPuissance(puissanceW, pente, masse - kgEnMoins, m);
  return { puissanceW, nouveauS, gainS: dureeS - nouveauS, gainPct: ((dureeS - nouveauS) / dureeS) * 100 };
}

/**
 * Montées de l'utilisateur pour ce calcul : segments d'au moins 500 m à 3 % ou plus, avec leur record ;
 * les plus longues à monter d'abord.
 */
export function monteesRecords(segments, passages, n = 3) {
  const records = new Map();
  for (const p of passages) {
    if (p.virtuel) continue;
    const r = records.get(p.segmentId);
    if (!r || p.dureeS < r.dureeS) records.set(p.segmentId, p);
  }
  return segments.filter((g) => g.distanceM >= 500 && g.penteMoyPct >= 3 && records.has(g.id))
    .map((g) => ({ segment: g, record: records.get(g.id) }))
    .sort((a, b) => b.record.dureeS - a.record.dureeS).slice(0, n);
}

/**
 * Poids et entraînement, période par période (semaines du lundi, ou mois au-delà de 2 ans).
 * @param {(s: object) => number} valeur  ce qu'on additionne pour chaque sortie
 * @returns {{type: 'semaine'|'mois', periodes: {debut, fin, kg: number|null, valeur: number}[]}}
 */
export function poidsEtEntrainement(pesees, sorties, valeur, depuisMs, maintenantMs = Date.now()) {
  const type = maintenantMs - depuisMs > 730 * JOUR_MS ? 'mois' : 'semaine';
  const suivante = (t) => { const d = new Date(t); if (type === 'mois') d.setMonth(d.getMonth() + 1); else d.setDate(d.getDate() + 7); return d.getTime(); };
  const periodes = [];
  for (let t = debutPeriode(depuisMs, type); t <= maintenantMs; t = suivante(t)) periodes.push({ debut: t, fin: suivante(t), kg: null, valeur: 0 });
  const trouver = (t) => periodes.find((p) => t >= p.debut && t < p.fin);
  for (const s of sorties) { const p = trouver(s.debut); if (p) p.valeur += valeur(s); }
  const premiere = pesees.length ? msDuJour(pesees[0].j) : Infinity;
  const derniere = pesees.length ? msDuJour(pesees[pesees.length - 1].j) : -Infinity;
  // poids au dernier jour connu de la période (rien avant la première pesée ni après la dernière)
  for (const p of periodes) if (p.fin > premiere && p.debut <= derniere) p.kg = poidsA(pesees, Math.min(p.fin - 1, derniere));
  return { type, periodes };
}

/**
 * Poids d'une année pour le récapitulatif ; null sans deux pesées à comparer.
 * Début : le poids au 1er janvier si une pesée le précède de moins de 60 jours, sinon la première de l'année.
 */
export function bilanPoids(pesees, debutMs, finMs) {
  const pts = lisser(pesees);
  const dans = pts.filter((p) => p.tMs >= debutMs && p.tMs < finMs);
  if (!dans.length) return null;
  const avant = pts.filter((p) => p.tMs < debutMs).at(-1);
  const reprend = avant && debutMs - avant.tMs < 60 * JOUR_MS;
  if (dans.length < 2 && !reprend) return null;
  const debutKg = dixieme(reprend ? poidsA(pesees, debutMs) : dans[0].moyKg);
  const finKg = dixieme(dans[dans.length - 1].moyKg);
  return { debutKg, finKg, ecartKg: dixieme(finKg - debutKg), miniKg: dixieme(Math.min(...dans.map((p) => p.moyKg))), n: dans.length };
}
