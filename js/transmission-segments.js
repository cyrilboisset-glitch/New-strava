// Vitesses sur un segment : pignon, développement, cadence et puissance de chaque passage,
// et comparaison de deux passages le long du segment. Les fichiers sont relus à la demande
// (bouton « Analyser les vitesses ») : rien n'est gardé dans les passages.
import { lireFichier } from './db.js';
import { decoderFichier } from './fichier.js';
import { pointsDetail } from './analyse.js';
import { changementsDeLaSortie, configTransmission, appliquerRapports, resumePassage, profilPassage, texteRapport } from './transmission.js';
import { nombre, chrono, echapper, fmtDate } from './format.js';

const COULEUR_A = '#ff8a3d';
const COULEUR_B = '#4d8ef7';

const premierIndice = (pts, tS) => { let i = 0; while (i < pts.length - 1 && pts[i].tS < tS) i++; return i; };

/**
 * Relit les fichiers des sorties qui ont des passages et calcule les vitesses de chaque passage.
 * @returns {Promise<{resultats: object[], sansVitesses: number}>}
 */
export async function analyserVitessesPassages(passages, sorties, velos, progression = () => {}) {
  const parSortie = new Map();
  for (const p of passages) { const l = parSortie.get(p.sortieId) ?? []; l.push(p); parSortie.set(p.sortieId, l); }
  const resultats = [];
  let sansVitesses = 0; let fait = 0;
  for (const [sortieId, liste] of parSortie) {
    progression(fait++, parSortie.size);
    const s = sorties.get(sortieId);
    try {
      const f = s ? await lireFichier(sortieId) : null;
      if (!f || (f.format ?? 'fit') !== 'fit') { sansVitesses += liste.length; continue; }
      const d = await decoderFichier(f, s.rognage);
      const pts = pointsDetail(d.records);
      let t0 = 0;
      for (const r of d.records) if (r.horodatage instanceof Date && (!t0 || +r.horodatage < t0)) t0 = +r.horodatage;
      const config = configTransmission(velos.find((v) => v.id === s.veloId), s);
      const { changements, estime } = changementsDeLaSortie(d.evenements, pts, config, t0);
      if (!changements.length) { sansVitesses += liste.length; continue; }
      if (!appliquerRapports(pts, changements, t0, config).avecDonnees) { sansVitesses += liste.length; continue; }
      for (const p of liste) {
        const pe = { debutS: p.debutS, finS: p.finS, iDebut: premierIndice(pts, p.debutS), iFin: premierIndice(pts, p.finS) };
        const resume = resumePassage(pts, pe, changements, config, t0);
        if (!resume) { sansVitesses++; continue; }
        resultats.push({ passage: p, sortie: s, resume, profil: profilPassage(pts, pe), config, estime });
      }
    } catch (e) {
      console.warn('Vitesses du passage illisibles', sortieId, e);
      sansVitesses += liste.length;
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  progression(parSortie.size, parSortie.size);
  return { resultats, sansVitesses };
}

// ---- Dessin ----

/** Deux courbes superposées (A, B) sur la longueur du segment ; null = trou. */
function courbes2(titre, unite, a, b, { dec = 0, pas = false } = {}) {
  const vals = [...a, ...b].filter((v) => v != null);
  if (!vals.length) return '';
  let min = Math.min(...vals); let max = Math.max(...vals);
  if (max - min < 1e-9) { min -= 1; max += 1; }
  const marge = (max - min) * 0.1; min -= marge; max += marge;
  const W = 300; const H = 90;
  const x = (j, n) => (j / (n - 1)) * W;
  const y = (v) => H - ((v - min) / (max - min)) * H;
  const trace = (arr, couleur) => {
    let d = ''; let levee = true; let prec = null;
    arr.forEach((v, j) => {
      if (v == null) { levee = true; return; }
      const X = x(j, arr.length).toFixed(1); const Y = y(v).toFixed(1);
      if (levee) d += `M${X} ${Y}`; else d += pas ? `H${X}V${Y}` : `L${X} ${Y}`;
      levee = false; prec = v;
    });
    void prec;
    return d ? `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` : '';
  };
  const f = (v) => nombre(v, dec);
  return `<div class="vit-courbe"><p class="vit-titre">${titre}<small>${unite}</small></p>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${titre}">
      <line x1="0" x2="${W}" y1="${y((min + max) / 2).toFixed(1)}" y2="${y((min + max) / 2).toFixed(1)}" stroke="var(--ligne)" stroke-dasharray="3 4"/>
      ${trace(a, COULEUR_A)}${trace(b, COULEUR_B)}</svg>
    <span class="vit-min">${f(min + marge)}</span><span class="vit-max">${f(max - marge)}</span></div>`;
}

const diff = (a, b, dec = 0, unite = '') => (a == null || b == null ? '' : `${a - b > 0 ? '+' : a - b < 0 ? '−' : ''}${nombre(Math.abs(a - b), dec)}${unite}`);

const heureDe = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const libelle = (r) => `${fmtDate.format(r.passage.debut)} ${heureDe(r.passage.debut)} · ${chrono(r.passage.dureeS)}`;

/** Menu « Vitesses sur ce segment » : tableau des passages + comparaison de deux */
export function htmlVitessesSegment(etat) {
  if (!etat || etat === 'repos') {
    return `<p class="aide">Pignon, développement et cadence de chaque passage, et comparaison de deux passages (tes fichiers sont relus : quelques secondes).</p>
      <button class="btn secondaire" type="button" data-action="vitesses-analyser">Analyser les vitesses</button>`;
  }
  if (etat.encours) return `<p class="aide">Lecture des fichiers… ${etat.fait ?? 0} / ${etat.total ?? '?'}</p>`;
  const { resultats, sansVitesses } = etat;
  if (!resultats.length) {
    return `<p class="aide">Aucun passage avec les vitesses enregistrées${sansVitesses ? ` (${sansVitesses} passage${sansVitesses > 1 ? 's' : ''} sans vitesses dans le fichier ou sans cassette connue)` : ''}. Il faut un groupe électronique relié au compteur, et la cassette de ton vélo dans Profil si le compteur n'envoie que des numéros.</p>`;
  }
  const par = [...resultats].sort((x, y) => y.passage.debut - x.passage.debut);
  const A = resultats.find((r) => r.passage.id === etat.a) ?? [...resultats].sort((x, y) => x.passage.dureeS - y.passage.dureeS)[0];
  const B = resultats.find((r) => r.passage.id === etat.b) ?? par.find((r) => r !== A) ?? null;
  const lignes = par.map((r) => {
    const m = r.resume; const pr = m.principal;
    return `<tr><td>${fmtDate.format(r.passage.debut)}</td><td>${chrono(r.passage.dureeS)}</td>
      <td><b>${r.estime ? '≈ ' : ''}${pr ? texteRapport(pr.avant, pr.arriere) : '–'}</b></td><td>${m.nbChangements}</td>
      <td>${m.cadenceMoy ? Math.round(m.cadenceMoy) : '–'}</td><td>${m.developpementMoyM ? nombre(m.developpementMoyM, 1) : '–'}</td><td>${m.puissanceMoyW ? Math.round(m.puissanceMoyW) : r.passage.puissanceMoyW ?? '–'}</td></tr>`;
  }).join('');
  const options = (sel) => par.map((r) => `<option value="${echapper(r.passage.id)}"${r === sel ? ' selected' : ''}>${libelle(r)}</option>`).join('');
  let compar = '';
  if (A && B) {
    const pa = A.profil; const pb = B.profil; const ma = A.resume; const mb = B.resume;
    const ligne = (nom, va, vb, d) => `<tr><th scope="row">${nom}</th><td>${va}</td><td>${vb}</td><td>${d}</td></tr>`;
    const pra = ma.principal; const prb = mb.principal;
    compar = `
    <div class="vit-compare">
      <label><i style="background:${COULEUR_A}"></i><select data-vit="a" aria-label="Passage A">${options(A)}</select></label>
      <label><i style="background:${COULEUR_B}"></i><select data-vit="b" aria-label="Passage B">${options(B)}</select></label>
    </div>
    <table class="vit-table comparaison"><thead><tr><th></th><th>A</th><th>B</th><th>A − B</th></tr></thead><tbody>
      ${ligne('Temps', chrono(A.passage.dureeS), chrono(B.passage.dureeS), diff(A.passage.dureeS, B.passage.dureeS, 0, ' s'))}
      ${ligne('Puissance (W)', ma.puissanceMoyW ? Math.round(ma.puissanceMoyW) : '–', mb.puissanceMoyW ? Math.round(mb.puissanceMoyW) : '–', diff(ma.puissanceMoyW && Math.round(ma.puissanceMoyW), mb.puissanceMoyW && Math.round(mb.puissanceMoyW)))}
      ${ligne('Cadence (tr/min)', ma.cadenceMoy ? Math.round(ma.cadenceMoy) : '–', mb.cadenceMoy ? Math.round(mb.cadenceMoy) : '–', diff(ma.cadenceMoy && Math.round(ma.cadenceMoy), mb.cadenceMoy && Math.round(mb.cadenceMoy)))}
      ${ligne('Rapport le plus utilisé', pra ? texteRapport(pra.avant, pra.arriere) : '–', prb ? texteRapport(prb.avant, prb.arriere) : '–', '')}
      ${ligne('Développement moyen (m)', ma.developpementMoyM ? nombre(ma.developpementMoyM, 1) : '–', mb.developpementMoyM ? nombre(mb.developpementMoyM, 1) : '–', diff(ma.developpementMoyM, mb.developpementMoyM, 1))}
      ${ligne('Changements de vitesse', ma.nbChangements, mb.nbChangements, diff(ma.nbChangements, mb.nbChangements))}
    </tbody></table>
    <div class="vit-courbes">
      ${courbes2('Pignon', 'dents', pa.arriere, pb.arriere, { pas: true })}
      ${courbes2('Développement', 'm par tour', pa.developpementM, pb.developpementM, { dec: 1, pas: true })}
      ${courbes2('Puissance', 'W', pa.puissanceW, pb.puissanceW)}
      ${courbes2('Cadence', 'tr/min', pa.cadence, pb.cadence)}
      <p class="vit-axe"><span>départ</span><span>arrivée</span></p>
    </div>
    <p class="bloc-note"><b style="color:${COULEUR_A}">━ A</b> et <b style="color:${COULEUR_B}">━ B</b> : courbes tracées sur la longueur du segment (0 → 100 %), puissance et cadence lissées sur environ ${nombre(A.profil.longueurM / 60, 0)} m.</p>`;
  }
  return `<div class="vit-scroll"><table class="vit-table"><thead><tr><th>Date</th><th>Temps</th><th>Rapport</th><th>Chgt</th><th>tr/min</th><th>Dév. m</th><th>W</th></tr></thead><tbody>${lignes}</tbody></table></div>
    ${sansVitesses ? `<p class="aide">${sansVitesses} autre${sansVitesses > 1 ? 's' : ''} passage${sansVitesses > 1 ? 's' : ''} sans vitesses enregistrées.</p>` : ''}
    ${compar}
    ${resultats.some((r) => r.estime) ? '<p class="aide">≈ : rapport estimé avec la vitesse et la cadence (pas de transmission électronique) : peut se tromper d\'un pignon.</p>' : ''}
    <p class="bloc-note">« Rapport » = le plus utilisé en pédalant pendant le passage (plateau × pignon). « Chgt » = changements de vitesse pendant le passage.</p>`;
}

export const couleursComparaison = { A: COULEUR_A, B: COULEUR_B };
