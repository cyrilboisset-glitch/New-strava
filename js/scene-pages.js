// Les scènes dans les pages : accueil, Progrès (année en cours) et détail d'une sortie.
import { lireReglage, ecrireReglage, lireFichier } from './db.js';
import { decoderFichier } from './fichier.js';
import { pointsDetail } from './analyse.js';
import { estimationPossible } from './puissance-estimee.js';
import { resumerEstimation } from './profil.js';
import { poidsEstimation } from './poids.js';
import { donneesAnnee, donneesSortie, derniereAvecTrace, seriesSortie } from './scenes-donnees.js';
import { scenesVisibles } from './apparence.js';
import { creerScene } from './scene.js';

let source = null;             // { toutes, profil, objectifs }
let annee = null;              // donneesAnnee() des dernières données
const scenes = { accueil: null, progres: null };
const hotes = { accueil: () => document.getElementById('scene-accueil'), progres: () => document.getElementById('scene-progres') };

/** Relief et puissance de la dernière sortie : son fichier est relu une seule fois (réglage `sceneProfil`) */
async function seriesDerniere(s, profil) {
  if (!s) return null;
  const sig = `${s.id}|${s.rognage ? JSON.stringify([s.rognage.debutMs, s.rognage.finMs, s.rognage.ajoutDebut?.distanceM, s.rognage.ajoutFin?.distanceM]) : ''}`;
  const garde = await lireReglage('sceneProfil');
  if (garde?.sig === sig) return garde.series;
  let series = [];
  const f = await lireFichier(s.id);
  if (f) {
    const pts = pointsDetail((await decoderFichier(f, s.rognage)).records);
    if (!pts.some((p) => p.puissanceW > 0) && estimationPossible(s)) resumerEstimation(pts, poidsEstimation(profil, s.debut));
    series = seriesSortie(pts).map((x) => ({ ...x, v: x.v.map((v) => Math.round(v * 10) / 10) }));
  }
  await ecrireReglage('sceneProfil', { sig, series });
  return series;
}

const titreAnnee = () => `Tableau animé : ${annee.kmLong.replace(/^km/, `${Math.round(annee.km)} km`)}, ${annee.ecartPhrase}. ${annee.sat.map((s) => `${s.n} ${s.v}`).join(', ')}.`;

function montrer(page) {
  const hote = hotes[page]();
  if (!hote) return;
  scenes[page]?.detruire(); scenes[page] = null;
  const oui = scenesVisibles() && !!annee && source.toutes.length > 0;
  hote.hidden = !oui;
  if (oui) scenes[page] = creerScene(hote, page, { donnees: annee, titre: titreAnnee() });
}

let jeton = 0;
/** Données de l'accueil changées : les scènes continuent, avec les nouveaux chiffres */
export async function majScenesAnnee({ toutes, profil }) {
  const j = ++jeton;
  const objectifs = (await lireReglage('objectifs')) ?? [];
  if (j !== jeton) return;
  source = { toutes, profil, objectifs };
  const derniere = derniereAvecTrace(toutes);
  annee = donneesAnnee({ sorties: toutes, profil, objectifs, derniere, seriesDerniere: annee?.derniereId === derniere?.id ? annee?.series : null });
  for (const p of ['accueil', 'progres']) { if (scenes[p] && toutes.length) { scenes[p].donnees(annee); scenes[p].toile.setAttribute('aria-label', titreAnnee()); } else montrer(p); }
  if (!scenesVisibles() || !derniere) return;
  const series = await seriesDerniere(derniere, profil).catch((e) => { console.warn('Scène : dernière sortie', e); return null; });
  if (j !== jeton || !series?.length) return;
  annee = donneesAnnee({ sorties: toutes, profil, objectifs, derniere, seriesDerniere: series });
  for (const p of ['accueil', 'progres']) scenes[p]?.donnees(annee);
}
export const rejouerScene = (page) => scenes[page]?.rejouer();
/** Données pour les aperçus du choix de style (une année vide si l'appli est vide) */
export const donneesApercu = (profil) => annee ?? donneesAnnee({ sorties: [], profil: profil ?? { ftpW: null, poidsKg: null, pesees: [] } });

window.addEventListener('goatout:style', () => { if (source) { montrer('accueil'); montrer('progres'); majScenesAnnee(source).catch((e) => console.warn('Scènes', e)); } });

/**
 * Scène de la page d'une sortie. auDeplacement(i) : point de la sortie sous le doigt.
 * @returns {{ detruire(), placer(i) }}
 */
export function installerSceneSortie(hote, s, pts, profil, auDeplacement) {
  let scene = null;
  const x0 = pts[0]?.distanceM ?? 0; const total = (pts.at(-1)?.distanceM ?? 0) - x0; const enDistance = total > 500;
  const t0 = pts[0]?.tS ?? 0; const temps = (pts.at(-1)?.tS ?? 0) - t0 || 1;
  const part = (p) => (enDistance ? (p.distanceM - x0) / total : (p.tS - t0) / temps);
  const indice = (k) => { let a = 0; let b = pts.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (part(pts[m]) < k) a = m; else b = m; } return Math.abs(part(pts[a]) - k) < Math.abs(part(pts[b]) - k) ? a : b; };
  const g = donneesSortie({ s, pts, profil });
  const poser = () => {
    scene?.detruire(); scene = null;
    const oui = scenesVisibles() && !!g;
    hote.hidden = !oui;
    if (oui) scene = creerScene(hote, 'sortie', { donnees: g, titre: `Sortie animée : ${g.series.map((x) => x.n.toLowerCase()).join(', ')}. Faites glisser le doigt pour parcourir la sortie.`, auDeplacement: (k) => auDeplacement(indice(k)) });
  };
  poser();
  window.addEventListener('goatout:style', poser);
  return { detruire: () => { window.removeEventListener('goatout:style', poser); scene?.detruire(); scene = null; }, placer: (i) => { if (i != null) scene?.placer(part(pts[i])); } };
}
