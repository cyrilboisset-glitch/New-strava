// Comparatif annuel (onglet Progrès) : km cumulés de chaque année superposés, dénivelé par mois en
// bâtonnets, FTP estimée par année, analyse année par année depuis la première sortie.
import { historiqueFtp } from './stats.js';
import { anneesDepuisLeDebut, courbeKmAnnee, denivelesParMois, ftpParAnnee, bilanAnnuel, dateDuJour } from './annuel.js';
import { nombre, duree, fmtDate, majuscule } from './format.js';

const PALETTE = ['#f0cf73', '#4d8ef7', '#37c27b', '#e5484d', '#a855f7', '#ff9a2f', '#2fb5c9', '#9aa3b2', '#d946a8', '#84cc16'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const INITIALES = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/** Années cochées : null = pas encore choisi (les 4 dernières par défaut) */
const etat = { actives: null };

const couleur = (annee, courant) => PALETTE[(courant - annee) % PALETTE.length];
const fmtJourMois = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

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

const signePct = (v) => (v == null ? '' : `${v >= 0 ? '+' : '−'}${nombre(Math.abs(v), 0)} %`);
const classePct = (v) => (v == null ? '' : v >= 0 ? 'an-plus' : 'an-moins');

function htmlPuces(toutes, actives, courant) {
  return `<div class="an-puces" role="group" aria-label="Années à comparer">
    ${toutes.map((a) => `<button type="button" class="an-puce" data-annee="${a}" aria-pressed="${actives.includes(a)}" style="--c:${couleur(a, courant)}">${a}</button>`).join('')}
    <button type="button" class="an-raccourci" data-annee="toutes">Toutes</button>
    <button type="button" class="an-raccourci" data-annee="dernieres">3 dernières</button>
  </div>`;
}

function htmlKm(sorties, actives, courant, maintenantMs) {
  const courbes = actives.map((a) => courbeKmAnnee(sorties, a, maintenantMs));
  const haut = Math.max(10, ...courbes.map((c) => c.totalKm)) * 1.05;
  const x = (j, n) => (j / (n - 1)) * 300;
  const y = (v) => 100 - (v / haut) * 100;
  const traits = courbes.map((c) => {
    const n = c.cumulKm.length;
    let d = '';
    c.cumulKm.forEach((v, j) => { if (v != null) d += `${d ? 'L' : 'M'}${x(j, n).toFixed(1)} ${y(v).toFixed(1)}`; });
    return `<path class="an-ligne" style="--c:${couleur(c.annee, courant)}" d="${d}"/>`;
  }).join('');
  // repères : début de chaque mois (année non bissextile, suffisant pour la grille)
  const reperes = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334].map((j, m) =>
    `<line class="an-mois-trait" x1="${x(j, 365).toFixed(1)}" x2="${x(j, 365).toFixed(1)}" y1="0" y2="100"/>`).join('');
  const legende = courbes.map((c) => `<span class="an-leg" style="--c:${couleur(c.annee, courant)}"><i></i>${c.annee} · <b>${nombre(c.totalKm)} km</b></span>`).join('');
  return `
  <h3 class="an-titre">Kilomètres cumulés</h3>
  <p class="courbes-position" id="an-km-position">${courbes.length ? 'Touchez la courbe pour comparer les années au même jour' : 'Cochez au moins une année'}</p>
  <div class="an-graph" id="an-km-graph" data-haut="${haut.toFixed(1)}">
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${reperes}${traits}</svg>
    <span class="an-curseur" hidden></span>
  </div>
  <div class="an-mois-noms">${INITIALES.map((m) => `<span>${m}</span>`).join('')}</div>
  <div class="an-legende">${legende}</div>`;
}

