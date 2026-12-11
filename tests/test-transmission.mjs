// Tests de la transmission : lecture des événements de vitesse du FIT (les deux formes), rapport
// engagé, développement, temps par rapport, chaîne croisée. Valeurs connues, fichier fabriqué.
// Lancer : node tests/test-transmission.mjs
import { lireFit } from '../js/fit.js';
import { pointsDetail } from '../js/analyse.js';
import {
  changementsVitesse, configTransmission, appliquerRapports, resumeTransmission, listeDents, CASSETTES, texteRapport,
} from '../js/transmission.js';
import { htmlBlocTransmission, texteCurseurRapport, nuagePuissanceCadence } from '../js/transmission-ui.js';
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

  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34'], largeurReelleMm: 30 }, { sport: 2, sousSport: 0 });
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
  const velo = { plateaux: [50, 34], cassetteRoute: CASSETTES['11-34'], numerotation: 'petit', largeurMm: 28 };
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
  const config = configTransmission({ plateaux: [50, 34], cassetteRoute: CASSETTES['11-34'] }, { sport: 2 });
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

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
