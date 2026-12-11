// Transmission (sans navigateur, testé dans Node) : position des vitesses relevée par le compteur
// (groupe électronique : Wheeltop EDS, Di2, AXS…), rapport engagé, développement, temps par rapport.
// Les changements viennent des événements du fichier FIT : 42 = plateau, 43 = pignon (voir fit.js).
// Selon le compteur, on reçoit les NUMÉROS (plateau 1, pignon 5) ou aussi les DENTS (50, 17) :
// les dents du fichier passent avant tout ; sinon on déduit les dents de la cassette saisie dans le
// vélo (Profil), en lisant les numéros du plus petit pignon (1) au plus gros.
import { estVirtuel } from './sortie.js';

export const EVENEMENT_PLATEAU = 42;
export const EVENEMENT_PIGNON = 43;
export const TROU_MAX_S = 10; // comme analyse.js : au-delà, pause (le temps ne compte pas)
const DIAMETRE_JANTE_MM = 622; // 700c / 29"

// ---- Cassettes Shimano courantes (dents relevées sur les fiches Shimano / revendeurs) ----
// 11 vitesses : 105 CS-R7000 (11-30 et 11-32) et CS-HG700 (11-34) ; 12 vitesses : 105 R7100 / Ultegra R8100.
// Pas de préréglage « de mémoire » pour les autres : on les saisit à la main.
export const CASSETTES = {
  '11-30': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30],
  '11-32': [11, 12, 13, 14, 16, 18, 20, 22, 25, 28, 32],
  '11-34': [11, 13, 15, 17, 19, 21, 23, 25, 27, 30, 34],
  '11-30 (12 v.)': [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
  '11-34 (12 v.)': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
};

/** « 50, 34 » ou « 11-12-13-14 » -> [50, 34] / [11, 12, 13, 14] (nombres de dents, 8 à 80). */
export function listeDents(texte) {
  if (Array.isArray(texte)) return texte.map(Number).filter((n) => n >= 8 && n <= 80);
  return String(texte ?? '').split(/[^\d]+/).map(Number).filter((n) => n >= 8 && n <= 80);
}

const croissant = (l) => [...new Set(l)].sort((a, b) => a - b);

// ---- Changements de vitesse du fichier ----

const octet = (v, k) => (v >>> (8 * k)) & 0xff;
const valide = (v, max) => (typeof v === 'number' && v > 0 && v <= max ? v : null);

/**
 * Position des vitesses après chaque changement, dans l'ordre du temps.
 * @param {object[]} evenements  messages « event » du FIT (fit.js)
 * @returns {{tMs, avantNum, avantDents, arriereNum, arriereDents, changeAvant, changeArriere}[]}
 */
export function changementsVitesse(evenements) {
  const liste = [];
  let etat = { avantNum: null, avantDents: null, arriereNum: null, arriereDents: null };
  const tries = (evenements ?? []).filter((e) => e.horodatage instanceof Date).sort((a, b) => a.horodatage - b.horodatage);
  for (const e of tries) {
    const evtVitesse = e.evenement === EVENEMENT_PLATEAU || e.evenement === EVENEMENT_PIGNON;
    let ch = {
      avantNum: valide(e.avantNum, 30), avantDents: valide(e.avantDents, 80),
      arriereNum: valide(e.arriereNum, 30), arriereDents: valide(e.arriereDents, 80),
    };
    if (evtVitesse && typeof e.donnee === 'number' && Object.values(ch).every((v) => v === null)) {
      ch = {
        arriereNum: valide(octet(e.donnee, 0), 30), arriereDents: valide(octet(e.donnee, 1), 80),
        avantNum: valide(octet(e.donnee, 2), 30), avantDents: valide(octet(e.donnee, 3), 80),
      };
    }
    if (Object.values(ch).every((v) => v === null)) continue;
    const suivant = {
      avantNum: ch.avantNum ?? etat.avantNum, avantDents: ch.avantDents ?? etat.avantDents,
      arriereNum: ch.arriereNum ?? etat.arriereNum, arriereDents: ch.arriereDents ?? etat.arriereDents,
    };
    const connuAvant = etat.avantNum != null || etat.avantDents != null;
    const connuArriere = etat.arriereNum != null || etat.arriereDents != null;
    const changeAvant = connuAvant && (suivant.avantNum !== etat.avantNum || suivant.avantDents !== etat.avantDents);
    const changeArriere = connuArriere && (suivant.arriereNum !== etat.arriereNum || suivant.arriereDents !== etat.arriereDents);
    if (liste.length && !changeAvant && !changeArriere) { etat = suivant; continue; } // même position répétée
    liste.push({ tMs: e.horodatage.getTime(), ...suivant, changeAvant, changeArriere });
    etat = suivant;
  }
  return liste;
}

