// Données des scènes animées (sans navigateur, testé dans Node) : l'année en cours pour l'accueil et
// Progrès, une sortie pour la page de détail. Que de vraies valeurs ; ce qui manque est dit (null, « – »).
import { bilanPeriodes, formeFatigue, avancementObjectif, historiqueFtp, TYPES_OBJECTIF } from './stats.js';
import { courbeAnnee, cumulAuJour, joursDeLAnnee, jourDeLAnnee } from './annuel.js';
import { sortiesObjectif, valeurObjectif } from './objectifs.js';
import { versPixels } from './carte-statique.js';
import { duree } from './format.js';
import { borne, melange, lisse, auPoint, nb, surLigne, curseurAuto, COULEURS_ZONES } from './scenes-outils.js';

export const NB_ECHANTILLONS = 120;
const NB_SEMAINES = 11;
const fmtDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Kilomètres : une décimale sous 100 */
const chiffreKm = (m) => ({ n: 'Distance', v: m / 1000, u: 'km', d: m < 100000 ? 1 : 0 });

// ---- Une sortie ------------------------------------------------------------------------

/**
 * Valeurs d'un champ, régulières le long de la sortie (en distance, sinon en temps) : moyenne des points
 * de chaque part, trous comblés avec les voisines. null si le capteur est absent.
 */
export function echantillonner(pts, champ, facteur = 1, n = NB_ECHANTILLONS) {
  if (pts.length < 2) return null;
  const total = pts[pts.length - 1].distanceM - (pts[0].distanceM ?? 0);
  const enDistance = total > 500;
  const x0 = enDistance ? pts[0].distanceM ?? 0 : pts[0].tS;
  const etendue = (enDistance ? total : pts[pts.length - 1].tS - pts[0].tS) || 1;
  const somme = new Array(n).fill(0);
  const nombre = new Array(n).fill(0);
  let vus = 0;
  for (const p of pts) {
    const v = p[champ];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const i = Math.round(borne(((enDistance ? p.distanceM : p.tS) - x0) / etendue) * (n - 1));
    somme[i] += v * facteur; nombre[i]++; vus++;
  }
  if (vus < Math.max(2, pts.length * 0.1)) return null;
  const res = somme.map((s, i) => (nombre[i] ? s / nombre[i] : null));
  let precedent = res.findIndex((v) => v !== null);
  for (let i = 0; i < precedent; i++) res[i] = res[precedent];
  for (let i = precedent + 1; i < n; i++) {
    if (res[i] === null) continue;
    for (let j = precedent + 1; j < i; j++) res[j] = melange(res[precedent], res[i], (j - precedent) / (i - precedent));
    precedent = i;
  }
  for (let i = precedent + 1; i < n; i++) res[i] = res[precedent];
  return res;
}

/** Tracé en pixels réguliers [x, y] (y vers le bas) ; un rond si la sortie n'a pas de GPS */
export function projeter(latlon) {
  const pts = (latlon ?? []).filter((p) => Array.isArray(p) && typeof p[0] === 'number');
  if (pts.length >= 2) {
    const xy = pts.map(([la, lo]) => versPixels(la, lo, 12));
    const l = Math.max(...xy.map((p) => p[0])) - Math.min(...xy.map((p) => p[0])) + Math.max(...xy.map((p) => p[1])) - Math.min(...xy.map((p) => p[1]));
    if (l > 0.5) return { xy, vrai: true };
  }
  return { xy: Array.from({ length: 73 }, (_, i) => [Math.sin(i / 36 * Math.PI) * 50, -Math.cos(i / 36 * Math.PI) * 50]), vrai: false };
}

/**
 * Fonctions communes aux scènes : position sur le tracé, relief, mesure, couleur de zone.
 * @param {{latlon, series, distanceKm, zones}} d  series : [{ cle, n, u, d, v[120] }], la première = la mesure principale
 */
