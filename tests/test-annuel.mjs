// Tests du comparatif annuel : km cumulés, dénivelé par mois, FTP par année, bilan année par année.
// Valeurs connues d'avance. Lancer : TZ=Europe/Paris node tests/test-annuel.mjs
import { joursDeLAnnee, jourDeLAnnee, anneesDepuisLeDebut, courbeKmAnnee, kmAuJour, denivelesParMois, kmParMois, ftpQuotidienne, ftpParAnnee, bilanAnnuel } from '../js/annuel.js';

process.env.TZ = process.env.TZ || 'Europe/Paris';
let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};
const proche = (nom, obtenu, attendu, tol) => {
  const ok = obtenu != null && Math.abs(obtenu - attendu) <= tol;
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${obtenu}, attendu ${attendu} ± ${tol}`}`);
  if (!ok) echecs++;
};
const date = (a, m, j, h = 10) => new Date(a, m - 1, j, h).getTime();
const velo = (debut, km, dp, dureeS = 3600, extra = {}) => ({ debut, sport: 2, distanceM: km * 1000, denivelePosM: dp, dureeChronoS: dureeS, ...extra });

egal('2024 bissextile : 366 jours', joursDeLAnnee(2024), 366);
egal('2025 : 365 jours', joursDeLAnnee(2025), 365);
egal('1er janvier = jour 0', jourDeLAnnee(date(2025, 1, 1)), 0);
egal('1er mars 2025 = jour 59', jourDeLAnnee(date(2025, 3, 1)), 59);
egal('1er mars 2024 = jour 60 (bissextile)', jourDeLAnnee(date(2024, 3, 1)), 60);
egal('31 décembre 2024 = jour 365', jourDeLAnnee(date(2024, 12, 31, 23)), 365);

const maintenant = date(2026, 6, 15, 18); // 15 juin 2026 = jour 165
const sorties = [
  velo(date(2024, 3, 1), 50, 400),
  velo(date(2024, 3, 1, 16), 10, 50), // même jour
  velo(date(2024, 12, 31, 12), 20, 100),
  velo(date(2025, 1, 1), 30, 200),
  velo(date(2025, 6, 20), 100, 1500, 14400), // après le 15 juin : l'année d'avant l'a déjà fait
  velo(date(2026, 1, 10), 40, 300),
  velo(date(2026, 6, 15, 8), 60, 800),
  { debut: date(2026, 2, 1), sport: 2, sousSport: 6, distanceM: 99000, denivelePosM: 999, dureeChronoS: 3600 }, // workout virtuel : ni km ni D+
];
egal('années depuis le début', anneesDepuisLeDebut(sorties, maintenant), [2024, 2025, 2026]);
egal('aucune sortie : aucune année', anneesDepuisLeDebut([], maintenant), []);

const c24 = courbeKmAnnee(sorties, 2024, maintenant);
egal('2024 : 366 jours', c24.cumulKm.length, 366);
egal('2024 : rien avant le 1er mars', c24.cumulKm[59], 0);
egal('2024 : 60 km le 1er mars (deux sorties)', c24.cumulKm[60], 60);
egal('2024 : 80 km au 31 décembre', c24.cumulKm[365], 80);
egal('2024 : total', c24.totalKm, 80);
const c26 = courbeKmAnnee(sorties, 2026, maintenant);
egal('2026 : le virtuel ne compte pas, 40 km le 10 janvier', c26.cumulKm[9], 40);
egal('2026 : 100 km le 15 juin (jour 165)', c26.cumulKm[165], 100);
egal('2026 : rien après aujourd\'hui', c26.cumulKm[166], null);
egal('2026 : km au jour 200 = dernier cumul connu', kmAuJour(c26, 200), 100);
egal('année future : tout vide', courbeKmAnnee(sorties, 2027, maintenant).cumulKm.every((x) => x === null), true);

