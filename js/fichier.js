// Relecture du fichier d'origine d'une sortie (gardé dans IndexedDB) pour
// le détail : FIT, GPX ou TCX, compressé .gz ou non.
import { lireFit } from './fit.js';
import { lireGpx, lireTcx } from './trace.js';
import { appliquerRognage } from './rognage.js';

export async function degzip(octets) {
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(flux).arrayBuffer();
}

/**
 * @param {{octets: ArrayBuffer, format?: 'fit'|'gpx'|'tcx', gzip?: boolean}} fichier
 *   (les sorties importées avant la v0.2 n'ont ni format ni gzip : FIT brut)
 * @param {{debutMs: number, finMs: number}|null} rognage  sortie raccourcie : seuls les points gardés (rognage.js)
 * @returns {Promise<{records: object[], tours: object[], evenements: object[]}>}
 */
export async function decoderFichier(fichier, rognage = null) {
  return appliquerRognage(await decoderComplet(fichier), rognage);
}

/** Le fichier entier, sans rognage */
export async function decoderComplet(fichier) {
  const brut = fichier.gzip ? await degzip(fichier.octets) : fichier.octets;
  const format = fichier.format ?? 'fit';
  if (format === 'fit') {
    const fit = lireFit(brut);
    return { records: fit.records, tours: fit.laps, evenements: fit.events };
  }
  const texte = new TextDecoder().decode(brut);
  const lu = format === 'gpx' ? lireGpx(texte) : lireTcx(texte);
  return { records: lu.records, tours: [], evenements: [] };
}
