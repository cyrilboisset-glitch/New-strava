// Version « appli Android » (APK) : la page tourne dans une WebView et parle à l'appli par
// l'objet `GoatoutNatif` (android/app/src/main/java/fr/goatout/app/MainActivity.java).
// Ce module remplace, quand cet objet existe, ce que le navigateur ne fait pas seul :
//   - dossiers du téléphone gardés d'un lancement à l'autre (showDirectoryPicker),
//   - enregistrement dans Téléchargements, partage par le menu d'Android,
//   - fichiers reçus par « Partager » / « Ouvrir avec ».
// Hors APK, il ne fait rien. Il doit être importé en premier (avant import.js et sauvegarde-auto.js,
// qui regardent si showDirectoryPicker existe dès leur chargement).
const N = globalThis.GoatoutNatif;
export const modeApk = !!N;

const TAILLE_MORCEAU = 768 * 1024;
const attentes = new Map();
let compteur = 0;

const erreur = (nom, message) => new DOMException(message, nom);

function base64De(blob) {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] ?? '');
    lecteur.onerror = () => reject(lecteur.error);
    lecteur.readAsDataURL(blob);
  });
}

/** Envoie un Blob / ArrayBuffer à l'appli par morceaux dans le flux `id` (méthode `ecrire`) */
async function envoyer(id, donnees) {
  const blob = donnees instanceof Blob ? donnees : new Blob([donnees]);
  for (let debut = 0; debut < blob.size; debut += TAILLE_MORCEAU) {
    const b64 = await base64De(blob.slice(debut, debut + TAILLE_MORCEAU));
    if (!N.ecrire(id, b64)) throw erreur('InvalidStateError', 'écriture impossible');
  }
}

// ---- Dossiers (poignées de type File System Access) ------------------------------------------

/** Poignée d'un fichier d'un dossier du téléphone */
class FichierAndroid {
  constructor(dossier, infos) {
    this.kind = 'file';
    this.name = infos.nom;
    this._dossier = dossier;
    this._modif = infos.modif ?? Date.now();
  }

  async getFile() {
    const url = N.urlFichier(this._dossier.uri, this.name);
    if (!url) throw erreur('NotFoundError', `${this.name} : fichier introuvable`);
    const blob = await (await fetch(url)).blob();
    return new File([blob], this.name, { lastModified: this._modif, type: blob.type });
  }

  async createWritable() {
    const id = N.ouvrirEcriture(this._dossier.uri, this.name);
    if (!id) throw erreur('NotAllowedError', 'écriture refusée dans ce dossier');
    return {
      write: (donnees) => envoyer(id, donnees),
      close: async () => {
        const r = N.fermerEcriture(id);
        if (r !== 'ok') throw erreur('InvalidStateError', `fermeture : ${r}`);
      },
    };
  }
}

/** Poignée d'un dossier : ne contient que des données simples (elle est gardée dans IndexedDB) */
class DossierAndroid {
  constructor(uri, nom, role) {
    this.kind = 'directory';
    this.uri = uri;
    this.name = nom;
    this.role = role;
    this.__apkDossier = true; // repéré à la relecture des réglages (voir revivre)
  }

  async queryPermission() { return N.permissionDossier(this.uri) ? 'granted' : 'prompt'; }
  async requestPermission() { return this.queryPermission(); }

  _liste() {
    try { return JSON.parse(N.lister(this.uri)); } catch { return []; }
  }

  async *entries() {
    for (const e of this._liste()) yield [e.nom, e.dossier ? new DossierAndroid(this.uri, e.nom, this.role) : new FichierAndroid(this, e)];
  }

  async *values() {
    for (const e of this._liste()) yield e.dossier ? new DossierAndroid(this.uri, e.nom, this.role) : new FichierAndroid(this, e);
  }

  async getFileHandle(nom, options = {}) {
    const trouve = this._liste().find((e) => e.nom === nom && !e.dossier);
    if (!trouve && !options.create) throw erreur('NotFoundError', `${nom} : fichier introuvable`);
    return new FichierAndroid(this, trouve ?? { nom });
  }

  async removeEntry(nom) {
    if (!N.supprimer(this.uri, nom)) throw erreur('NotFoundError', `${nom} : suppression impossible`);
  }
}

/** Remet en poignée utilisable un objet relu depuis IndexedDB (le clonage perd les méthodes) */
export function revivre(valeur) {
  if (modeApk && valeur && typeof valeur === 'object' && valeur.__apkDossier && valeur.uri) {
    return new DossierAndroid(valeur.uri, valeur.name, valeur.role);
  }
  return valeur;
}

