// « Courbes par année » du bloc de bilans de Progrès : une courbe par année, superposées de janvier à
// décembre, avec des années à cocher. Pour Distance, Temps et Dénivelé : le cumul depuis le 1er janvier ;
// pour la FTP : la FTP estimée de chaque jour, avec un tableau année par année.
import { historiqueFtp } from './stats.js';
import { GRANDEURS, anneesDepuisLeDebut, courbeAnnee, ftpParAnnee, dateDuJour } from './annuel.js';
import { nombre, majuscule } from './format.js';

const PALETTE = ['#f0cf73', '#4d8ef7', '#37c27b', '#e5484d', '#a855f7', '#ff9a2f', '#2fb5c9', '#9aa3b2', '#d946a8', '#84cc16'];
const INITIALES = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const fmtJourMois = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** Années cochées : null = pas encore choisi (les 4 dernières par défaut) */
const etat = { actives: null };

const couleur = (annee, courant) => PALETTE[(courant - annee) % PALETTE.length];

function anneesActives(toutes) {
  if (!etat.actives) return toutes.slice(-4);
  return toutes.filter((a) => etat.actives.has(a));
}

/** Coche ou décoche une année ; « toutes » / « dernieres » pour les raccourcis */
export function basculerAnnee(valeur, toutes) {
  const courantes = new Set(anneesActives(toutes));
  if (valeur === 'toutes') etat.actives = new Set(toutes);
  else if (valeur === 'dernieres') etat.actives = new Set(toutes.slice(-3));
  else {
    const a = Number(valeur);
    if (courantes.has(a)) courantes.delete(a); else courantes.add(a);
    etat.actives = courantes;
  }
}

function htmlPuces(toutes, actives, courant) {
  return `<div class="an-puces" role="group" aria-label="Années à comparer">
    ${toutes.map((a) => `<button type="button" class="an-puce" data-annee="${a}" aria-pressed="${actives.includes(a)}" style="--c:${couleur(a, courant)}">${a}</button>`).join('')}
    <button type="button" class="an-raccourci" data-annee="toutes">Toutes</button>
    <button type="button" class="an-raccourci" data-annee="dernieres">3 dernières</button>
  </div>`;
}

const reperesMois = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const grille = () => reperesMois.map((j) => `<line class="an-mois-trait" x1="${((j / 364) * 300).toFixed(1)}" x2="${((j / 364) * 300).toFixed(1)}" y1="0" y2="100"/>`).join('');
const nomsMois = () => `<div class="an-mois-noms">${INITIALES.map((m) => `<span>${m}</span>`).join('')}</div>`;

function htmlCumul(sorties, actives, courant, maintenantMs, grandeur) {
  const g = GRANDEURS[grandeur];
  const courbes = actives.map((a) => courbeAnnee(sorties, a, maintenantMs, grandeur));
  const haut = Math.max(1, ...courbes.map((c) => c.total)) * 1.05;
  const traits = courbes.map((c) => {
    const n = c.cumul.length;
    let d = '';
    c.cumul.forEach((v, j) => { if (v != null) d += `${d ? 'L' : 'M'}${((j / (n - 1)) * 300).toFixed(1)} ${(100 - (v / haut) * 100).toFixed(1)}`; });
    return `<path class="an-ligne" data-nom="${c.annee}" style="--c:${couleur(c.annee, courant)}" d="${d}"/>`;
  }).join('');
  const legende = courbes.map((c) => `<span class="an-leg" style="--c:${couleur(c.annee, courant)}"><i></i>${c.annee} · <b>${nombre(c.total, g.dec)} ${g.unite}</b></span>`).join('');
  return `
  <p class="courbes-position" id="an-position">${courbes.length ? 'Touchez la courbe pour comparer les années au même jour' : 'Cochez au moins une année'}</p>
  <div class="an-graph" id="an-graph"><svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${grille()}${traits}</svg><span class="an-curseur" hidden></span></div>
  ${nomsMois()}
  <div class="an-legende">${legende}</div>
  <p class="bloc-note">${g.nom} cumulé depuis le 1er janvier, chaque année sur sa courbe. Les séances de home trainer en workout comptent leur temps, pas leurs km ni leur dénivelé.</p>`;
}

