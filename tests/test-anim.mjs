// Animations des blocs de données : choix gardés, tracés SVG, rythme. node tests/test-anim.mjs
import { cleTitre, nettoyerChoix, estAnime, basculerBloc, basculerPage, etatPage, fixerTout, lireChemin, hauteurA, reperes, cumuler, positionA, saut, PAGES_ANIM } from '../js/anim-calc.js';
let echecs = 0; const verif = (nom, ok, info = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${!ok && info !== '' ? ` — ${info}` : ''}`); if (!ok) echecs++; };
const egal = (nom, a, b) => verif(nom, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a)); const proche = (nom, a, b, e = 1e-6) => verif(nom, Math.abs(a - b) <= e, a);

verif('clé sans accent, émoji ni chiffre', cleTitre('🎬 Récapitulatif de l\'année 2026') === 'recapitulatif-de-l-annee', cleTitre('🎬 Récapitulatif de l\'année 2026'));
let c = {};
verif('éteint au départ', estAnime(c, 'progres', 'a') === false && etatPage(c, 'progres', ['a', 'b']) === false);
c = basculerBloc(c, 'progres', 'a'); egal('un bloc allumé', c, { 'progres/a': true });
verif('page partiellement allumée', etatPage(c, 'progres', ['a', 'b']) === 'mixed'); verif('une autre page n\'est pas touchée', estAnime(c, 'sortie', 'a') === false);
c = basculerPage(c, 'progres', ['a', 'b']); egal('toute la page allumée', c, { 'page:progres': true }); verif('un bloc pas encore là est allumé aussi', estAnime(c, 'progres', 'nouveau'));
c = basculerBloc(c, 'progres', 'b'); egal('exception éteinte', c, { 'page:progres': true, 'progres/b': false }); verif('état mixte', etatPage(c, 'progres', ['a', 'b']) === 'mixed');
egal('rallumer efface l\'exception', basculerBloc(c, 'progres', 'b'), { 'page:progres': true });
egal('mixte puis page : tout allumé', basculerPage(c, 'progres', ['a', 'b']), { 'page:progres': true }); egal('tout allumé puis page : tout éteint', basculerPage({ 'page:progres': true, 'sortie/x': true }, 'progres', ['a']), { 'sortie/x': true });
verif('tout partout', PAGES_ANIM.every((p) => estAnime(fixerTout(true), p, 'z'))); egal('rien partout', fixerTout(false), {});
egal('réglage abîmé nettoyé', nettoyerChoix({ 'page:progres': true, 'autre/x': true, 'progres/a': 'oui', 'sortie/b': false }), { 'page:progres': true, 'sortie/b': false }); egal('réglage absent', nettoyerChoix(null), {}); egal('liste refusée', nettoyerChoix([1]), {});

egal('M et L', lireChemin('M0 10L5.5 20L10 -3'), [[0, 10], [5.5, 20], [10, -3]]); egal('trait levé', lireChemin('M0 1L1 2M3 4L5 6'), [[0, 1], [1, 2], null, [3, 4], [5, 6]]);
egal('escalier H V', lireChemin('M0 1H4V7'), [[0, 1], [4, 1], [4, 7]]); egal('vide', lireChemin(''), []);
const l = lireChemin('M0 0L10 100L20 50'); proche('hauteur au milieu', hauteurA(l, 5), 50); proche('hauteur au dernier point', hauteurA(l, 20), 50); proche('hauteur au premier', hauteurA(l, 0), 0); verif('hors de la courbe', hauteurA(l, 21) === null && hauteurA([], 1) === null);
const t = lireChemin('M0 0L1 10L2 20M8 80L9 90L10 100'); proche('avant le trou', hauteurA(t, 1.5), 15); proche('après le trou', hauteurA(t, 9.5), 95);
{ const g = Array.from({ length: 300 }, (_, i) => [i, i * 2]); let ok = true; for (let i = 0; i < 299; i += 0.37) if (Math.abs(hauteurA(g, i) - 2 * i) > 1e-6) ok = false; verif('300 points : exact partout', ok); }
egal('repères : plus haut et dernier', reperes(l), { haut: [0, 0], dernier: [20, 50] });
const carre = [[0, 0], [10, 0], [10, 10]]; const cum = cumuler(carre); egal('position au quart', positionA(carre, cum, 0.25), [5, 0]); egal('position à la fin', positionA(carre, cum, 1), [10, 10]); egal('points confondus', positionA([[1, 1], [1, 1]], [0, 0], 0.5), [1, 1]);
proche('saut : sommet au milieu', saut(0.25, 5, 0.5).haut, 1); verif('saut : dernière barre', saut(99, 5, 0.5).i === 4 && saut(99, 5, 0.5).q === 1);
console.log(echecs ? `${echecs} échec(s)` : '0 échec'); process.exit(echecs ? 1 : 0);
