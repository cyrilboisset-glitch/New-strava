// Parcours tracé à la main (node tests/test-trace-main.mjs)
import { peutTracer, profilParDefaut, chiffresTrace, pointsDates, gpxActivite, champsParcours, texteParcours } from '../js/trace-main.js';
import { lireGpx } from '../js/trace.js';
import { resumerSaisie } from '../js/saisie.js';

let echecs = 0;
const verif = (ok, nom, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` ${detail}`}`); if (!ok) echecs++; };
const proche = (a, b, tol) => Math.abs(a - b) <= tol;

// Types
verif(peutTracer({ sport: 11, sousSport: 0, nomSport: 'Marche' }), 'marche : tracé possible');
verif(peutTracer({ sport: 2, sousSport: 0, nomSport: 'Vélo' }), 'vélo : tracé possible');
verif(peutTracer({ sport: 0, sousSport: 0, nomSport: 'Paddle géant' }), 'autre activité : tracé possible');
verif(!peutTracer({ sport: 10, sousSport: 20, nomSport: 'Musculation' }), 'musculation : pas de tracé');
verif(!peutTracer({ sport: 2, sousSport: 6, nomSport: 'Home trainer' }), 'home trainer : pas de tracé');
verif(!peutTracer({ sport: 1, sousSport: 1, nomSport: 'Tapis de course' }), 'tapis : pas de tracé');
verif(profilParDefaut({ sport: 11, sousSport: 0, nomSport: 'Balade du chien' }) === 'hiking-mountain', 'balade du chien : profil à pied');
verif(profilParDefaut({ sport: 17, sousSport: 0, nomSport: 'Randonnée' }) === 'hiking-mountain', 'randonnée : profil à pied');
verif(profilParDefaut({ sport: 2, sousSport: 0, nomSport: 'Vélo' }) === 'fastbike', 'vélo : vélo de route');
verif(profilParDefaut({ sport: 2, sousSport: 8, nomSport: 'VTT' }) === 'trekking', 'VTT : petites routes et chemins');
verif(profilParDefaut({ sport: 0, sousSport: 0, nomSport: 'Kayak' }) === 'droit', 'kayak : ligne droite');

// Un parcours : 0,01° de latitude vers le nord = 1 111,95 m (111 195 m par degré), en 3 morceaux, +30 m puis −10 m
const coords = [[45, 5, 200], [45.004, 5, 215], [45.007, 5, 230], [45.01, 5, 220]];
const ch = chiffresTrace(coords);
verif(proche(ch.distanceM, 1111.95, 0.1), 'distance du tracé', ch.distanceM);
verif(ch.denivelePosM === 30, 'dénivelé + du tracé', ch.denivelePosM);
verif(chiffresTrace(coords.map(([a, b]) => [a, b, null])).denivelePosM === null, 'sans altitude : pas de dénivelé');

// Temps réparti selon la distance : 40 % du trajet au 2e point -> 40 % de 1 000 s
const pts = pointsDates(coords, 1000);
verif(pts[0].tS === 0 && pts[1].tS === 400 && pts[2].tS === 700 && pts[3].tS === 1000, 'heures réparties selon la distance', JSON.stringify(pts.map((p) => p.tS)));

// Le GPX relu par l'appli : mêmes points, même départ, même durée
const debutMs = Date.UTC(2026, 11, 20, 9, 0, 0);
const lu = lireGpx(gpxActivite('Balade & café', coords, debutMs, 1000));
verif(lu.records.length === 4, 'GPX : 4 points relus');
verif(lu.records[0].horodatage.getTime() === debutMs && lu.records[3].horodatage.getTime() === debutMs + 1000000, 'GPX : départ et arrivée aux bonnes heures');
verif(lu.records[1].altitudeM === 215, 'GPX : altitude gardée');

// Résumé d'une saisie avec parcours
const parcours = { points: [[45, 5], [45.01, 5]], profil: 'hiking-mountain', coords };
const champs = champsParcours(parcours);
const resume = { ...resumerSaisie({ id: 'manuel-x', type: { sport: 11, sousSport: 0, nomSport: 'Marche' }, debutMs, dureeS: 1000, distanceKm: 1.11 }), ...champs };
verif(resume.sansTrace === false && resume.traceDessinee === true, 'résumé : avec trace, marquée tracée à la main');
verif(resume.distanceM === 1112 && resume.denivelePosM === 30, 'résumé : distance et D+ du tracé', `${resume.distanceM} ${resume.denivelePosM}`);
verif(resume.trace.length === 4 && resume.trace[0][0] === 45, 'résumé : aperçu de la trace');
verif(resume.parcoursMain.profil === 'hiking-mountain' && resume.parcoursMain.points.length === 2, 'résumé : points placés gardés pour modifier le tracé');
const long = { ...parcours, coords: Array.from({ length: 1000 }, (_, i) => [45 + i * 1e-4, 5, null]) };
verif(champsParcours(long).trace.length <= 161, 'long parcours : aperçu de 160 points au plus', champsParcours(long).trace.length);
verif(texteParcours(12437, 231) === '12,44 km · 231 m D+', 'texte du parcours', texteParcours(12437, 231));
verif(texteParcours(5000, null) === '5,0 km', 'texte sans dénivelé', texteParcours(5000, null));

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
