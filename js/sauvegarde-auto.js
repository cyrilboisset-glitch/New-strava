// Sauvegarde automatique dans un dossier du téléphone (hors du navigateur).
//
// Pourquoi : les sorties ne sont gardées que dans le navigateur (IndexedDB). Si Chrome efface les
// données du site, si l'appli est désinstallée ou le téléphone remplacé, tout disparaît. Un zip
// complet copié dans un vrai dossier (Documents…) survit à tout ça, et peut être copié vers un
// cloud par le téléphone. Le zip est le même que « Exporter une sauvegarde » : il se restaure par
// « Importer un fichier ».
//
// Limite d'Android : l'autorisation d'écrire dans le dossier doit être redonnée de temps en temps
// (un toucher). Sans elle, l'appli ne peut rien écrire : elle le dit alors clairement.
import { dossierMemoriseNatif } from './apk.js';
import { lireReglage, ecrireReglage, versionBase } from './db.js';
import { creerSauvegarde } from './sauvegarde.js';

const CLE_DOSSIER = 'dossierSauvegarde';
const CLE_DERNIERE = 'derniereSauvegardeAuto';
export const GARDER = 3; // nombre de sauvegardes gardées dans le dossier
export const DELAI_AUTO_MS = 20 * 3600e3; // une sauvegarde par jour au plus (à l'ouverture)
export const DELAI_APRES_MODIF_MS = 2 * 3600e3; // après des changements : au plus toutes les 2 h
export const DELAI_RAPPEL_MS = 7 * 86400e3; // rappel à l'écran si rien depuis 7 jours
const MOTIF = /^goatout-sauvegarde-\d{4}-\d{2}-\d{2}\.zip$/;

export const sauvegardeAutoPossible = typeof globalThis.showDirectoryPicker === 'function';

export const nomSauvegarde = (ms = Date.now()) => `goatout-sauvegarde-${new Date(ms).toISOString().slice(0, 10)}.zip`;

/** Les sauvegardes à effacer pour n'en garder que `garder` (les plus récentes, d'après la date dans le nom). */
export function fichiersAEffacer(noms, garder = GARDER) {
  return noms.filter((n) => MOTIF.test(n)).sort().reverse().slice(garder);
}

/** La plus récente des sauvegardes d'une liste de noms, ou null. */
export function plusRecente(noms) {
  return noms.filter((n) => MOTIF.test(n)).sort().at(-1) ?? null;
}

/** Faut-il rappeler à l'écran de protéger les données ? (au moins une sortie, aucune sauvegarde récente) */
export function rappelNecessaire({ nbSorties, derniereMs, maintenantMs = Date.now() }) {
  if (!(nbSorties > 0)) return false;
  return !derniereMs || maintenantMs - derniereMs > DELAI_RAPPEL_MS;
}

let enMemoire = null; // la poignée du dossier, au cas où elle ne tient pas dans IndexedDB
let versionSauvegardee = -1;
let enCours = null;

export async function lireDossierSauvegarde() {
  if (enMemoire) return enMemoire;
  let dossier = null;
  try { dossier = (await lireReglage(CLE_DOSSIER)) ?? null; } catch { /* réglage illisible */ }
  // APK : le dossier est aussi gardé côté Android, il survit à une perte des données de la page
  return dossier ?? dossierMemoriseNatif('goatout-sauvegardes');
}

export async function choisirDossierSauvegarde() {
  const dossier = await globalThis.showDirectoryPicker({ id: 'goatout-sauvegardes', mode: 'readwrite', startIn: 'documents' });
  enMemoire = dossier;
  try { await ecrireReglage(CLE_DOSSIER, dossier); } catch { /* poignée non mémorisable : gardée seulement en mémoire */ }
  return dossier;
}

/** 'granted', 'prompt' ou 'denied' ; avec `demander` (dans un toucher), l'autorisation est redemandée. */
export async function permissionDossier(dossier, demander = false) {
  try {
    const mode = { mode: 'readwrite' };
    let p = await dossier.queryPermission(mode);
    if (p !== 'granted' && demander) p = await dossier.requestPermission(mode);
    return p;
  } catch { return 'prompt'; }
}

/** La dernière sauvegarde connue : la plus récente entre la automatique et l'export à la main */
export async function derniereSauvegardeMs() {
  const a = Number(await lireReglage(CLE_DERNIERE)) || 0;
  const m = Number(await lireReglage('derniereSauvegarde')) || 0;
  return Math.max(a, m) || null;
}