export function outilsSortie({ latlon = null, series = [], distanceKm = 0, couleurDe = null }) {
  const { xy, vrai } = projeter(latlon);
  const surTrace = surLigne(xy);
  const X = xy.map((p) => p[0]); const Y = xy.map((p) => p[1]);
  const boite = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
  const altitude = series.find((s) => s.cle === 'altitude');
  const relief = altitude ?? series.find((s) => s.cle === 'fc') ?? series[0] ?? null;
  const mesure = series.find((s) => s.cle !== 'altitude') ?? altitude ?? null;
  let bas = 0; let haut = 1; let rel = null;
  if (relief) {
    rel = lisse(relief.v, 1);
    bas = Math.min(...rel); haut = Math.max(...rel);
    // parcours plat : 20 m de haut au moins, pour ne pas dessiner de fausses montagnes
    if (relief.cle === 'altitude' && haut - bas < 20) { const m = (haut + bas) / 2; bas = m - 10; haut = m + 10; }
  }
  const ecart = haut - bas || 1;
  const o = {
    tracePresente: vrai, surTrace, boite, series, relief, mesure, distanceKm,
    /** Tracé cadré dans w × h avec une marge m */
    cadre(w, h, m = 12) {
      const L = boite[2] - boite[0] || 1; const H = boite[3] - boite[1] || 1;
      const s = Math.min((w - 2 * m) / L, (h - 2 * m) / H);
      const dx = (w - L * s) / 2 - boite[0] * s; const dy = (h - H * s) / 2 - boite[1] * s;
      return (k) => { const p = surTrace(k); return [p[0] * s + dx, p[1] * s + dy]; };
    },
    altA: (k) => (rel ? (auPoint(rel, k) - bas) / ecart : 0),
    reliefTexte: (k) => (relief ? `${nb(auPoint(relief.v, k), relief.d)} ${relief.u}` : ''),
    mesureTexte: (k) => (mesure ? `${nb(auPoint(mesure.v, k), mesure.d)} ${mesure.u}` : ''),
    zoneA: (k) => (mesure && couleurDe ? couleurDe(mesure, auPoint(mesure.v, k)) : COULEURS_ZONES[1]),
    kmTexte: (k) => (distanceKm ? `km ${nb(distanceKm * borne(k), 1)}` : ''),
    // position du curseur : le doigt de Cyril s'il touche la scène, sinon le point avance tout seul
    kForce: null,
    k: (t) => o.kForce ?? curseurAuto(t),
  };
  return o;
}

/** Couleur de zone : puissance avec la FTP, FC avec la FC max, sinon part du maximum */
export function couleurParZone(profil) {
  const seuilsP = [0.55, 0.75, 0.9, 1.05, 1.2, 1.5];
  const rang = (r, seuils) => { let i = 0; while (i < seuils.length && r >= seuils[i]) i++; return i; };
  return (serie, v) => {
    if (serie.cle === 'puissance' && profil.ftpW) return COULEURS_ZONES[rang(v / profil.ftpW, seuilsP)];
    if (serie.cle === 'fc' && profil.fcMaxBpm) return COULEURS_ZONES[rang(v / profil.fcMaxBpm, [0.6, 0.7, 0.8, 0.9])];
    const m = Math.max(...serie.v) || 1;
    return COULEURS_ZONES[Math.min(4, Math.floor((v / m) * 5))];
  };
}

/** Séries d'une sortie, dans l'ordre d'intérêt (celles dont le capteur est absent manquent) */
export function seriesSortie(pts) {
  const definitions = [
    ['puissance', 'puissanceW', 'Puissance', 'W', 0, 1], ['puissance', 'puissanceEstimeeW', 'Puissance ≈', 'W', 0, 1],
    ['fc', 'fc', 'Cardio', 'bpm', 0, 1], ['vitesse', 'vitesseMs', 'Vitesse', 'km/h', 1, 3.6],
    ['altitude', 'altitudeM', 'Altitude', 'm', 0, 1], ['cadence', 'cadence', 'Cadence', 'tr/min', 0, 1],
  ];
  const res = [];
  for (const [cle, champ, n, u, d, f] of definitions) {
    if (res.some((s) => s.cle === cle)) continue;
    const v = echantillonner(pts, champ, f);
    if (!v || (cle !== 'altitude' && !(Math.max(...v) > 0))) continue;
    const l = cle === 'altitude' ? v : lisse(v, 1);
    res.push({ cle, n, u, d, v: l, max: Math.max(...l), min: Math.min(...l) });
  }
  return res;
}

/**
 * Scène de la page d'une sortie. null s'il n'y a rien à animer (saisie sans points, séance sans capteur).
 */