egal('dénivelé par mois 2024', denivelesParMois(sorties, 2024), [0, 0, 450, 0, 0, 0, 0, 0, 0, 0, 0, 100]);
egal('dénivelé par mois 2026 (virtuel exclu)', denivelesParMois(sorties, 2026), [300, 0, 0, 0, 0, 800, 0, 0, 0, 0, 0, 0]);
egal('km par mois 2025', kmParMois(sorties, 2025).map((x) => Math.round(x)), [30, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0]);

// FTP : estimations au 1er mars 2025 (240 W), au 1er sept. 2025 (250 W), au 1er mars 2026 (260 W)
const points = [
  { tMs: date(2025, 3, 1), ftpW: 240 },
  { tMs: date(2025, 9, 1), ftpW: 250 },
  { tMs: date(2026, 3, 1), ftpW: 260 },
];
const q25 = ftpQuotidienne(points, 2025, maintenant);
egal('FTP 2025 : rien avant la première estimation', q25[0], null);
egal('FTP 2025 : 240 le 1er mars', q25[59], 240);
egal('FTP 2025 : 240 jusqu\'au 31 août', q25[242], 240);
egal('FTP 2025 : 250 le 1er sept.', q25[243], 250);
const par = ftpParAnnee(points, maintenant);
egal('FTP : deux années + l\'année en cours', par.map((p) => p.annee), [2025, 2026]);
const a25 = par[0];
egal('2025 : début 240, fin 250, max 250, min 240', [a25.debutW, a25.finW, a25.maxW, a25.minW], [240, 250, 250, 240]);
// 2025 : du 1er mars (jour 59) au 31 août (jour 242) = 184 jours à 240 ; puis 122 jours à 250 : (184×240 + 122×250) / 306
proche('2025 : moyenne pondérée par les jours', a25.moyenneW, (184 * 240 + 122 * 250) / 306, 0.01);
const a26 = par[1];
egal('2026 : début 250 (la valeur gardée), fin 260', [a26.debutW, a26.finW], [250, 260]);
egal('2026 : évolution = fin 2026 − fin 2025', a26.evolutionW, 10);
egal('2026 : pas de valeur après aujourd\'hui', a26.serie[166], null);
egal('FTP sans estimation', ftpParAnnee([], maintenant), []);

const bilan = bilanAnnuel(sorties, maintenant);
egal('3 années de bilan', bilan.map((b) => b.annee), [2024, 2025, 2026]);
const b24 = bilan[0];
egal('2024 : 3 sorties, 80 km, 550 m, 2 jours actifs', [b24.n, b24.distanceM, b24.denivelePosM, b24.joursActifs], [3, 80000, 550, 2]);
egal('2024 : plus longue 50 km, plus gros D+ 400', [b24.plusLongueM, b24.plusGrosDenivelePosM], [50000, 400]);
egal('2024 : meilleur mois = mars (2)', b24.meilleurMois, 2);
proche('2024 : vitesse moyenne 80 km / 3 h = 26,7 km/h', b24.vitesseKmh, 80 / 3, 0.01);
egal('2024 : pas de comparaison (première année)', b24.vs, null);
const b25 = bilan[1];
egal('2025 : 130 km, +62,5 % de km, durée 5 h', [b25.distanceM, Math.round(b25.vs.distance * 10) / 10, b25.dureeS], [130000, 62.5, 18000]);
const b26 = bilan[2];
egal('2026 : en cours, 100 km (virtuel : 0 km mais la sortie compte)', [b26.enCours, b26.distanceM, b26.n], [true, 100000, 3]);
egal('2026 : « même date » 2025 = 30 km (la sortie du 20 juin est après)', b26.distanceMemeDatePrecedenteM, 30000);
egal('2026 : comparaison au même jour', [b26.vs.memeDate, Math.round(b26.vs.distance)], [true, 233]);
egal('2026 : le virtuel garde ses heures mais ni D+ ni km', b26.denivelePosM, 1100);

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
