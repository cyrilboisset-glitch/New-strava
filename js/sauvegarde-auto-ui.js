// Écrans de la sauvegarde automatique : bloc du Profil, bandeau de rappel sur l'accueil,
// bouton « Retrouver ma sauvegarde » de l'écran vide.
import {
  etatSauvegardeAuto, choisirDossierSauvegarde, sauvegarderDansDossier, retrouverSauvegarde, sauvegardeMemorisee, rappelNecessaire,
} from './sauvegarde-auto.js';
import { toutesLesSorties } from './db.js';
import { echapper, nombre } from './format.js';

const fmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const phraseDate = (ms) => (ms ? fmt.format(ms) : null);

/** Résultat d'une sauvegarde -> phrase pour l'écran */
export function phraseResultat(r) {
  if (r.ok) {
    const f = r.fichiers ?? [];
    const sorties = (n) => `${n} sortie${n > 1 ? 's' : ''}`;
    if (f.length === 1) return `Sauvegarde faite : ${f[0].nom} (${sorties(f[0].nbSorties)}, ${nombre(f[0].taille / 1e6, 1)} Mo).`;
    const annees = f.map((x) => x.annee).sort((a, b) => a - b);
    return `Sauvegarde faite : ${f.length} fichiers, un par année (${annees[0]} à ${annees.at(-1)}), ${sorties(r.nbSorties)}, ${nombre(r.taille / 1e6, 1)} Mo.`;
  }
  if (r.raison === 'dossier') return 'Choisis d\'abord le dossier de sauvegarde.';
  if (r.raison === 'autorisation') return 'Android n\'a pas donné l\'accès au dossier : réessaie et accepte la demande.';
  if (r.raison === 'recente') return 'Une sauvegarde récente existe déjà.';
  return `Sauvegarde impossible : ${r.erreur ?? 'erreur inconnue'}.`;
}

/** Remet les zips trouvés dans le dossier par le même chemin que « Importer un fichier » */
function envoyerAImport(fichiers) {
  const champ = document.getElementById('champ-fichier');
  const dt = new DataTransfer();
  for (const f of fichiers) dt.items.add(f);
  champ.files = dt.files;
  champ.dispatchEvent(new Event('change'));
}

export async function retrouverEtRestaurer(toast) {
  try {
    const trouve = await retrouverSauvegarde();
    if (!trouve) { toast('Aucune sauvegarde GOATout dans ce dossier (goatout-sauvegarde-….zip).'); return; }
    toast(`Restauration de ${trouve.nom}…`);
    envoyerAImport(trouve.fichiers);
  } catch (e) {
    if (e.name !== 'AbortError') toast(`Dossier non accessible : ${e.message}`);
  }
}

/**
 * APK : au démarrage, si l'appli est vide mais qu'un dossier de sauvegarde est connu (gardé côté Android),
 * propose de remettre la sauvegarde (tous les fichiers par année). (Dans le navigateur, le dossier est perdu avec les données.)
 */
export async function proposerRestaurationMemorisee(toast) {
  if (!globalThis.GoatoutNatif) return;
  if ((await toutesLesSorties()).length) return;
  const trouve = await sauvegardeMemorisee();
  if (!trouve) return;
  const ok = confirm(`L'appli est vide, mais une sauvegarde a été trouvée dans le dossier « ${trouve.dossier} » :\n${trouve.noms.join('\n')}\n\nLa restaurer maintenant ?`);
  if (!ok) return;
  toast(`Restauration de ${trouve.nom}…`);
  envoyerAImport(trouve.fichiers);
}

