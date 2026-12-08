// Tests du récapitulatif de l'année et des calculs des photos (valeurs connues).
// Lancer : TZ=Europe/Paris node tests/test-recap.mjs
import { bilanAnnee, recapAProposer, ecransRecap, evolution, anneesDisponibles, EVEREST_M } from '../js/recap.js';
import { dimensionsReduites, infoPhoto, ordonnerPhotos, prochainNumero, idPhoto, textePlace } from '../js/photos.js';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};
const t = (a, m, j, h, mi = 0) => new Date(a, m - 1, j, h, mi).getTime();
const velo = (id, debut, dureeChronoS, km, dplus, extra = {}) => ({ id, debut, sport: 2, sousSport: 0, nomSport: 'Vélo', dureeChronoS, distanceM: km * 1000, denivelePosM: dplus, ...extra });

const sorties = [
  velo('a2025', t(2025, 6, 1, 9), 3600, 100, 800, { effortsW: { 1200: 240 } }),
  velo('s1', t(2026, 1, 10, 9), 3600, 30, 500, { effortsW: { 5: 800, 60: 400, 1200: 250 } }), // samedi
  velo('s2', t(2026, 1, 11, 9, 30), 7200, 60, 1200), // dimanche
  { id: 's3', debut: t(2026, 1, 12, 18, 30), sport: 1, sousSport: 0, nomSport: 'Course', dureeChronoS: 1800, distanceM: 6000, denivelePosM: 50 }, // lundi
  // home trainer en workout : le temps compte, pas les 30 km
  { id: 's6', debut: t(2026, 3, 1, 18), sport: 2, sousSport: 58, nomSport: 'Vélo virtuel', dureeChronoS: 3600, distanceM: 30000, denivelePosM: 300 }, // dimanche
  velo('s4', t(2026, 7, 14, 8), 14400, 120, 2500, { effortsW: { 5: 900, 60: 420, 1200: 270 }, photos: [{ id: 'photo:s4:1' }, { id: 'photo:s4:2' }] }), // mardi
  { id: 's5', debut: t(2026, 7, 20, 10), sport: 10, sousSport: 20, nomSport: 'Musculation', dureeChronoS: 3600 }, // lundi
  velo('a2027', t(2027, 1, 2, 10), 3600, 40, 300),
];

const b = bilanAnnee(sorties, 2026, { recordsSegments: new Map([['s4', 2], ['a2025', 5]]) });
egal('6 activités en 2026', b.n, 6);
egal('temps total 9 h 30', b.dureeS, 34200);
egal('distance 216 km (sans les km du workout)', b.distanceM, 216000);
egal('D+ 4 250 m (sans celui du workout)', b.deniveleM, 4250);
egal('6 jours actifs, série de 3 jours', [b.joursActifs, b.serieJours], [6, 3]);
egal('plus gros mois : juillet (5 h)', [b.moisMax, b.mois[6].dureeS, b.mois[0].n], [6, 18000, 3]);
egal('sports : vélo en tête', b.familles.map((f) => f.cle).slice(0, 1), ['sport-2']);
egal('vélo : 4 h + 2 h + 1 h = 7 h, 210 km', [b.familles[0].dureeS, b.familles[0].distanceM], [25200, 210000]);
egal('moment préféré : le matin (4 sur 6)', b.momentFavori, { moment: 'matin', n: 4 });
egal('jour préféré : dimanche (2)', b.jourFavori, { jour: 'dimanche', n: 2 });
egal('plus longue et plus haute : s4', [b.plusLongue.sortie.id, b.plusLongue.distanceM, b.plusHaute.sortie.id, b.plusHaute.deniveleM], ['s4', 120000, 's4', 2500]);
egal('plus longue durée : s4, 4 h', [b.plusLongueDuree.sortie.id, b.plusLongueDuree.dureeS], ['s4', 14400]);
egal('puissance : 20 min 270 W, 5 s 900 W, 1 min 420 W', [b.puissance.p20min.w, b.puissance.p5s.w, b.puissance.p1min.w], [270, 900, 420]);
// FTP = 95 % du meilleur 20 min des 42 jours : 240 -> 228 W (juin 2025, avant l'année), 270 -> 256,5 -> 257 W
egal('FTP estimée : 228 W au début, 257 W à la fin', [b.puissance.ftpDebutW, b.puissance.ftpFinW, b.puissance.ftpMaxW], [228, 257, 257]);
egal('records de l\'année seulement (pas ceux de 2025)', b.records, 2);
egal('2 photos', b.photos.map((p) => p.id), ['photo:s4:1', 'photo:s4:2']);
egal('Everest : 4 250 / 8 849 = 0,48', Math.round(b.everest * 100) / 100, 0.48);
egal('8 849 m', EVEREST_M, 8849);
egal('tour de la Terre : 216 / 40 075 km = 0,54 %', Math.round(b.tourTerre * 10000) / 100, 0.54);
egal('année d\'avant : 1 sortie, 100 km', [b.precedente.n, b.precedente.distanceM], [1, 100000]);
egal('évolution de la distance : +116 %', evolution(b.distanceM, b.precedente.distanceM), 116);
egal('évolution sans année d\'avant : rien', evolution(10, 0), null);
egal('écrans : tous', ecransRecap(b), ['intro', 'total', 'distance', 'denivele', 'sports', 'mois', 'exploits', 'puissance', 'records', 'photos', 'fin']);
const seule = bilanAnnee([{ id: 'm', debut: t(2024, 5, 5, 7), sport: 10, sousSport: 20, nomSport: 'Musculation', dureeChronoS: 3000 }], 2024);
egal('une séance de musculation : écrans réduits', ecransRecap(seule), ['intro', 'total', 'sports', 'fin']);
egal('sans puissance ni distance', [seule.puissance, seule.plusLongue, seule.plusHaute, seule.precedente], [null, null, null, null]);
egal('années disponibles', anneesDisponibles(sorties), [2027, 2026, 2025]);

