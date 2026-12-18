// Tests de la page Progrès : bilans par période, forme / fatigue, records.
// Valeurs connues d'avance. Lancer : TZ=Europe/Paris node tests/test-stats.mjs
// (les semaines et les mois se comptent en heure locale)
import { bilanPeriodes, formeFatigue, etatFraicheur, records, debutPeriode, avancementObjectif, ftpApresSortie, historiqueFtp, courbeObjectif, valeurCourbe, reperesPeriode } from '../js/stats.js';

process.env.TZ = process.env.TZ || 'Europe/Paris';
let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};
const proche = (nom, obtenu, attendu, tol) => {
  const ok = Math.abs(obtenu - attendu) <= tol;
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${obtenu}, attendu ${attendu} ± ${tol}`}`);
  if (!ok) echecs++;
};
const date = (a, m, j, h = 10) => new Date(a, m - 1, j, h).getTime();

// Périodes : le mercredi 4 nov. 2026 est dans la semaine du lundi 2 nov.
egal('début de semaine (lundi)', new Date(debutPeriode(date(2026, 11, 4), 'semaine')).toDateString(), new Date(2026, 10, 2).toDateString());
egal('début de semaine un dimanche', new Date(debutPeriode(date(2026, 11, 8), 'semaine')).toDateString(), new Date(2026, 10, 2).toDateString());
egal('début de mois', new Date(debutPeriode(date(2026, 11, 4), 'mois')).toDateString(), new Date(2026, 10, 1).toDateString());

const sorties = [
  { debut: date(2026, 11, 2), distanceM: 40000, dureeChronoS: 5400, denivelePosM: 500 }, // lundi, semaine en cours
  { debut: date(2026, 11, 3), distanceM: 20000, dureeChronoS: 2700, denivelePosM: 100 },
  { debut: date(2026, 11, 1, 23), distanceM: 30000, dureeChronoS: 3600, denivelePosM: 300 }, // dimanche 23 h : semaine d'avant
  { debut: date(2026, 10, 12), distanceM: 15600, dureeChronoS: 3480, denivelePosM: 323 },
  { debut: date(2025, 6, 1), distanceM: 30000, dureeChronoS: 3600, denivelePosM: 400 },
];
const maintenant = date(2026, 11, 4, 18);
const semaines = bilanPeriodes(sorties, 'semaine', 12, maintenant);
egal('12 semaines', semaines.length, 12);
const derniere = semaines[11];
egal('semaine en cours : 2 sorties, 60 km, 2 h 15, 600 m', [derniere.n, derniere.distanceM, derniere.dureeS, derniere.denivelePosM], [2, 60000, 8100, 600]);
egal('semaine d\'avant : la sortie du dimanche 23 h', [semaines[10].n, semaines[10].distanceM], [1, 30000]);
const mois = bilanPeriodes(sorties, 'mois', 12, maintenant);
egal('novembre : 2 sorties ; octobre : 1 (le 1er nov. est en novembre)', [mois[11].n, mois[10].n, mois[11].distanceM], [3, 1, 90000]);
egal('juin 2025 hors des 12 derniers mois', mois.reduce((a, p) => a + p.n, 0), 4);
const annees = bilanPeriodes(sorties, 'annee', 0, maintenant);
egal('années depuis la première sortie', annees.map((p) => [new Date(p.debut).getFullYear(), p.n]), [[2025, 1], [2026, 4]]);

// Forme / fatigue : 100 TSS chaque jour pendant 42 jours
// (NP 200 W, FTP 200 W, 1 h -> IF 1, TSS 100)
const jour0 = date(2026, 9, 1, 9);
const quotidien = Array.from({ length: 42 }, (_, i) => ({ debut: jour0 + i * 86400000, puissanceNormW: 200, dureeChronoS: 3600 }));
const ff = formeFatigue(quotidien, 200, jour0 + 41 * 86400000);
egal('42 jours calculés', ff.length, 42);
egal('TSS du jour', ff[0].tss, 100);
// CTL après n jours de charge constante C : C × (1 − (41/42)^n) ; ATL : C × (1 − (6/7)^n)
proche('forme après 42 jours', ff[41].ctl, 100 * (1 - (41 / 42) ** 42), 1e-9);
proche('fatigue après 42 jours', ff[41].atl, 100 * (1 - (6 / 7) ** 42), 1e-9);
proche('fraîcheur = forme − fatigue de la veille', ff[41].tsb, ff[40].ctl - ff[40].atl, 1e-9);
// Repos : la fatigue baisse plus vite que la forme, la fraîcheur remonte
const repos = formeFatigue(quotidien, 200, jour0 + 55 * 86400000);
egal('jours de repos ajoutés', repos.length, 56);
egal('repos : TSS 0', repos[50].tss, 0);
egal('repos : fraîcheur positive après 2 semaines', repos[55].tsb > 0, true);
egal('sorties sans puissance : pas de charge', formeFatigue([{ debut: jour0, dureeChronoS: 3600 }], 200, jour0).map((j) => j.tss), [0]);
egal('états de fraîcheur', [etatFraicheur(30), etatFraicheur(10), etatFraicheur(0), etatFraicheur(-20), etatFraicheur(-40)].map((t) => t.split(' ')[0]),
  ['Très', 'Frais', 'Équilibré', 'Fatigué', 'Très']);