function htmlDenivele(sorties, actives, courant) {
  const parAnnee = actives.map((a) => ({ annee: a, mois: denivelesParMois(sorties, a) }));
  const max = Math.max(50, ...parAnnee.flatMap((p) => p.mois));
  const groupes = MOIS.map((nom, m) => `
    <div class="an-groupe" data-mois="${m}">
      <div class="an-batons">${parAnnee.map((p) => `<span class="an-baton" style="--c:${couleur(p.annee, courant)};height:${((p.mois[m] / max) * 100).toFixed(1)}%"></span>`).join('')}</div>
    </div>`).join('');
  const totaux = parAnnee.map((p) => `<span class="an-leg" style="--c:${couleur(p.annee, courant)}"><i></i>${p.annee} · <b>${nombre(p.mois.reduce((s, v) => s + v, 0))} m</b></span>`).join('');
  return `
  <h3 class="an-titre">Dénivelé positif par mois</h3>
  <p class="courbes-position" id="an-den-position">${parAnnee.length ? 'Touchez un mois pour lire les valeurs' : 'Cochez au moins une année'}</p>
  <div class="an-barres" id="an-den-barres" data-max="${max}">${groupes}</div>
  <div class="an-mois-noms">${INITIALES.map((m) => `<span>${m}</span>`).join('')}</div>
  <div class="an-legende">${totaux}</div>`;
}

function htmlFtp(pointsFtp, actives, courant, maintenantMs) {
  if (pointsFtp.length < 2) {
    return `<h3 class="an-titre">FTP estimée par année</h3>
      <p class="bloc-note">Il faut au moins deux sorties avec capteur de puissance et un effort de 20 minutes pour analyser la FTP.</p>`;
  }
  const parAnnee = ftpParAnnee(pointsFtp, maintenantMs);
  const visibles = parAnnee.filter((p) => actives.includes(p.annee));
  const valeurs = visibles.flatMap((p) => p.serie.filter((v) => v != null));
  const toutesMoy = parAnnee.map((p) => p.moyenneW);
  let graphique = '';
  if (valeurs.length) {
    const bas = Math.min(...valeurs) - 8;
    const haut = Math.max(...valeurs) + 8;
    const y = (w) => 100 - ((w - bas) / (haut - bas)) * 100;
    const traits = visibles.map((p) => {
      const n = p.serie.length;
      let d = '';
      p.serie.forEach((v, j) => { if (v != null) d += `${d ? 'L' : 'M'}${((j / (n - 1)) * 300).toFixed(1)} ${y(v).toFixed(1)}`; });
      return `<path class="an-ligne" style="--c:${couleur(p.annee, courant)}" d="${d}"/>`;
    }).join('');
    graphique = `
    <p class="courbes-position" id="an-ftp-position">Touchez la courbe pour comparer les années au même jour</p>
    <div class="an-graph" id="an-ftp-graph" data-bas="${bas}" data-haut="${haut}">
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${traits}</svg>
      <span class="an-curseur" hidden></span>
    </div>
    <div class="an-mois-noms">${INITIALES.map((m) => `<span>${m}</span>`).join('')}</div>`;
  }
  // évolution de la moyenne d'année en année
  const bas = Math.min(...toutesMoy) - 6;
  const haut = Math.max(...toutesMoy) + 6;
  const n = parAnnee.length;
  const px = (i) => (n > 1 ? 10 + (i / (n - 1)) * 280 : 150);
  const py = (w) => 100 - ((w - bas) / (haut - bas || 1)) * 100;
  const evol = parAnnee.map((p, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(p.moyenneW).toFixed(1)}`).join('');
  const pastilles = parAnnee.map((p, i) => `<span class="an-pastille" style="left:${((px(i) / 300) * 100).toFixed(1)}%;top:${py(p.moyenneW).toFixed(1)}%;--c:${couleur(p.annee, courant)}"><b>${nombre(p.moyenneW)}</b></span>`).join('');
  const noms = parAnnee.map((p, i) => `<span style="left:${((px(i) / 300) * 100).toFixed(1)}%">${p.annee}</span>`).join('');
  const lignes = parAnnee.map((p) => `<tr><th>${p.annee}${p.annee === courant ? ' <small>en cours</small>' : ''}</th>
      <td><b>${nombre(p.moyenneW)}</b></td><td>${nombre(p.maxW)}</td><td>${nombre(p.debutW)} → ${nombre(p.finW)}</td>
      <td class="${p.evolutionW >= 0 ? 'an-plus' : 'an-moins'}">${p.evolutionW >= 0 ? '+' : '−'}${nombre(Math.abs(p.evolutionW))} W</td></tr>`).join('');
  return `
  <h3 class="an-titre">FTP estimée par année</h3>
  ${graphique}
  <h4 class="an-sous-titre">Moyenne de chaque année</h4>
  <div class="an-evol">
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path class="an-ligne an-ligne-evol" d="${evol}"/></svg>
    ${pastilles}
    <div class="an-evol-noms">${noms}</div>
  </div>
  <div class="vit-scroll"><table class="vit-table an-table">
    <thead><tr><th>Année</th><th>Moyenne</th><th>Max</th><th>Début → fin</th><th>Évolution</th></tr></thead>
    <tbody>${lignes}</tbody>
  </table></div>
  <p class="bloc-note">Moyenne = la FTP estimée de chaque jour de l'année (la dernière estimation est gardée jusqu'à la suivante), en W. Évolution = FTP en fin d'année moins FTP en fin d'année précédente. Une baisse veut souvent dire « pas d'effort de 20 min à fond ces mois-là ».</p>`;
}

