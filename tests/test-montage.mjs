// Réalisateur de vidéos : tailles, périodes, bilan, scénario automatique, durées, édition manuelle
import {
  FORMATS_VIDEO, tailleVideo, bornes, periodesProposees, bilanPeriode, creerScenario, ajusterDurees, dureeTotale,
  positionScene, opaciteScene, deplacer, changerDuree, photosAuto, nomFichierVideo, FADE_S, DUREE_MIN_S, DUREE_MAX_S,
} from '../js/montage.js';

let echecs = 0;
const verifie = (nom, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` ${detail}`}`); if (!ok) echecs++; };
const ms = (a, m, j, h = 9) => new Date(a, m - 1, j, h).getTime();

// 1. Tailles : toujours paires, 720 = 2/3 de 1080
const t720 = tailleVideo('reel', 'standard'); const t1080 = tailleVideo('reel', 'haute'); const tp = tailleVideo('paysage', 'standard');
verifie('reel 1080 × 1920', t1080.l === 1080 && t1080.h === 1920);
verifie('reel standard 720 × 1280', t720.l === 720 && t720.h === 1280, JSON.stringify(t720));
verifie('YouTube standard 1280 × 720', tp.l === 1280 && tp.h === 720, JSON.stringify(tp));
verifie('formats : dimensions paires', Object.keys(FORMATS_VIDEO).every((f) => ['standard', 'haute'].every((q) => tailleVideo(f, q).l % 2 === 0 && tailleVideo(f, q).h % 2 === 0)));

// 2. Périodes (TZ Europe/Paris) : semaine du lundi au dimanche
const sem = bornes('semaine', ms(2026, 11, 5)); // jeudi 5 nov. 2026
verifie('semaine : du lundi 2 au lundi 9 nov.', new Date(sem.debutMs).getDate() === 2 && new Date(sem.finMs).getDate() === 9 && new Date(sem.debutMs).getDay() === 1, JSON.stringify(sem));
verifie('semaine : titre', /^Semaine du 2 au 8 novembre$/.test(sem.titre), sem.titre);
const sem2 = bornes('semaine', ms(2026, 10, 29)); // chevauche deux mois
verifie('semaine à cheval sur deux mois', /^Semaine du 26 octobre au 1 novembre$/.test(sem2.titre), sem2.titre);
const mois = bornes('mois', ms(2026, 2, 14));
verifie('mois : février 2026 = 28 jours', Math.round((mois.finMs - mois.debutMs) / 864e5) === 28 && mois.titre === 'Février' && mois.sousTitre === '2026', JSON.stringify(mois));
const an = bornes('annee', ms(2026, 6, 1));
verifie('année : 2026', an.titre === '2026' && new Date(an.finMs).getFullYear() === 2027);

// 3. Périodes proposées : seulement celles avec des sorties, la plus récente d'abord
const sorties = [
  { id: 'a', debut: ms(2026, 11, 3), dureeChronoS: 3600, distanceM: 30000, denivelePosM: 300, sport: 2, sousSport: 7, nomSport: 'Vélo', trace: [[45, 5], [45.1, 5.1]], photos: [{ id: 'photo:a:1' }, { id: 'photo:a:2' }, { id: 'photo:a:3' }] },
  { id: 'b', debut: ms(2026, 11, 5), dureeChronoS: 7200, distanceM: 80000, denivelePosM: 900, sport: 2, sousSport: 7, nomSport: 'Vélo', trace: [[45, 5], [45.3, 5.4]], photos: [] },
  { id: 'c', debut: ms(2026, 10, 20), dureeChronoS: 1800, distanceM: 5000, denivelePosM: 20, sport: 1, nomSport: 'Course', trace: [[45, 5], [45.01, 5.01]], photos: [] },
  { id: 'd', debut: ms(2025, 3, 1), dureeChronoS: 1800, distanceM: 10000, denivelePosM: 50, sport: 2, sousSport: 7, nomSport: 'Vélo', trace: [], photos: [] },
];
const ps = periodesProposees(sorties, 'mois');
verifie('mois proposés : nov. 2026, oct. 2026, mars 2025', ps.length === 3 && ps[0].n === 2 && /Novembre 2026/.test(ps[0].titre) && /Mars 2025/.test(ps[2].titre), JSON.stringify(ps));
verifie('années proposées', periodesProposees(sorties, 'annee').length === 2);

// 4. Bilan de la semaine du 2 nov.
const listeSem = sorties.filter((s) => s.debut >= sem.debutMs && s.debut < sem.finMs);
const bil = bilanPeriode(listeSem, sem, { recordsSegments: new Map([['b', 2]]) });
verifie('bilan : 2 sorties, 110 km, 3 h, 1 200 m', bil.n === 2 && bil.distanceM === 110000 && bil.dureeS === 10800 && bil.deniveleM === 1200, JSON.stringify([bil.n, bil.distanceM, bil.dureeS, bil.deniveleM]));
verifie('bilan : 7 barres, mardi et jeudi', bil.barres.length === 7 && bil.barres[1].dureeS === 3600 && bil.barres[3].dureeS === 7200 && bil.barres[0].dureeS === 0, JSON.stringify(bil.barres.map((b) => b.dureeS)));
verifie('bilan : jours actifs, plus longue sortie, records', bil.joursActifs === 2 && bil.plusLongue.id === 'b' && bil.records === 2);
const bilAn = bilanPeriode(sorties.filter((s) => s.debut >= an.debutMs && s.debut < an.finMs), an);
verifie('bilan année : 12 barres (mois)', bilAn.barres.length === 12 && bilAn.barres[9].dureeS === 1800 && bilAn.barres[10].dureeS === 10800);
const bilMois = bilanPeriode(listeSem, mois);
verifie('bilan mois : une barre par jour du mois', bilMois.barres.length === 28);

// 5. Scénario automatique d'une semaine : durée visée respectée
const sc30 = creerScenario({ type: 'semaine', borne: sem, liste: listeSem, recordsSegments: new Map([['b', 2]]), dureeCibleS: 30 });
const types = sc30.filter((s) => s.actif).map((s) => s.type);
verifie('scénario : titre d\'abord, fin en dernier', types[0] === 'intro' && types.at(-1) === 'outro', types.join(','));
verifie('scénario semaine : carte, chiffres, jours, plus longue, records, photos', ['carte', 'chiffres', 'jours', 'plusLongue', 'records', 'photo'].every((t) => types.includes(t)), types.join(','));
verifie('scénario : 2 photos (2 par sortie au plus)', types.filter((t) => t === 'photo').length === 2);
verifie('scénario : durée visée à 15 % près', Math.abs(dureeTotale(sc30) - 30) <= 4.5, String(dureeTotale(sc30)));
verifie('chaque scène entre 2 et 12 s', sc30.filter((s) => s.actif).every((s) => s.dureeS >= DUREE_MIN_S && s.dureeS <= DUREE_MAX_S));
const sc15 = creerScenario({ type: 'semaine', borne: sem, liste: listeSem, recordsSegments: new Map([['b', 2]]), dureeCibleS: 15 });
verifie('15 s : des scènes secondaires retirées, titre et fin gardés', sc15.filter((s) => s.actif).length < sc30.filter((s) => s.actif).length && sc15[0].actif && sc15.at(-1).actif && dureeTotale(sc15) <= 20, `${sc15.filter((s) => s.actif).length} scènes, ${dureeTotale(sc15)} s`);
verifie('les scènes retirées restent dans la liste (désactivées)', sc15.length === sc30.length);
const sc60 = creerScenario({ type: 'semaine', borne: sem, liste: listeSem, recordsSegments: new Map([['b', 2]]), dureeCibleS: 60 });
verifie('60 s : plafonné par le contenu (12 s par scène au plus)', dureeTotale(sc60) > dureeTotale(sc30) && sc60.filter((s) => s.actif).every((s) => s.dureeS <= DUREE_MAX_S));

// 6. Scénario d'une sortie
const un = creerScenario({ type: 'sortie', borne: bornes('sortie', sorties[0].debut), liste: [sorties[0]], sortie: sorties[0], traceDetaillee: [[45, 5], [45.05, 5.05], [45.1, 5.1]], dureeCibleS: 30 });
const tu = un.filter((s) => s.actif).map((s) => s.type);
verifie('une sortie : titre, carte, chiffres, photos, fin', tu[0] === 'intro' && tu.includes('carte') && tu.includes('chiffres') && tu.filter((t) => t === 'photo').length === 3 && tu.at(-1) === 'outro', tu.join(','));
verifie('une sortie : la carte prend la trace détaillée', un.find((s) => s.type === 'carte').traces[0].length === 3);
verifie('une sortie : chiffres distance / temps / dénivelé', ['Distance', 'Temps', 'Dénivelé'].every((l) => un.find((s) => s.type === 'chiffres').items.some((x) => x.label === l)));
verifie('une sortie : pas de scène « jours » ni « sports »', !tu.includes('jours') && !tu.includes('sports'));

// 7. Période sans sortie : le titre seul
const vide = creerScenario({ type: 'mois', borne: bornes('mois', ms(2024, 1, 10)), liste: [] });
verifie('période vide : une seule scène (titre)', vide.length === 1 && vide[0].type === 'intro');

// 8. Position dans le temps et fondus
const pos0 = positionScene(sc30, 0);
verifie('t = 0 : première scène', pos0.i === 0 && pos0.scene.type === 'intro' && pos0.p === 0);
const total = dureeTotale(sc30);
const posFin = positionScene(sc30, total + 5);
verifie('après la fin : dernière scène à 100 %', posFin.scene.type === 'outro' && posFin.p === 1);
const intro = sc30[0];
const posMilieu = positionScene(sc30, intro.dureeS + 0.1);
verifie('juste après la première scène : la deuxième', posMilieu.i === 1 && Math.abs(posMilieu.localS - 0.1) < 1e-9);
verifie('fondu : 0 au début, 1 au milieu, 0 à la fin', opaciteScene(0, 4) === 0 && opaciteScene(2, 4) === 1 && opaciteScene(4, 4) === 0 && opaciteScene(0, 4, true) === 1 && Math.abs(opaciteScene(FADE_S / 2, 4) - 0.5) < 1e-9);
const desactivee = sc30.find((s) => s.type === 'jours'); desactivee.actif = false;
verifie('une scène désactivée est sautée', !Array.from({ length: 60 }, (_, k) => positionScene(sc30, k * 0.5).scene.id).includes(desactivee.id));

// 9. Édition manuelle
const ids = sc30.map((s) => s.id);
verifie('déplacer vers le bas', deplacer(sc30, ids[1], 1) && sc30[2].id === ids[1] && sc30[1].id === ids[2]);
verifie('déplacer hors de la liste : refusé', !deplacer(sc30, ids[0], -1) && !deplacer(sc30, sc30.at(-1).id, 1));
const chx = sc30.find((s) => s.type === 'chiffres'); const avant = chx.dureeS;
changerDuree(chx, 1); verifie('durée +1 s', chx.dureeS === avant + 1);
changerDuree(chx, -50); verifie('durée plancher 2 s', chx.dureeS === DUREE_MIN_S);
changerDuree(chx, 50); verifie('durée plafond 12 s', chx.dureeS === DUREE_MAX_S);

// 10. Photos automatiques : réparties, 6 au plus
const beaucoup = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, debut: ms(2026, 5, i + 1), photos: [{ id: `p${i}a` }, { id: `p${i}b` }, { id: `p${i}c` }] }));
const ph = photosAuto(beaucoup);
verifie('photos : 6 au plus, de la première à la dernière sortie', ph.length === 6 && ph[0].sortieId === 's0' && ph.at(-1).sortieId === 's9', JSON.stringify(ph.map((p) => p.photoId)));
verifie('photos : 2 par sortie au plus', new Set(photosAuto([{ id: 'x', debut: 1, photos: [{ id: '1' }, { id: '2' }, { id: '3' }] }]).map((p) => p.photoId)).size === 2);

// 11. Nom de fichier
verifie('nom de fichier sans accent ni espace', nomFichierVideo('mois', { titre: 'Février' }) === 'goatout-mois-fevrier' && nomFichierVideo('sortie', {}, 'Col du Rousset !') === 'goatout-sortie-col-du-rousset');

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon');
process.exit(echecs ? 1 : 0);
