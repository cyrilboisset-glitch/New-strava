// Réalisateur de vidéos (reels, stories, YouTube) : le scénario, sans navigateur.
// Une vidéo = une suite de scènes (titre, carte, chiffres, jours, sports, photos…) qui
// durent chacune quelques secondes. Le mode automatique construit le scénario tout seul
// (la durée visée répartie entre les scènes) ; le mode manuel part de ce scénario et laisse
// retirer, déplacer, rallonger les scènes ou changer les textes. Le dessin des scènes est
// dans montage-rendu.js, l'encodage dans montage-video.js. Testé dans tests/test-montage.mjs.
import { familleSortie, distanceCompteeM, denivelePosCompteM } from './sortie.js';
import { km, nombre, duree } from './format.js';

export const FPS = 30;
export const FADE_S = 0.4; // fondu au début et à la fin de chaque scène
export const DUREE_MIN_S = 2;
export const DUREE_MAX_S = 12;
export const DUREES_CIBLES = [15, 30, 45, 60];
export const PHOTOS_AUTO_MAXI = 6;

/** Formats : tailles conseillées par les réseaux (côté court = 1080 px en haute qualité) */
export const FORMATS_VIDEO = {
  reel: { l: 1080, h: 1920, nom: 'Reel / Story 9:16', usage: 'Reels et stories Instagram, Facebook, TikTok, Shorts YouTube' },
  paysage: { l: 1920, h: 1080, nom: 'YouTube 16:9', usage: 'YouTube, Facebook' },
  carre: { l: 1080, h: 1080, nom: 'Carré 1:1', usage: 'Publication Instagram' },
};
/** Qualité : part de la taille conseillée (la standard est plus légère à fabriquer et à envoyer) */
export const QUALITES = { standard: { nom: 'Standard (720)', echelle: 2 / 3 }, haute: { nom: 'Haute (1080)', echelle: 1 } };

/** Taille réelle de la vidéo : paire (les codecs vidéo veulent des dimensions paires) */
export function tailleVideo(format, qualite = 'haute') {
  const f = FORMATS_VIDEO[format] ?? FORMATS_VIDEO.reel;
  const e = (QUALITES[qualite] ?? QUALITES.haute).echelle;
  const paire = (v) => Math.max(2, Math.round((v * e) / 2) * 2);
  return { l: paire(f.l), h: paire(f.h) };
}

// ---- Périodes ----------------------------------------------------------------------------

const JOUR_MS = 86400000;
export const TYPES_PERIODE = {
  sortie: { nom: 'Une sortie', kicker: 'Ma sortie' },
  semaine: { nom: 'Une semaine', kicker: 'Ma semaine' },
  mois: { nom: 'Un mois', kicker: 'Mon mois' },
  annee: { nom: 'Une année', kicker: 'Mon année' },
};

