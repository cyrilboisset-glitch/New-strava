// Sauvegarde automatique dans un dossier du téléphone (hors du navigateur).
//
// Pourquoi : les sorties ne sont gardées que dans le navigateur (IndexedDB). Si Chrome efface les
// données du site, si l'appli est désinstallée ou le téléphone remplacé, tout disparaît. Un zip
// copié dans un vrai dossier (Documents…) survit à tout ça, et peut être copié vers un cloud par le
// téléphone.
//
// Un zip par année (goatout-sauvegarde-2026.zip…), pour limiter ce qui est réécrit : la première fois
// toutes les années sont écrites, ensuite seulement l'année en cours. Une année passée n'est réécrite
// que si une de ses sorties a vraiment changé (nom, type, vélo, photos…) ou si son fichier a disparu.
// Chaque zip a le même format que « Exporter une sauvegarde » (avec tous les réglages) : il se
// restaure par « Importer un fichier » ; « Retrouver ma sauvegarde » les reprend tous.
//
// Limite d'Android : l'autorisation d'écrire dans le dossier doit être redonnée de temps en temps
// (un toucher). Sans elle, l'appli ne peut rien écrire : elle le dit alors clairement.
import { dossierMemoriseNatif } from './apk.js';
import { lireReglage, ecrireReglage, versionBase, toutesLesSorties } from './db.js';
import { creerSauvegarde } from './sauvegarde.js';

const CLE_DOSSIER = 'dossierSauvegarde';
const CLE_DERNIERE = 'derniereSauvegardeAuto';
const CLE_ANNEES = 'sauvegardeAnnees'; // { "2025": signature… } des années déjà écrites
export const DELAI_AUTO_MS = 20 * 3600e3; // une sauvegarde par jour au plus (à l'ouverture)
export const DELAI_APRES_MODIF_MS = 2 * 3600e3; // après des changements : au plus toutes les 2 h
export const DELAI_RAPPEL_MS = 7 * 86400e3; // rappel à l'écran si rien depuis 7 jours
const MOTIF_JOUR = /^goatout-sauvegarde-\d{4}-\d{2}-\d{2}\.zip$/; // anciennes sauvegardes complètes, datées
const MOTIF_ANNEE = /^goatout-sauvegarde-(\d{4})\.zip$/;

export const sauvegardeAutoPossible = typeof globalThis.showDirectoryPicker === 'function';

/** Nom d'une sauvegarde complète datée (« Exporter une sauvegarde », anciennes sauvegardes automatiques) */
export const nomSauvegarde = (ms = Date.now()) => `goatout-sauvegarde-${new Date(ms).toISOString().slice(0, 10)}.zip`;
export const nomSauvegardeAnnee = (annee) => `goatout-sauvegarde-${annee}.zip`;
export const anneeDe = (ms) => new Date(ms).getFullYear(); // année locale, comme la liste

/** Anciennes sauvegardes complètes datées, à effacer une fois toutes les années écrites (jamais un autre fichier). */
export function fichiersAEffacer(noms) {
  return noms.filter((n) => MOTIF_JOUR.test(n)).sort();
}

/**
 * Les fichiers à reprendre pour tout restaurer : les fichiers par année, la plus récente d'abord (ses réglages
 * sont les plus à jour), puis la dernière sauvegarde datée s'il en reste une (les doublons sont sautés).
 */
export function sauvegardesARestaurer(noms) {
  const annees = noms.filter((n) => MOTIF_ANNEE.test(n)).sort().reverse();
  const jour = noms.filter((n) => MOTIF_JOUR.test(n)).sort().at(-1);
  return jour ? [...annees, jour] : annees;
}

/** La plus récente des sauvegardes d'une liste de noms, ou null. */
export const plusRecente = (noms) => sauvegardesARestaurer(noms)[0] ?? null;