// ---- Réglages du vélo ----

/**
 * Transmission et roue à utiliser pour une sortie : la cassette « home trainer » du vélo pour un
 * vélo virtuel (si elle est donnée), sinon la cassette de route ; pas de développement sur home trainer.
 * @param {object|null} velo  vélo du Profil
 */
export function configTransmission(velo, sortie) {
  const virtuel = !!sortie && estVirtuel(sortie);
  const cassette = virtuel && velo?.cassetteHT?.length ? velo.cassetteHT : velo?.cassetteRoute ?? [];
  const largeur = velo?.largeurReelleMm > 0 ? velo.largeurReelleMm : velo?.largeurMm > 0 ? velo.largeurMm : null;
  let tourRoueM = null;
  if (!virtuel) {
    if (velo?.tourRoueMm > 0) tourRoueM = velo.tourRoueMm / 1000;
    else if (largeur) tourRoueM = (Math.PI * (DIAMETRE_JANTE_MM + 2 * largeur)) / 1000; // pneu monté : jante + 2 × hauteur ≈ largeur
  }
  return {
    plateaux: croissant(listeDents(velo?.plateaux)),
    pignons: croissant(listeDents(cassette)),
    tourRoueM,
    sens: velo?.numerotation === 'grand' ? 'grand' : 'petit', // 'petit' : pignon n° 1 = le plus petit
    virtuel,
  };
}

/** Dents du n-ième élément d'une liste croissante (n à partir de 1) ; sens 'grand' : 1 = le plus gros. */
const dentsDuNumero = (liste, num, sens) => {
  if (num == null || !liste.length) return null;
  const i = sens === 'grand' ? liste.length - num : num - 1;
  return liste[i] ?? null;
};

/**
 * Pose sur chaque point la vitesse engagée : avant, arriere (dents), rapport, developpementM.
 * Avant le premier changement, la position n'est pas connue (pas de valeur).
 * @param {number} debutMs  heure du premier point (pts[i].tS est relatif à lui)
 * @returns {{avecDonnees: boolean, dentsDuFichier: boolean, numerosSeuls: boolean}}
 */
export function appliquerRapports(pts, changements, debutMs, config) {
  const res = { avecDonnees: false, dentsDuFichier: false, numerosSeuls: false };
  if (!changements.length || !pts.length) return res;
  // correspondance numéro -> dents lue dans le fichier lui-même
  const carteArriere = new Map();
  const carteAvant = new Map();
  for (const c of changements) {
    if (c.arriereNum != null && c.arriereDents != null) carteArriere.set(c.arriereNum, c.arriereDents);
    if (c.avantNum != null && c.avantDents != null) carteAvant.set(c.avantNum, c.avantDents);
  }
  res.dentsDuFichier = carteArriere.size > 0 || carteAvant.size > 0;
  const avantDe = (c) => c.avantDents ?? carteAvant.get(c.avantNum) ?? dentsDuNumero(config.plateaux, c.avantNum, 'petit');
  const arriereDe = (c) => c.arriereDents ?? carteArriere.get(c.arriereNum) ?? dentsDuNumero(config.pignons, c.arriereNum, config.sens);
  let k = -1;
  for (const p of pts) {
    const t = debutMs + p.tS * 1000;
    while (k + 1 < changements.length && changements[k + 1].tMs <= t) k++;
    if (k < 0) continue;
    const c = changements[k];
    const avant = avantDe(c);
    const arriere = arriereDe(c);
    if (arriere == null) { res.numerosSeuls = true; continue; }
    p.arriere = arriere;
    if (avant != null) {
      p.avant = avant;
      p.rapport = avant / arriere;
      if (config.tourRoueM) p.developpementM = p.rapport * config.tourRoueM;
    }
    res.avecDonnees = true;
  }
  return res;
}

