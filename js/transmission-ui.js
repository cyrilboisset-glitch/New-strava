// Bloc « Transmission » du détail d'une sortie : temps par plateau et pignon (grille), rapports les plus
// utilisés (temps, puissance, cadence, vitesse, développement), changements de vitesse, chaîne croisée,
// et nuage puissance / cadence coloré selon le pignon. Texte HTML seulement (testé dans Node).
import { texteRapport } from './transmission.js';
import { nombre, chrono, duree, echapper } from './format.js';

const pct = (v) => `${nombre(v * 100, v < 0.1 ? 1 : 0)} %`;
const dev = (m) => (m ? `${nombre(m, 2)} m` : '–');

/** Couleur d'un pignon : du plus petit (bleu clair) au plus gros (rouge) */
export const couleurPignon = (rang, n) => `hsl(${Math.round(205 - (n > 1 ? rang / (n - 1) : 0) * 205)} 78% 52%)`;

function grille(r) {
  const plateaux = [...r.plateaux].reverse(); // grand plateau en haut
  const maxi = Math.max(...r.rapports.map((x) => x.tempsS), 1);
  const cases = (avant) => r.pignons.map((arr) => {
    const x = r.rapports.find((y) => (y.avant ?? null) === (avant ?? null) && y.arriere === arr);
    if (!x) return `<td class="vide" aria-label="${texteRapport(avant, arr)} : jamais utilisé"></td>`;
    const intensite = Math.max(0.12, x.tempsS / maxi);
    return `<td><button type="button" class="case-rapport" data-avant="${avant ?? ''}" data-arriere="${arr}" style="--i:${intensite.toFixed(2)}" aria-label="${texteRapport(avant, arr)} : ${duree(x.tempsS)}, ${pct(x.part)}">${x.part >= 0.01 ? Math.round(x.part * 100) : '·'}</button></td>`;
  }).join('');
  return `<div class="grille-rapports-defile"><table class="grille-rapports"><thead><tr><th scope="col"><span class="sr-seul">Plateau</span></th>${r.pignons.map((p) => `<th scope="col">${p}</th>`).join('')}</tr></thead>
    <tbody>${plateaux.map((a) => `<tr><th scope="row">${a}</th>${cases(a)}</tr>`).join('')}${r.rapports.some((x) => x.avant == null) ? `<tr><th scope="row">?</th>${cases(null)}</tr>` : ''}</tbody></table></div>
    <p class="aide">Part du temps (en %) sur chaque plateau (lignes) et pignon (colonnes). Touche une case pour le détail.</p>`;
}

/** Ligne de détail d'un rapport (touchée dans la grille ou la liste) */
export function detailRapport(x) {
  return `<b>${texteRapport(x.avant, x.arriere)}</b>${x.rapport ? ` · rapport ${nombre(x.rapport, 2)}` : ''}${x.developpementM ? ` · ${dev(x.developpementM)} par tour` : ''}
    <span>${duree(x.tempsS)} (${pct(x.part)})${x.puissanceW ? ` · ${Math.round(x.puissanceW)} W` : ''}${x.cadence ? ` · ${Math.round(x.cadence)} tr/min` : ''}${x.vitesseKmh ? ` · ${nombre(x.vitesseKmh, 1)} km/h` : ''}</span>`;
}