// Petite empreinte d'un texte (FNV-1a 32 bits)
function empreinte(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Signature des sorties d'une année : change seulement si ce que l'on sauvegarde vraiment change (sortie
 * ajoutée ou retirée, nom, type, vélo, chiffres saisis, muscles, photos, course, sortie raccourcie). Les calculs faits en
 * arrière-plan (segments vus, estimations…) ne la changent pas : ils se refont après une restauration.
 */
export function signatureAnnee(sorties) {
  const lignes = sorties.map((s) => [
    s.id, s.debut, s.nom ?? '', s.sport ?? '', s.sousSport ?? 0, s.nomSport ?? '', s.veloId ?? '', s.modeVirtuel ?? '',
    s.dureeChronoS ?? '', s.distanceM ?? '', s.denivelePosM ?? '', s.fcMoy ?? '', s.puissanceMoyW ?? '', s.calories ?? '',
    JSON.stringify(s.muscles ?? null), (s.photos ?? []).map((p) => p.id).join('+'), s.course?.debut ?? '', s.typeOrigine?.nomSport ?? '',
    s.rognage ? `${s.rognage.debutMs}-${s.rognage.finMs}` : '',
    // ajouté seulement quand la coche est mise : les signatures des années déjà écrites ne changent pas
    ...(s.avecChien ? ['chien'] : []),
    ...(s.parcoursMain ? [`trace:${JSON.stringify(s.parcoursMain)}`] : []),
    ...(s.rognage?.ajoutDebut || s.rognage?.ajoutFin ? [`ajout:${JSON.stringify([s.rognage.ajoutDebut?.points, s.rognage.ajoutFin?.points])}`] : []),
  ].join('|')).sort();
  return `${sorties.length}-${empreinte(lignes.join('\n'))}`;
}

/**
 * Les années à écrire : l'année en cours toujours (elle porte aussi les réglages les plus récents), une année
 * passée si elle n'a jamais été écrite, si ses sorties ont changé ou si son fichier n'est plus dans le dossier.
 * @param {Map<number, string>} signatures  année -> signature actuelle
 * @param {Record<string, string>} deja     année -> signature à la dernière écriture
 * @returns {number[]} de la plus récente à la plus ancienne
 */
export function anneesAEcrire({ signatures, deja = {}, nomsDossier = [], anneeEnCours }) {
  const presents = new Set(nomsDossier);
  const annees = new Set([...signatures.keys(), anneeEnCours]);
  return [...annees].filter((a) => a === anneeEnCours || deja[a] !== signatures.get(a) || !presents.has(nomSauvegardeAnnee(a)))
    .sort((a, b) => b - a);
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
 * Copie dans le dossier choisi un zip par année (l'année en cours, et les années passées seulement si elles ont
 * changé), vérifie chaque fichier, puis efface les anciennes sauvegardes complètes datées. Ne fait rien (et le dit) sans autorisation, sans dossier ou si une sauvegarde est déjà en cours.
 * @returns {Promise<{ok: boolean, raison?: 'dossier' | 'autorisation' | 'recente' | 'erreur', fichiers?: {nom: string, annee: number, nbSorties: number, taille: number}[], nomFichier?: string, nbSorties?: number, taille?: number, erreur?: string}>}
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
      const lister = async () => {
        const noms = [];
        for await (const [nom, entree] of dossier.entries()) if (entree.kind === 'file') noms.push(nom);
        return noms;
      };
      // signatures des années à partir des sorties
      const parAnnee = new Map();
      for (const s of await toutesLesSorties()) {
        const a = anneeDe(s.debut);
        if (!parAnnee.has(a)) parAnnee.set(a, []);
        parAnnee.get(a).push(s);
      }
      const signatures = new Map([...parAnnee].map(([a, l]) => [a, signatureAnnee(l)]));
      const deja = (await lireReglage(CLE_ANNEES)) ?? {};
      const annees = anneesAEcrire({ signatures, deja, nomsDossier: await lister(), anneeEnCours: anneeDe(Date.now()) });
      const fichiers = [];
      for (const annee of annees) {
        const { blob, nbSorties } = await creerSauvegarde(progression, { annee });
        const nomFichier = nomSauvegardeAnnee(annee);
        progression(`Écriture de ${nomFichier}…`);
        const poignee = await dossier.getFileHandle(nomFichier, { create: true });
        const flux = await poignee.createWritable(); // écrit dans un fichier temporaire, remplacé à la fermeture
        await flux.write(blob);
        await flux.close();
        const ecrit = await poignee.getFile();
        if (ecrit.size !== blob.size) throw new Error(`${nomFichier} incomplet (${ecrit.size} octets sur ${blob.size})`);
        deja[annee] = signatures.get(annee) ?? signatureAnnee([]);
        await ecrireReglage(CLE_ANNEES, deja); // gardé après chaque année : une coupure ne fait pas tout refaire
        fichiers.push({ nom: nomFichier, annee, nbSorties, taille: blob.size });
      }
      await ecrireReglage(CLE_DERNIERE, Date.now());
      versionSauvegardee = versionAvant;
      // toutes les années sont dans le dossier : les anciennes sauvegardes complètes datées ne servent plus
      for (const nom of fichiersAEffacer(await lister())) await dossier.removeEntry(nom).catch(() => {});
      return {
        ok: true, fichiers, nomFichier: fichiers.map((f) => f.nom).join(', '),
        nbSorties: fichiers.reduce((t, f) => t + f.nbSorties, 0), taille: fichiers.reduce((t, f) => t + f.taille, 0),
      };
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
 * Les sauvegardes d'un dossier, pour tout remettre après une perte : tous les fichiers par année (et la
 * dernière sauvegarde datée s'il en reste une).
 * @returns {Promise<{nom: string, noms: string[], fichiers: File[], dossier: string} | null>}
 */
async function sauvegardeDuDossier(dossier) {
  const noms = [];
  for await (const [nom, entree] of dossier.entries()) if (entree.kind === 'file') noms.push(nom);
  const aPrendre = sauvegardesARestaurer(noms);
  if (!aPrendre.length) return null;
  const fichiers = [];
  for (const nom of aPrendre) fichiers.push(await (await dossier.getFileHandle(nom)).getFile());
  return { nom: aPrendre.join(', '), noms: aPrendre, fichiers, fichier: fichiers[0], dossier: dossier.name };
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
