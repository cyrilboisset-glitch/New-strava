// Suivi du poids. Lancer : TZ=Europe/Paris node tests/test-poids.mjs (valeurs calculées à la main)
import {
  lirePoids, ajouterPesee, lisser, poidsA, poidsDe, poidsEstimation, variation, rappelAMontrer, historiqueWkg,
  puissancePour, gainMontee, monteesRecords, poidsEtEntrainement, bilanPoids, jourDe, msDuJour,
} from '../js/poids.js';
import { avancementObjectif, courbeObjectif, valeurCourbe } from '../js/stats.js';
import { etatAvancement, valeurObjectif, htmlBandeauObjectifs } from '../js/objectifs.js';
import { bilanAnnee, ecransRecap } from '../js/recap.js';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};
const proche = (nom, o, a, tol) => egal(`${nom} (${typeof o === 'number' ? o.toFixed(3) : o})`, Math.abs(o - a) <= tol, true);
const t = (a, m, j, h = 12) => new Date(a, m - 1, j, h).getTime();

egal('saisie : virgule, point, arrondi, valeurs folles', [lirePoids('95,4'), lirePoids(' 95.44 '), lirePoids('9'), lirePoids('abc'), lirePoids('')], [95.4, 95.4, null, null, null]);
let p = ajouterPesee([], '2026-03-10', 97);
p = ajouterPesee(p, '2026-03-01', 98);
p = ajouterPesee(p, '2026-03-10', 96);
egal('une pesée par jour, triées', p, [{ j: '2026-03-01', kg: 98 }, { j: '2026-03-10', kg: 96 }]);
egal('jour local aller-retour (changement d\'heure compris)', ['2026-03-29', '2026-10-25', '2026-12-31'].map((j) => jourDe(msDuJour(j))), ['2026-03-29', '2026-10-25', '2026-12-31']);

// moyenne 7 jours : 1er au 8 mars, 98 puis -0,1 par jour -> le 8 : moyenne du 2 au 8 = 97,6
const serie = Array.from({ length: 8 }, (_, i) => ({ j: `2026-03-0${i + 1}`, kg: 98 - i / 10 }));
proche('moyenne des 7 jours finissant le 8 mars', lisser(serie)[7].moyKg, 97.6, 1e-9);
proche('moyenne à travers le changement d\'heure', lisser([{ j: '2026-03-26', kg: 90 }, { j: '2026-04-01', kg: 92 }, { j: '2026-04-02', kg: 94 }])[2].moyKg, 93, 1e-9);

proche('entre deux pesées (1er : 98, 10 : 96), le 5 à 12 h', poidsA(p, t(2026, 3, 5)), 97, 0.01);
egal('avant la première, après la dernière, sans pesée', [poidsA(p, t(2020, 1, 1)), poidsA(p, t(2030, 1, 1)), poidsA([], 0)], [98, 96, null]);
egal('sans pesée : poids de Profil', [poidsDe({ poidsKg: 96.3, pesees: [] }, 0), poidsEstimation({ poidsKg: 96.3, pesees: [] }, 0)], [96.3, 96.3]);
egal('estimation au demi-kilo', poidsEstimation({ poidsKg: 1, pesees: [{ j: '2026-01-01', kg: 95.8 }] }, 0), 96);

egal('variation sur 30 jours', variation([{ j: '2026-01-01', kg: 100 }, { j: '2026-01-31', kg: 98 }, { j: '2026-03-02', kg: 97 }], 30, t(2026, 3, 2, 0)), { ecartKg: -1, jours: 30 });
egal('variation : rien avant 5 jours d\'écart', variation([{ j: '2026-03-01', kg: 100 }, { j: '2026-03-03', kg: 98 }], 30, t(2026, 3, 3)), null);

const rap = (r, le) => rappelAMontrer(p, r, le);
egal('rappel : 6 jours non, 7 jours oui, désactivé, reporté', [rap({ actif: true }, t(2026, 3, 16)), rap({ actif: true }, t(2026, 3, 17, 1)), rap({ actif: false }, t(2026, 4, 1)), rap({ actif: true, reporteLe: '2026-04-01' }, t(2026, 4, 1)), rap({ actif: true, reporteLe: '2026-04-01' }, t(2026, 4, 2))], [false, true, false, false, true]);

const w = historiqueWkg([{ tMs: t(2026, 2, 1), ftpW: 196 }, { tMs: t(2026, 3, 20), ftpW: 240 }], { poidsKg: 96, pesees: p });
egal('W/kg : 196 / 98 = 2 (supposé), 240 / 96 = 2,5', w.map((x) => [x.wkg, x.suppose]), [[2, true], [2.5, false]]);

// 104 kg, 7 %, 3,333 m/s : (104 × 9,81 × (0,004 × 0,99756 + 0,069829) × 3,3333 + 0,5 × 1,2 × 0,32 × 37,04) / 0,97 = 266,1 W
proche('puissance à 12 km/h sur 7 %', puissancePour(10 / 3, 0.07, 104), 266.1, 0.3);
const g = gainMontee({ distanceM: 2000, penteMoyPct: 7, dureeS: 600 }, 96, 1);
proche('1 kg de moins sur 10 min à 7 % : ≈ 0,9 %, soit ≈ 5,6 s', g.gainS, 5.6, 0.3);
egal('10 kg gagnent plus que 5', gainMontee({ distanceM: 2000, penteMoyPct: 7, dureeS: 600 }, 96, 10).gainS > gainMontee({ distanceM: 2000, penteMoyPct: 7, dureeS: 600 }, 96, 5).gainS, true);