// ---- Résumé d'une sortie ----

/**
 * Temps passé sur chaque rapport, avec la puissance, la cadence et la vitesse moyennes (quand on pédale),
 * nombre de changements, temps en chaîne croisée.
 * @param {object[]} pts  points avec avant / arriere (appliquerRapports)
 */
export function resumeTransmission(pts, changements, config) {
  const lignes = new Map();
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    const dt = pts[i + 1].tS - p.tS;
    if (!(dt > 0) || dt > TROU_MAX_S || p.arriere == null) continue;
    const cle = `${p.avant ?? 0}x${p.arriere}`;
    const l = lignes.get(cle) ?? { avant: p.avant ?? null, arriere: p.arriere, tempsS: 0, pedaleS: 0, wS: 0, cadS: 0, cadW: 0, vS: 0, vW: 0 };
    l.tempsS += dt;
    if (p.puissanceW > 0) { l.pedaleS += dt; l.wS += p.puissanceW * dt; }
    if (p.cadence > 0) { l.cadS += p.cadence * dt; l.cadW += dt; }
    if (p.vitesseMs > 0) { l.vS += p.vitesseMs * dt; l.vW += dt; }
    lignes.set(cle, l);
    total += dt;
  }
  if (!total) return null;
  const rapports = [...lignes.values()].map((l) => ({
    avant: l.avant, arriere: l.arriere,
    rapport: l.avant ? l.avant / l.arriere : null,
    developpementM: l.avant && config.tourRoueM ? (l.avant / l.arriere) * config.tourRoueM : null,
    tempsS: l.tempsS, part: l.tempsS / total, pedaleS: l.pedaleS,
    puissanceW: l.pedaleS ? l.wS / l.pedaleS : null,
    cadence: l.cadW ? l.cadS / l.cadW : null,
    vitesseKmh: l.vW ? (l.vS / l.vW) * 3.6 : null,
  })).sort((a, b) => b.tempsS - a.tempsS);

  const plateaux = config.plateaux.length ? config.plateaux : croissant(rapports.map((r) => r.avant).filter(Boolean));
  const pignons = config.pignons.length ? config.pignons : croissant(rapports.map((r) => r.arriere));
  // Chaîne croisée : grand plateau avec les 2 plus gros pignons, petit plateau avec les 2 plus petits
  const croise = (r) => plateaux.length > 1 && r.avant != null && pignons.length > 3
    && ((r.avant === plateaux[plateaux.length - 1] && pignons.indexOf(r.arriere) >= pignons.length - 2)
      || (r.avant === plateaux[0] && pignons.indexOf(r.arriere) >= 0 && pignons.indexOf(r.arriere) < 2));
  const croiseS = rapports.filter(croise).reduce((a, r) => a + r.tempsS, 0);
  // Plus gros rapport tenu en poussant au moins 10 s
  const gros = rapports.filter((r) => r.rapport != null && r.pedaleS >= 10).sort((a, b) => b.rapport - a.rapport)[0] ?? null;
  const plusUtilise = [...rapports].sort((a, b) => b.pedaleS - a.pedaleS)[0] ?? null;

  const nbPlateau = changements.filter((c) => c.changeAvant).length;
  const nbPignon = changements.filter((c) => c.changeArriere).length;
  return {
    tempsS: total, rapports, plateaux, pignons,
    nbPlateau, nbPignon, nbTotal: nbPlateau + nbPignon,
    parHeure: ((nbPlateau + nbPignon) / total) * 3600,
    croiseS, croisePart: croiseS / total,
    gros, plusUtilise,
  };
}

/** « 50×17 » */
export const texteRapport = (avant, arriere) => (avant ? `${avant}×${arriere}` : `×${arriere}`);

/** Cassette ou plateaux saisis -> « 11-12-13 » */
export const texteDents = (liste) => (liste ?? []).join('-');

// ---- Passages sur un segment ----

/**
 * Les vitesses pendant un passage (points iDebut à iFin de pts, déjà passés par appliquerRapports).
 * @param {{iDebut: number, iFin: number, debutS: number, finS: number}} passage  (tS relatifs au premier point)
 * @param {number} t0Ms  heure du premier point
 * @returns {null | {principal, nbChangements, nbPlateau, nbPignon, cadenceMoy, developpementMoyM, puissanceMoyW, rapports}}
 */
