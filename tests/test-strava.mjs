// Tests de l'import de l'archive Strava (CSV, dates, GPX, TCX, calculs).
// Données fabriquées : pas besoin de vraies sorties.
// Lancer depuis la racine du dépôt : node tests/test-strava.mjs
import { lireCsv, dateStrava, lireActivitesCsv, typeStrava, resumerSansTrace } from '../js/strava.js';
import { lireGpx, lireTcx, resumerTrace, puissanceNormalisee } from '../js/trace.js';
import { familleSortie, nomSport, modeVirtuel, estWorkoutVirtuel, distanceCompteeM, denivelePosCompteM, champsChangementType, memeType } from '../js/sortie.js';
import { fauxGpx, fauxTcx, CSV_STRAVA } from './fausse-archive.mjs';

let echecs = 0;
const verif = (nom, ok, info = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ' — ' + info}`); if (!ok) echecs++; };
const egal = (nom, obtenu, attendu) => verif(nom, JSON.stringify(obtenu) === JSON.stringify(attendu), `obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`);

// CSV : guillemets, virgules et retours à la ligne dans un champ
egal('CSV avec champ sur deux lignes', lireCsv('a,b,c\r\n1,"x, ""y""\nz",3\n'), [['a', 'b', 'c'], ['1', 'x, "y"\nz', '3']]);

// Dates du CSV (UTC)
egal('date anglaise matin', dateStrava('Oct 12, 2026, 8:36:11 AM'), Date.UTC(2026, 9, 12, 8, 36, 11));
egal('date anglaise après-midi', dateStrava('Mar 3, 2025, 6:15:00 PM'), Date.UTC(2025, 2, 3, 18, 15, 0));
egal('date anglaise minuit', dateStrava('Jan 1, 2025, 12:05:00 AM'), Date.UTC(2025, 0, 1, 0, 5, 0));
egal('date française', dateStrava('12 oct. 2026, 08:36:11'), Date.UTC(2026, 9, 12, 8, 36, 11));
egal('date française février', dateStrava('3 févr. 2025, 18:15:00'), Date.UTC(2025, 1, 3, 18, 15, 0));
egal('date française août', dateStrava('15 août 2024, 07:00:00'), Date.UTC(2024, 7, 15, 7, 0, 0));
egal('date illisible', dateStrava('n’importe quoi'), null);

// Types
egal('Ride', typeStrava('Ride').nomSport, 'Vélo');
egal('Virtual Ride', typeStrava('Virtual Ride'), { sport: 2, sousSport: 58, nomSport: 'Vélo virtuel' });
egal('Gravel Ride', typeStrava('Gravel Ride').nomSport, 'Gravel');
egal('Course à pied (fr)', typeStrava('Course à pied').sport, 1);
egal('Weight Training = musculation', typeStrava('Weight Training'), { sport: 10, sousSport: 20, nomSport: 'Musculation' });
egal('Musculation (fr)', typeStrava('Musculation').nomSport, 'Musculation');
egal('Balade du chien', typeStrava('Balade du chien'), { sport: 11, sousSport: 0, nomSport: 'Balade du chien' });
egal('Walk reste une marche', typeStrava('Walk').nomSport, 'Marche');
egal('famille Balade du chien', familleSortie({ sport: 11, sousSport: 0, nomSport: 'Balade du chien' }), { cle: 'chien', nom: 'Balade du chien' });
egal('une marche ordinaire reste dans Marche', familleSortie({ sport: 11, sousSport: 0, nomSport: 'Marche' }).cle, 'sport-11');
egal('Workout = entraînement', typeStrava('Workout'), { sport: 10, sousSport: 0, nomSport: 'Entraînement' });
egal('type inconnu gardé tel quel', typeStrava('Curling').nomSport, 'Curling');
// Tous les types Strava (anglais et français) : [texte, sport FIT, nom affiché, famille]
const TOUS_TYPES = [
  ['Ride', 2, 'Vélo', 'Vélo'], ['Sortie à vélo', 2, 'Vélo', 'Vélo'], ['Mountain Bike Ride', 2, 'VTT', 'Vélo'], ['Gravel Ride', 2, 'Gravel', 'Vélo'],
  ['E-Bike Ride', 21, 'Vélo électrique', 'Vélo'], ['E-Mountain Bike Ride', 21, 'VTT électrique', 'Vélo'], ['Handcycle', 2, 'Handbike', 'Vélo'], ['Velomobile', 2, 'Vélomobile', 'Vélo'],
  ['Virtual Ride', 2, 'Vélo virtuel', 'Vélo virtuel (home trainer)'],
  ['Run', 1, 'Course à pied', 'Course à pied'], ['Trail Run', 1, 'Trail', 'Course à pied'], ['Virtual Run', 1, 'Course virtuelle', 'Course à pied'],
  ['Walk', 11, 'Marche', 'Marche'], ['Hike', 17, 'Randonnée', 'Randonnée'], ['Wheelchair', 65, 'Fauteuil roulant', 'Fauteuil roulant'],
  ['Swim', 5, 'Natation', 'Natation'],
  ['Weight Training', 10, 'Musculation', 'Musculation'], ['Workout', 10, 'Entraînement', 'Entraînement'], ['Crossfit', 10, 'Crossfit', 'Entraînement'],
  ['High Intensity Interval Training', 10, 'HIIT', 'Entraînement'], ['Yoga', 10, 'Yoga', 'Entraînement'], ['Pilates', 10, 'Pilates', 'Entraînement'],
  ['Elliptical', 4, 'Elliptique', 'Entraînement'], ['Stair-Stepper', 4, 'Stepper', 'Entraînement'],
  ['Alpine Ski', 13, 'Ski alpin', 'Ski et neige'], ['Backcountry Ski', 13, 'Ski de randonnée', 'Ski et neige'], ['Nordic Ski', 12, 'Ski de fond', 'Ski et neige'],
  ['Roller Ski', 12, 'Ski à roulettes', 'Ski et neige'], ['Snowboard', 14, 'Snowboard', 'Ski et neige'], ['Snowshoe', 35, 'Raquettes à neige', 'Ski et neige'],
  ['Kayaking', 41, 'Kayak', "Sports d'eau"], ['Canoeing', 19, 'Canoë', "Sports d'eau"], ['Stand Up Paddling', 37, 'Paddle', "Sports d'eau"], ['Kitesurf', 44, 'Kitesurf', "Sports d'eau"],
  ['Windsurf', 43, 'Planche à voile', "Sports d'eau"], ['Surfing', 38, 'Surf', "Sports d'eau"], ['Sail', 32, 'Voile', "Sports d'eau"], ['Rowing', 15, 'Aviron', "Sports d'eau"], ['Virtual Row', 15, 'Aviron virtuel', "Sports d'eau"],
  ['Rock Climbing', 31, 'Escalade', 'Escalade'], ['Ice Skate', 33, 'Patinage', 'Patins et glisse'], ['Inline Skate', 30, 'Roller', 'Patins et glisse'], ['Skateboard', 0, 'Skateboard', 'Patins et glisse'],
  ['Golf', 25, 'Golf', 'Balle et raquette'], ['Tennis', 8, 'Tennis', 'Balle et raquette'], ['Table Tennis', 64, 'Tennis de table', 'Balle et raquette'], ['Badminton', 64, 'Badminton', 'Balle et raquette'],
  ['Squash', 64, 'Squash', 'Balle et raquette'], ['Racquetball', 64, 'Racquetball', 'Balle et raquette'], ['Pickleball', 64, 'Pickleball', 'Balle et raquette'], ['Soccer', 7, 'Football', 'Balle et raquette'],
  ['Ski alpin', 13, 'Ski alpin', 'Ski et neige'], ['Planche à voile', 43, 'Planche à voile', "Sports d'eau"], ['Escalade', 31, 'Escalade', 'Escalade'], ['Course à pied', 1, 'Course à pied', 'Course à pied'],
];
for (const [texte, sport, nom, famille] of TOUS_TYPES) {
  const t = typeStrava(texte);
  egal(`type Strava « ${texte} »`, [t.sport, t.nomSport, familleSortie(t).nom], [sport, nom, famille]);
}
egal('FIT : noms des sports (ski alpin, kayak, yoga, elliptique)', [nomSport(13, 0), nomSport(41, 0), nomSport(10, 43), nomSport(4, 15)], ['Ski alpin', 'Kayak', 'Yoga', 'Elliptique']);

// activities.csv
const csv = lireActivitesCsv(CSV_STRAVA);
egal('lignes avec fichier', [...csv.parFichier.keys()].sort(), ['activities/111.fit.gz', 'activities/222.gpx', 'activities/333.tcx.gz', 'activities/444.gpx']);
const gpx = csv.parFichier.get('activities/222.gpx');
egal('nom et type de la sortie GPX', [gpx.idStrava, gpx.nom, gpx.type], ['222', 'Col du test', 'Ride']);
egal('matériel Strava (vélo)', [gpx.materiel, csv.parFichier.get('activities/333.tcx.gz').materiel, csv.sansFichier[0].materiel], ['Canyon', 'Chaussures', 'Home trainer']);
egal('trois saisies à la main', csv.sansFichier.length, 3);
const manuelle = csv.sansFichier[0];
egal('saisie à la main : chiffres', [manuelle.debut, manuelle.tempsEcouleS, manuelle.tempsMouvementS, manuelle.distanceM, manuelle.denivelePosM],
  [Date.UTC(2025, 2, 3, 18, 15, 0), 3600, 3540, 25000, 0]);
const r = resumerSansTrace(manuelle);
egal('saisie à la main : résumé', [r.id, r.nom, r.nomSport, r.dureeChronoS, r.distanceM, Math.round(r.vitesseMoyMs * 3.6 * 10) / 10],
  ['strava-555', 'Home trainer sans capteur', 'Vélo virtuel', 3540, 25000, 25.4]);

// GPX : 1 h à 30 km/h plein nord, 200 W, 140 bpm, +1 m toutes les 10 s pendant 30 min
const g = lireGpx(fauxGpx());
egal('GPX : points lus', g.records.length, 3601);
egal('GPX : extensions lues', [g.records[5].fc, g.records[5].cadence, g.records[5].puissanceW, g.records[5].altitudeM], [140, 90, 200, 100]);
egal('GPX : type', g.sport, 2);
const rg = resumerTrace(g.records, { id: 'x', nomFichier: 'x.gpx' });
egal('GPX : distance (m)', Math.round(rg.distanceM), 30000);
egal('GPX : durée', [rg.dureeTotaleS, rg.dureeChronoS], [3600, 3600]);
egal('GPX : vitesse (km/h)', Math.round(rg.vitesseMoyMs * 3.6 * 100) / 100, 30);
egal('GPX : D+', rg.denivelePosM, 180);
egal('GPX : puissance moy / NP / max', [rg.puissanceMoyW, rg.puissanceNormW, rg.puissanceMaxW], [200, 200, 200]);
egal('GPX : FC moy / max, cadence', [rg.fcMoy, rg.fcMax, rg.cadenceMoy], [140, 140, 90]);

// Pause de 10 min au milieu : temps en mouvement sans la pause (la seconde
// qui enjambe la pause ne compte pas non plus : 3 599 s)
const avecPause = lireGpx(fauxGpx({ pauseS: 600 }));
const rp = resumerTrace(avecPause.records, { id: 'x', nomFichier: 'x.gpx' });
egal('pause : temps total / en mouvement', [rp.dureeTotaleS, rp.dureeChronoS], [4200, 3599]);
egal('pause : puissance moyenne inchangée', rp.puissanceMoyW, 200);

// NP : 30 min à 100 W puis 30 min à 300 W -> ((100^4 + 300^4)/2)^(1/4) ≈ 253 W (hors transition)
const np = puissanceNormalisee([...Array(1800).fill(100), ...Array(1800).fill(300)]);
verif('NP 100/300 W ≈ 253 W', Math.abs(np - 253) < 2, String(np));

// TCX : 10 min de course à 3 m/s
const t = lireTcx(fauxTcx());
egal('TCX : points et type', [t.records.length, t.sport], [601, 1]);
const rt = resumerTrace(t.records, { id: 'x', nomFichier: 'x.tcx' });
egal('TCX : distance, durée, FC, puissance', [rt.distanceM, rt.dureeChronoS, rt.fcMoy, rt.puissanceMoyW], [1800, 600, 150, 250]);

// Familles pour le tri de la liste
const famille = (sport, sousSport, nomSport = '') => familleSortie({ sport, sousSport, nomSport }).nom;
egal('familles', [famille(2, 7), famille(2, 46), famille(2, 6), famille(21, 0), famille(1, 3), famille(11, 0), famille(10, 20), famille(10, 0), famille(0, 0, 'Curling'), famille(0, 0, 'Activité')],
  ['Vélo', 'Vélo', 'Vélo virtuel (home trainer)', 'Vélo', 'Course à pied', 'Marche', 'Musculation', 'Entraînement', 'Curling', 'Autre']);
// Vélo virtuel : famille à part, deux modes (workout par défaut, parcours réel)
egal('vélo virtuel (sous-sport 58) : même famille que le home trainer', familleSortie({ sport: 2, sousSport: 58 }).cle, familleSortie({ sport: 2, sousSport: 6 }).cle);
egal('vélo virtuel : pas la famille vélo', familleSortie({ sport: 2, sousSport: 6 }).cle !== familleSortie({ sport: 2, sousSport: 7 }).cle, true);
egal('modes : workout par défaut, parcours si choisi, rien pour un vélo dehors',
  [modeVirtuel({ sport: 2, sousSport: 6 }), modeVirtuel({ sport: 2, sousSport: 58, modeVirtuel: 'parcours' }), modeVirtuel({ sport: 2, sousSport: 7 })], ['workout', 'parcours', null]);
egal('workout virtuel : ni distance ni dénivelé comptés',
  [distanceCompteeM({ sport: 2, sousSport: 6, distanceM: 25000 }), denivelePosCompteM({ sport: 2, sousSport: 6, denivelePosM: 300 })], [0, 0]);
egal('parcours virtuel et vélo dehors : distance comptée',
  [distanceCompteeM({ sport: 2, sousSport: 58, modeVirtuel: 'parcours', distanceM: 25000 }), distanceCompteeM({ sport: 2, sousSport: 7, distanceM: 40000 })], [25000, 40000]);
egal('estWorkoutVirtuel', [estWorkoutVirtuel({ sport: 2, sousSport: 6 }), estWorkoutVirtuel({ sport: 2, sousSport: 6, modeVirtuel: 'parcours' }), estWorkoutVirtuel({ sport: 1 })], [true, false, false]);
egal('vélo électrique et vélo : même famille', familleSortie({ sport: 21 }).cle, familleSortie({ sport: 2, sousSport: 7 }).cle);

// Changement de type d'une sortie importée
{
  const marche = { sport: 11, sousSport: 0, nomSport: 'Marche', veloId: null, segmentsVus: 12, segmentsAuto: undefined };
  const c = champsChangementType(marche, { sport: 11, sousSport: 0, nomSport: 'Balade du chien' }, 'v1');
  egal('marche -> balade du chien : type, origine gardée, choisi',
    [c.nomSport, c.typeOrigine, c.typeChoisi, familleSortie(c).cle], ['Balade du chien', { sport: 11, sousSport: 0, nomSport: 'Marche' }, true, 'chien']);
  egal('recalculs demandés (estimation, vitesses, segments revus)', [c.puissanceEstimee, c.vitesses, c.segmentsVus, c.segmentsAuto], [null, null, -1, null]);
  egal('pas de vélo pour une balade', c.veloId, null);
  const v = champsChangementType(marche, { sport: 2, sousSport: 0, nomSport: 'Vélo' }, 'v1');
  egal('devient du vélo : vélo par défaut mis', [v.veloId, familleSortie(v).cle], ['v1', 'sport-2']);
  egal('vélo déjà choisi : gardé', champsChangementType({ ...marche, veloId: 'v2' }, { sport: 2, sousSport: 0, nomSport: 'Vélo' }, 'v1').veloId, undefined);
  egal('home trainer : pas de vélo par défaut, vélo gardé',
    [champsChangementType(marche, { sport: 2, sousSport: 6, nomSport: 'Home trainer' }, 'v1').veloId, champsChangementType({ ...marche, veloId: 'v2' }, { sport: 2, sousSport: 6, nomSport: 'Home trainer' }, 'v1').veloId], [undefined, undefined]);
  const velo = { sport: 2, sousSport: 0, nomSport: 'Vélo', veloId: 'v1' };
  const m = champsChangementType(velo, { sport: 1, sousSport: 0, nomSport: 'Course à pied' });
  egal('vélo -> course : vélo retiré', [m.veloId, m.typeOrigine.nomSport], [null, 'Vélo']);
  // deuxième changement : l'origine reste la toute première ; retour à l'origine = plus de marque
  const deux = champsChangementType({ ...velo, ...m }, { sport: 11, sousSport: 0, nomSport: 'Marche' });
  egal('deux changements : origine = la première', deux.typeOrigine.nomSport, 'Vélo');
  const retour = champsChangementType({ ...velo, ...m }, { sport: 2, sousSport: 0, nomSport: 'Vélo' });
  egal('retour au type d\'origine', [retour.typeOrigine, retour.typeChoisi, retour.nomSport], [null, false, 'Vélo']);
  egal('memeType (sous-sport absent = 0)', [memeType({ sport: 2, nomSport: 'Vélo' }, { sport: 2, sousSport: 0, nomSport: 'Vélo' }), memeType({ sport: 2, nomSport: 'Vélo' }, { sport: 2, sousSport: 6, nomSport: 'Vélo' })], [true, false]);
}

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
