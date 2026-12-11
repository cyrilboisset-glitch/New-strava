// Tests de la transmission : lecture des événements de vitesse du FIT (les deux formes), rapport
// engagé, développement, temps par rapport, chaîne croisée. Valeurs connues, fichier fabriqué.
// Lancer : node tests/test-transmission.mjs
import { lireFit } from '../js/fit.js';
import { pointsDetail } from '../js/analyse.js';
import {
  estimerChangements, changementsDeLaSortie, estimationPossible, resumePassage, profilPassage, resumeVitessesSortie, usageVelo, signatureTransmission, changementsVitesse, configTransmission, appliquerRapports, resumeTransmission, listeDents, CASSETTES, texteRapport,
} from '../js/transmission.js';
import { htmlBlocTransmission, texteCurseurRapport, nuagePuissanceCadence } from '../js/transmission-ui.js';
import { valeursPoints, modeDisponible, legende, morceauxMode, MODES } from '../js/couleurs-trace.js';
import { htmlRepli } from '../js/format.js';
import { fauxFitVitesses, DEBUT_VITESSES } from './faux-fit-vitesses.mjs';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};
const proche = (nom, obtenu, attendu, tol = 0.01) => {
  const ok = Math.abs(obtenu - attendu) <= tol;
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${obtenu}, attendu ${attendu}`}`);
  if (!ok) echecs++;
};

const DEBUT = DEBUT_VITESSES;
const fit = (evenements, forme) => fauxFitVitesses(evenements, forme);

// 0-100 s : 50×17 ; 100 s : 50×21 ; 300 s : petit plateau 34×24 ; 350 s : retour 50×15 ; 500 s : 50×15 répété (sans changement)
const EVT = [
  { t: 0, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 6, arriereDents: 17 },
  { t: 100, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 7, arriereDents: 21 },
  { t: 300, evt: 42, avantNum: 1, avantDents: 34, arriereNum: 8, arriereDents: 24 },
  { t: 350, evt: 42, avantNum: 2, avantDents: 50, arriereNum: 5, arriereDents: 15 },
  { t: 500, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 5, arriereDents: 15 },
];

for (const forme of ['champs', 'donnee']) {
  const lu = lireFit(fit(EVT, forme));
  egal(`${forme} : 5 événements lus`, lu.events.length, 5);
  const ch = changementsVitesse(lu.events);
  egal(`${forme} : 4 positions (la position répétée est ignorée)`, ch.length, 4);
  egal(`${forme} : premier : 50×17, pignon n° 6`, [ch[0].avantDents, ch[0].arriereDents, ch[0].arriereNum, ch[0].changeAvant, ch[0].changeArriere], [50, 17, 6, false, false]);
  egal(`${forme} : 100 s : le pignon change, pas le plateau`, [ch[1].arriereDents, ch[1].changeArriere, ch[1].changeAvant], [21, true, false]);
  egal(`${forme} : 300 s : les deux changent`, [ch[2].avantDents, ch[2].arriereDents, ch[2].changeAvant, ch[2].changeArriere], [34, 24, true, true]);

  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], largeurReelleMm: 30 }, { sport: 2, sousSport: 0 });
  const pts = pointsDetail(lu.records);
  const etat = appliquerRapports(pts, ch, DEBUT, config);
  egal(`${forme} : dents lues dans le fichier`, [etat.avecDonnees, etat.dentsDuFichier], [true, true]);
  egal(`${forme} : à 50 s : 50×17`, [pts[50].avant, pts[50].arriere], [50, 17]);
  egal(`${forme} : à 320 s : 34×24`, [pts[320].avant, pts[320].arriere], [34, 24]);
  proche(`${forme} : développement 50×17 sur roue de 30 mm = 2,943 × 2,1426 = 6,30 m`, pts[50].developpementM, (50 / 17) * (Math.PI * (622 + 60)) / 1000, 0.001);
  const r = resumeTransmission(pts, ch, config);
  egal(`${forme} : changements : plateau à 300 s et 350 s = 2, pignon à 100 s, 300 s, 350 s = 3`, [r.nbPlateau, r.nbPignon, r.nbTotal], [2, 3, 5]);
  const r50x17 = r.rapports.find((x) => x.avant === 50 && x.arriere === 17);
  egal(`${forme} : 50×17 : 100 s, 250 W, 90 tr/min, 28,8 km/h`, [Math.round(r50x17.tempsS), Math.round(r50x17.puissanceW), Math.round(r50x17.cadence), Math.round(r50x17.vitesseKmh * 10) / 10], [100, 250, 90, 28.8]);
  const r50x15 = r.rapports.find((x) => x.avant === 50 && x.arriere === 15);
  egal(`${forme} : 50×15 : de 350 s à 600 s = 250 s`, Math.round(r50x15.tempsS), 250);
  egal(`${forme} : le plus utilisé : 50×15`, texteRapport(r.plusUtilise.avant, r.plusUtilise.arriere), '50×15');
  egal(`${forme} : plus gros rapport : 50×15 (3,33)`, [texteRapport(r.gros.avant, r.gros.arriere), Math.round(r.gros.rapport * 100) / 100], ['50×15', 3.33]);
  // 34×24 (petit plateau, 8e pignon sur 12) : pas croisé ; 50×21 (grand plateau, pignon 7e) : pas croisé
  egal(`${forme} : pas de chaîne croisée`, Math.round(r.croiseS), 0);
  const html = htmlBlocTransmission(r, pts, htmlRepli);
  egal(`${forme} : bloc HTML : grille, liste, résumé`, [html.includes('grille-rapports'), html.includes('50×15 le plus utilisé'), html.includes('5 changements')], [true, true, true]);
  egal(`${forme} : texte du curseur`, texteCurseurRapport(pts[50]), '50×17 · 6,3 m');
}