// Records
const avecEfforts = [
  { id: 'a', debut: date(2026, 10, 12), effortsW: { 5: 600, 1200: 230 } },
  { id: 'b', debut: date(2025, 6, 1), effortsW: { 5: 700, 1200: 250 } },
  { id: 'c', debut: date(2026, 11, 1), effortsW: {} },
];
const r = records(avecEfforts, [5, 1200, 3600]);
egal('records de tous les temps', [r[5].w, r[5].sortie.id, r[1200].w, r[3600]], [700, 'b', 250, null]);
const r6 = records(avecEfforts, [5, 1200], date(2026, 9, 1));
egal('records récents', [r6[5].w, r6[1200].sortie.id], [600, 'a']);

// Objectifs : jeudi 5 nov. 2026 à 12 h (Paris) ; semaine du lundi 2 au dimanche 8
const jeudi = new Date(2026, 10, 5, 12).getTime();
const so = [
  { debut: new Date(2026, 10, 3, 9).getTime(), distanceM: 50000, denivelePosM: 600, effortsW: { 1200: 250 } },
  { debut: new Date(2026, 10, 5, 8).getTime(), distanceM: 30000, denivelePosM: 400, effortsW: { 1200: 240 } },
  { debut: new Date(2026, 9, 31, 9).getTime(), distanceM: 40000, denivelePosM: 300 },
  { debut: new Date(2025, 11, 31, 9).getTime(), distanceM: 99000, denivelePosM: 999 },
  { debut: new Date(2026, 10, 6, 9).getTime(), distanceM: 77000 }, // plus tard (pas encore faite)
];
const ds = avancementObjectif({ type: 'distance', periode: 'semaine', cible: 200 }, so, jeudi);
egal('semaine : 80 km faits, 100 attendus à mi-semaine, 20 de retard, reste 120 km, 3,5 jours',
  [ds.fait, Math.round(ds.attendu), Math.round(ds.ecart), ds.reste, ds.joursRestants], [80, 100, -20, 120, 3.5]);
const dm = avancementObjectif({ type: 'denivele', periode: 'mois', cible: 3000 }, so, jeudi);
egal('mois : 1 000 m en novembre (pas le 31 oct.), 15 % du mois écoulé', [dm.fait, Math.round(dm.partEcoulee * 1000) / 1000], [1000, 0.15]);
const da = avancementObjectif({ type: 'distance', periode: 'annee', cible: 5000 }, so, jeudi);
egal('année : 2026 seulement (pas le 31 déc. 2025)', da.fait, 120);
const df = avancementObjectif({ type: 'ftp', periode: 'mois', cible: 250 }, so, jeudi, { ftpW: 230 });
// pas d'effort de 20 min avant novembre : départ = FTP réglée 230 W ; 15 % du mois -> 233 W attendus
egal('FTP : estimée aujourd\'hui (250 W sur 20 min -> 238 W), attendu 233 W depuis la FTP réglée', [df.fait, Math.round(df.attendu), df.reste, df.departFtpW], [238, 233, 12, 230]);
const avant = [...so, { debut: new Date(2026, 9, 20, 9).getTime(), effortsW: { 1200: 220 } }];
egal('FTP : départ = FTP estimée au début du mois (220 W -> 209 W)', avancementObjectif({ type: 'ftp', periode: 'mois', cible: 250 }, avant, jeudi, { ftpW: 230 }).departFtpW, 209);
egal('FTP après chaque sortie : 209 W le 20 oct., 238 W le 3 nov., toujours 238 W le 5 nov. (240 W < 250 W)',
  [ftpApresSortie(avant[5], avant).ftpW, ftpApresSortie(so[0], avant).ftpW, ftpApresSortie(so[1], avant).ftpW], [209, 238, 238]);

