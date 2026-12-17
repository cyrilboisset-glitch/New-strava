// Tests de « Raccourcir une activité » (parties sans navigateur).
// Lancer : node tests/test-rognage.mjs
import {
  rognerRecords, appliquerRognage, champsRognage, champsActiviteComplete, indicesRognage, cumulsPoints, apercuRognage, indicePlusProche, resumeOrigine,
} from '../js/rognage.js';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};

// Sortie fabriquée : 61 points toutes les 10 s (10 min), 5 m/s vers le nord (50 m par point), montée de 1 m par point
const T0 = Date.UTC(2026, 11, 1, 9, 0, 0);
const records = Array.from({ length: 61 }, (_, i) => ({
  horodatage: new Date(T0 + i * 10000), lat: 45 + (i * 50) / 111195, lon: 5.7, altitudeM: 200 + i,
  distanceM: i * 50, vitesseMs: 5, puissanceW: i < 30 ? 150 : 250, fc: 130,
}));
const sortie = {
  id: 'x', sport: 2, sousSport: 0, nomSport: 'Vélo', debut: T0, dureeChronoS: 600, dureeTotaleS: 600, distanceM: 3000,
  denivelePosM: 60, puissanceMoyW: 200, calories: 300, trace: [[45, 5.7]], effortsW: { 5: 250 }, effortsV: 3, segmentsVus: 7,
};

// rognerRecords
const r = { debutMs: T0 + 100000, finMs: T0 + 400000 }; // points 10 à 40
const garde = rognerRecords(records, r);
egal('points gardés : du 10e au 40e inclus', [garde.length, +garde[0].horodatage, +garde.at(-1).horodatage], [31, T0 + 100000, T0 + 400000]);
egal('distance du fichier remise à zéro au nouveau départ', [garde[0].distanceM, garde.at(-1).distanceM], [0, 1500]);
egal('points d\'origine non touchés', records[10].distanceM, 500);

// appliquerRognage : tours et événements
const lu = {
  records,
  tours: [{ debut: new Date(T0) }, { debut: new Date(T0 + 200000) }, { debut: new Date(T0 + 500000) }],
  evenements: [{ horodatage: new Date(T0 + 50000), evenement: 43 }, { horodatage: new Date(T0 + 300000), evenement: 43 }, { horodatage: new Date(T0 + 500000), evenement: 43 }],
};
const a = appliquerRognage(lu, r);
egal('tours : seulement ceux commencés dans la partie gardée', a.tours.length, 1);
egal('événements : ceux d\'avant le départ gardés (vitesse en place), pas ceux d\'après l\'arrivée', a.evenements.length, 2);
egal('sans rognage : rien ne change', appliquerRognage(lu, null) === lu, true);

// champsRognage
const c = champsRognage(sortie, records, 10, 40, { nbTours: 1 });
egal('rognage gardé (heures du départ et de l\'arrivée)', [c.rognage.debutMs, c.rognage.finMs], [T0 + 100000, T0 + 400000]);
egal('résumé recalculé : départ, durée, distance, D+', [c.debut, c.dureeTotaleS, c.distanceM, c.denivelePosM], [T0 + 100000, 300, 1500, 30]);
egal('puissance moyenne des points gardés (150 W puis 250 W)', c.puissanceMoyW > 150 && c.puissanceMoyW < 250, true);
egal('calories au prorata du temps (300 × 300 / 600)', c.calories, 150);
egal('résumé d\'origine gardé', [c.rognage.avant.distanceM, c.rognage.avant.debut, c.rognage.avant.calories], [3000, T0, 300]);
egal('calculs à refaire (efforts, segments, estimation, vitesses)', [c.effortsW, c.effortsV, c.segmentsVus, c.segmentsAuto, c.puissanceEstimee, c.vitesses], [null, null, -1, null, null, null]);
egal('trace de la liste refaite', c.trace.length > 1 && c.trace[0][0] > 45, true);
egal('tours', c.nbTours, 1);

// Deuxième rognage : l'origine reste la toute première
const s2 = { ...sortie, ...c };
const c2 = champsRognage(s2, records, 20, 30);
egal('deuxième rognage : origine = l\'activité complète', [c2.rognage.avant.distanceM, c2.distanceM], [3000, 500]);
egal('indices du rognage retrouvés', indicesRognage(records, s2.rognage), [10, 40]);
egal('indices sans rognage : tout', indicesRognage(records, null), [0, 60]);

// Tout garder = revenir à l'activité complète ; « Revenir » remet le résumé d'origine
const tout = champsRognage(s2, records, 0, 60);
egal('tout garder : retour à l\'activité complète', [tout.rognage, tout.distanceM, tout.debut, tout.calories, tout.segmentsVus], [null, 3000, T0, 300, -1]);
egal('revenir à l\'activité complète', [champsActiviteComplete(s2).distanceM, champsActiviteComplete(s2).rognage], [3000, null]);
egal('activité jamais raccourcie : rien à faire', champsActiviteComplete(sortie), {});
egal('résumé d\'origine d\'une sortie jamais raccourcie', resumeOrigine(sortie).distanceM, 3000);
let erreur = null;
try { champsRognage(sortie, records, 5, 5); } catch (e) { erreur = e.message; }
egal('au moins deux points', erreur, 'il faut garder au moins deux points');

// Aperçu pendant le glissement : mêmes chiffres que l'enregistrement
const cumuls = cumulsPoints(records);
const ap = apercuRognage(cumuls, 10, 40);
egal('aperçu : distance, durée, D+, heures', [ap.distanceM, ap.dureeS, ap.denivelePosM, ap.debutMs, ap.finMs], [1500, 300, 30, T0 + 100000, T0 + 400000]);
const sansDistance = records.map(({ distanceM, ...x }) => x);
egal('aperçu sans distance dans le fichier : calculée par le GPS (≈ 1 500 m)', Math.round(apercuRognage(cumulsPoints(sansDistance), 10, 40).distanceM), 1500);

// Repère déplacé sur la carte : point le plus proche, dans les bornes
egal('point le plus proche', indicePlusProche(records, records[25].lat + 0.00001, 5.7), 25);
egal('point le plus proche, borné (le départ reste avant l\'arrivée)', indicePlusProche(records, records[50].lat, 5.7, 0, 39), 39);

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