// Numéros seuls (le compteur n'envoie pas les dents) : on prend la cassette du vélo
{
  const sansDents = EVT.map((e) => ({ ...e, avantDents: 0, arriereDents: 0 }));
  const lu = lireFit(fit(sansDents, 'champs'));
  const ch = changementsVitesse(lu.events);
  egal('numéros seuls : numéros gardés, pas de dents', [ch[0].avantNum, ch[0].arriereNum, ch[0].arriereDents], [2, 6, null]);
  const pts = pointsDetail(lu.records);
  const velo = { plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], numerotation: 'petit', largeurMm: 28 };
  const etat = appliquerRapports(pts, ch, DEBUT, configTransmission(velo, { sport: 2 }));
  // pignon 6 sur 11-12-13-14-15-17-19-21-24-27-30-34 = 17 dents ; plateau 2 = 50 dents
  egal('numéros seuls : pignon 6 = 17 dents, plateau 2 = 50', [etat.dentsDuFichier, pts[50].avant, pts[50].arriere], [false, 50, 17]);
  // numérotation inversée : pignon 1 = le plus gros -> pignon 6 sur 12 = 7e plus petit = 19 dents
  const pts2 = pointsDetail(lu.records);
  appliquerRapports(pts2, ch, DEBUT, configTransmission({ ...velo, numerotation: 'grand' }, { sport: 2 }));
  egal('numérotation inversée : pignon 6 = 19 dents (indice 12 − 6 = 6)', pts2[50].arriere, 19);
  // sans cassette : rien à afficher
  const pts3 = pointsDetail(lu.records);
  egal('sans cassette ni dents : pas de données', appliquerRapports(pts3, ch, DEBUT, configTransmission(null, { sport: 2 })).avecDonnees, false);
  // home trainer : cassette 11-32, pas de développement
  const ht = configTransmission({ ...velo, cassetteHT: CASSETTES['11-32'] }, { sport: 2, sousSport: 58 });
  egal('home trainer : cassette 11-32, pas de tour de roue', [ht.pignons.at(-1), ht.tourRoueM], [32, null]);
  const route = configTransmission({ ...velo, cassetteHT: CASSETTES['11-32'] }, { sport: 2, sousSport: 0 });
  egal('route : cassette 11-34', route.pignons.at(-1), 34);
  const routeSans = configTransmission({ ...velo, cassetteHT: CASSETTES['11-32'] }, { sport: 2, sousSport: 58 });
  egal('vélo virtuel sans cassette HT : celle de route', configTransmission(velo, { sport: 2, sousSport: 58 }).pignons.at(-1), 34);
  void routeSans;
}

