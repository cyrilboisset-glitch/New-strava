// Bouton « Vérifier les mises à jour » (Profil) et vérification discrète au démarrage de l'APK.
//   - APK : l'appli Android lit version.json publié avec la dernière APK (release « apk-derniere »),
//     compare le numéro de build (versionCode), télécharge GOATout.apk et ouvre l'installateur
//     d'Android (même clé de signature : la mise à jour garde les données).
//   - Appli installée depuis Chrome : on force la vérification du service worker et on relit
//     sw.js sur le serveur ; la page se recharge quand la nouvelle version prend la main.
import {
  modeApk, versionInstalleeNatif, verifierMiseAJourNatif, installerMiseAJourNatif,
} from './apk.js';
import { lireReglage, ecrireReglage } from './db.js';
import { echapper } from './format.js';

const DELAI_VERIFICATION_MS = 20 * 3600 * 1000; // au démarrage de l'APK : au plus une fois par jour

/** -1, 0 ou 1 : compare deux numéros « 0.39.29 » morceau par morceau (texte après le numéro ignoré) */
export function comparerVersions(a, b) {
  const morceaux = (v) => (String(v ?? '').match(/\d+(\.\d+)*/)?.[0] ?? '0').split('.').map(Number);
  const x = morceaux(a);
  const y = morceaux(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Numéro de VERSION lu dans le texte de sw.js, null s'il n'y est pas */
export function versionDuServiceWorker(texte) {
  return String(texte ?? '').match(/^const VERSION = '([0-9.]+)'/m)?.[1] ?? null;
}

/** La nouvelle APK est-elle plus récente que celle installée ? (numéro de build, sinon numéro de version) */
export function apkPlusRecente(installee, publiee) {
  if (!publiee || publiee.erreur) return false;
  if (Number.isFinite(installee?.code) && Number.isFinite(publiee.versionCode)) return publiee.versionCode > installee.code;
  return comparerVersions(publiee.versionName, installee?.nom) > 0;
}

/** Version affichée en bas de l'accueil (« v0.39.29 · … ») sans le « v » */
const versionPage = () => (document.getElementById('version')?.textContent ?? '').replace(/^v/, '');

const typeAppli = () => {
  if (modeApk) return 'apk';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) return 'web';
  return 'fichier';
};

/** Remplit le bloc « Mise à jour » du Profil */
export function afficherMiseAJour(bloc, toast) {
  const type = typeAppli();
  const installee = type === 'apk' ? versionInstalleeNatif() : null;
  const versionTexte = installee?.nom ? `${installee.nom}${Number.isFinite(installee.code) ? ` (build n° ${installee.code})` : ''}` : versionPage();
  bloc.innerHTML = `
    <h2 class="bloc-titre">Mise à jour</h2>
    <p class="aide">Version installée : <b>${echapper(versionTexte)}</b>${type === 'apk' ? ' · appli Android' : type === 'web' ? ' · appli installée depuis Chrome' : ''}</p>
    ${type === 'fichier'
      ? '<p class="aide">Fichier ouvert directement : pas de mise à jour automatique. Récupère le nouveau fichier pour changer de version.</p>'
      : '<button id="btn-maj" class="btn secondaire" type="button">Vérifier les mises à jour</button>'}
    <div id="maj-etat" class="maj-etat" aria-live="polite"></div>`;
  const bouton = bloc.querySelector('#btn-maj');
  if (!bouton) return;
  const etat = bloc.querySelector('#maj-etat');
  bouton.addEventListener('click', async () => {
    bouton.disabled = true;
    etat.innerHTML = '<p class="aide">Recherche de la dernière version…</p>';
    try {
      if (type === 'apk') await verifierApk(etat, installee, toast);
      else await verifierWeb(etat);
    } catch (e) {
      console.warn('Mise à jour', e);
      etat.innerHTML = `<p class="aide">Vérification impossible (${echapper(e.message || 'erreur')}). Vérifie la connexion et réessaie.</p>`;
    } finally {
      bouton.disabled = false;
    }
  });
}

async function verifierApk(etat, installee, toast) {
  const publiee = await verifierMiseAJourNatif();
  if (publiee?.erreur) throw new Error(publiee.erreur);
  await ecrireReglage('majVerifieeLe', Date.now()).catch(() => {});
  if (!apkPlusRecente(installee, publiee)) {
    etat.innerHTML = `<p class="maj-ok">✓ Tu as la dernière version (${echapper(publiee.versionName ?? installee?.nom ?? '')}).</p>`;
    return;
  }
  etat.innerHTML = `
    <p class="maj-nouvelle">Nouvelle version disponible : <b>${echapper(publiee.versionName ?? '')}</b>${Number.isFinite(publiee.versionCode) ? ` (build n° ${publiee.versionCode})` : ''}.</p>
    <button id="btn-maj-installer" class="btn" type="button">Installer la mise à jour</button>
    <progress id="maj-progression" max="100" hidden></progress>
    <p class="aide" id="maj-texte">Tes données sont gardées. Android te demandera de confirmer l'installation.</p>`;
  const installer = etat.querySelector('#btn-maj-installer');
  const barre = etat.querySelector('#maj-progression');
  const texte = etat.querySelector('#maj-texte');
  installer.addEventListener('click', async () => {
    installer.disabled = true;
    barre.hidden = false;
    barre.removeAttribute('value');
    texte.textContent = 'Téléchargement…';
    const r = await installerMiseAJourNatif((pct) => {
      if (pct >= 0) { barre.value = pct; texte.textContent = `Téléchargement : ${pct} %`; }
    });
    installer.disabled = false;
    barre.hidden = true;
    if (r?.etat === 'autorisation') {
      texte.textContent = 'Autorise GOATout à installer des applis (réglage qui vient de s\'ouvrir), reviens ici puis touche encore « Installer la mise à jour ». C\'est demandé une seule fois.';
    } else if (r?.etat === 'installation') {
      texte.textContent = 'Touche « Mettre à jour » dans la fenêtre d\'Android, puis « Ouvrir » : tu retrouves tes sorties dans la nouvelle version.';
    } else if (r?.etat === 'a-jour') {
      texte.textContent = 'Le fichier téléchargé n\'est pas plus récent : tu as déjà la dernière version.';
    } else {
      texte.textContent = `Téléchargement impossible (${r?.erreur ?? 'erreur'}). Réessaie plus tard.`;
      toast?.('Mise à jour impossible.');
    }
  });
}

async function verifierWeb(etat) {
  const reg = await navigator.serviceWorker.getRegistration();
  const reponse = await fetch(`sw.js?verif=${Date.now()}`, { cache: 'no-store' });
  if (!reponse.ok) throw new Error(`réponse ${reponse.status}`);
  const enLigne = versionDuServiceWorker(await reponse.text());
  if (!enLigne) throw new Error('version en ligne illisible');
  const ici = versionPage();
  if (comparerVersions(enLigne, ici) <= 0) {
    etat.innerHTML = `<p class="maj-ok">✓ Tu as la dernière version (${echapper(enLigne)}).</p>`;
    return;
  }
  etat.innerHTML = `
    <p class="maj-nouvelle">Nouvelle version trouvée : <b>${echapper(enLigne)}</b>. Elle se télécharge, l'appli va se recharger toute seule.</p>
    <button id="btn-maj-recharger" class="btn" type="button">Recharger maintenant</button>`;
  etat.querySelector('#btn-maj-recharger').addEventListener('click', () => location.reload());
  // la nouvelle version s'installe ; le rechargement est fait par miseAJourAuto (app.js) quand elle prend la main
  if (reg) await reg.update().catch(() => {});
  else location.reload();
}

/** APK : au démarrage, au plus une fois par jour, prévenir si une nouvelle version est publiée */
export async function verifierAuDemarrage(toast) {
  if (!modeApk) return;
  const derniere = await lireReglage('majVerifieeLe').catch(() => null);
  if (derniere && Date.now() - derniere < DELAI_VERIFICATION_MS) return;
  const publiee = await verifierMiseAJourNatif();
  if (!publiee || publiee.erreur) return; // hors connexion : on réessaiera au prochain démarrage
  await ecrireReglage('majVerifieeLe', Date.now()).catch(() => {});
  if (apkPlusRecente(versionInstalleeNatif(), publiee)) {
    toast(`Nouvelle version ${publiee.versionName ?? ''} disponible : Profil → Mise à jour.`);
  }
}