const m = monteesRecords([{ id: 'a', distanceM: 3000, penteMoyPct: 6 }, { id: 'b', distanceM: 300, penteMoyPct: 9 }, { id: 'c', distanceM: 5000, penteMoyPct: 1 }, { id: 'd', distanceM: 900, penteMoyPct: 5 }],
  [{ segmentId: 'a', dureeS: 900 }, { segmentId: 'a', dureeS: 800 }, { segmentId: 'a', dureeS: 100, virtuel: true }, { segmentId: 'b', dureeS: 60 }, { segmentId: 'c', dureeS: 600 }]);
egal('montées retenues : a seulement, record 800 s (pas le virtuel)', m.map((x) => [x.segment.id, x.record.dureeS]), [['a', 800]]);

const pe = poidsEtEntrainement([{ j: '2026-03-03', kg: 98 }, { j: '2026-03-10', kg: 96 }], [{ debut: t(2026, 3, 4), v: 2 }, { debut: t(2026, 3, 5), v: 3 }, { debut: t(2026, 3, 11), v: 1 }], (s) => s.v, t(2026, 2, 25), t(2026, 3, 18));
egal('semaines du lundi : 4, sommes 0 / 5 / 1 / 0', [pe.type, pe.periodes.map((x) => x.valeur)], ['semaine', [0, 5, 1, 0]]);
egal('poids : rien avant la première pesée ni après la dernière', pe.periodes.map((x) => x.kg != null), [false, true, true, false]);
egal('au-delà de 2 ans : par mois', poidsEtEntrainement(p, [], () => 0, t(2023, 1, 1), t(2026, 3, 1)).type, 'mois');

// Objectif : 100 kg au 1er janvier -> 90 kg au 31 décembre
const pesees = [{ j: '2025-12-31', kg: 100 }, { j: '2026-01-01', kg: 100 }, { j: '2026-07-02', kg: 94 }];
const obj = { type: 'poids', periode: 'annee', cible: 90 };
const mi = t(2026, 7, 2, 12);
let a = avancementObjectif(obj, [], mi, { pesees });
proche('objectif : 6 kg sur 10', a.part, 0.6, 0.001);
proche('prévu à mi-année : 95 kg', a.attendu, 95, 0.05);
egal('en avance (94 < 95)', [etatAvancement(a), a.ecart > 0.9, valeurObjectif('poids', a.reste)], ['avance', true, '4,0 kg']);
a = avancementObjectif(obj, [], t(2026, 12, 1), { pesees });
egal('94 kg le 1er décembre : en retard', etatAvancement(a), 'retard');
a = avancementObjectif({ ...obj, cible: 94 }, [], mi, { pesees });
egal('cible atteinte', [etatAvancement(a), a.part, a.reste], ['atteint', 1, 0]);
a = avancementObjectif({ ...obj, cible: 105 }, [], mi, { pesees });
egal('prise de poids voulue : 94 pour 105 = en retard, pas de part négative', [etatAvancement(a), a.part], ['retard', 0]);
a = avancementObjectif(obj, [], mi, { pesees: [], poidsKg: 96 });
egal('sans pesée : départ au poids de Profil', [a.fait, a.nbPesees, a.part], [96, 0, 0]);
a = avancementObjectif(obj, [], mi, { pesees: [{ j: '2026-06-01', kg: 95 }] });
egal('première pesée en cours de période : la ligne part de là', jourDe(a.departMs), '2026-06-01');
const c = courbeObjectif(obj, [], mi, { pesees });
egal('courbe : de 100 à 90, réel fini à 94', [c.objectif.map((x) => x.v), c.reel[0].v, c.reel.at(-1).v], [[100, 90], 100, 94]);
egal('courbe : rien avant le départ', valeurCourbe(courbeObjectif(obj, [], mi, { pesees: [{ j: '2026-06-01', kg: 95 }] }).objectif, t(2026, 2, 1)), null);
egal('accueil : anneau du poids', /Poids<\/span>[\s\S]*<b>94,0<\/b> \/ 90,0 kg/.test(htmlBandeauObjectifs([obj], [], { ftpW: 200, poidsKg: 94, pesees }, mi)), true);

egal('récap : 100 -> 94', bilanPoids(pesees, t(2026, 1, 1, 0), t(2027, 1, 1, 0)), { debutKg: 100, finKg: 94, ecartKg: -6, miniKg: 94, n: 2 });
egal('récap : une seule pesée = rien', bilanPoids([{ j: '2026-05-01', kg: 95 }], t(2026, 1, 1, 0), t(2027, 1, 1, 0)), null);
const s1 = { id: 'x', debut: t(2026, 5, 1), dureeChronoS: 3600, distanceM: 1000, sport: 2 };
egal('écran poids seulement avec des pesées', [ecransRecap(bilanAnnee([s1], 2026, { pesees })).includes('poids'), ecransRecap(bilanAnnee([s1], 2026)).includes('poids')], [true, false]);

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