// Chaîne croisée : grand plateau + plus gros pignon (50×34), petit plateau + plus petit pignon (34×11)
{
  const evt = [
    { t: 0, evt: 43, avantNum: 2, avantDents: 50, arriereNum: 12, arriereDents: 34 },
    { t: 200, evt: 42, avantNum: 1, avantDents: 34, arriereNum: 1, arriereDents: 11 },
    { t: 400, evt: 42, avantNum: 2, avantDents: 50, arriereNum: 6, arriereDents: 17 },
  ];
  const lu = lireFit(fit(evt, 'champs'));
  const ch = changementsVitesse(lu.events);
  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'] }, { sport: 2 });
  const pts = pointsDetail(lu.records);
  appliquerRapports(pts, ch, DEBUT, config);
  const r = resumeTransmission(pts, ch, config);
  egal('chaîne croisée : 400 s sur 600 (67 %)', [Math.round(r.croiseS), Math.round(r.croisePart * 100)], [400, 67]);
  egal('sans tour de roue : pas de développement', pts[10].developpementM, undefined);
  const nuage = nuagePuissanceCadence(pts, r.pignons);
  egal('nuage puissance / cadence dessiné', nuage.includes('<circle'), true);
}

// Pas de changements (dérailleur à câble) ou fichier sans événement
egal('sans événement : rien', changementsVitesse([]), []);
egal('événements sans vitesse (démarrage, arrêt) : rien', changementsVitesse([{ horodatage: new Date(DEBUT), evenement: 0, typeEvenement: 0 }]), []);
egal('liste de dents', [listeDents('50, 34'), listeDents('11-12-13'), listeDents('2, 99, 40')], [[50, 34], [11, 12, 13], [40]]);

// Passage sur un segment : de 40 s à 140 s (60 s en 50×17, 40 s en 50×21, un changement de pignon à 100 s)
{
  const lu = lireFit(fit(EVT, 'champs'));
  const ch = changementsVitesse(lu.events);
  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], largeurReelleMm: 30 }, { sport: 2 });
  const pts = pointsDetail(lu.records);
  pts.forEach((p, i) => { p.distanceM = i * 8; }); // 8 m/s
  appliquerRapports(pts, ch, DEBUT, config);
  const m = resumePassage(pts, { iDebut: 40, iFin: 140, debutS: 40, finS: 140 }, ch, config, DEBUT);
  egal('passage : rapport principal 50×17, 1 changement (pignon)', [texteRapport(m.principal.avant, m.principal.arriere), m.nbChangements, m.nbPignon, m.nbPlateau], ['50×17', 1, 1, 0]);
  proche('passage : cadence 90, puissance 250', m.cadenceMoy, 90, 0.5);
  proche('passage : puissance 250 W', m.puissanceMoyW, 250, 0.5);
  // développement moyen pondéré : 60 s à 6,30 m et 40 s à 5,10 m (50 / 21 × 2,1426)
  const dev17 = (50 / 17) * 2.1426; const dev21 = (50 / 21) * 2.1426;
  proche('passage : développement moyen pondéré', m.developpementMoyM, (dev17 * 60 + dev21 * 40) / 100, 0.05);
  const prof = profilPassage(pts, { iDebut: 40, iFin: 140 }, 11);
  egal('profil : 11 échantillons, pignon 17 puis 21 (changement à 60 % du passage)', [prof.arriere.length, prof.arriere[0], prof.arriere[5], prof.arriere[6], prof.arriere[10]], [11, 17, 17, 21, 21]);
  proche('profil : longueur 800 m', prof.longueurM, 800, 0.1);
  egal('profil : cadence 90, puissance 250 au milieu', [Math.round(prof.cadence[5]), Math.round(prof.puissanceW[5])], [90, 250]);
  egal('passage sans vitesses : null', resumePassage(pointsDetail(lu.records), { iDebut: 0, iFin: 10, debutS: 0, finS: 10 }, ch, config, DEBUT), null);

  // résumé gardé dans la sortie, puis usage du vélo
  const velo = { plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], cassetteHT: CASSETTES['11-32'] };
  const sig = signatureTransmission(velo);
  const pts2 = pointsDetail(lu.records);
  pts2.forEach((p, i) => { p.distanceM = i * 8; });
  const v = resumeVitessesSortie(pts2, ch, DEBUT, config, sig);
  const t = (a, b) => v.r.find((x) => x[0] === a && x[1] === b);
  egal('résumé de sortie : 50×17 = 100 s et 800 m, nombre de changements', [t(50, 17)?.[2], t(50, 17)?.[4], v.nb, v.v], [100, 800, 5, 2]);
  egal('résumé de sortie sans changement : liste vide', resumeVitessesSortie(pts2, [], DEBUT, config, sig).r, []);
  const u = usageVelo([{ vitesses: v }, { vitesses: v }, { vitesses: { v: 1, sig, r: [] } }, {}], velo);
  egal('usage : 2 sorties, 10 changements', [u.n, u.changements], [2, 10]);
  egal('usage : pignon 17 = 200 s', u.pignons.find((x) => x.dents === 17).tempsS, 200);
  egal('usage : plateaux 34 et 50', u.plateaux.map((x) => x.dents), [34, 50]);
  egal('usage : pignons de la cassette jamais utilisés (ex. 11, 34)', [u.nonUtilises.includes(11), u.nonUtilises.includes(34), u.nonUtilises.includes(17)], [true, true, false]);
  egal('signature : change avec la cassette', signatureTransmission({ ...velo, cassetteRoute: CASSETTES['11-32'] }) !== sig, true);
}

