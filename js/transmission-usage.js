// Usage des vitesses : résumé gardé dans chaque sortie vélo (sortie.vitesses), calculé en arrière-plan
// une seule fois par sortie (refait si la transmission du vélo change), puis cumulé par vélo.
import { toutesLesSorties, lireFichier, completerSortie } from './db.js';
import { decoderFichier } from './fichier.js';
import { pointsDetail } from './analyse.js';
import { lireVelos } from './profil.js';
import { familleSortie } from './sortie.js';
import {
  changementsDeLaSortie, configTransmission, resumeVitessesSortie, signatureTransmission, VERSION_VITESSES, usageVelo,
} from './transmission.js';

const estVelo = (s) => ['sport-2', 'velo-virtuel'].includes(familleSortie(s).cle);
const aJour = (s, velo) => s.vitesses?.v === VERSION_VITESSES && s.vitesses.sig === signatureTransmission(velo);
const respirer = () => new Promise((r) => setTimeout(r, 0));

let enCours = null;
/**
 * Calcule le résumé des vitesses des sorties vélo qui ont un vélo et pas encore de résumé à jour.
 * Un seul calcul à la fois. @returns {Promise<number>} nombre de sorties traitées
 */
export function calculerVitessesManquantes() {
  if (!enCours) {
    enCours = (async () => {
      const velos = await lireVelos();
      const parId = new Map(velos.map((v) => [v.id, v]));
      const aFaire = (await toutesLesSorties()).filter((s) => s.veloId && parId.has(s.veloId) && estVelo(s) && !s.sansTrace && s.source !== 'manuel' && !aJour(s, parId.get(s.veloId)));
      for (const s of aFaire) {
        const velo = parId.get(s.veloId);
        const sig = signatureTransmission(velo);
        let resume = { v: VERSION_VITESSES, sig, r: [] };
        try {
          const f = await lireFichier(s.id);
          if (f && (f.format ?? 'fit') === 'fit') {
            const d = await decoderFichier(f, s.rognage);
            const pts = pointsDetail(d.records);
            let t0 = 0;
            for (const r of d.records) if (r.horodatage instanceof Date && (!t0 || +r.horodatage < t0)) t0 = +r.horodatage;
            const config = configTransmission(velo, s);
            const { changements, estime } = changementsDeLaSortie(d.evenements, pts, config, t0);
            if (changements.length) {
              resume = resumeVitessesSortie(pts, changements, t0, config, sig);
              if (estime) resume.estime = true;
            }
          }
        } catch (e) { console.warn('Vitesses non calculées', s.id, e); }
        await completerSortie(s.id, () => ({ vitesses: resume }));
        await respirer();
      }
      return aFaire.length;
    })().finally(() => { enCours = null; });
  }
  return enCours;
}

/** Usage cumulé de chaque vélo (sorties qui ont des changements de vitesse) */
export async function usagesDesVelos() {
  const [velos, sorties] = await Promise.all([lireVelos(), toutesLesSorties()]);
  return new Map(velos.map((v) => [v.id, usageVelo(sorties.filter((s) => s.veloId === v.id), v)]));
}