/** Bloc du Profil */
export async function afficherSauvegardeAuto(bloc, toast) {
  const rendre = async () => {
    const e = await etatSauvegardeAuto();
    if (!e.possible) {
      bloc.innerHTML = `<h2 class="bloc-titre">Sauvegarde automatique</h2>
        <p class="aide">Ce navigateur ne peut pas écrire dans un dossier. Utilise « Exporter une sauvegarde » ci-dessous et copie le zip ailleurs (PC, Google Drive) régulièrement.</p>`;
      return;
    }
    let statut;
    if (!e.dossier) statut = '<p class="alerte-sauvegarde">⚠ Aucun dossier choisi : tes données ne sont que dans ce navigateur. Si elles sont effacées, tout est perdu.</p>';
    else if (e.permission !== 'granted') statut = `<p class="alerte-sauvegarde">⚠ Dossier « ${echapper(e.nomDossier)} » choisi, mais Android demande de te réautoriser. Touche « Sauvegarder maintenant » et accepte.</p>`;
    else statut = `<p class="ok-sauvegarde">✓ Dossier « ${echapper(e.nomDossier)} » : sauvegarde automatique prête.</p>`;
    bloc.innerHTML = `
      <h2 class="bloc-titre">Sauvegarde automatique</h2>
      ${statut}
      <p class="sauvegarde-date">${e.derniereMs ? `Dernière sauvegarde : ${phraseDate(e.derniereMs)}.` : 'Aucune sauvegarde pour l\'instant.'}</p>
      <div class="synchro-actions">
        <button class="btn principal" type="button" data-a="choisir">${e.dossier ? 'Changer de dossier' : 'Choisir le dossier de sauvegarde'}</button>
        ${e.dossier ? '<button class="btn secondaire" type="button" data-a="maintenant">Sauvegarder maintenant</button>' : ''}
        <button class="btn secondaire" type="button" data-a="retrouver">Retrouver ma sauvegarde</button>
      </div>
      <p class="progression" data-etat hidden></p>
      <p class="aide">À l'ouverture de l'appli (une fois par jour) et après un import, tes données sont copiées dans ce dossier, <b>un fichier par année</b> (goatout-sauvegarde-2026.zip…). Seul le fichier de l'année en cours est réécrit ; une année passée ne l'est que si tu y as changé une sortie (nom, type, photos…).
        Choisis un dossier du téléphone hors du navigateur, par exemple <b>Documents/GOATout</b> : il survit même si les données du navigateur sont effacées.
        Idéal : un dossier que ton téléphone copie vers Google Drive ou ton PC. Android demande parfois de te réautoriser : un toucher sur « Sauvegarder maintenant » suffit.</p>`;
  };
  await rendre();
  bloc.onclick = async (ev) => {
    const a = ev.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    const etat = bloc.querySelector('[data-etat]');
    const dire = (t) => { etat.hidden = !t; etat.textContent = t; };
    if (a === 'choisir') {
      try {
        await choisirDossierSauvegarde();
        dire('Sauvegarde en cours…');
        const r = await sauvegarderDansDossier({ demander: true, forcer: true, progression: dire });
        toast(phraseResultat(r));
      } catch (e) {
        if (e.name !== 'AbortError') toast(e.name === 'SecurityError' ? 'Android refuse ce dossier (Téléchargements, racine…) : choisis par exemple Documents.' : `Dossier non accessible : ${e.message}`);
      }
      await rendre();
    } else if (a === 'maintenant') {
      dire('Sauvegarde en cours…');
      const r = await sauvegarderDansDossier({ demander: true, forcer: true, progression: dire });
      toast(phraseResultat(r));
      await rendre();
    } else if (a === 'retrouver') await retrouverEtRestaurer(toast);
  };
}

/**
 * Bandeau de rappel sur l'accueil : visible seulement s'il y a des sorties et pas de sauvegarde
 * depuis plus de 7 jours (ou jamais).
 */
export async function majBandeauProtection(bandeau, toast, apres = () => {}) {
  if (!bandeau) return;
  const [e, sorties] = await Promise.all([etatSauvegardeAuto(), toutesLesSorties()]);
  const doit = rappelNecessaire({ nbSorties: sorties.length, derniereMs: e.derniereMs });
  bandeau.hidden = !doit;
  if (!doit) return;
  const texte = e.possible && e.dossier
    ? `Pas de sauvegarde depuis ${e.derniereMs ? 'plus de 7 jours' : 'toujours'} : touche pour autoriser et sauvegarder.`
    : 'Tes données ne sont que dans ce navigateur : touche pour les protéger avec une sauvegarde.';
  bandeau.innerHTML = `<span>🛡 ${texte}</span><button class="btn principal petit" type="button">${e.possible ? (e.dossier ? 'Sauvegarder' : 'Protéger mes données') : 'Ouvrir Profil'}</button>`;
  bandeau.querySelector('button').onclick = async () => {
    if (!e.possible) { location.hash = '#profil'; return; }
    try {
      if (!e.dossier) await choisirDossierSauvegarde();
      const r = await sauvegarderDansDossier({ demander: true, forcer: true });
      toast(phraseResultat(r));
    } catch (err) {
      if (err.name !== 'AbortError') toast(err.name === 'SecurityError' ? 'Android refuse ce dossier : choisis par exemple Documents.' : `Dossier non accessible : ${err.message}`);
    }
    await majBandeauProtection(bandeau, toast, apres);
    apres();
  };
}
