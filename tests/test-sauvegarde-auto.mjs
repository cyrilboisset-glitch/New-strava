// Tests de la sauvegarde automatique (parties sans navigateur).
// Lancer : node tests/test-sauvegarde-auto.mjs
import { fichiersAEffacer, plusRecente, rappelNecessaire, nomSauvegarde, GARDER, DELAI_RAPPEL_MS } from '../js/sauvegarde-auto.js';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};

const noms = ['goatout-sauvegarde-2026-11-03.zip', 'goatout-sauvegarde-2026-12-01.zip', 'goatout-sauvegarde-2026-11-20.zip', 'goatout-sauvegarde-2026-12-04.zip', 'photos.zip', 'notes.txt', 'goatout-sauvegarde-2026-12-04 (1).zip'];
egal('on garde 3 sauvegardes', GARDER, 3);
egal('à effacer : seulement la plus ancienne de nos sauvegardes datées', fichiersAEffacer(noms), ['goatout-sauvegarde-2026-11-03.zip']);
egal('rien à effacer sous la limite', fichiersAEffacer(['goatout-sauvegarde-2026-12-04.zip', 'goatout-sauvegarde-2026-12-03.zip']), []);
egal('jamais un fichier qui n\'est pas à nous', fichiersAEffacer(['photos.zip', 'mes-sorties.zip', 'goatout-sauvegarde-copie.zip', 'a.zip', 'b.zip']), []);
egal('la plus récente', plusRecente(noms), 'goatout-sauvegarde-2026-12-04.zip');
egal('aucune sauvegarde dans la liste', plusRecente(['photos.zip']), null);
egal('nom du jour', nomSauvegarde(Date.UTC(2026, 11, 5, 10)), 'goatout-sauvegarde-2026-12-05.zip');

const maintenant = Date.UTC(2026, 11, 5, 12);
egal('rappel : des sorties, jamais sauvegardé', rappelNecessaire({ nbSorties: 120, derniereMs: null, maintenantMs: maintenant }), true);
egal('rappel : sauvegarde d\'hier, pas de rappel', rappelNecessaire({ nbSorties: 120, derniereMs: maintenant - 86400000, maintenantMs: maintenant }), false);
egal('rappel : sauvegarde de plus de 7 jours', rappelNecessaire({ nbSorties: 120, derniereMs: maintenant - DELAI_RAPPEL_MS - 1000, maintenantMs: maintenant }), true);
egal('rappel : aucune sortie, rien à protéger', rappelNecessaire({ nbSorties: 0, derniereMs: null, maintenantMs: maintenant }), false);

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