export function resumePassage(pts, passage, changements, config, t0Ms) {
  const morceau = pts.slice(passage.iDebut, passage.iFin + 1);
  if (morceau.length < 2 || !morceau.some((p) => p.arriere != null)) return null;
  const a = t0Ms + passage.debutS * 1000;
  const b = t0Ms + passage.finS * 1000;
  const dans = changements.filter((c) => c.tMs >= a && c.tMs <= b);
  const r = resumeTransmission(morceau, dans, config);
  if (!r) return null;
  const nbPlateau = dans.filter((c) => c.changeAvant).length;
  const nbPignon = dans.filter((c) => c.changeArriere).length;
  const pedale = r.rapports.reduce((s, x) => s + x.pedaleS, 0);
  const dev = r.rapports.filter((x) => x.developpementM != null);
  const devPedale = dev.reduce((s, x) => s + x.pedaleS, 0);
  const cad = r.rapports.filter((x) => x.cadence != null);
  const cadT = cad.reduce((s, x) => s + x.tempsS, 0);
  return {
    principal: r.plusUtilise ?? r.rapports[0],
    nbChangements: nbPlateau + nbPignon, nbPlateau, nbPignon,
    cadenceMoy: cadT ? cad.reduce((s, x) => s + x.cadence * x.tempsS, 0) / cadT : null,
    developpementMoyM: devPedale ? dev.reduce((s, x) => s + x.developpementM * x.pedaleS, 0) / devPedale : null,
    puissanceMoyW: pedale ? r.rapports.reduce((s, x) => s + (x.puissanceW ?? 0) * x.pedaleS, 0) / pedale : null,
    rapports: r.rapports,
  };
}

/**
 * Profil d'un passage le long du segment : n échantillons répartis sur la distance (0 -> 100 %).
 * Pignon et plateau : au point le plus proche ; puissance, cadence : moyenne autour de l'échantillon.
 * @returns {{d: number[], arriere: (number|null)[], avant: (number|null)[], rapport: (number|null)[], developpementM: (number|null)[], puissanceW: (number|null)[], cadence: (number|null)[], longueurM: number}}
 */
export function profilPassage(pts, passage, n = 60) {
  const morceau = pts.slice(passage.iDebut, passage.iFin + 1);
  const res = { d: [], arriere: [], avant: [], rapport: [], developpementM: [], puissanceW: [], cadence: [], longueurM: 0 };
  if (morceau.length < 2) return res;
  const d0 = morceau[0].distanceM;
  const L = morceau[morceau.length - 1].distanceM - d0;
  res.longueurM = L;
  if (!(L > 0)) return res;
  const demi = L / (n - 1) / 2;
  let k = 0;
  for (let j = 0; j < n; j++) {
    const cible = d0 + (L * j) / (n - 1);
    while (k < morceau.length - 1 && morceau[k + 1].distanceM <= cible) k++;
    const proche = (k < morceau.length - 1 && cible - morceau[k].distanceM > morceau[k + 1].distanceM - cible) ? morceau[k + 1] : morceau[k];
    const moyenne = (champ) => {
      let s = 0; let c = 0;
      for (const p of morceau) if (Math.abs(p.distanceM - cible) <= demi && p[champ] > 0) { s += p[champ]; c++; }
      return c ? s / c : null;
    };
    res.d.push((j / (n - 1)) * 100);
    res.arriere.push(proche.arriere ?? null);
    res.avant.push(proche.avant ?? null);
    res.rapport.push(proche.rapport ?? null);
    res.developpementM.push(proche.developpementM ?? null);
    res.puissanceW.push(moyenne('puissanceW'));
    res.cadence.push(moyenne('cadence'));
  }
  return res;
}

// ---- Usage des vitesses par sortie, puis par vélo ----

export const VERSION_VITESSES = 2; // 2 : rapports estimés pour les vélos sans transmission électronique