export function donneesSortie({ s, pts, profil }) {
  const series = pts?.length >= 20 ? seriesSortie(pts) : [];
  if (!series.length) return null;
  const distanceKm = (s.distanceM ?? 0) / 1000;
  const latlon = pts.filter((p) => typeof p.lat === 'number').map((p) => [p.lat, p.lon]);
  const w = s.puissanceMoyW ?? s.puissanceEstimee?.moyW;
  const np = s.puissanceNormW ?? s.puissanceEstimee?.normW;
  const est = s.puissanceMoyW ? '' : ' ≈';
  const chiffres = [
    w && { n: `Puissance${est}`, v: w, u: 'W', d: 0 }, np && { n: `Normalisée${est}`, v: np, u: 'W', d: 0 },
    s.fcMoy && { n: 'Cardio', v: s.fcMoy, u: 'bpm', d: 0 },
    s.vitesseMoyMs && { n: 'Vitesse', v: s.vitesseMoyMs * 3.6, u: 'km/h', d: 1 },
    s.distanceM && chiffreKm(s.distanceM), s.denivelePosM > 0 && { n: 'Dénivelé', v: s.denivelePosM, u: 'm', d: 0 },
    s.dureeChronoS && { n: 'Temps', v: duree(s.dureeChronoS), u: '' }, s.cadenceMoy && { n: 'Cadence', v: s.cadenceMoy, u: 'tr/min', d: 0 },
  ].filter(Boolean).slice(0, 6);
  return {
    ...outilsSortie({ latlon, series, distanceKm, couleurDe: couleurParZone(profil) }),
    nom: s.nom || s.nomSport || 'Sortie', date: maj(fmtDate.format(s.debut)), chiffres,
  };
}

// ---- L'année ------------------------------------------------------------------------------

/** Totaux cumulés de l'année en points [part de l'année, valeur], une valeur par semaine puis le dernier jour */
function pointsAnnee(sorties, annee, maintenantMs) {
  const c = courbeAnnee(sorties, annee, maintenantMs);
  const n = joursDeLAnnee(annee);
  const dernier = new Date(maintenantMs).getFullYear() === annee ? jourDeLAnnee(maintenantMs) : n - 1;
  const pts = [[0, 0]];
  for (let j = 6; j < dernier; j += 7) pts.push([(j + 1) / n, cumulAuJour(c, j) ?? 0]);
  pts.push([(dernier + 1) / n, cumulAuJour(c, dernier) ?? 0]);
  return { pts, total: c.total, courbe: c };
}

const COURTS = { distance: 'Km', denivele: 'D+', ftp: 'FTP', seances: 'Muscu', tempsmuscu: 'Muscu', chiendistance: 'Chien', chiendenivele: 'Chien D+', chientemps: 'Chien', poids: 'Poids' };

/**
 * Scène de l'accueil et de Progrès : kilomètres de l'année (vélo ; toutes les sorties s'il n'y a pas de vélo),
 * semaines, mois, année précédente, forme, FTP, poids, et la dernière sortie avec tracé.
 * @param {{sorties, profil, objectifs, maintenantMs, profilDerniere?: {series}}} d
 */
