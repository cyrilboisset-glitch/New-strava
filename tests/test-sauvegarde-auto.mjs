// Tests de la sauvegarde automatique (parties sans navigateur).
// Lancer : node tests/test-sauvegarde-auto.mjs
import { fichiersAEffacer, plusRecente, rappelNecessaire, nomSauvegarde, DELAI_RAPPEL_MS, sauvegardesARestaurer, signatureAnnee, anneesAEcrire, nomSauvegardeAnnee } from '../js/sauvegarde-auto.js';

let echecs = 0;
const egal = (nom, obtenu, attendu) => {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  if (!ok) echecs++;
};

const noms = ['goatout-sauvegarde-2026-11-03.zip', 'goatout-sauvegarde-2026-12-01.zip', 'goatout-sauvegarde-2026-11-20.zip', 'goatout-sauvegarde-2026-12-04.zip', 'photos.zip', 'notes.txt', 'goatout-sauvegarde-2026-12-04 (1).zip'];
egal('à effacer : les anciennes sauvegardes datées, jamais un autre fichier', fichiersAEffacer([...noms, 'goatout-sauvegarde-2026.zip']),
  ['goatout-sauvegarde-2026-11-03.zip', 'goatout-sauvegarde-2026-11-20.zip', 'goatout-sauvegarde-2026-12-01.zip', 'goatout-sauvegarde-2026-12-04.zip']);
egal('jamais un fichier qui n\'est pas à nous', fichiersAEffacer(['photos.zip', 'mes-sorties.zip', 'goatout-sauvegarde-copie.zip', 'a.zip', 'b.zip']), []);
egal('ancien dossier (sauvegardes datées seulement) : la plus récente', plusRecente(noms), 'goatout-sauvegarde-2026-12-04.zip');
egal('aucune sauvegarde dans la liste', plusRecente(['photos.zip']), null);
egal('à restaurer : toutes les années, la plus récente d\'abord',
  sauvegardesARestaurer(['goatout-sauvegarde-2024.zip', 'photos.zip', 'goatout-sauvegarde-2026.zip', 'goatout-sauvegarde-2025.zip']),
  ['goatout-sauvegarde-2026.zip', 'goatout-sauvegarde-2025.zip', 'goatout-sauvegarde-2024.zip']);
egal('à restaurer : une sauvegarde datée restée en plus vient en dernier',
  sauvegardesARestaurer(['goatout-sauvegarde-2026.zip', 'goatout-sauvegarde-2026-12-01.zip', 'goatout-sauvegarde-2026-11-01.zip']),
  ['goatout-sauvegarde-2026.zip', 'goatout-sauvegarde-2026-12-01.zip']);
egal('nom d\'une année', nomSauvegardeAnnee(2025), 'goatout-sauvegarde-2025.zip');

// Signature d'une année : seulement ce qui est sauvegardé pour de vrai
const s1 = { id: 'a', debut: 1, nom: 'Col', sport: 2, nomSport: 'Vélo', distanceM: 40000 };
const s2 = { id: 'b', debut: 2, sport: 11, nomSport: 'Marche' };
const sig = signatureAnnee([s1, s2]);
egal('signature : même ordre ou non, même valeur', signatureAnnee([s2, s1]), sig);
egal('signature : calculs en arrière-plan sans effet', signatureAnnee([{ ...s1, segmentsVus: 12, puissanceEstimee: { moyW: 150 }, effortsW: { 5: 600 } }, s2]), sig);
egal('signature : nom changé, type changé, photo ajoutée, sortie ajoutée -> différente',
  [signatureAnnee([{ ...s1, nom: 'Col de Porte' }, s2]) !== sig, signatureAnnee([s1, { ...s2, nomSport: 'Balade du chien' }]) !== sig,
    signatureAnnee([{ ...s1, photos: [{ id: 'photo:a:1' }] }, s2]) !== sig, signatureAnnee([s1, s2, { id: 'c', debut: 3 }]) !== sig], [true, true, true, true]);

// Années à écrire
const signatures = new Map([[2024, 'x24'], [2025, 'x25'], [2026, 'x26']]);
const dossier = ['goatout-sauvegarde-2024.zip', 'goatout-sauvegarde-2025.zip', 'goatout-sauvegarde-2026.zip'];
egal('première fois : toutes les années, la plus récente d\'abord', anneesAEcrire({ signatures, deja: {}, nomsDossier: [], anneeEnCours: 2026 }), [2026, 2025, 2024]);
egal('ensuite : seulement l\'année en cours', anneesAEcrire({ signatures, deja: { 2024: 'x24', 2025: 'x25', 2026: 'x26' }, nomsDossier: dossier, anneeEnCours: 2026 }), [2026]);
egal('une sortie de 2024 changée : 2024 réécrite aussi', anneesAEcrire({ signatures, deja: { 2024: 'ancien', 2025: 'x25', 2026: 'x26' }, nomsDossier: dossier, anneeEnCours: 2026 }), [2026, 2024]);
egal('fichier de 2025 disparu du dossier : réécrit', anneesAEcrire({ signatures, deja: { 2024: 'x24', 2025: 'x25', 2026: 'x26' }, nomsDossier: dossier.filter((n) => !n.includes('2025')), anneeEnCours: 2026 }), [2026, 2025]);
egal('nouvelle année sans sortie encore : son fichier est écrit (réglages)', anneesAEcrire({ signatures, deja: { 2024: 'x24', 2025: 'x25', 2026: 'x26' }, nomsDossier: dossier, anneeEnCours: 2027 }), [2027]);
egal('nom du jour', nomSauvegarde(Date.UTC(2026, 11, 5, 10)), 'goatout-sauvegarde-2026-12-05.zip');

const maintenant = Date.UTC(2026, 11, 5, 12);
egal('rappel : des sorties, jamais sauvegardé', rappelNecessaire({ nbSorties: 120, derniereMs: null, maintenantMs: maintenant }), true);
egal('rappel : sauvegarde d\'hier, pas de rappel', rappelNecessaire({ nbSorties: 120, derniereMs: maintenant - 86400000, maintenantMs: maintenant }), false);
egal('rappel : sauvegarde de plus de 7 jours', rappelNecessaire({ nbSorties: 120, derniereMs: maintenant - DELAI_RAPPEL_MS - 1000, maintenantMs: maintenant }), true);
egal('rappel : aucune sortie, rien à protéger', rappelNecessaire({ nbSorties: 0, derniereMs: null, maintenantMs: maintenant }), false);

console.log(`\n${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
