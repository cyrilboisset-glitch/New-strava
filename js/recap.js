// Récapitulatif d'une année (sans navigateur, testé dans Node) : totaux, sports, mois,
// plus belles sorties, puissance, records, photos, comparaison avec l'année d'avant.
// Proposé d'office du 1er janvier à la fin de février pour l'année qui vient de finir.
import { familleSortie, distanceCompteeM, denivelePosCompteM } from './sortie.js';
import { historiqueFtp } from './stats.js';
import { bilanPoids } from './poids.js';

const JOUR_MS = 86400000;
export const EVEREST_M = 8849; // hauteur de l'Everest (mesure de 2020 : 8 848,86 m)
export const TOUR_TERRE_M = 40075000; // circonférence de la Terre à l'équateur
export const MOIS_PROPOSE = 2; // proposé en janvier et février

const debutAnnee = (a) => new Date(a, 0, 1).getTime();
const cleJour = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/** Années où il y a au moins une sortie, la plus récente d'abord. */
export function anneesDisponibles(sorties) {
  return [...new Set(sorties.map((s) => new Date(s.debut).getFullYear()))].sort((a, b) => b - a);
}

/**
 * Année à proposer d'office : celle qui vient de finir, en janvier et février, si elle a
 * des sorties et que le récapitulatif n'a pas encore été vu.
 * @param {number[]} vus  années déjà vues
 * @returns {number|null}
 */
export function recapAProposer(maintenantMs, sorties, vus = []) {
  const d = new Date(maintenantMs);
  if (d.getMonth() >= MOIS_PROPOSE) return null;
  const annee = d.getFullYear() - 1;
  if (vus.includes(annee)) return null;
  return sorties.some((s) => new Date(s.debut).getFullYear() === annee) ? annee : null;
}

function totaux(liste) {
  return {
    n: liste.length,
    dureeS: liste.reduce((t, s) => t + (s.dureeChronoS ?? 0), 0),
    distanceM: liste.reduce((t, s) => t + distanceCompteeM(s), 0),
    deniveleM: liste.reduce((t, s) => t + denivelePosCompteM(s), 0),
  };
}

const plusGrand = (liste, valeur) => liste.reduce((m, s) => (valeur(s) > (m ? valeur(m) : 0) ? s : m), null);

/** Plus longue suite de jours d'affilée avec au moins une activité. */
function plusLongueSerie(debuts) {
  const jours = [...new Set(debuts.map((t) => { const d = new Date(t); d.setHours(12, 0, 0, 0); return d.getTime(); }))].sort((a, b) => a - b);
  let meilleure = jours.length ? 1 : 0; let serie = 1;
  for (let i = 1; i < jours.length; i++) {
    serie = Math.round((jours[i] - jours[i - 1]) / JOUR_MS) === 1 ? serie + 1 : 1;
    meilleure = Math.max(meilleure, serie);
  }
  return meilleure;
}

const MOMENTS = [['matin', 5, 12], ['après-midi', 12, 18], ['soir', 18, 23]];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/**
 * Récapitulatif de l'année `annee`.
 * @param {object[]} toutes  toutes les sorties (celles d'avant servent à la FTP et à la comparaison)
 * @param {{recordsSegments?: Map<string, number>, pesees?: object[]}} o  records de segments par sortie, pesées
 */