const debutJour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const debutSemaine = (t) => { const d = debutJour(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }; // lundi
const maj = (t) => t.replace(/^./, (c) => c.toUpperCase());
const fmtMoisAnnee = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const fmtJourMois = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const fmtJourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** Début, fin et titres de la période qui contient l'instant `refMs` */
export function bornes(type, refMs) {
  if (type === 'semaine') {
    const d = debutSemaine(refMs); const f = new Date(d); f.setDate(f.getDate() + 7);
    const dernier = new Date(f.getTime() - JOUR_MS);
    const memeMois = d.getMonth() === dernier.getMonth();
    return {
      type, debutMs: d.getTime(), finMs: f.getTime(),
      titre: `Semaine du ${memeMois ? d.getDate() : fmtJourMois.format(d)} au ${fmtJourMois.format(dernier)}`,
      sousTitre: String(dernier.getFullYear()),
    };
  }
  if (type === 'mois') {
    const d = new Date(new Date(refMs).getFullYear(), new Date(refMs).getMonth(), 1);
    const f = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const [nom, annee] = fmtMoisAnnee.format(d).split(' ');
    return { type, debutMs: d.getTime(), finMs: f.getTime(), titre: maj(nom), sousTitre: annee };
  }
  if (type === 'annee') {
    const a = new Date(refMs).getFullYear();
    return { type, debutMs: new Date(a, 0, 1).getTime(), finMs: new Date(a + 1, 0, 1).getTime(), titre: String(a), sousTitre: 'Mon année en mouvement' };
  }
  const d = debutJour(refMs);
  return { type: 'sortie', debutMs: d.getTime(), finMs: d.getTime() + JOUR_MS, titre: maj(fmtJourMois.format(d)), sousTitre: String(d.getFullYear()) };
}

/**
 * Périodes qui ont au moins une sortie, la plus récente d'abord.
 * @returns {{cle: string, refMs: number, titre: string, n: number}[]}
 */
export function periodesProposees(sorties, type) {
  const vues = new Map();
  for (const s of sorties) {
    const b = bornes(type, s.debut);
    const v = vues.get(b.debutMs) ?? { cle: String(b.debutMs), refMs: b.debutMs, titre: `${b.titre}${type === 'mois' || type === 'semaine' ? ` ${b.sousTitre}` : ''}`, n: 0 };
    v.n++;
    vues.set(b.debutMs, v);
  }
  return [...vues.values()].sort((a, b) => b.refMs - a.refMs);
}

/** Sorties les plus récentes (pour choisir « une sortie ») */
export const sortiesProposees = (sorties, max = 60) => [...sorties].sort((a, b) => b.debut - a.debut).slice(0, max);

// ---- Bilan d'une période ---------------------------------------------------------------

/**
 * Chiffres d'une liste de sorties (celles de la période), et sa répartition dans le temps :
 * 7 jours pour une semaine, les jours du mois, 12 mois pour une année.
 */
export function bilanPeriode(liste, b, { recordsSegments = new Map() } = {}) {
  const triee = [...liste].sort((x, y) => x.debut - y.debut);
  const t = {
    n: triee.length,
    dureeS: triee.reduce((a, s) => a + (s.dureeChronoS ?? 0), 0),
    distanceM: triee.reduce((a, s) => a + distanceCompteeM(s), 0),
    deniveleM: triee.reduce((a, s) => a + denivelePosCompteM(s), 0),
  };
  const jours = new Set(triee.map((s) => debutJour(s.debut).getTime())).size;

  const parFamille = new Map();
  for (const s of triee) {
    const f = familleSortie(s);
    const x = parFamille.get(f.cle) ?? { cle: f.cle, nom: f.nom, n: 0, dureeS: 0 };
    x.n++; x.dureeS += s.dureeChronoS ?? 0;
    parFamille.set(f.cle, x);
  }
  const familles = [...parFamille.values()].sort((x, y) => y.dureeS - x.dureeS || y.n - x.n);

  // répartition : une barre par jour (semaine, mois) ou par mois (année), valeur = temps passé
  let barres = [];
  if (b.type === 'annee') {
    const noms = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    barres = noms.map((label) => ({ label, dureeS: 0, distanceM: 0 }));
    for (const s of triee) { const m = barres[new Date(s.debut).getMonth()]; m.dureeS += s.dureeChronoS ?? 0; m.distanceM += distanceCompteeM(s); }
  } else if (b.type === 'semaine' || b.type === 'mois') {
    const nbJours = Math.round((b.finMs - b.debutMs) / JOUR_MS);
    const initiales = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    barres = Array.from({ length: nbJours }, (_, i) => {
      const d = new Date(b.debutMs); d.setDate(d.getDate() + i);
      return { label: b.type === 'semaine' ? initiales[i] : String(d.getDate()), dureeS: 0, distanceM: 0 };
    });
    for (const s of triee) {
      const i = Math.floor((debutJour(s.debut).getTime() - b.debutMs + 3600000) / JOUR_MS);
      if (barres[i]) { barres[i].dureeS += s.dureeChronoS ?? 0; barres[i].distanceM += distanceCompteeM(s); }
    }
  }
  const plusLongue = triee.reduce((m, s) => (distanceCompteeM(s) > (m ? distanceCompteeM(m) : 0) ? s : m), null);
  const plusHaute = triee.reduce((m, s) => (denivelePosCompteM(s) > (m ? denivelePosCompteM(m) : 0) ? s : m), null);
  return {
    ...t, joursActifs: jours, familles, barres,
    plusLongue: plusLongue && distanceCompteeM(plusLongue) > 0 ? plusLongue : null,
    plusHaute: plusHaute && denivelePosCompteM(plusHaute) > 0 ? plusHaute : null,
    records: triee.reduce((a, s) => a + (recordsSegments.get(s.id) ?? 0), 0),
  };
}

// ---- Scénario ----------------------------------------------------------------------------

/** Importance des scènes quand la durée visée est trop courte : les moins importantes sautent d'abord */
const PRIORITE = { intro: 100, outro: 99, carte: 90, chiffres: 95, plusLongue: 60, jours: 70, sports: 50, records: 55, photo: 65 };
const DUREE_BASE = { intro: 3, outro: 3, carte: 7, chiffres: 5, plusLongue: 5, jours: 5, sports: 4, records: 3, photo: 3.5 };

let compteur = 0;
const scene = (type, donnees = {}, extra = {}) => ({ id: `sc${++compteur}`, type, actif: true, dureeS: DUREE_BASE[type], ...donnees, ...extra });

/** Photos de la période, réparties sur les sorties (2 au plus par sortie), 6 au plus */
export function photosAuto(liste, maxi = PHOTOS_AUTO_MAXI, parSortie = 2) {
  const toutes = [];
  for (const s of [...liste].sort((a, b) => a.debut - b.debut)) {
    for (const p of (s.photos ?? []).slice(0, parSortie)) toutes.push({ photoId: p.id, sortieId: s.id, legende: legendeSortie(s) });
  }
  if (toutes.length <= maxi) return toutes;
  return Array.from({ length: maxi }, (_, k) => toutes[Math.round((k * (toutes.length - 1)) / (maxi - 1))]);
}

export const legendeSortie = (s) => {
  const d = distanceCompteeM(s);
  return `${s.nom || s.nomSport || 'Sortie'}${d > 0 ? ` · ${km(d)} km` : ''} · ${fmtJourCourt.format(new Date(s.debut))}`;
};

function chiffresSortie(s, estimee) {
  const res = [];
  const ajout = (label, valeur, unite = '', nb = null, dec = 0) => { if (valeur != null && valeur !== '') res.push({ label, valeur, unite, nb, dec }); };
  if (s.distanceM > 0) ajout('Distance', km(s.distanceM), 'km', s.distanceM / 1000, 1);
  if (s.dureeChronoS != null) ajout('Temps', duree(s.dureeChronoS));
  if (s.denivelePosM != null && s.distanceM > 0) ajout('Dénivelé', nombre(s.denivelePosM), 'm', s.denivelePosM, 0);
  if (s.vitesseMoyMs > 0) ajout('Vitesse moy.', nombre(s.vitesseMoyMs * 3.6, 1), 'km/h', s.vitesseMoyMs * 3.6, 1);
  if (s.puissanceNormW) ajout('Puissance NP', nombre(s.puissanceNormW), 'W', s.puissanceNormW, 0);
  else if (s.puissanceMoyW) ajout('Puissance moy.', nombre(s.puissanceMoyW), 'W', s.puissanceMoyW, 0);
  else if (estimee && s.puissanceEstimee?.normW) ajout('Puiss. estimée', `≈ ${nombre(s.puissanceEstimee.normW)}`, 'W');
  if (s.fcMoy) ajout('FC moyenne', nombre(s.fcMoy), 'bpm', s.fcMoy, 0);
  return res.slice(0, 4);
}

function chiffresPeriode(bil) {
  const res = [];
  res.push({ label: bil.n > 1 ? 'Activités' : 'Activité', valeur: String(bil.n), unite: '', nb: bil.n, dec: 0 });
  if (bil.distanceM > 0) res.push({ label: 'Distance', valeur: km(bil.distanceM), unite: 'km', nb: bil.distanceM / 1000, dec: 1 });
  res.push({ label: 'Temps', valeur: duree(bil.dureeS), unite: '' });
  if (bil.deniveleM > 0) res.push({ label: 'Dénivelé', valeur: nombre(bil.deniveleM), unite: 'm', nb: bil.deniveleM, dec: 0 });
  return res.slice(0, 4);
}

/**
 * Scénario automatique.
 * @param {{type: string, borne: object, liste: object[], sortie?: object, traceDetaillee?: [number, number][],
 *   recordsSegments?: Map, estimee?: boolean, dureeCibleS?: number}} o
 *   `liste` = sorties de la période ; pour « une sortie », `sortie` et éventuellement sa trace détaillée
 */
export function creerScenario(o) {
  const { type, borne, liste = [], sortie = null, traceDetaillee = null, recordsSegments = new Map(), estimee = false } = o;
  const scenes = [];
  if (type === 'sortie' && sortie) {
    const nbRecords = recordsSegments.get(sortie.id) ?? 0;
    const d = new Date(sortie.debut);
    scenes.push(scene('intro', { kicker: TYPES_PERIODE.sortie.kicker, titre: sortie.nom || sortie.nomSport || 'Sortie', sousTitre: maj(fmtJourMois.format(d)) + ` ${d.getFullYear()}` }));
    const trace = traceDetaillee?.length >= 2 ? traceDetaillee : sortie.trace;
    if (trace?.length >= 2) scenes.push(scene('carte', { traces: [trace], titre: sortie.nom || sortie.nomSport || 'Sortie', pied: [sortie.distanceM > 0 ? `${km(sortie.distanceM)} km` : null, sortie.denivelePosM > 0 && sortie.distanceM > 0 ? `${nombre(sortie.denivelePosM)} m D+` : null].filter(Boolean).join(' · ') }));
    const ch = chiffresSortie(sortie, estimee);
    if (ch.length) scenes.push(scene('chiffres', { titre: 'En chiffres', items: ch }));
    if (nbRecords > 0) scenes.push(scene('records', { n: nbRecords, titre: `${nbRecords} record${nbRecords > 1 ? 's' : ''} perso`, texte: 'sur des segments' }));
    for (const p of photosAuto([sortie], PHOTOS_AUTO_MAXI, PHOTOS_AUTO_MAXI)) scenes.push(scene('photo', p));
  } else {
    const bil = bilanPeriode(liste, borne, { recordsSegments });
    scenes.push(scene('intro', { kicker: TYPES_PERIODE[type]?.kicker ?? '', titre: borne.titre, sousTitre: borne.sousTitre }));
    if (!bil.n) return scenes;
    const traces = liste.filter((s) => s.trace?.length >= 2 && !s.sansTrace).sort((a, b) => a.debut - b.debut).slice(-80).map((s) => s.trace);
    if (traces.length) scenes.push(scene('carte', { traces, titre: `${traces.length} parcours`, pied: bil.distanceM > 0 ? `${km(bil.distanceM)} km` : '' }));
    scenes.push(scene('chiffres', { titre: 'En chiffres', items: chiffresPeriode(bil) }));
    if (bil.barres.length && bil.barres.some((x) => x.dureeS > 0)) {
      scenes.push(scene('jours', { titre: type === 'annee' ? 'Mois par mois' : 'Jour par jour', barres: bil.barres.map((x) => ({ label: x.label, valeur: x.dureeS, texte: x.dureeS > 0 ? duree(x.dureeS) : '' })) }));
    }
    if (bil.familles.length > 1) scenes.push(scene('sports', { titre: 'Mes sports', barres: bil.familles.slice(0, 5).map((f) => ({ label: f.nom, valeur: f.dureeS, texte: duree(f.dureeS) })) }));
    if (bil.plusLongue && bil.n > 1) {
      const s = bil.plusLongue;
      scenes.push(scene('plusLongue', { titre: 'Plus longue sortie', valeur: `${km(distanceCompteeM(s))} km`, texte: legendeSortie(s), traces: s.trace?.length >= 2 ? [s.trace] : [] }));
    }
    if (bil.records > 0) scenes.push(scene('records', { n: bil.records, titre: `${bil.records} record${bil.records > 1 ? 's' : ''} perso`, texte: 'sur des segments' }));
    for (const p of photosAuto(liste)) scenes.push(scene('photo', p));
  }
  scenes.push(scene('outro', { titre: 'GOATout', texte: 'Go out. Be the GOAT.' }));
  return ajusterDurees(scenes, o.dureeCibleS ?? 30);
}

// ---- Durées et position dans le temps ---------------------------------------------------

export const dureeTotale = (scenes) => scenes.filter((s) => s.actif).reduce((t, s) => t + s.dureeS, 0);

/**
 * Répartit la durée visée entre les scènes actives (proportionnellement à leur durée de base,
 * entre 2 et 12 s) ; si elle est trop courte pour tout garder, retire les scènes les moins
 * importantes (elles restent dans la liste, désactivées : le mode manuel peut les remettre).
 */
export function ajusterDurees(scenes, cibleS) {
  for (const s of scenes) { s.actif = true; s.dureeS = DUREE_BASE[s.type] ?? 4; }
  const actives = () => scenes.filter((s) => s.actif);
  while (actives().length * DUREE_MIN_S > cibleS && actives().length > 2) {
    const retirable = actives().filter((s) => s.type !== 'intro' && s.type !== 'outro');
    if (!retirable.length) break;
    // la moins importante, et parmi elles la dernière (les photos de la fin partent d'abord)
    const pire = retirable.reduce((m, s) => (PRIORITE[s.type] <= PRIORITE[m.type] ? s : m));
    pire.actif = false;
  }
  for (let tour = 0; tour < 4; tour++) {
    const total = dureeTotale(scenes);
    if (!total) break;
    const k = cibleS / total;
    for (const s of actives()) s.dureeS = Math.min(DUREE_MAX_S, Math.max(DUREE_MIN_S, Math.round(s.dureeS * k * 2) / 2));
  }
  return scenes;
}

/** Scène visible à l'instant t : { i, scene, debutS, localS, p (0 → 1) } ; null après la fin */
export function positionScene(scenes, t) {
  let debut = 0;
  const actives = scenes.filter((s) => s.actif);
  for (let i = 0; i < actives.length; i++) {
    const s = actives[i];
    if (t < debut + s.dureeS || i === actives.length - 1) {
      const local = Math.min(s.dureeS, Math.max(0, t - debut));
      return { i, scene: s, debutS: debut, localS: local, p: s.dureeS > 0 ? local / s.dureeS : 1 };
    }
    debut += s.dureeS;
  }
  return null;
}

/** Opacité d'une scène : fondu entrant puis sortant (pas de fondu entrant sur la toute première image) */
export function opaciteScene(localS, dureeS, premiere = false) {
  const entree = premiere ? 1 : Math.min(1, localS / FADE_S);
  const sortie = Math.min(1, (dureeS - localS) / FADE_S);
  return Math.max(0, Math.min(entree, sortie));
}

// ---- Édition manuelle ------------------------------------------------------------------

export function deplacer(scenes, id, delta) {
  const i = scenes.findIndex((s) => s.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= scenes.length) return false;
  [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
  return true;
}
export function changerDuree(scene, deltaS) {
  scene.dureeS = Math.min(DUREE_MAX_S, Math.max(DUREE_MIN_S, Math.round((scene.dureeS + deltaS) * 2) / 2));
}
export const libelleScene = (s) => ({
  intro: 'Titre', carte: 'Carte du parcours', chiffres: 'Chiffres', jours: s.titre ?? 'Répartition', sports: 'Sports',
  plusLongue: 'Plus longue sortie', records: 'Records', photo: 'Photo', outro: 'Fin',
}[s.type] ?? s.type);

export const nomFichierVideo = (type, borne, titre = '') => {
  const base = `${titre || borne.titre}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
  return `goatout-${type}-${base}`.slice(0, 70);
};