/** Signature de la transmission d'un vélo : si elle change, les résumés gardés sont refaits */
export const signatureTransmission = (velo) => [
  texteDents(listeDents(velo?.plateaux)), texteDents(listeDents(velo?.cassetteRoute)), texteDents(listeDents(velo?.cassetteHT)),
  velo?.numerotation === 'grand' ? 'g' : 'p', velo?.tourRoueMm ?? '', velo?.largeurReelleMm ?? velo?.largeurMm ?? '',
].join('|');

/**
 * Résumé compact gardé dans la sortie : r = [[avant, arriere, tempsS, pedaleS, distanceM], …].
 * Sans changement de vitesse dans le fichier : { v, sig, r: [] }.
 */
export function resumeVitessesSortie(pts, changements, t0Ms, config, signature) {
  const base = { v: VERSION_VITESSES, sig: signature, r: [] };
  if (!changements.length || !pts.length) return base;
  const lu = appliquerRapports(pts, changements, t0Ms, config);
  if (!lu.avecDonnees) return { ...base, sansDents: lu.numerosSeuls || undefined };
  const lignes = new Map();
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    const dt = pts[i + 1].tS - p.tS;
    if (!(dt > 0) || dt > TROU_MAX_S || p.arriere == null) continue;
    const cle = `${p.avant ?? 0}x${p.arriere}`;
    const l = lignes.get(cle) ?? [p.avant ?? 0, p.arriere, 0, 0, 0];
    l[2] += dt;
    if (p.puissanceW > 0) l[3] += dt;
    const dd = pts[i + 1].distanceM - p.distanceM;
    if (dd > 0 && dd < 200) l[4] += dd;
    lignes.set(cle, l);
  }
  return { ...base, r: [...lignes.values()].map((l) => [l[0], l[1], Math.round(l[2]), Math.round(l[3]), Math.round(l[4])]), nb: changements.filter((c) => c.changeAvant).length + changements.filter((c) => c.changeArriere).length };
}

/**
 * Usage cumulé d'un vélo : temps et km sur chaque pignon et chaque plateau, pignons jamais utilisés.
 * @param {object[]} sorties  sorties de ce vélo, avec `vitesses`
 */
export function usageVelo(sorties, velo) {
  const plateaux = new Map(); const pignons = new Map();
  let n = 0; let nEstimees = 0; let tempsS = 0; let distanceM = 0; let changements = 0;
  for (const s of sorties) {
    const v = s.vitesses;
    if (!v || !v.r?.length) continue;
    n++; changements += v.nb ?? 0;
    if (v.estime) nEstimees++;
    for (const [avant, arriere, t, , d] of v.r) {
      tempsS += t; distanceM += d;
      const p = pignons.get(arriere) ?? { dents: arriere, tempsS: 0, distanceM: 0 };
      p.tempsS += t; p.distanceM += d; pignons.set(arriere, p);
      if (avant) { const q = plateaux.get(avant) ?? { dents: avant, tempsS: 0, distanceM: 0 }; q.tempsS += t; q.distanceM += d; plateaux.set(avant, q); }
    }
  }
  const cassettes = [velo?.cassetteRoute, velo?.cassetteHT].flatMap((c) => listeDents(c));
  const connus = croissant([...new Set([...cassettes, ...pignons.keys()])]);
  const nonUtilises = connus.filter((d) => !pignons.has(d));
  const trier = (m) => [...m.values()].sort((a, b) => a.dents - b.dents);
  return { n, nEstimees, tempsS, distanceM, changements, plateaux: trier(plateaux), pignons: trier(pignons), nonUtilises, connus };
}

// ---- Estimation sans transmission électronique (vitesse ÷ cadence) ----
// Rapport R = vitesse / (cadence × tour de roue) = plateau ÷ pignon. On cherche la paire (plateau, pignon)
// la plus proche ; approximatif (vitesse GPS, tour de roue réel, chaîne croisée…), impossible en roue libre.

export const ECART_MAX_ESTIMATION = 0.05; // écart relatif maximal entre R mesuré et le rapport retenu
export const CADENCE_MIN_ESTIMATION = 40; // tr/min
export const VITESSE_MIN_ESTIMATION_MS = 1.5; // 5,4 km/h