// Couleur « Rapport » du tracé
{
  const pts = Array.from({ length: 50 }, (_, i) => ({ tS: i, distanceM: i * 8, lat: 45 + i * 1e-4, lon: 5, rapport: i < 25 ? 1.5 : 3.2 }));
  const idx = pts.map((_, i) => i);
  const v = valeursPoints(pts, idx);
  egal('couleur : colonne rapport', [v.rapport?.length, v.rapport?.[0], v.rapport?.[49]], [50, 1.5, 3.2]);
  egal('couleur : mode Rapport proposé et disponible', [MODES.some((m) => m.cle === 'rapport'), modeDisponible(v, 'rapport', {})], [true, true]);
  egal('couleur : sans rapport, indisponible', modeDisponible(valeursPoints(pts.map((p) => ({ ...p, rapport: undefined })), idx), 'rapport', {}), false);
  const leg = legende(v, 'rapport', {});
  egal('couleur : légende 1,5 → 3,2', [leg.min, leg.max, leg.unite], ['1,5', '3,2', 'plateau ÷ pignon']);
  egal('couleur : au moins deux couleurs sur le tracé', new Set(morceauxMode(v, 'rapport', {}).map((m) => m.couleur)).size >= 2, true);
}

// Estimation sans transmission électronique (vitesse ÷ cadence)
{
  const C = (Math.PI * (622 + 60)) / 1000; // pneu réel de 30 mm
  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], largeurReelleMm: 30 }, { sport: 2 });
  const pts = [];
  const etape = (n, avant, arriere, cad) => {
    for (let k = 0; k < n; k++) {
      const bruit = 1 + 0.01 * Math.sin(pts.length * 1.7);
      const v = cad ? (cad * C * avant) / arriere / 60 * bruit : 8; // roue libre : 8 m/s sans pédaler
      pts.push({ tS: pts.length, distanceM: pts.length * 8, vitesseMs: v, cadence: cad, puissanceW: cad ? 200 : 0 });
    }
  };
  etape(100, 50, 17, 90); etape(100, 50, 21, 85); etape(20, 0, 1, 0); etape(100, 34, 24, 75);
  egal('estimation possible', estimationPossible(pts, config), true);
  const ch = estimerChangements(pts, config, DEBUT);
  egal('estimation : 3 positions (50×17, 50×21, 34×24)', ch.map((c) => `${c.avantDents}x${c.arriereDents}`), ['50x17', '50x21', '34x24']);
  egal('estimation : changements marqués (pignon puis plateau et pignon)', ch.map((c) => [c.changeAvant, c.changeArriere]), [[false, false], [false, true], [true, true]]);
  proche('estimation : le changement de pignon est vu vers 100 s (à 5 s près)', (ch[1].tMs - DEBUT) / 1000, 100, 5);
  const r = changementsDeLaSortie([], pts, config, DEBUT);
  egal('sans événement : estimé', [r.estime, r.changements.length], [true, 3]);
  appliquerRapports(pts, r.changements, DEBUT, config);
  egal('rapports posés : 50×17 à 50 s, 34×24 à 250 s, roue libre garde 50×21 (210 s)', [pts[50].arriere, pts[250].avant, pts[210].arriere], [17, 34, 21]);
  egal('sans cadence : pas d\'estimation', estimerChangements(pts.map((p) => ({ ...p, cadence: 0 })), config, DEBUT), []);
  egal('sans tour de roue (pas de pneu) : pas d\'estimation', estimerChangements(pts, configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'] }, { sport: 2 }), DEBUT), []);
  egal('home trainer : pas d\'estimation', estimerChangements(pts, configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34 (12 v.)'], largeurMm: 30 }, { sport: 2, sousSport: 58 }), DEBUT), []);
  const lu = lireFit(fit(EVT, 'champs'));
  egal('avec événements : ceux du fichier, pas d\'estimation', changementsDeLaSortie(lu.events, pts, config, DEBUT).estime, false);
}

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