export function donneesAnnee({ sorties, profil, objectifs = [], maintenantMs = Date.now(), derniere = null, seriesDerniere = null }) {
  const an = new Date(maintenantMs).getFullYear();
  const velo = sortiesObjectif('distance', sorties);
  const base = velo.some((s) => new Date(s.debut).getFullYear() >= an - 1) ? velo : sorties;
  const passees = sorties.filter((s) => s.debut <= maintenantMs);
  const cette = pointsAnnee(base, an, maintenantMs);
  const avant = pointsAnnee(base, an - 1, maintenantMs);
  const memeJour = cumulAuJour(avant.courbe, Math.min(avant.courbe.cumul.length - 1, jourDeLAnnee(maintenantMs))) ?? 0;
  const km = cette.total;
  const donnees = { ftpW: profil.ftpW, pesees: profil.pesees ?? [], poidsKg: profil.poidsKg };

  // but de l'année : l'objectif de distance de Cyril, sinon le total de l'année d'avant
  const objAnnee = objectifs.find((o) => o.type === 'distance' && o.periode === 'annee');
  const but = objAnnee?.cible ?? (avant.total > 0 ? avant.total : null);
  const part = but ? km / but : null;
  const cumMax = Math.max(cette.total, avant.total, objAnnee?.cible ?? 0, 1) * 1.04;
  const normer = (l) => l.map(([x, v]) => [x, v / cumMax]);

  const semaines = bilanPeriodes(base, 'semaine', NB_SEMAINES, maintenantMs).map((p) => ({ v: Math.round(p.distanceM / 1000), debut: p.debut }));
  const sem = semaines.map((p) => p.v);
  const semMax = Math.max(...sem, 1);
  const mois = bilanPeriodes(base, 'mois', 12 + new Date(maintenantMs).getMonth() + 1, maintenantMs).map((p) => p.distanceM / 1000);
  const M25 = mois.slice(0, 12);
  const M26 = [...mois.slice(12), ...new Array(12).fill(0)].slice(0, 12);

  const f = formeFatigue(sorties, profil.ftpW, maintenantMs).at(-1);
  const hist = historiqueFtp(passees);
  const ftpMax = Math.max(profil.ftpW ?? 0, ...hist.map((p) => p.ftpW));

  // trois repères autour du total : FTP, un autre objectif (sinon la semaine en cours), poids
  const avancement = (o) => avancementObjectif(o, sortiesObjectif(o.type, sorties), maintenantMs, donnees);
  const objFtp = objectifs.find((o) => o.type === 'ftp');
  const objPoids = objectifs.find((o) => o.type === 'poids');
  const autre = objectifs.find((o) => o !== objAnnee && o !== objFtp && o !== objPoids);
  const court = (o, v) => valeurObjectif(o.type, v).replace(/ séances?$/, '');
  const sat = [
    { n: 'FTP', v: profil.ftpW ? `${nb(profil.ftpW)} W` : '–', part: objFtp ? borne(profil.ftpW / objFtp.cible) : ftpMax ? borne((profil.ftpW ?? 0) / ftpMax) : 1 },
    autre ? (() => { const a = avancement(autre); return { n: COURTS[autre.type] ?? TYPES_OBJECTIF[autre.type], v: grandeurCompte(autre.type) ? `${court(autre, a.fait)} / ${nb(autre.cible)}` : court(autre, a.fait), part: borne(a.part) }; })()
      : { n: 'Semaine', v: `${nb(sem[sem.length - 1])} km`, part: sem[sem.length - 1] / semMax },
    { n: 'Poids', v: profil.poidsKg ? `${nb(profil.poidsKg, 1)} kg` : '–', part: objPoids ? borne(avancement(objPoids).part) : 1 },
  ];
  const ecart = Math.round(km - memeJour);
  const o = outilsSortie({ latlon: derniere?.trace ?? null, series: seriesDerniere ?? [], distanceKm: (derniere?.distanceM ?? 0) / 1000, couleurDe: couleurParZone(profil) });
  return {
    ...o,
    // la dernière sortie
    derniereId: derniere?.id ?? null,
    nom: derniere ? derniere.nom || derniere.nomSport : 'GOATout', date: derniere ? maj(fmtDate.format(derniere.debut)) : '',
    chiffres: derniere ? [derniere.distanceM && chiffreKm(derniere.distanceM), derniere.denivelePosM > 0 && { n: 'Dénivelé', v: derniere.denivelePosM, u: 'm', d: 0 }, derniere.dureeChronoS && { n: 'Temps', v: duree(derniere.dureeChronoS), u: '' }].filter(Boolean) : [],
    // l'année
    an, km, part: part ?? 1, partRonde: borne(part ?? 1), pct: part != null ? `${nb(Math.round(part * 100))} %` : '',
    kmCourt: part != null ? `km, ${nb(Math.round(part * 100))} %` : 'km',
    kmLong: objAnnee ? `km en ${an} sur ${nb(but)}` : but ? `km en ${an}, ${nb(Math.round(part * 100))} % de ${an - 1}` : `km en ${an}`,
    butTexte: objAnnee ? `Objectif ${nb(but)} km` : but ? `${an - 1} : ${nb(but)} km` : '',
    ecart, ecartTexte: avant.total > 0 ? `${ecart >= 0 ? '+' : '−'}${nb(Math.abs(ecart))} km` : `${nb(km)} km`,
    ecartPhrase: avant.total > 0 ? (ecart === 0 ? `autant qu'en ${an - 1}` : `${nb(Math.abs(ecart))} km ${ecart > 0 ? 'devant' : 'derrière'} ${an - 1}`) : `première année`,
    ecartSous: avant.total > 0 ? `par rapport à ${an - 1}, même jour` : `en ${an}`,
    sem, semaines, semMax, iMax: sem.indexOf(Math.max(...sem)), M26, M25, mMax: Math.max(...M26, ...M25, 1),
    c26: normer(cette.pts), c25: avant.total > 0 ? normer(avant.pts) : [],
    semainesAnnee: cette.pts.slice(1).map((p, i) => p[1] - cette.pts[i][1]),
    forme: Math.round(f?.ctl ?? 0), fatigue: Math.round(f?.atl ?? 0), fraicheur: Math.round(f?.tsb ?? 0),
    ftpW: profil.ftpW, poidsKg: profil.poidsKg, sat,
  };
}
const grandeurCompte = (type) => type === 'seances';

/** La sortie mise en scène sur l'accueil : la plus récente avec un tracé */
export const derniereAvecTrace = (sorties) => sorties.reduce((m, s) => (s.trace?.length >= 2 && (!m || s.debut > m.debut) ? s : m), null);