/** Nuage puissance (haut) / cadence (côté) : un point par instant en pédalant, couleur = pignon */
export function nuagePuissanceCadence(pts, pignons) {
  const sel = pts.filter((p) => p.puissanceW > 0 && p.cadence > 0 && p.arriere != null);
  if (sel.length < 20) return '';
  const pas = Math.max(1, Math.ceil(sel.length / 1200));
  const retenus = sel.filter((_, i) => i % pas === 0);
  const wMax = Math.max(100, Math.ceil(Math.max(...retenus.map((p) => p.puissanceW)) / 50) * 50);
  const cMin = 40; const cMax = Math.max(120, Math.ceil(Math.max(...retenus.map((p) => p.cadence)) / 10) * 10);
  const rang = (a) => Math.max(0, pignons.indexOf(a));
  const points = retenus.map((p) => `<circle cx="${(((p.cadence - cMin) / (cMax - cMin)) * 100).toFixed(1)}" cy="${(100 - (p.puissanceW / wMax) * 100).toFixed(1)}" r="1.5" fill="${couleurPignon(rang(p.arriere), pignons.length)}"/>`).join('');
  const lignesW = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="100" y1="${(100 - f * 100).toFixed(1)}" y2="${(100 - f * 100).toFixed(1)}" class="nuage-grille"/>`).join('');
  const presents = pignons.filter((a) => sel.some((p) => p.arriere === a));
  return `<div class="nuage-rapports">
    <h3 class="sous-titre">Puissance et cadence par pignon</h3>
    <div class="nuage-zone"><svg viewBox="-1 -3 102 106" role="img" aria-label="Puissance en fonction de la cadence, un point par instant, coloré selon le pignon">${lignesW}${points}</svg>
      <span class="nuage-axe haut">${wMax} W</span><span class="nuage-axe bas">0</span><span class="nuage-axe gauche">${cMin}</span><span class="nuage-axe droite">${cMax} tr/min</span></div>
    <div class="nuage-legende" aria-hidden="true">${presents.map((a) => `<span><i style="background:${couleurPignon(rang(a), pignons.length)}"></i>${a}</span>`).join('')}</div>
    <p class="aide">Chaque point = un instant où tu pédales. En bas à droite, tu mouline ; en haut à gauche, tu écrases un gros rapport.</p>
  </div>`;
}

/** Résumé court pour l'en-tête repliable */
export function resumeBloc(r, estime = false) {
  return [estime ? '≈ estimé' : '', r.plusUtilise ? `${texteRapport(r.plusUtilise.avant, r.plusUtilise.arriere)} le plus utilisé` : '', `${r.nbTotal} changement${r.nbTotal > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
}

export function htmlBlocTransmission(r, pts, htmlRepli, { note = '', estime = false } = {}) {
  const top = r.rapports.slice(0, 5);
  const contenu = `
    <dl class="sortie-details detail-grille transmission-chiffres">
      <div class="detail"><dt>Changements de vitesse</dt><dd>${r.nbTotal} (${nombre(r.parHeure, 0)} par heure)</dd></div>
      <div class="detail"><dt>Au plateau / au pignon</dt><dd>${r.nbPlateau} / ${r.nbPignon}</dd></div>
      ${r.plusUtilise ? `<div class="detail"><dt>Le plus utilisé en pédalant</dt><dd>${texteRapport(r.plusUtilise.avant, r.plusUtilise.arriere)}${r.plusUtilise.developpementM ? ` (${dev(r.plusUtilise.developpementM)})` : ''}</dd></div>` : ''}
      ${r.gros ? `<div class="detail"><dt>Plus gros rapport tenu (≥ 10 s)</dt><dd>${texteRapport(r.gros.avant, r.gros.arriere)}${r.gros.puissanceW ? ` · ${Math.round(r.gros.puissanceW)} W` : ''}${r.gros.cadence ? ` · ${Math.round(r.gros.cadence)} tr/min` : ''}</dd></div>` : ''}
      <div class="detail"><dt>Chaîne croisée</dt><dd>${r.croiseS >= 1 ? `${chrono(r.croiseS)} (${pct(r.croisePart)})` : 'jamais'}</dd></div>
    </dl>
    ${grille(r)}
    <p class="detail-rapport" id="detail-rapport" aria-live="polite">${top[0] ? detailRapport(top[0]) : ''}</p>
    <h3 class="sous-titre">Les plus utilisés</h3>
    <ul class="liste-rapports">${top.map((x) => `<li><button type="button" class="ligne-rapport" data-avant="${x.avant ?? ''}" data-arriere="${x.arriere}"><b>${texteRapport(x.avant, x.arriere)}</b><span>${duree(x.tempsS)}</span><span>${x.puissanceW ? `${Math.round(x.puissanceW)} W` : '–'}</span><span>${x.cadence ? `${Math.round(x.cadence)} tr/min` : '–'}</span></button></li>`).join('')}</ul>
    ${nuagePuissanceCadence(pts, r.pignons)}
    ${note ? `<p class="bloc-note">${echapper(note)}</p>` : ''}`;
  return `<section class="carte bloc" id="bloc-transmission">${htmlRepli('transmission', '⚙️ Transmission', echapper(resumeBloc(r, estime)), contenu, false)}</section>`;
}

/** Touche une case ou une ligne : affiche le détail du rapport */
export function installerTransmission(bloc, r) {
  const zone = bloc.querySelector('#detail-rapport');
  bloc.addEventListener('click', (e) => {
    const b = e.target.closest('[data-arriere]');
    if (!b || !zone) return;
    const avant = b.dataset.avant === '' ? null : Number(b.dataset.avant);
    const x = r.rapports.find((y) => (y.avant ?? null) === avant && y.arriere === Number(b.dataset.arriere));
    if (x) zone.innerHTML = detailRapport(x);
  });
}

/** Texte du curseur de la courbe « Rapport » */
export function texteCurseurRapport(p) {
  if (p.arriere == null) return '–';
  return `${texteRapport(p.avant, p.arriere)}${p.developpementM ? ` · ${nombre(p.developpementM, 1)} m` : ''}`;
}

// ---- Usage des vitesses d'un vélo (Profil) ----

const temps = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)} min`);
const km = (m) => `${nombre(m / 1000, m >= 100000 ? 0 : 1)} km`;

function lignesUsage(liste, total, couleur) {
  if (!liste.length) return '';
  const max = Math.max(...liste.map((x) => x.tempsS), 1);
  return liste.map((x, k) => `<div class="usage-ligne"><span class="usage-dents">${x.dents}</span>
    <span class="usage-barre"><i style="width:${Math.max(2, Math.round((x.tempsS / max) * 100))}%;background:${couleur(k, liste.length)}"></i></span>
    <span class="usage-val">${total ? Math.round((x.tempsS / total) * 100) : 0} % · ${temps(x.tempsS)} · ${km(x.distanceM)}</span></div>`).join('');
}

/** Contenu du menu « Usage des vitesses » d'un vélo (u = usageVelo) ; '' s'il n'y a rien à montrer */
export function htmlUsageVelo(u) {
  if (!u || !u.n) return '';
  return `<p class="aide">Sur ${u.n} sortie${u.n > 1 ? 's' : ''} avec les vitesses ${u.nEstimees === u.n ? 'estimées' : 'enregistrées'}${u.nEstimees && u.nEstimees < u.n ? ` (dont ${u.nEstimees} estimée${u.nEstimees > 1 ? 's' : ''} avec la vitesse et la cadence)` : ''} : ${temps(u.tempsS)} de pédalage, ${km(u.distanceM)}, ${u.changements} changements.</p>
    <h4 class="sous-titre">Pignons (petit → gros)</h4>
    <div class="usage">${lignesUsage(u.pignons, u.tempsS, couleurPignon)}</div>
    ${u.nonUtilises.length ? `<p class="aide">Jamais utilisés : ${u.nonUtilises.map((d) => `<b>${d}</b>`).join(', ')}.</p>` : ''}
    ${u.plateaux.length ? `<h4 class="sous-titre">Plateaux</h4><div class="usage">${lignesUsage(u.plateaux, u.tempsS, (k, n) => (k === n - 1 ? 'var(--accent)' : 'var(--objectif)'))}</div>` : ''}
    <p class="bloc-note">Les pignons les plus usés sont ceux où la barre est longue : utile pour décider quand changer la cassette et la chaîne. ${u.nEstimees ? 'Les sorties estimées (sans transmission électronique) peuvent se tromper d\'un pignon. ' : ''}Temps compté seulement entre deux points enregistrés à moins de 10 s l'un de l'autre.</p>`;
}