function htmlFtp(toutes, actives, courant, maintenantMs) {
  const points = historiqueFtp(toutes);
  if (points.length < 2) {
    return '<p class="bloc-note">Il faut au moins deux sorties avec capteur de puissance et un effort de 20 minutes pour tracer la FTP.</p>';
  }
  const parAnnee = ftpParAnnee(points, maintenantMs);
  const visibles = parAnnee.filter((p) => actives.includes(p.annee));
  const valeurs = visibles.flatMap((p) => p.serie.filter((v) => v != null));
  let graphique = `<p class="bloc-note">Aucune FTP estimée pour les années cochées.</p>`;
  if (valeurs.length) {
    const bas = Math.min(...valeurs) - 8;
    const haut = Math.max(...valeurs) + 8;
    const y = (w) => 100 - ((w - bas) / (haut - bas)) * 100;
    const traits = visibles.map((p) => {
      const n = p.serie.length;
      let d = '';
      p.serie.forEach((v, j) => { if (v != null) d += `${d ? 'L' : 'M'}${((j / (n - 1)) * 300).toFixed(1)} ${y(v).toFixed(1)}`; });
      return `<path class="an-ligne" data-nom="${p.annee}" style="--c:${couleur(p.annee, courant)}" d="${d}"/>`;
    }).join('');
    const legende = visibles.map((p) => `<span class="an-leg" style="--c:${couleur(p.annee, courant)}"><i></i>${p.annee} · <b>${nombre(p.moyenneW)} W</b> en moyenne</span>`).join('');
    graphique = `
    <p class="courbes-position" id="an-position">Touchez la courbe pour comparer les années au même jour</p>
    <div class="an-graph" id="an-graph"><svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${grille()}${traits}</svg><span class="an-curseur" hidden></span></div>
    ${nomsMois()}
    <div class="an-legende">${legende}</div>`;
  }
  const lignes = parAnnee.map((p) => `<tr><th>${p.annee}${p.annee === courant ? ' <small>en cours</small>' : ''}</th>
      <td><b>${nombre(p.moyenneW)}</b></td><td>${nombre(p.maxW)}</td><td>${nombre(p.debutW)} → ${nombre(p.finW)}</td>
      <td class="${p.evolutionW >= 0 ? 'an-plus' : 'an-moins'}">${p.evolutionW >= 0 ? '+' : '−'}${nombre(Math.abs(p.evolutionW))} W</td></tr>`).join('');
  return `${graphique}
  <div class="vit-scroll"><table class="vit-table an-table">
    <thead><tr><th>Année</th><th>Moyenne</th><th>Max</th><th>Début → fin</th><th>Évolution</th></tr></thead>
    <tbody>${lignes}</tbody>
  </table></div>
  <p class="bloc-note">FTP estimée de chaque jour (95 % du meilleur 20 min des 6 semaines qui finissent ce jour-là ; la dernière estimation est gardée jusqu'à la suivante). Évolution = FTP en fin d'année moins FTP en fin d'année précédente. Une baisse veut souvent dire « pas d'effort de 20 min à fond ces mois-là ».</p>`;
}

/** Années à cocher + courbes superposées, pour la mesure choisie : 'distance', 'temps', 'denivele' ou 'ftp' */
export function htmlCourbesAnnees(sorties, toutes, mesure, maintenantMs) {
  const annees = anneesDepuisLeDebut(toutes, maintenantMs);
  if (!annees.length) return '';
  const courant = new Date(maintenantMs).getFullYear();
  const actives = anneesActives(annees);
  return `<div id="courbes-annees">${htmlPuces(annees, actives, courant)}${
    mesure === 'ftp' ? htmlFtp(toutes, actives, courant, maintenantMs) : htmlCumul(sorties, actives, courant, maintenantMs, mesure)}</div>`;
}

/** Curseur de la courbe (toucher / glisser) ; à appeler après chaque (re)dessin */
export function installerCourbesAnnees(page, sorties, toutes, mesure, maintenantMs) {
  const bloc = page.querySelector('#courbes-annees');
  const graph = bloc?.querySelector('#an-graph');
  if (!graph) return;
  const annees = anneesDepuisLeDebut(toutes, maintenantMs);
  const courant = new Date(maintenantMs).getFullYear();
  const actives = anneesActives(annees);
  let valeurAuJour;
  if (mesure === 'ftp') {
    const par = new Map(ftpParAnnee(historiqueFtp(toutes), maintenantMs).map((p) => [p.annee, p]));
    valeurAuJour = (a, j) => { const p = par.get(a); const v = p?.serie[Math.min(j, p.serie.length - 1)]; return v == null ? null : `${nombre(v)} W`; };
  } else {
    const g = GRANDEURS[mesure];
    const courbes = new Map(actives.map((a) => [a, courbeAnnee(sorties, a, maintenantMs, mesure)]));
    valeurAuJour = (a, j) => { const c = courbes.get(a); const v = c.cumul[Math.min(j, c.cumul.length - 1)]; return v == null ? null : `${nombre(v, g.dec)} ${g.unite}`; };
  }
  const position = bloc.querySelector('#an-position');
  const curseur = graph.querySelector('.an-curseur');
  const placer = (clientX) => {
    const r = graph.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const j = Math.round(f * 364);
    curseur.hidden = false;
    curseur.style.left = `${(f * 100).toFixed(2)}%`;
    const parts = actives.map((a) => { const v = valeurAuJour(a, j); return v ? `<span style="color:${couleur(a, courant)}">${a} <b>${v}</b></span>` : null; }).filter(Boolean);
    position.innerHTML = `${majuscule(fmtJourMois.format(dateDuJour(2025, Math.min(j, 364))))} · ${parts.join(' · ') || 'pas encore'}`;
  };
  graph.addEventListener('pointerdown', (e) => placer(e.clientX));
  graph.addEventListener('pointermove', (e) => placer(e.clientX));
}