function htmlAnalyse(bilans, ftpParAn, courant) {
  if (!bilans.length) return '';
  const ftpDe = new Map(ftpParAn.map((p) => [p.annee, p]));
  const lignes = [...bilans].reverse().map((b) => {
    const f = ftpDe.get(b.annee);
    return `<tr><th>${b.annee}${b.enCours ? ' <small>en cours</small>' : ''}</th>
      <td>${nombre(b.n)}</td><td><b>${nombre(b.distanceM / 1000)}</b></td><td>${nombre(b.denivelePosM)}</td>
      <td>${duree(b.dureeS)}</td><td>${nombre(b.joursActifs)}</td><td>${b.vitesseKmh ? nombre(b.vitesseKmh, 1) : '–'}</td>
      <td>${f ? nombre(f.moyenneW) : '–'}</td>
      <td class="${classePct(b.vs?.distance)}">${b.vs ? signePct(b.vs.distance) + (b.vs.memeDate ? '*' : '') : '–'}</td></tr>`;
  }).join('');
  // phrases : ce qui ressort depuis le début
  const phrases = [];
  const pleines = bilans.filter((b) => !b.enCours && b.distanceM > 0);
  const meilleureKm = pleines.reduce((m, b) => (!m || b.distanceM > m.distanceM ? b : m), null);
  if (meilleureKm) phrases.push(`Meilleure année en distance : <b>${meilleureKm.annee}</b> (${nombre(meilleureKm.distanceM / 1000)} km).`);
  const meilleureDen = pleines.reduce((m, b) => (!m || b.denivelePosM > m.denivelePosM ? b : m), null);
  if (meilleureDen && meilleureDen.denivelePosM > 0) phrases.push(`Plus de dénivelé : <b>${meilleureDen.annee}</b> (${nombre(meilleureDen.denivelePosM)} m).`);
  const ftpMax = ftpParAn.reduce((m, p) => (!m || p.moyenneW > m.moyenneW ? p : m), null);
  if (ftpMax && ftpParAn.length > 1) phrases.push(`FTP moyenne la plus haute : <b>${ftpMax.annee}</b> (${nombre(ftpMax.moyenneW)} W).`);
  const enCours = bilans.find((b) => b.enCours);
  if (enCours?.vs?.memeDate && enCours.vs.distance != null) {
    phrases.push(`${enCours.annee} à ce jour : ${nombre(enCours.distanceM / 1000)} km contre ${nombre(enCours.distanceMemeDatePrecedenteM / 1000)} km l'an dernier à la même date (<b class="${classePct(enCours.vs.distance)}">${signePct(enCours.vs.distance)}</b>).`);
  }
  return `
  <h3 class="an-titre">Analyse année par année</h3>
  <div class="vit-scroll"><table class="vit-table an-table">
    <thead><tr><th>Année</th><th>Sorties</th><th>km</th><th>D+ (m)</th><th>Temps</th><th>Jours actifs</th><th>km/h</th><th>FTP moy.</th><th>km vs avant</th></tr></thead>
    <tbody>${lignes}</tbody>
  </table></div>
  ${phrases.length ? `<ul class="an-phrases">${phrases.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}
  <p class="bloc-note">Vélo en workout (home trainer) : le temps compte, pas les km ni le dénivelé. * Année en cours : comparée à l'année d'avant au même jour, pas à l'année entière. Les 4 dernières années sont cochées d'office.</p>`;
}

/** Bloc complet. sorties = celles du filtre d'activité ; toutes = pour la FTP */
export function blocAnnuel(sorties, toutes, maintenantMs) {
  const annees = anneesDepuisLeDebut(sorties, maintenantMs);
  if (!annees.length) return '';
  const courant = new Date(maintenantMs).getFullYear();
  const actives = anneesActives(annees);
  const points = historiqueFtp(toutes);
  const bilans = bilanAnnuel(sorties, maintenantMs);
  const ftpAn = ftpParAnnee(points, maintenantMs);
  return `
  <section class="carte bloc" id="bloc-annuel">
    <h2 class="bloc-titre">Comparatif annuel</h2>
    ${htmlPuces(annees, actives, courant)}
    ${htmlKm(sorties, actives, courant, maintenantMs)}
    ${htmlDenivele(sorties, actives, courant)}
    ${htmlFtp(points, actives, courant, maintenantMs)}
    ${htmlAnalyse(bilans, ftpAn, courant)}
  </section>`;
}

/** Curseurs des deux courbes et toucher des mois ; à appeler après chaque (re)dessin du bloc */
export function installerAnnuel(page, sorties, toutes, maintenantMs) {
  const bloc = page.querySelector('#bloc-annuel');
  if (!bloc) return;
  const annees = anneesDepuisLeDebut(sorties, maintenantMs);
  const courant = new Date(maintenantMs).getFullYear();
  const actives = anneesActives(annees);

  const curseurCourbe = (graph, position, texteAuJour) => {
    if (!graph) return;
    const curseur = graph.querySelector('.an-curseur');
    const placer = (clientX) => {
      const r = graph.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const j = Math.round(f * 364);
      curseur.hidden = false;
      curseur.style.left = `${(f * 100).toFixed(2)}%`;
      position.innerHTML = texteAuJour(j);
    };
    graph.addEventListener('pointerdown', (e) => placer(e.clientX));
    graph.addEventListener('pointermove', (e) => placer(e.clientX));
  };

  const dateTexte = (j) => majuscule(fmtJourMois.format(dateDuJour(2025, Math.min(j, 364))));

  const courbesKm = new Map(actives.map((a) => [a, courbeKmAnnee(sorties, a, maintenantMs)]));
  curseurCourbe(bloc.querySelector('#an-km-graph'), bloc.querySelector('#an-km-position'), (j) => {
    const parts = actives.map((a) => {
      const c = courbesKm.get(a);
      const jj = Math.min(j, c.cumulKm.length - 1);
      const v = c.cumulKm[jj];
      return v == null ? null : `<span style="color:${couleur(a, courant)}">${a} <b>${nombre(v)} km</b></span>`;
    }).filter(Boolean);
    return `${dateTexte(j)} · ${parts.join(' · ') || 'pas encore'}`;
  });

  const ftps = new Map(ftpParAnnee(historiqueFtp(toutes), maintenantMs).map((p) => [p.annee, p]));
  curseurCourbe(bloc.querySelector('#an-ftp-graph'), bloc.querySelector('#an-ftp-position'), (j) => {
    const parts = actives.map((a) => {
      const p = ftps.get(a);
      const v = p?.serie[Math.min(j, p.serie.length - 1)];
      return v == null ? null : `<span style="color:${couleur(a, courant)}">${a} <b>${nombre(v)} W</b></span>`;
    }).filter(Boolean);
    return `${dateTexte(j)} · ${parts.join(' · ') || 'pas encore'}`;
  });

  const barres = bloc.querySelector('#an-den-barres');
  if (barres) {
    const parAnnee = actives.map((a) => ({ a, mois: denivelesParMois(sorties, a) }));
    barres.addEventListener('click', (e) => {
      const g = e.target.closest('.an-groupe');
      if (!g) return;
      const m = Number(g.dataset.mois);
      barres.querySelectorAll('.an-groupe').forEach((x) => x.classList.toggle('actif', x === g));
      bloc.querySelector('#an-den-position').innerHTML = `${majuscule(MOIS[m])} · ${parAnnee.map(({ a, mois }) =>
        `<span style="color:${couleur(a, courant)}">${a} <b>${nombre(mois[m])} m</b></span>`).join(' · ')}`;
    });
  }
}