// Musculation : séances et temps (la liste donnée ne contient que les séances)
const muscu = [
  { debut: new Date(2026, 10, 2, 18).getTime(), dureeChronoS: 2100 }, // 35 min, lundi
  { debut: new Date(2026, 10, 4, 18).getTime(), dureeChronoS: 1800 }, // 30 min, mercredi
  { debut: new Date(2026, 9, 28, 18).getTime(), dureeChronoS: 3600 }, // octobre
  { debut: new Date(2026, 10, 6, 18).getTime(), dureeChronoS: 3600 }, // pas encore faite
];
const ms = avancementObjectif({ type: 'seances', periode: 'semaine', cible: 3 }, muscu, jeudi);
egal('séances de la semaine : 2 faites sur 3, 1,5 attendues à mi-semaine, reste 1', [ms.fait, ms.attendu, ms.reste, Math.round(ms.part * 100)], [2, 1.5, 1, 67]);
const mm = avancementObjectif({ type: 'seances', periode: 'mois', cible: 10 }, muscu, jeudi);
egal('séances du mois : 2 en novembre (pas celle d\'octobre)', mm.fait, 2);
const mt = avancementObjectif({ type: 'tempsmuscu', periode: 'semaine', cible: 2 }, muscu, jeudi);
proche('temps de muscu de la semaine : 65 min = 1,083 h sur 2 h', mt.fait, 65 / 60, 0.001);
egal('temps de muscu : 54 % de l\'objectif, 1 h attendue à mi-semaine', [Math.round(mt.part * 100), mt.attendu], [54, 1]);

// Avec le chien : marche, rando, course dehors cochées, et les balades du chien
{
  const { sortiesObjectif, valeurObjectif } = await import('../js/objectifs.js');
  const { peutAvoirChien, avecLeChien } = await import('../js/sortie.js');
  const j = (jour, h = 10) => new Date(2026, 10, jour, h).getTime();
  const sorties = [
    { id: 'm', sport: 11, nomSport: 'Marche', avecChien: true, debut: j(2), dureeChronoS: 3600, distanceM: 4500, denivelePosM: 50 },
    { id: 'r', sport: 17, nomSport: 'Randonnée', avecChien: true, debut: j(3), dureeChronoS: 7200, distanceM: 9000, denivelePosM: 400 },
    { id: 'b', sport: 11, nomSport: 'Balade du chien', debut: j(4), dureeChronoS: 1800, distanceM: 2000, denivelePosM: 10 },
    { id: 'c', sport: 1, sousSport: 0, nomSport: 'Course à pied', debut: j(4, 18), dureeChronoS: 1800, distanceM: 6000, denivelePosM: 20 }, // sans le chien
    { id: 't', sport: 1, sousSport: 1, nomSport: 'Tapis de course', avecChien: true, debut: j(4, 19), dureeChronoS: 1800, distanceM: 5000 }, // tapis : ne compte pas
    { id: 'v', sport: 2, nomSport: 'Vélo', avecChien: true, debut: j(4, 8), dureeChronoS: 3600, distanceM: 30000, denivelePosM: 300 }, // coche restée après un changement de type
    { id: 'o', sport: 11, nomSport: 'Marche', avecChien: true, debut: j(28 - 31, 10), dureeChronoS: 3600, distanceM: 5000 }, // octobre
  ];
  egal('coche proposée : marche, rando, course, trail ; pas le tapis, le vélo, la muscu',
    [{ sport: 11 }, { sport: 17 }, { sport: 1, sousSport: 0 }, { sport: 1, sousSport: 3 }, { sport: 1, sousSport: 1 }, { sport: 2 }, { sport: 10, sousSport: 20 }].map(peutAvoirChien),
    [true, true, true, true, false, false, false]);
  egal('sorties avec le chien : cochées à pied dehors + balade du chien', sorties.filter(avecLeChien).map((s) => s.id), ['m', 'r', 'b', 'o']);
  egal('objectif chien : mêmes sorties', sortiesObjectif('chiendistance', sorties).map((s) => s.id), ['m', 'r', 'b', 'o']);
  const d = avancementObjectif({ type: 'chiendistance', periode: 'semaine', cible: 30 }, sortiesObjectif('chiendistance', sorties), jeudi);
  egal('distance avec le chien de la semaine : 4,5 + 9 + 2 = 15,5 km sur 30, 15 attendus à mi-semaine', [d.fait, d.attendu, d.reste], [15.5, 15, 14.5]);
  const dp = avancementObjectif({ type: 'chiendenivele', periode: 'mois', cible: 1000 }, sortiesObjectif('chiendenivele', sorties), jeudi);
  egal('dénivelé avec le chien du mois : 460 m (pas octobre)', dp.fait, 460);
  const tp = avancementObjectif({ type: 'chientemps', periode: 'annee', cible: 100 }, sortiesObjectif('chientemps', sorties), jeudi);
  egal('temps avec le chien de l\'année : 1 + 2 + 0,5 + 1 = 4,5 h', tp.fait, 4.5);
  egal('valeurs affichées', [valeurObjectif('chiendistance', 15.5), valeurObjectif('chiendenivele', 460), valeurObjectif('chientemps', 4.5)], ['15,5 km', '460 m', '4 h 30']);
  const c = courbeObjectif({ type: 'chiendistance', periode: 'semaine', cible: 30 }, sortiesObjectif('chiendistance', sorties), jeudi);
  egal('courbe du chien : cumul 15,5 km, 3 sorties', [c.reel[c.reel.length - 1].v, c.totaux.n], [15.5, 3]);
}