export function bilanAnnee(toutes, annee, { recordsSegments = new Map(), pesees = [] } = {}) {
  const debutMs = debutAnnee(annee);
  const finMs = debutAnnee(annee + 1);
  const liste = toutes.filter((s) => s.debut >= debutMs && s.debut < finMs).sort((a, b) => a.debut - b.debut);
  const t = totaux(liste);

  // sports, par temps passé
  const parFamille = new Map();
  for (const s of liste) {
    const f = familleSortie(s);
    const x = parFamille.get(f.cle) ?? { cle: f.cle, nom: f.nom, n: 0, dureeS: 0, distanceM: 0 };
    x.n++; x.dureeS += s.dureeChronoS ?? 0; x.distanceM += distanceCompteeM(s);
    parFamille.set(f.cle, x);
  }
  const familles = [...parFamille.values()].sort((a, b) => b.dureeS - a.dureeS || b.n - a.n);

  // mois
  const mois = Array.from({ length: 12 }, () => ({ n: 0, dureeS: 0, distanceM: 0 }));
  for (const s of liste) {
    const m = mois[new Date(s.debut).getMonth()];
    m.n++; m.dureeS += s.dureeChronoS ?? 0; m.distanceM += distanceCompteeM(s);
  }
  const moisMax = liste.length ? mois.reduce((im, m, i) => (m.dureeS > mois[im].dureeS ? i : im), 0) : null;

  // moment et jour favoris
  const moments = new Map();
  const jours = new Array(7).fill(0);
  for (const s of liste) {
    const d = new Date(s.debut);
    const h = d.getHours();
    const m = MOMENTS.find(([, a, b]) => h >= a && h < b)?.[0] ?? 'nuit';
    moments.set(m, (moments.get(m) ?? 0) + 1);
    jours[d.getDay()]++;
  }
  const momentFavori = [...moments.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const jourMax = jours.reduce((im, v, i) => (v > jours[im] ? i : im), 0);

  // plus belles sorties
  const plusLongue = plusGrand(liste, distanceCompteeM);
  const plusHaute = plusGrand(liste, denivelePosCompteM);
  const plusLongueDuree = plusGrand(liste, (s) => s.dureeChronoS ?? 0);

  // puissance (capteur seulement) : meilleurs efforts de l'année, FTP estimée au début et à la fin
  const avecEfforts = liste.filter((s) => s.effortsW);
  const meilleur = (d) => { const s = plusGrand(avecEfforts, (x) => x.effortsW[d] ?? 0); return s ? { w: s.effortsW[d], sortie: s } : null; };
  const ftp = historiqueFtp(toutes.filter((s) => s.debut < finMs));
  const ftpAnnee = ftp.filter((p) => p.tMs >= debutMs && p.tMs < finMs);
  const avant = ftp.filter((p) => p.tMs < debutMs).at(-1);
  const puissance = avecEfforts.length ? {
    p5s: meilleur(5), p1min: meilleur(60), p20min: meilleur(1200),
    ftpDebutW: (avant ?? ftpAnnee[0])?.ftpW ?? null,
    ftpFinW: ftpAnnee.at(-1)?.ftpW ?? null,
    ftpMaxW: ftpAnnee.length ? Math.max(...ftpAnnee.map((p) => p.ftpW)) : null,
  } : null;

  // records de segments battus dans l'année, photos
  const records = liste.reduce((n, s) => n + (recordsSegments.get(s.id) ?? 0), 0);
  const photos = liste.flatMap((s) => (s.photos ?? []).map((p) => ({ id: p.id, sortieId: s.id })));

  const avantListe = toutes.filter((s) => s.debut >= debutAnnee(annee - 1) && s.debut < debutMs);
  return {
    annee, debutMs, finMs,
    ...t,
    joursActifs: new Set(liste.map((s) => cleJour(s.debut))).size,
    serieJours: plusLongueSerie(liste.map((s) => s.debut)),
    familles, mois, moisMax,
    momentFavori: momentFavori ? { moment: momentFavori[0], n: momentFavori[1] } : null,
    jourFavori: liste.length ? { jour: JOURS[jourMax], n: jours[jourMax] } : null,
    plusLongue: plusLongue && distanceCompteeM(plusLongue) > 0 ? { sortie: plusLongue, distanceM: distanceCompteeM(plusLongue) } : null,
    plusHaute: plusHaute && denivelePosCompteM(plusHaute) > 0 ? { sortie: plusHaute, deniveleM: denivelePosCompteM(plusHaute) } : null,
    plusLongueDuree: plusLongueDuree?.dureeChronoS ? { sortie: plusLongueDuree, dureeS: plusLongueDuree.dureeChronoS } : null,
    puissance, records, photos,
    poids: bilanPoids(pesees, debutMs, finMs),
    everest: t.deniveleM / EVEREST_M,
    tourTerre: t.distanceM / TOUR_TERRE_M,
    precedente: avantListe.length ? totaux(avantListe) : null,
  };
}

/** Écart en % avec l'année d'avant (null si rien à comparer). */
export function evolution(valeur, avant) {
  if (!(avant > 0)) return null;
  return Math.round(((valeur - avant) / avant) * 100);
}

/** Écrans du récapitulatif, dans l'ordre (ceux sans contenu sont sautés). */
export function ecransRecap(b) {
  const e = ['intro', 'total'];
  if (b.distanceM > 0) e.push('distance');
  if (b.deniveleM > 0) e.push('denivele');
  if (b.familles.length) e.push('sports');
  if (b.n >= 2) e.push('mois');
  if (b.plusLongue || b.plusHaute) e.push('exploits');
  if (b.puissance?.p20min || b.puissance?.p5s) e.push('puissance');
  if (b.poids) e.push('poids');
  if (b.records > 0) e.push('records');
  if (b.photos.length) e.push('photos');
  e.push('fin');
  return e;
}
