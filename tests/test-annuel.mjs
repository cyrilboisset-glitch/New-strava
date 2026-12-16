// Tests du comparatif annuel : km cumulés, dénivelé par mois, FTP par année, bilan année par année.
// Valeurs connues d'avance. Lancer : TZ=Europe/Paris node tests/test-annuel.mjs
import { joursDeLAnnee, jourDeLAnnee, anneesDepuisLeDebut, courbeAnnee, cumulAuJour, ftpQuotidienne, ftpParAnnee, ftpDePeriode } from '../js/annuel.js';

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

const c24 = courbeAnnee(sorties, 2024, maintenant);
egal('2024 : 366 jours', c24.cumul.length, 366);
egal('2024 : rien avant le 1er mars', c24.cumul[59], 0);
egal('2024 : 60 km le 1er mars (deux sorties)', c24.cumul[60], 60);
egal('2024 : 80 km au 31 décembre', c24.cumul[365], 80);
egal('2024 : total', c24.total, 80);
const c26 = courbeAnnee(sorties, 2026, maintenant);
egal('2026 : le virtuel ne compte pas, 40 km le 10 janvier', c26.cumul[9], 40);
egal('2026 : 100 km le 15 juin (jour 165)', c26.cumul[165], 100);
egal('2026 : rien après aujourd\'hui', c26.cumul[166], null);
egal('2026 : cumul au jour 200 = dernier cumul connu', cumulAuJour(c26, 200), 100);
egal('année future : tout vide', courbeAnnee(sorties, 2027, maintenant).cumul.every((x) => x === null), true);
// temps (en h) et dénivelé : le virtuel garde ses heures mais pas son D+
egal('2026 : temps cumulé = 3 sorties d\'1 h (le workout virtuel compte son temps)', courbeAnnee(sorties, 2026, maintenant, 'temps').total, 3);
egal('2026 : dénivelé cumulé (virtuel exclu)', courbeAnnee(sorties, 2026, maintenant, 'denivele').total, 1100);
egal('2024 : dénivelé le 1er mars = 450 m', courbeAnnee(sorties, 2024, maintenant, 'denivele').cumul[60], 450);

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

// FTP d'une période : mois de mars 2025 = 31 jours à 240 W
const mars = ftpDePeriode(points, date(2025, 3, 1, 0), date(2025, 4, 1, 0), maintenant);
egal('FTP de mars 2025 : 240 W partout', [mars.moyenneW, mars.maxW, mars.debutW, mars.finW], [240, 240, 240, 240]);
egal('FTP de janvier 2025 : pas encore d\'estimation', ftpDePeriode(points, date(2025, 1, 1, 0), date(2025, 2, 1, 0), maintenant), null);
const sept = ftpDePeriode(points, date(2025, 8, 1, 0), date(2025, 10, 1, 0), maintenant); // août à 240 (31 j), septembre à 250 (30 j)
proche('FTP août + septembre 2025 : moyenne pondérée', sept.moyenneW, (31 * 240 + 30 * 250) / 61, 0.01);
egal('FTP août + septembre 2025 : début 240, fin 250', [sept.debutW, sept.finW], [240, 250]);
egal('FTP d\'une période dans le futur : rien', ftpDePeriode(points, date(2026, 8, 1, 0), date(2026, 9, 1, 0), maintenant), null);
egal('FTP de 2026 jusqu\'à aujourd\'hui : 250 puis 260 (valeur du 1er mars)', ftpDePeriode(points, date(2026, 1, 1, 0), date(2027, 1, 1, 0), maintenant).finW, 260);

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
