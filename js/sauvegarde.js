// Sauvegarde complète dans un zip (sorties, fichiers d'origine, réglages),
// et restauration de ce zip (par « Importer un fichier »).
import { modeApk, enregistrerNatif } from './apk.js';
import { toutesLesSorties, lireFichier, sortieExiste, enregistrerSortie, lireReglage, ecrireReglage, ecrireFichier } from './db.js';

export const NOM_INDEX = 'sauvegarde-mes-sorties.json';
const FORMAT = 'mes-sorties';
const VERSION_SAUVEGARDE = 1;
const ECART_DOUBLON_MS = 60 * 1000;

const nomSur = (id) => String(id).replace(/[^\w.-]+/g, '_');

/**
 * Crée le zip de sauvegarde.
 * @param {(texte: string) => void} progression
 * @param {{annee?: number|null}} options  annee : seulement les sorties de cette année (les réglages sont toujours mis)
 * @returns {Promise<{blob: Blob, nomFichier: string, nbSorties: number}>}
 */
export async function creerSauvegarde(progression = () => {}, { annee = null } = {}) {
  const zip = new globalThis.JSZip();
  // une année seulement (sauvegarde automatique, un fichier par année) : sorties commencées cette année-là
  const sorties = (await toutesLesSorties()).filter((s) => annee == null || new Date(s.debut).getFullYear() === annee);
  const index = {
    format: FORMAT,
    version: VERSION_SAUVEGARDE,
    creeLe: new Date().toISOString(),
    ...(annee != null ? { annee } : {}),
    reglages: {
      ftpW: await lireReglage('ftpW') ?? null,
      fcMaxBpm: await lireReglage('fcMaxBpm') ?? null,
      poidsKg: await lireReglage('poidsKg') ?? null,
      pesees: await lireReglage('pesees') ?? null,
      rappelPoids: await lireReglage('rappelPoids') ?? null,
      velos: await lireReglage('velos') ?? null,
      segments: await lireReglage('segments') ?? null,
      passages: await lireReglage('passages') ?? null,
      puissanceParcoursW: await lireReglage('puissanceParcoursW') ?? null,
      traces: await lireReglage('traces') ?? null,
      objectifs: await lireReglage('objectifs') ?? null,
      segmentsCompteur: await lireReglage('segmentsCompteur') ?? null,
      ftpAuto: await lireReglage('ftpAuto') ?? null,
      ftpHausses: await lireReglage('ftpHausses') ?? null,
      pression: await lireReglage('pression') ?? null,
      domicile: await lireReglage('domicile') ?? null,
      styleAppli: await lireReglage('styleAppli') ?? null,
      animations: await lireReglage('animations') ?? null,
      animBlocs: await lireReglage('animBlocs') ?? null,
    },
    sorties: [],
    tracesCompletes: [],
  };
  for (const t of (await lireReglage('traces')) ?? []) {
    const complet = await lireReglage(`trace:${t.id}`);
    if (complet) index.tracesCompletes.push(complet);
  }
  let i = 0;
  for (const s of sorties) {
    progression(`Sauvegarde${annee != null ? ` ${annee}` : ''} : ${++i} / ${sorties.length}`);
    const f = await lireFichier(s.id);
    let fichier = null;
    if (f?.octets) {
      const format = f.format ?? 'fit';
      fichier = { chemin: `fichiers/${nomSur(s.id)}.${format}${f.gzip ? '.gz' : ''}`, format, gzip: !!f.gzip };
      zip.file(fichier.chemin, f.octets);
    }
    // photos de la sortie (déjà en JPEG : rangées sans compression)
    const photos = [];
    for (const p of s.photos ?? []) {
      const fp = await lireFichier(p.id);
      if (!fp?.octets) continue;
      const chemin = `photos/${nomSur(p.id)}.jpg`;
      zip.file(chemin, fp.octets, { compression: 'STORE' });
      photos.push({ id: p.id, chemin });
    }
    index.sorties.push({ resume: s, fichier, ...(photos.length ? { photos } : {}) });
  }
  zip.file(NOM_INDEX, JSON.stringify(index));
  progression('Compression…');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } });
  const jour = new Date().toISOString().slice(0, 10);
  await ecrireReglage('derniereSauvegarde', Date.now());
  return { blob, nomFichier: `goatout-sauvegarde-${jour}.zip`, nbSorties: sorties.length };
}

/** Propose le fichier : enregistrement dans Téléchargements. */
export function telecharger(blob, nomFichier) {
  if (modeApk) { // l'APK n'a pas de téléchargement de navigateur : enregistrement dans Téléchargements
    enregistrerNatif(blob, nomFichier).catch((e) => alert(`Enregistrement impossible : ${e.message}`));
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomFichier;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Restaure un zip de sauvegarde déjà ouvert (JSZip). Les sorties déjà
 * présentes (même identifiant ou même départ à 1 min près) sont sautées.
 */
export async function restaurerSauvegarde(zip, bilan, connues, progression = () => {}) {
  const index = JSON.parse(await zip.file(NOM_INDEX).async('string'));
  if (index.format !== FORMAT) throw new Error('sauvegarde inconnue');
  // Réglages repris seulement s'ils ne sont pas déjà faits sur ce téléphone
  for (const t of index.tracesCompletes ?? []) {
    if (t?.id && (await lireReglage(`trace:${t.id}`)) == null) await ecrireReglage(`trace:${t.id}`, t);
  }
  for (const cle of ['ftpW', 'fcMaxBpm', 'poidsKg', 'pesees', 'rappelPoids', 'velos', 'segments', 'passages', 'puissanceParcoursW', 'traces', 'objectifs', 'segmentsCompteur', 'ftpAuto', 'ftpHausses', 'pression', 'domicile', 'styleAppli', 'animations', 'animBlocs']) {
    if (index.reglages?.[cle] && (await lireReglage(cle)) == null) await ecrireReglage(cle, index.reglages[cle]);
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('goatout:reglages')); // style de l'appli (apparence.js)
  let i = 0;
  for (const { resume, fichier, photos } of index.sorties) {
    progression(`Restauration : ${++i} / ${index.sorties.length}`);
    if (!resume?.id || !resume.debut) { bilan.ignores++; continue; }
    if (await sortieExiste(resume.id) || connues.some((c) => Math.abs(c.debut - resume.debut) < ECART_DOUBLON_MS)) {
      bilan.dejaLa++;
      continue;
    }
    const entree = fichier && zip.file(fichier.chemin);
    const octets = entree ? await entree.async('arraybuffer') : null;
    if (fichier && !octets) bilan.erreurs.push(`${fichier.chemin} : absent de la sauvegarde`);
    // photos : celles absentes du zip sont retirées de la liste de la sortie
    if (resume.photos?.length) {
      const trouvees = new Set();
      for (const p of photos ?? []) {
        const e = p?.chemin && zip.file(p.chemin);
        if (!e) continue;
        await ecrireFichier({ id: p.id, octets: await e.async('arraybuffer'), format: 'jpg', type: 'image/jpeg' });
        trouvees.add(p.id);
      }
      resume.photos = resume.photos.filter((p) => trouvees.has(p.id));
    }
    await enregistrerSortie(resume, octets, octets ? { format: fichier.format, gzip: fichier.gzip } : null);
    connues.push({ id: resume.id, debut: resume.debut });
    bilan.nouvelles++;
  }
}
