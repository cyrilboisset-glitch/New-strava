// Tests de « Raccourcir une activité » (parties sans navigateur).
// Lancer : node tests/test-rognage.mjs
import {
  rognerRecords, appliquerRognage, champsRognage, champsActiviteComplete, indicesRognage, cumulsPoints, apercuRognage, indicePlusProche, resumeOrigine,
  recordsRognes, vitesseMesuree, recalerAltitudes, apercuARefaire,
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

// Rallonger : morceau tracé à la main avant le départ (600 m plein sud jusqu'au 1er point) et après l'arrivée (250 m)
const M = 111195; // m par degré, comme routage.js
const ajoutDebut = { points: [[45 - 600 / M, 5.7]], coords: [[45 - 600 / M, 5.7, 190], [45 - 300 / M, 5.7, 195], [45, 5.7, 200]], profil: 'hiking-mountain' };
const latFin = records[60].lat;
const ajoutFin = { points: [[latFin + 250 / M, 5.7]], coords: [[latFin, 5.7, 260], [latFin + 250 / M, 5.7, 262]], profil: 'droit' };
egal('vitesse moyenne mesurée sur la partie gardée (5 m/s)', Math.round(vitesseMesuree(records, T0, T0 + 600000) * 100) / 100, 5);
const ral = champsRognage(sortie, records, 0, 60, { ajoutDebut, ajoutFin });
egal('rallonger : morceaux gardés avec distance, vitesse et temps (600 m et 250 m à 5 m/s)',
  [ral.rognage.ajoutDebut.distanceM, ral.rognage.ajoutDebut.dureeS, ral.rognage.ajoutFin.distanceM, ral.rognage.ajoutFin.dureeS, ral.rognage.ajoutDebut.vitesseMs],
  [600, 120, 250, 50, 5]);
egal('rallonger : départ avancé, distance et durée allongées', [ral.debut, Math.round(ral.distanceM), ral.dureeTotaleS, ral.rognage.debutMs], [T0 - 120000, 3850, 770, T0]);
egal('rallonger : calories au prorata du temps (plus de temps = plus de calories)', ral.calories, Math.round(300 * 770 / 600));
egal('rallonger : résumé d\'origine gardé', ral.rognage.avant.distanceM, 3000);
const lu2 = appliquerRognage({ records, tours: [], evenements: [] }, ral.rognage);
const ajoutes = lu2.records.filter((p) => p.ajoute);
egal('rallonger : points ajoutés (2 avant, 1 après) avec heures et distance du fichier décalée',
  [ajoutes.length, +lu2.records[0].horodatage, lu2.records[0].distanceM, Math.round(lu2.records[2].distanceM), Math.round(lu2.records.at(-1).distanceM), +lu2.records.at(-1).horodatage],
  [3, T0 - 120000, 0, 600, 3850, T0 + 650000]);
egal('rallonger : heures dans l\'ordre', lu2.records.every((p, i) => !i || p.horodatage > lu2.records[i - 1].horodatage), true);
egal('rallonger + raccourcir : le morceau se raccorde au nouveau départ', (() => {
  const c = champsRognage(sortie, records, 10, 40, { ajoutDebut: { ...ajoutDebut, coords: [[records[10].lat - 500 / M, 5.7], [records[10].lat, 5.7]] } });
  return [c.debut, Math.round(c.distanceM), c.rognage.ajoutDebut.dureeS];
})(), [T0, 2000, 100]);
egal('rallonger : sans morceau valide, tout garder = activité complète', champsRognage(s2, records, 0, 60, { ajoutDebut: { points: [], coords: [[45, 5.7]] } }).rognage, null);
egal('altitudes recalées sur la jonction (début)', recalerAltitudes([[1, 1, 100], [2, 2, 110]], 104, 'debut').map((c) => c[2]), [94, 104]);
egal('altitudes recalées sur la jonction (fin)', recalerAltitudes([[1, 1, 100], [2, 2, 110]], 104, 'fin').map((c) => c[2]), [104, 114]);
egal('sans ajout : recordsRognes = rognerRecords', recordsRognes(records, r).length, 31);

// Aperçu de la liste : une sortie enregistrée à la seconde + un long détour ajouté (points espacés)
const dense = Array.from({ length: 2400 }, (_, i) => ({ horodatage: new Date(T0 + i * 1000), lat: 45 + (i * 1.25) / M, lon: 5.7, distanceM: i * 1.25 }));
const detour = Array.from({ length: 40 }, (_, i) => { const r = 39 - i; return [45 - (r * 25) / M, 5.7 + (r === 0 ? 0 : ((Math.floor(r / 4) % 2 ? 1 : -1) * 150) / (M * 0.707))]; });
const balade = champsRognage({ ...sortie, sport: 11 }, dense, 0, 2399, { ajoutDebut: { points: [detour[0]], coords: detour, profil: 'droit' } });
const gardes = detour.slice(0, -1).filter(([la, lo]) => balade.trace.some(([a, b]) => Math.hypot(a - la, (b - lo) * 0.707) * M < 40)).length;
egal('aperçu rallongé : au moins 9 points ajoutés sur 10 représentés, 160 points au plus', [gardes >= 35, balade.trace.length <= 160], [true, true]);
egal('aperçu à jour : rien à refaire', apercuARefaire(balade), false);
egal('aperçu d\'avant : à refaire', apercuARefaire({ rognage: { ajoutDebut: balade.rognage.ajoutDebut } }), true);
egal('aperçu : sortie seulement raccourcie, rien à refaire', apercuARefaire({ rognage: { debutMs: 1, finMs: 2 } }), false);

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