// Couleur de l'anneau : doré si atteint ou dépassé, vert en avance (ou pile dans le rythme), rouge en retard
const { etatAvancement } = await import('../js/objectifs.js');
egal('anneau : retard / avance / pile dans le rythme / atteint', [
  etatAvancement(ds), etatAvancement({ fait: 120, cible: 200, ecart: 20 }), etatAvancement({ fait: 99.5, cible: 200, ecart: -0.5 }), etatAvancement({ fait: 210, cible: 200, ecart: -5 }),
], ['retard', 'avance', 'avance', 'atteint']);
egal('anneau : objectif égalé = doré', etatAvancement({ fait: 200, cible: 200, ecart: 0 }), 'atteint');

// Historique de la FTP estimée : un point par sortie avec un 20 min, 95 % du meilleur 20 min
// des 6 semaines qui finissent avec la sortie (les anciennes sorties comptent à leur date)
const h = (id, j, p20, extra = {}) => ({ id, debut: date(2026, 1, j), dureeChronoS: 3600, effortsW: p20 ? { 1200: p20 } : {}, ...extra });
const histo = historiqueFtp([
  h('c', 40, 240), h('a', 1, 200), h('sans', 10, 0), h('b', 20, 260), h('d', 41, 0),
].map((s) => ({ ...s, debut: s.id === 'c' ? date(2026, 3, 1) : s.id === 'd' ? date(2026, 3, 2) : s.debut })));
egal('historique FTP : un point par sortie avec 20 min (sans 20 min = pas de point), sortie du meilleur effort', histo.map((p) => p.sortie.id), ['a', 'b', 'b']);
egal('historique FTP : 95 % du meilleur 20 min de la fenêtre', histo.map((p) => p.ftpW), [190, 247, 247]);
egal('historique FTP : 1er mars = 40 jours après le 20 janvier, 260 W encore dans les 42 j', histo[2].puissance20W, 260);
egal('historique FTP : un effort sorti de la fenêtre ne compte plus', historiqueFtp([h('x', 1, 300), { ...h('y', 1, 200), debut: date(2026, 4, 1) }]).map((p) => p.ftpW), [285, 190]);
egal('historique FTP : aucun effort = vide', historiqueFtp([h('z', 1, 0)]), []);

// Vélo virtuel : un workout n'ajoute que son temps aux bilans (pas de distance ni de dénivelé)
const moisVirtuel = bilanPeriodes([
  { debut: date(2026, 11, 3), distanceM: 40000, dureeChronoS: 5400, denivelePosM: 500, sport: 2, sousSport: 7 },
  { debut: date(2026, 11, 4), distanceM: 25000, dureeChronoS: 3600, denivelePosM: 200, sport: 2, sousSport: 6 }, // workout
  { debut: date(2026, 11, 5), distanceM: 20000, dureeChronoS: 3000, denivelePosM: 100, sport: 2, sousSport: 58, modeVirtuel: 'parcours' },
], 'mois', 1, date(2026, 11, 10)).pop();
egal('bilan : workout = temps seulement, parcours virtuel compté', [moisVirtuel.n, moisVirtuel.distanceM, moisVirtuel.dureeS, moisVirtuel.denivelePosM], [3, 60000, 12000, 600]);
const objVirtuel = avancementObjectif({ type: 'distance', periode: 'mois', cible: 100 }, [
  { debut: date(2026, 11, 3), distanceM: 40000, sport: 2, sousSport: 7 }, { debut: date(2026, 11, 4), distanceM: 25000, sport: 2, sousSport: 6 },
], date(2026, 11, 10));
egal('objectif distance : le workout virtuel n\'ajoute rien', objVirtuel.fait, 40);