// Proposé d'office : janvier et février, l'année qui vient de finir, une seule fois
egal('1er janvier 2027 : 2026', recapAProposer(t(2027, 1, 1, 0, 5), sorties, []), 2026);
egal('fin février 2027 : encore 2026', recapAProposer(t(2027, 2, 28, 20), sorties, []), 2026);
egal('mars 2027 : plus rien', recapAProposer(t(2027, 3, 1, 8), sorties, []), null);
egal('déjà vu : plus rien', recapAProposer(t(2027, 1, 3, 8), sorties, [2026]), null);
egal('décembre 2026 : rien', recapAProposer(t(2026, 12, 8, 8), sorties, []), null);
egal('année sans sortie : rien', recapAProposer(t(2025, 1, 2, 8), sorties, []), null);

// ---- Photos ----
egal('4000 × 3000 -> 1600 × 1200', dimensionsReduites(4000, 3000), { l: 1600, h: 1200 });
egal('portrait 3000 × 4000 -> 1200 × 1600', dimensionsReduites(3000, 4000), { l: 1200, h: 1600 });
egal('petite image gardée telle quelle', dimensionsReduites(1000, 800), { l: 1000, h: 800 });
egal('taille absente', dimensionsReduites(0, 10), { l: 0, h: 0 });
const debut = t(2026, 7, 14, 8);
const pts = Array.from({ length: 101 }, (_, i) => ({ tS: i * 60, lat: 45 + i * 0.001, lon: 5.7, distanceM: i * 111.195 }));
egal('photo avec GPS : placée au point le plus proche', infoPhoto({ dateMs: null, lat: 45.0302, lon: 5.7 }, pts, debut), { priseMs: null, latExif: 45.0302, lonExif: 5.7, dansSortie: true, lat: 45.03, lon: 5.7, distanceM: 30 * 111.195 });
egal('photo sans GPS : placée par l\'heure (10 min après le départ)', infoPhoto({ dateMs: debut + 600000, lat: null, lon: null }, pts, debut).distanceM, 10 * 111.195);
egal('photo de la veille : hors de la sortie', infoPhoto({ dateMs: debut - 86400000, lat: null, lon: null }, pts, debut).dansSortie, false);
egal('sortie sans trace : pas de place', infoPhoto({ dateMs: debut, lat: 45, lon: 5 }, [], debut), { priseMs: debut, latExif: 45, lonExif: 5, dansSortie: false, lat: null, lon: null, distanceM: null });
const liste = ordonnerPhotos([
  { n: 1, dansSortie: false, priseMs: 5 },
  { n: 2, dansSortie: true, distanceM: 900 },
  { n: 3, dansSortie: true, distanceM: 100 },
  { n: 4, dansSortie: false, priseMs: 1 },
]);
egal('ordre : parcours par km, puis les autres par date', liste.map((p) => p.n), [3, 2, 4, 1]);
egal('numéro suivant', prochainNumero([{ n: 1 }, { n: 4 }]), 5);
egal('numéro de la première', prochainNumero([]), 1);
egal('identifiant', idPhoto('fit-123', 2), 'photo:fit-123:2');
egal('texte : km 3,3', textePlace({ dansSortie: true, distanceM: 3333 }, (m) => (m / 1000).toFixed(1).replace('.', ',')), 'km 3,3');
egal('texte : hors de la sortie', textePlace({ dansSortie: false, priseMs: 1 }, String), 'hors de la sortie');

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
