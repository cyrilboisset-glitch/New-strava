// Carrés explorés (comme StatHunter) : tuiles, carré maximum, cluster, chez moi, premier toucher
import {
  numeroTuile, tuileDe, cleTuile, tuilesDuTrace, tuilesVisitees, statsCarres, boiteTuiles, departHabituel, pointsApresToucher,
} from '../js/carres.js';

let echecs = 0;
const verifie = (nom, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` ${detail}`}`); if (!ok) echecs++; };

// 1. Numéro de tuile connu : Grenoble (45,188 ; 5,725) = tuile 16/… au zoom 14 -> x 8481, y 5900 (calcul OSM)
const [tx, ty] = numeroTuile(45.188, 5.725);
const xRef = Math.floor(((5.725 + 180) / 360) * 2 ** 14);
const yRef = Math.floor(((1 - Math.log(Math.tan((45.188 * Math.PI) / 180) + 1 / Math.cos((45.188 * Math.PI) / 180)) / Math.PI) / 2) * 2 ** 14);
verifie('numéro de tuile = formule OpenStreetMap', tx === xRef && ty === yRef, `${tx},${ty} vs ${xRef},${yRef}`);

// 2. Boîte d'une tuile : contient le point, ~1,5 km de large
const [[nord, ouest], [sud, est]] = boiteTuiles(tx, ty);
verifie('la boîte contient le point', nord > 45.188 && sud < 45.188 && ouest < 5.725 && est > 5.725);
const largeurKm = (est - ouest) * 111.195 * Math.cos((45.188 * Math.PI) / 180);
verifie('tuile de 1,5 à 1,9 km de large', largeurKm > 1.5 && largeurKm < 1.9, String(largeurKm));

// 3. Interpolation : deux points à ~10 km sur une ligne est-ouest -> toutes les tuiles entre
const ligne = tuilesDuTrace([[45.188, 5.6], [45.188, 5.72]]);
const [x1] = numeroTuile(45.188, 5.6); const [x2] = numeroTuile(45.188, 5.72);
verifie('segment droit : aucune tuile sautée', ligne.size === x2 - x1 + 1, `${ligne.size} vs ${x2 - x1 + 1}`);
// saut absurde (> 60 km) : seulement les deux extrémités
const saut = tuilesDuTrace([[45, 5], [46.5, 5]]);
verifie('saut de GPS ignoré', saut.size === 2, String(saut.size));

// 4. Carré maximum et cluster sur une grille fabriquée
const grille = new Set();
const ajoute = (x, y) => grille.add(cleTuile(x, y));
for (let x = 100; x < 104; x++) for (let y = 200; y < 203; y++) ajoute(x, y); // bloc 4 × 3
for (let x = 100; x < 105; x++) ajoute(x, 203); // une ligne de 5 sous le bloc : bloc 4 × 4 + 1
ajoute(500, 500); ajoute(501, 500); // un îlot de 2
ajoute(110, 210); ajoute(111, 211); // deux tuiles en diagonale : pas voisines par un côté
let s = statsCarres(grille);
verifie('nombre de tuiles', s.nb === 4 * 3 + 5 + 2 + 2, String(s.nb));
verifie('carré maximum 4 × 4', s.carre.cote === 4 && s.carre.x0 === 100 && s.carre.y0 === 200, JSON.stringify(s.carre));
verifie('cluster = bloc + ligne (17)', s.cluster === 17, String(s.cluster));
s = statsCarres(new Set());
verifie('aucune tuile : tout à zéro', s.nb === 0 && s.carre.cote === 0 && s.cluster === 0);
const un = new Set([cleTuile(7, 7)]);
verifie('une tuile : carré 1, cluster 1', statsCarres(un).carre.cote === 1 && statsCarres(un).cluster === 1);

// 5. Sorties : sans trace, sans trace utile et workout virtuel exclus
const boucle = [[45.188, 5.725], [45.2, 5.74], [45.19, 5.76]];
const sorties = [
  { id: 'a', trace: boucle },
  { id: 'b', trace: [[45.188, 5.725]] },
  { id: 'c', trace: boucle.map(([la, lo]) => [la + 1, lo]), sport: 2, sousSport: 6 }, // home trainer, workout par défaut
  { id: 'd', trace: boucle.map(([la, lo]) => [la - 1, lo]), sansTrace: true },
];
const vues = tuilesVisitees(sorties);
verifie('seule la sortie avec une vraie trace compte', vues.size === tuilesDuTrace(boucle).size && vues.has(tuileDe(45.188, 5.725)) && !vues.has(tuileDe(46.188, 5.725)));

// 6. Départ habituel
const dep = departHabituel([
  { trace: [[45.18801, 5.72501], [45.3, 5.8]] }, { trace: [[45.18809, 5.72493], [45.3, 5.8]] },
  { trace: [[44.0, 4.0], [44.1, 4.1]] },
]);
verifie('départ habituel = le plus fréquent', dep && dep.nb === 2 && Math.abs(dep.lat - 45.18805) < 1e-4 && Math.abs(dep.lon - 5.725) < 1e-4, JSON.stringify(dep));
verifie('aucune sortie : pas de départ habituel', departHabituel([]) === null);

// 7. Premier toucher : depuis chez moi si la tuile est nouvelle
const maison = { lat: 45.188, lon: 5.725 };
const deja = new Set([tuileDe(45.2, 5.74)]);
let r = pointsApresToucher([], [45.3, 5.9], maison, deja);
verifie('tuile jamais vue : départ chez moi', r.depuisDomicile && r.points.length === 2 && r.points[0][0] === 45.188 && r.points[1][0] === 45.3);
r = pointsApresToucher([], [45.2, 5.74], maison, deja);
verifie('tuile déjà vue : le point touché est le départ', !r.depuisDomicile && r.points.length === 1);
r = pointsApresToucher([[45.1, 5.7]], [45.3, 5.9], maison, deja);
verifie('tracé déjà commencé : on ajoute seulement', !r.depuisDomicile && r.points.length === 2 && r.points[0][0] === 45.1);
r = pointsApresToucher([], [45.3, 5.9], null, deja);
verifie('« chez moi » pas défini : rien de spécial', !r.depuisDomicile && r.points.length === 1);
r = pointsApresToucher([], [45.1885, 5.7255], maison, new Set());
verifie('toucher dans la tuile de chez moi : pas de doublon', !r.depuisDomicile && r.points.length === 1);

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon');
process.exit(echecs ? 1 : 0);