// Courbe d'un objectif : cumul réel et ligne droite à tenir
{
  const maint = date(2026, 11, 10);
  const velo = (j, km, h = 9) => ({ debut: date(2026, 11, j, h), distanceM: km * 1000, dureeChronoS: 3600, denivelePosM: km * 10, sport: 2, sousSport: 7 });
  const c = courbeObjectif({ type: 'distance', periode: 'mois', cible: 300 }, [velo(2, 40), velo(2, 20, 15), velo(6, 50), { ...velo(1, 99), debut: date(2026, 10, 30) }], maint);
  egal('courbe : début au 1er novembre, 30 jours', [new Date(c.debutMs).getDate(), Math.round((c.finMs - c.debutMs) / 86400000)], [1, 30]);
  egal('courbe : objectif = droite de 0 à 300', [c.objectif[0].v, c.objectif[1].v], [0, 300]);
  egal('courbe : cumul final 110 km (la sortie d\'octobre ne compte pas)', c.reel[c.reel.length - 1].v, 110);
  egal('courbe : deux sorties le 2 = un palier de 60 km', valeurCourbe(c.reel, date(2026, 11, 3, 0)), 60);
  egal('courbe : plat entre deux sorties (4 nov. = 60 km)', valeurCourbe(c.reel, date(2026, 11, 4, 12)), 60);
  egal('courbe : sorties, temps, km, D+ de la période', [c.totaux.n, c.totaux.dureeS, c.totaux.distanceM, c.totaux.denivelePosM], [3, 10800, 110000, 1100]);
  egal('courbe : monotone', c.reel.every((p, i) => i === 0 || (p.v >= c.reel[i - 1].v && p.t >= c.reel[i - 1].t)), true);
  const virtuel = courbeObjectif({ type: 'distance', periode: 'mois', cible: 300 }, [velo(2, 40), { ...velo(3, 25), sousSport: 6 }], maint);
  egal('courbe : un workout virtuel n\'ajoute pas de km (seuls les vélos dehors comptent, filtrés en amont)', virtuel.reel[virtuel.reel.length - 1].v, 40);
  egal('valeur hors période : null', valeurCourbe(c.reel, date(2026, 12, 20)), null);
  const an = reperesPeriode(date(2026, 1, 1, 0), date(2027, 1, 1, 0), 'annee');
  egal('repères de l\'année : 12 traits, 4 étiquettes (janv., avr., juil., oct.)', [an.traits.length, an.etiquettes.map((e) => e.texte)], [12, ['janv.', 'avr.', 'juil.', 'oct.']]);
  egal('repères du mois : 30 traits, étiquettes 1, 8, 15, 22, 29', [reperesPeriode(c.debutMs, c.finMs, 'mois').traits.length, reperesPeriode(c.debutMs, c.finMs, 'mois').etiquettes.map((e) => e.texte)], [30, ['1', '8', '15', '22', '29']]);
  egal('repères de la semaine : 7 jours', reperesPeriode(date(2026, 11, 9, 0), date(2026, 11, 16, 0), 'semaine').etiquettes.map((e) => e.texte), ['L', 'M', 'M', 'J', 'V', 'S', 'D']);
  // FTP : de la FTP du début de la période à l'objectif, courbe = FTP estimée après chaque sortie
  const ftp = courbeObjectif({ type: 'ftp', periode: 'annee', cible: 260 }, [
    { id: 'a', debut: date(2025, 12, 20), dureeChronoS: 3600, effortsW: { 1200: 220 } },
    { id: 'b', debut: date(2026, 3, 1), dureeChronoS: 3600, effortsW: { 1200: 240 } },
    { id: 'c', debut: date(2026, 9, 1), dureeChronoS: 3600, effortsW: { 1200: 250 } },
  ], maint, { ftpW: 200 });
  egal('courbe FTP : départ 209 W (95 % de 220), objectif 260 W en fin d\'année', [ftp.objectif[0].v, ftp.objectif[1].v], [209, 260]);
  egal('courbe FTP : points 209 (début), 228, 238', ftp.reel.slice(0, 3).map((p) => p.v), [209, 228, 238]);
}

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