/** Le dernier dossier choisi pour ce rôle, gardé côté Android (même si les données de la page sont perdues) */
export function dossierMemoriseNatif(role) {
  if (!modeApk) return null;
  try {
    const r = N.dossierMemorise(role);
    if (!r) return null;
    const o = JSON.parse(r);
    return new DossierAndroid(o.uri, o.nom, role);
  } catch { return null; }
}

// ---- Enregistrer, partager, recevoir ------------------------------------------------------------

/** Enregistre un fichier dans Téléchargements ; vrai si c'est fait */
export async function enregistrerNatif(blob, nom) {
  const id = N.enregistrerDebut(nom, blob.type || '');
  if (!id) throw erreur('NotAllowedError', 'enregistrement refusé');
  await envoyer(id, blob);
  const r = N.fermerEcriture(id);
  if (r !== 'ok') throw erreur('InvalidStateError', r);
}

async function partagerNatif(donnees) {
  const noms = [];
  const types = [];
  for (const f of donnees.files ?? []) {
    const id = N.partagerDebut(f.name, f.type || '');
    if (!id) throw erreur('NotAllowedError', 'partage impossible');
    await envoyer(id, f);
    N.fermerEcriture(id);
    noms.push(f.name);
    types.push(f.type || 'application/octet-stream');
  }
  const texte = [donnees.text, donnees.url].filter(Boolean).join('\n');
  N.partager(JSON.stringify(noms), JSON.stringify(types), donnees.title || '', texte);
}

let ecouteursPartage = [];
/** Fichiers reçus par Partager / Ouvrir avec : [{nom, lire}] ; à appeler au démarrage et quand on est prévenu */
export async function partagesRecus() {
  if (!modeApk) return [];
  let liste = [];
  try { liste = JSON.parse(N.partagesRecus()); } catch { /* rien reçu */ }
  return liste.map((p) => ({
    nom: p.nom,
    lire: async () => {
      const octets = await (await fetch(`/partage/${p.jeton}`)).arrayBuffer();
      N.partageLu(p.jeton);
      return octets;
    },
  }));
}
export const surPartageRecu = (f) => { ecouteursPartage.push(f); };

// ---- Mise à jour de l'appli (bouton du Profil, voir mise-a-jour.js) ----------------------------

function appelNatif(methode) {
  return new Promise((resolve) => {
    const id = `d${++compteur}`;
    attentes.set(id, resolve);
    N[methode](id);
  });
}

/** {code, nom} de l'APK installé, null hors APK */
export function versionInstalleeNatif() {
  if (!N?.versionInstallee) return null;
  try { return JSON.parse(N.versionInstallee()); } catch { return null; }
}

/** version.json publié avec la dernière APK : {versionCode, versionName, date} ou {erreur} */
export function verifierMiseAJourNatif() {
  if (!N?.verifierMiseAJour) return Promise.resolve({ erreur: 'appli trop ancienne' });
  return appelNatif('verifierMiseAJour');
}

/**
 * Télécharge et lance l'installation : {etat: 'installation' | 'autorisation' | 'a-jour'} ou {erreur}.
 * progression(pourcentage) pendant le téléchargement (-1 si la taille est inconnue).
 */
export function installerMiseAJourNatif(progression = () => {}) {
  if (!N?.installerMiseAJour) return Promise.resolve({ erreur: 'appli trop ancienne' });
  globalThis.__majProgression = progression;
  return appelNatif('installerMiseAJour').finally(() => { globalThis.__majProgression = null; });
}

if (N) {
  globalThis.__natifRepondre = (id, json) => {
    const a = attentes.get(id);
    if (!a) return;
    attentes.delete(id);
    a(json === 'null' ? null : JSON.parse(json));
  };
  globalThis.__natifPartageNouveau = () => { for (const f of ecouteursPartage) f(); };
  globalThis.goatoutRevivre = revivre;

  globalThis.showDirectoryPicker = (options = {}) => new Promise((resolve, reject) => {
    const id = `d${++compteur}`;
    const role = options.id || 'dossier';
    attentes.set(id, (r) => (r ? resolve(new DossierAndroid(r.uri, r.nom, role)) : reject(erreur('AbortError', 'aucun dossier choisi'))));
    N.choisirDossier(id, role);
  });

  const partageNatif = async (donnees = {}) => {
    try { await partagerNatif(donnees); } catch (e) { throw e instanceof DOMException ? e : erreur('NotAllowedError', e.message); }
  };
  try {
    Object.defineProperty(navigator, 'share', { value: partageNatif, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  } catch { /* propriété non remplaçable */ }
}
