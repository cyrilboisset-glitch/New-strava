// Bouton de mise à jour : comparaison des versions (node tests/test-mise-a-jour.mjs)
import { comparerVersions, versionDuServiceWorker, apkPlusRecente } from '../js/mise-a-jour.js';

let echecs = 0;
const verif = (ok, nom) => { console.log(`${ok ? '✓' : '✗'} ${nom}`); if (!ok) echecs++; };

verif(comparerVersions('0.39.30', '0.39.29') === 1, '0.39.30 > 0.39.29');
verif(comparerVersions('0.39.9', '0.39.10') === -1, '0.39.9 < 0.39.10 (pas un tri alphabétique)');
verif(comparerVersions('0.39.29 · Avec le chien', '0.39.29') === 0, 'texte après le numéro ignoré');
verif(comparerVersions('0.40', '0.39.99') === 1, 'longueurs différentes');
verif(comparerVersions('1.0.0', '1') === 0, '1.0.0 = 1');
verif(versionDuServiceWorker("// x\nimport a from 'b';\n\nconst VERSION = '0.39.30';\nconst CACHE = 1;") === '0.39.30', 'VERSION lue dans sw.js');
verif(versionDuServiceWorker('rien') === null, 'sw.js sans VERSION -> null');
verif(apkPlusRecente({ code: 120, nom: '0.39.29' }, { versionCode: 125, versionName: '0.39.29' }) === true, 'APK : build plus grand = plus récente (même numéro de version)');
verif(apkPlusRecente({ code: 125, nom: '0.39.29' }, { versionCode: 125, versionName: '0.39.30' }) === false, 'APK : même build = à jour');
verif(apkPlusRecente({ code: 130, nom: '0.39.30' }, { versionCode: 125, versionName: '0.39.29' }) === false, 'APK d\'essai plus récente que la publiée = à jour');
verif(apkPlusRecente({ nom: '0.39.29' }, { versionName: '0.39.30' }) === true, 'sans numéro de build : numéro de version');
verif(apkPlusRecente({ code: 1, nom: '0.39.29' }, { erreur: 'réseau' }) === false, 'erreur réseau = rien à installer');

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