/** Peut-on estimer les rapports de cette sortie ? (cadence, vélo avec plateaux, cassette et tour de roue, pas en virtuel) */
export function estimationPossible(pts, config) {
  return !config.virtuel && !!config.tourRoueM && config.plateaux.length >= 1 && config.pignons.length >= 2
    && pts.filter((p) => p.cadence > 0 && p.vitesseMs > 0).length >= 30;
}

const mediane = (liste) => { const t = [...liste].sort((a, b) => a - b); return t[Math.floor(t.length / 2)]; };

/**
 * Changements de vitesse estimés, au même format que changementsVitesse(), à passer à appliquerRapports.
 * Les points sans cadence (roue libre) gardent le dernier rapport estimé.
 * @param {number} t0Ms  heure du premier point (pts[i].tS est relatif à lui)
 * @returns {object[]}  [] si rien d'exploitable
 */
export function estimerChangements(pts, config, t0Ms) {
  if (!estimationPossible(pts, config)) return [];
  const { plateaux, pignons, tourRoueM } = config;
  const candidats = [];
  for (const a of plateaux) {
    for (const p of pignons) {
      const croise = plateaux.length > 1 && pignons.length > 3
        && ((a === plateaux[plateaux.length - 1] && pignons.indexOf(p) >= pignons.length - 2) || (a === plateaux[0] && pignons.indexOf(p) < 2));
      candidats.push({ avant: a, arriere: p, rapport: a / p, biais: (croise ? 0.02 : 0) - (a === plateaux[plateaux.length - 1] ? 0.004 : 0) });
    }
  }
  // R mesuré, lissé par la médiane de 5 points de pédalage
  const pedale = [];
  pts.forEach((p, i) => { if (p.cadence >= CADENCE_MIN_ESTIMATION && p.vitesseMs >= VITESSE_MIN_ESTIMATION_MS) pedale.push({ i, R: (p.vitesseMs * 60) / (p.cadence * tourRoueM) }); });
  const etats = pedale.map((x, k) => {
    const R = mediane(pedale.slice(Math.max(0, k - 2), k + 3).map((y) => y.R));
    let meilleur = null;
    for (const c of candidats) {
      const ecart = Math.abs(Math.log(R / c.rapport));
      const score = ecart + c.biais;
      if (!meilleur || score < meilleur.score) meilleur = { c, score, ecart };
    }
    return meilleur && meilleur.ecart <= ECART_MAX_ESTIMATION ? { i: x.i, c: meilleur.c } : null;
  });
  // Filtre de mode sur 5 états (évite les allers-retours d'un point)
  const cle = (e) => (e ? `${e.c.avant}x${e.c.arriere}` : null);
  const lisse = etats.map((e, k) => {
    const voisins = etats.slice(Math.max(0, k - 2), k + 3).filter(Boolean);
    if (!voisins.length) return null;
    const n = new Map();
    for (const v of voisins) n.set(cle(v), (n.get(cle(v)) ?? 0) + 1);
    let top = null;
    for (const [c, m] of n) if (!top || m > top.m || (m === top.m && c === cle(e))) top = { c, m };
    return voisins.find((v) => cle(v) === top.c);
  });
  const res = [];
  let precedent = null;
  for (const e of lisse) {
    if (!e) continue;
    if (precedent && precedent.c.avant === e.c.avant && precedent.c.arriere === e.c.arriere) continue;
    res.push({
      tMs: t0Ms + pts[e.i].tS * 1000,
      avantNum: plateaux.indexOf(e.c.avant) + 1, avantDents: e.c.avant,
      arriereNum: pignons.indexOf(e.c.arriere) + 1, arriereDents: e.c.arriere,
      changeAvant: !!precedent && precedent.c.avant !== e.c.avant,
      changeArriere: !!precedent && precedent.c.arriere !== e.c.arriere,
      estime: true,
    });
    precedent = e;
  }
  return res;
}

/**
 * Les changements de vitesse d'une sortie : ceux du fichier (transmission électronique), sinon estimés.
 * @returns {{changements: object[], estime: boolean}}
 */
export function changementsDeLaSortie(evenements, pts, config, t0Ms) {
  const reels = changementsVitesse(evenements ?? []);
  if (reels.length) return { changements: reels, estime: false };
  const estimes = estimerChangements(pts, config, t0Ms);
  return { changements: estimes, estime: estimes.length > 0 };
}