export async function etatSauvegardeAuto() {
  const dossier = await lireDossierSauvegarde();
  return {
    possible: sauvegardeAutoPossible,
    dossier,
    nomDossier: dossier?.name ?? null,
    permission: dossier ? await permissionDossier(dossier) : null,
    derniereAutoMs: Number(await lireReglage(CLE_DERNIERE)) || null,
    derniereMs: await derniereSauvegardeMs(),
  };
}

/**
 * Copie un zip de sauvegarde dans le dossier choisi, vérifie qu'il est bien là, puis garde les `GARDER`
 * dernières. Ne fait rien (et le dit) sans autorisation, sans dossier ou si une sauvegarde est déjà en cours.
 * @returns {Promise<{ok: boolean, raison?: 'dossier' | 'autorisation' | 'recente' | 'erreur', nomFichier?: string, nbSorties?: number, taille?: number, erreur?: string}>}
 */
export function sauvegarderDansDossier({ demander = false, forcer = false, progression = () => {} } = {}) {
  if (enCours) return enCours;
  enCours = (async () => {
    const dossier = await lireDossierSauvegarde();
    if (!dossier) return { ok: false, raison: 'dossier' };
    if ((await permissionDossier(dossier, demander)) !== 'granted') return { ok: false, raison: 'autorisation' };
    if (!forcer) {
      const age = Date.now() - (Number(await lireReglage(CLE_DERNIERE)) || 0);
      // à l'ouverture : une fois par jour ; plus tard dans la session, si des données ont changé : au plus toutes les 2 h
      const modifieDepuis = versionSauvegardee >= 0 && versionBase() !== versionSauvegardee;
      if (age < DELAI_APRES_MODIF_MS || (age < DELAI_AUTO_MS && !modifieDepuis)) return { ok: false, raison: 'recente' };
    }
    try {
      const versionAvant = versionBase();
      const { blob, nbSorties } = await creerSauvegarde(progression);
      const nomFichier = nomSauvegarde();
      const poignee = await dossier.getFileHandle(nomFichier, { create: true });
      const flux = await poignee.createWritable(); // écrit dans un fichier temporaire, remplacé à la fermeture
      await flux.write(blob);
      await flux.close();
      const ecrit = await poignee.getFile();
      if (ecrit.size !== blob.size) throw new Error(`fichier incomplet (${ecrit.size} octets sur ${blob.size})`);
      await ecrireReglage(CLE_DERNIERE, Date.now());
      versionSauvegardee = versionAvant;
      // on ne garde que les dernières sauvegardes, en ne touchant qu'à nos propres fichiers datés
      const noms = [];
      for await (const [nom, entree] of dossier.entries()) if (entree.kind === 'file') noms.push(nom);
      for (const nom of fichiersAEffacer(noms)) await dossier.removeEntry(nom).catch(() => {});
      return { ok: true, nomFichier, nbSorties, taille: blob.size };
    } catch (e) {
      console.error('Sauvegarde automatique', e);
      return { ok: false, raison: 'erreur', erreur: e.message };
    }
  })().finally(() => { enCours = null; });
  return enCours;
}

let minuterie = null;
/** Après des changements (import, saisie…) : sauvegarde un peu plus tard, si l'autorisation est encore là */
export function planifierSauvegardeAuto(apres = () => {}, delaiMs = 60000) {
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { sauvegarderDansDossier().then(apres).catch(() => {}); }, delaiMs);
}

/**
 * Choisit un dossier et en sort la sauvegarde la plus récente (pour tout remettre après une perte).
 * @returns {Promise<{nom: string, fichier: File} | null>}
 */
async function sauvegardeDuDossier(dossier) {
  const noms = [];
  for await (const [nom, entree] of dossier.entries()) if (entree.kind === 'file') noms.push(nom);
  const nom = plusRecente(noms);
  if (!nom) return null;
  return { nom, fichier: await (await dossier.getFileHandle(nom)).getFile(), dossier: dossier.name };
}

/** Une sauvegarde dans le dossier déjà connu (APK), sans rien demander ; null s'il n'y en a pas. */
export async function sauvegardeMemorisee() {
  const dossier = await lireDossierSauvegarde();
  if (!dossier) return null;
  try { return await sauvegardeDuDossier(dossier); } catch { return null; }
}

export async function retrouverSauvegarde() {
  const connue = dossierMemoriseNatif('goatout-sauvegardes') ? await sauvegardeMemorisee() : null;
  if (connue) return connue; // APK : le dossier est déjà connu
  const dossier = await globalThis.showDirectoryPicker({ id: 'goatout-sauvegardes', mode: 'read', startIn: 'documents' });
  return sauvegardeDuDossier(dossier);
}
