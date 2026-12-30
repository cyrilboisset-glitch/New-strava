// Poids : saisie rapide (fenêtre), carte et rappel de l'accueil, bloc « Poids » de Progrès
// (courbe et moyenne sur 7 jours, W/kg dans le temps, poids et entraînement, gain en montée).
import { lireReglage, ecrireReglage } from './db.js';
import { lireProfil, enregistrerPesee, supprimerPesee } from './profil.js';
import { avecLeChien, distanceCompteeM, denivelePosCompteM } from './sortie.js';
import { historiqueFtp } from './stats.js';
import {
  lisser, variation, rappelAMontrer, historiqueWkg, gainMontee, poidsEtEntrainement, poidsDe,
  lirePoids, jourDe, msDuJour, JOURS_RAPPEL, POIDS_MINI_KG, POIDS_MAXI_KG,
} from './poids.js';
import { nombre, duree, chrono, echapper, fmtDate, htmlRepli, suivreReplis } from './format.js';

const JOUR_MS = 86400000;
const VUES = { poids: 'Poids', wkg: 'W/kg', entrainement: 'Entraînement' };
const PLAGES = { j90: '3 mois', j365: '1 an', tout: 'Tout' };
const MESURES = {
  temps: { nom: 'Temps', valeur: (s) => (s.dureeChronoS ?? 0) / 3600, texte: (v) => duree(v * 3600), titre: 'Temps de sport' },
  denivele: { nom: 'Dénivelé', valeur: denivelePosCompteM, texte: (v) => `${nombre(v)} m`, titre: 'Dénivelé positif' },
  chien: { nom: 'Chien', valeur: (s) => (avecLeChien(s) ? distanceCompteeM(s) / 1000 : 0), texte: (v) => `${nombre(v, 1)} km`, titre: 'Distance avec le chien' },
};
const etat = { vue: 'poids', plage: 'j90', mesure: 'temps', gain: '1' };

const kgTxt = (v) => `${nombre(v, 1)} kg`;
const ecartTxt = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${nombre(Math.abs(v), 1)} kg`;
const wkgTxt = (v) => nombre(v, 2);

function depuis(jour, maintenantMs = Date.now()) {
  const n = Math.round((msDuJour(jourDe(maintenantMs)) - msDuJour(jour)) / JOUR_MS);
  return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : n < 60 ? `il y a ${n} jours` : `le ${fmtDate.format(msDuJour(jour))}`;
}

// ---- Saisie rapide ---------------------------------------------------------------------

/** Fenêtre « Me peser » : dernier poids proposé, − / + par 0,1 kg, date (aujourd'hui par défaut) */
export async function ouvrirPesee({ toast = () => {} } = {}) {
  const profil = await lireProfil([]);
  const rappel = await lireReglage('rappelPoids');
  const aujourdhui = jourDe(Date.now());
  const d = document.createElement('dialog');
  d.className = 'dialogue pesee';
  d.setAttribute('aria-label', 'Me peser');
  d.innerHTML = `<form method="dialog" novalidate>
    <h2 class="bloc-titre">Me peser</h2>
    <div class="pesee-saisie">
      <button class="pesee-pas" type="button" data-pas="-0.1" aria-label="Enlever 100 g">−</button>
      <label><input name="kg" type="text" inputmode="decimal" autocomplete="off" aria-label="Poids en kilos" value="${nombre(profil.poidsKg, 1)}"><span>kg</span></label>
      <button class="pesee-pas" type="button" data-pas="0.1" aria-label="Ajouter 100 g">+</button>
    </div>
    <label class="champ-ligne"><span>Date</span><input name="jour" type="date" max="${aujourdhui}" value="${aujourdhui}"></label>
    <label class="case"><input name="rappel" type="checkbox"${rappel?.actif ? ' checked' : ''}> Me le rappeler chaque semaine</label>
    <p class="aide">Le rappel s'affiche sur l'accueil quand tu ouvres l'appli et que ta dernière pesée a ${JOURS_RAPPEL} jours ou plus.</p>
    <p class="aide erreur" data-erreur hidden></p>
    <div class="synchro-actions">
      <button class="btn principal" type="submit">Enregistrer</button>
      <button class="btn secondaire" type="button" data-fermer>Annuler</button>
    </div></form>`;
  document.body.append(d);
  const f = d.querySelector('form');
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => {
    const pas = e.target.closest('[data-pas]');
    if (pas) f.kg.value = nombre((lirePoids(f.kg.value) ?? profil.poidsKg) + Number(pas.dataset.pas), 1);
    if (e.target.closest('[data-fermer]')) d.close();
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erreur = (t) => { const p = d.querySelector('[data-erreur]'); p.textContent = t; p.hidden = false; };
    const kg = lirePoids(f.kg.value);
    if (kg == null) { erreur(`Poids à vérifier : entre ${POIDS_MINI_KG} et ${POIDS_MAXI_KG} kg.`); return; }
    if (!f.jour.value || f.jour.value > aujourdhui) { erreur('Date à vérifier : aujourd\'hui ou avant.'); return; }
    await ecrireReglage('rappelPoids', { actif: f.rappel.checked });
    await enregistrerPesee(kg, f.jour.value);
    d.close();
    toast(`Pesée enregistrée : ${kgTxt(kg)}${f.jour.value === aujourdhui ? '' : ` le ${fmtDate.format(msDuJour(f.jour.value))}`}.`);
  });
  d.showModal();
}

// ---- Accueil ---------------------------------------------------------------------------

/** Carte « Poids » à la fin du bandeau des objectifs : dernière pesée, évolution, toucher = me peser */
export function htmlCartePoids(profil, maintenantMs = Date.now()) {
  if (!profil) return '';
  const derniere = profil.pesees?.at(-1);
  const v = variation(profil.pesees, 30, maintenantMs);
  return `<button type="button" class="objectif-mini poids-mini" data-peser aria-label="Poids : ${kgTxt(derniere?.kg ?? profil.poidsKg)}. Me peser">
    <span class="poids-mini-val">${nombre(derniere?.kg ?? profil.poidsKg, 1)}<small>kg</small></span>
    <span class="objectif-mini-nom">Poids</span>
    <span class="poids-mini-sous">${derniere ? depuis(derniere.j, maintenantMs) : 'pas encore de pesée'}</span>
    ${v ? `<span class="poids-mini-sous"><b>${ecartTxt(v.ecartKg)}</b> en ${v.jours} j</span>` : ''}
    <span class="poids-mini-btn">Me peser</span></button>`;
}

/** Rappel de la semaine sur l'accueil ; '' s'il n'y a rien à rappeler */
export async function htmlRappelPoids(profil, maintenantMs = Date.now()) {
  if (!profil || !rappelAMontrer(profil.pesees, await lireReglage('rappelPoids'), maintenantMs)) return '';
  const derniere = profil.pesees.at(-1);
  return `<aside class="rappel-poids"><span>⚖ ${derniere ? `Dernière pesée ${depuis(derniere.j, maintenantMs)}.` : 'Ta première pesée t\'attend.'}</span>
    <button class="btn principal petit" type="button" data-peser>Me peser</button>
    <button class="btn secondaire petit" type="button" data-peser-tard>Demain</button></aside>`;
}

/** « Demain » : le rappel ne revient pas aujourd'hui */
export const reporterRappelPoids = async () => ecrireReglage('rappelPoids', { ...(await lireReglage('rappelPoids')), actif: true, reporteLe: jourDe(Date.now()) });

// ---- Bloc de Progrès -------------------------------------------------------------------

export function changerVuePoids(nom, valeur) {
  const cle = { poidsVue: 'vue', poidsPlage: 'plage', poidsMesure: 'mesure', poidsGain: 'gain' }[nom];
  if (!cle) return false;
  etat[cle] = valeur;
  return true;
}

const segments = (nom, options, actif) => `<div class="segments" role="group" data-segments="${nom}">${Object.entries(options).map(([cle, texte]) =>
  `<button type="button" data-valeur="${cle}" aria-pressed="${cle === actif}">${texte}</button>`).join('')}</div>`;

const debutPlage = (maintenantMs, premierMs) => (etat.plage === 'tout' ? premierMs : maintenantMs - Number(etat.plage.slice(1)) * JOUR_MS);

const chiffres = (liste) => `<div class="stats stats-3">${liste.map(([nom, v]) => `<div><span class="stat-label">${nom}</span><span class="stat-val">${v}</span></div>`).join('')}</div>`;

// Échelle commune : temps en abscisse, valeurs avec une petite marge en ordonnée
function echelle(t0, t1, valeurs, marge) {
  const bas = Math.min(...valeurs) - marge;
  const haut = Math.max(...valeurs) + marge;
  return {
    bas, haut,
    x: (t) => (t1 > t0 ? ((t - t0) / (t1 - t0)) * 300 : 150),
    y: (v) => 100 - ((v - bas) / (haut - bas || 1)) * 100,
  };
}
const ligne = (pts, e, v) => pts.map((p, i) => `${i ? 'L' : 'M'}${e.x(p.tMs).toFixed(2)} ${e.y(v(p)).toFixed(2)}`).join('');
const graphe = (id, e, contenu, texte) => `
  <p class="courbes-position" data-poids-position>Touche la courbe pour lire une date</p>
  <div class="forme-graph poids-graph" data-poids-graph="${id}">
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${contenu}</svg>
    <span class="courbe-axe haut">${texte(e.haut)}</span><span class="courbe-axe bas">${texte(e.bas)}</span>
    <span class="curseur" hidden></span>
  </div>`;
const axe = (t0, t1) => `<div class="courbes-x"><span>${fmtDate.format(t0)}</span><span>${fmtDate.format(t1)}</span></div>`;

// Points affichés de chaque vue (aussi pour le toucher) : { tMs, texte }
function pointsVue(sorties, profil, maintenantMs) {
  if (etat.vue === 'poids') {
    const tous = lisser(profil.pesees);
    const pts = tous.filter((p) => p.tMs >= debutPlage(maintenantMs, tous[0]?.tMs));
    return pts.length ? pts : tous.slice(-1);
  }
  if (etat.vue === 'wkg') {
    const tous = historiqueWkg(historiqueFtp(sorties), profil);
    const pts = tous.filter((p) => p.tMs >= debutPlage(maintenantMs, tous[0]?.tMs));
    return pts.length >= 2 ? pts : tous.slice(-2);
  }
  const premier = Math.min(maintenantMs, ...profil.pesees.map((p) => msDuJour(p.j)), ...sorties.map((s) => s.debut));
  return poidsEtEntrainement(profil.pesees, sorties, MESURES[etat.mesure].valeur, debutPlage(maintenantMs, premier), maintenantMs);
}

function vuePoids(profil, pts, maintenantMs) {
  if (!pts.length) return '<p class="aide">Pas encore de pesée : ajoute la première, la courbe se dessine dès la deuxième. Tu peux aussi en ajouter d\'anciennes, avec leur date.</p>';
  const derniere = pts[pts.length - 1];
  const v30 = variation(profil.pesees, 30, maintenantMs);
  const tete = chiffres([
    ['Dernière', `${nombre(derniere.kg, 1)}<small>kg</small>`],
    ['Moyenne 7 j', `${nombre(derniere.moyKg, 1)}<small>kg</small>`],
    [v30 ? `En ${v30.jours} jours` : 'En 30 jours', v30 ? `${ecartTxt(v30.ecartKg).replace(' kg', '')}<small>kg</small>` : '–'],
  ]);
  if (pts.length < 2) return `${tete}<p class="bloc-note">Une seule pesée sur cette période : il en faut deux pour la courbe.</p>`;
  const e = echelle(pts[0].tMs, derniere.tMs, pts.flatMap((p) => [p.kg, p.moyKg]), 0.3);
  const points = pts.map((p) => `M${e.x(p.tMs).toFixed(2)} ${e.y(p.kg).toFixed(2)}h0.01`).join('');
  return `${tete}${graphe('poids', e, `<path class="poids-points" d="${points}"/><path class="poids-ligne" d="${ligne(pts, e, (p) => p.moyKg)}"/>`, kgTxt)}
    ${axe(pts[0].tMs, derniere.tMs)}
    <p class="bloc-note">Points : tes pesées. Trait : la moyenne des 7 derniers jours, plus fiable qu'une pesée seule (l'eau et les repas font varier le poids d'un jour à l'autre).</p>`;
}

function vueWkg(profil, pts) {
  if (pts.length < 2) return '<p class="aide">Il faut au moins deux sorties avec capteur de puissance et un effort de 20 minutes.</p>';
  const dernier = pts[pts.length - 1];
  const maxi = pts.reduce((m, p) => (p.wkg > m.wkg ? p : m), pts[0]);
  const e = echelle(pts[0].tMs, dernier.tMs, pts.map((p) => p.wkg), 0.05);
  const n = pts.filter((p) => p.suppose).length;
  // le trait pointillé (poids supposé) va jusqu'au premier point au poids connu
  const suppose = n ? pts.slice(0, n + 1) : [];
  const connu = pts.slice(n);
  return `${chiffres([['Dernier', `${wkgTxt(dernier.wkg)}<small>W/kg</small>`], ['Maximum', `${wkgTxt(maxi.wkg)}<small>W/kg</small>`], ['Avec', `${nombre(dernier.ftpW)}<small>W</small>`]])}
    ${graphe('wkg', e, `<path class="poids-ligne suppose" d="${ligne(suppose, e, (p) => p.wkg)}"/><path class="poids-ligne" d="${ligne(connu, e, (p) => p.wkg)}"/>`, (v) => `${wkgTxt(v)} W/kg`)}
    ${axe(pts[0].tMs, dernier.tMs)}
    <p class="bloc-note">FTP estimée après chaque sortie avec capteur, divisée par ton poids à la même date.${n ? ` Pointillé : avant ta première pesée, ton poids n'est pas connu, je prends ${kgTxt(pts[0].kg)}.` : ''}</p>`;
}

function vueEntrainement({ type, periodes }) {
  const m = MESURES[etat.mesure];
  const avecPoids = periodes.map((p, i) => ({ ...p, i })).filter((p) => p.kg != null);
  const n = periodes.length;
  const largeur = 300 / n;
  const maxi = Math.max(...periodes.map((p) => p.valeur), 1e-9);
  const barres = periodes.map((p, i) => { const h = (p.valeur / maxi) * 100; return `<rect class="poids-barre" x="${(i * largeur + largeur * 0.12).toFixed(2)}" y="${(100 - h).toFixed(2)}" width="${(largeur * 0.76).toFixed(2)}" height="${h.toFixed(2)}"/>`; }).join('');
  let poids = '<p class="aide">Il faut au moins deux semaines avec une pesée pour la courbe du poids.</p>';
  if (avecPoids.length >= 2) {
    const e = echelle(0, 300, avecPoids.map((p) => p.kg), 0.3);
    const d = avecPoids.map((p, k) => `${k ? 'L' : 'M'}${((p.i + 0.5) * largeur).toFixed(2)} ${e.y(p.kg).toFixed(2)}`).join('');
    poids = `<p class="poids-sous-titre">Poids</p><div class="forme-graph poids-graph petit" data-poids-graph="entrainement"><svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path class="poids-ligne" d="${d}"/></svg>
      <span class="courbe-axe haut">${kgTxt(e.haut)}</span><span class="courbe-axe bas">${kgTxt(e.bas)}</span><span class="curseur" hidden></span></div>`;
  }
  return `${segments('poidsMesure', Object.fromEntries(Object.entries(MESURES).map(([k, v]) => [k, v.nom])), etat.mesure)}
    <p class="courbes-position" data-poids-position>Touche le graphique pour lire ${type === 'mois' ? 'un mois' : 'une semaine'}</p>
    ${poids}
    <p class="poids-sous-titre">${m.titre} par ${type}</p>
    <div class="forme-graph poids-graph petit" data-poids-graph="entrainement"><svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${barres}</svg>
      <span class="courbe-axe haut">${m.texte(maxi > 1e-6 ? maxi : 0)}</span><span class="curseur" hidden></span></div>
    ${axe(periodes[0].debut, periodes[n - 1].debut)}
    <p class="bloc-note">Les deux courbes ont les mêmes dates : tu vois si elles évoluent ensemble. Ça ne prouve pas que l'une cause l'autre (l'alimentation compte aussi).</p>`;
}

function htmlGainMontee(montees, profil) {
  const kg = Number(etat.gain);
  const poidsKg = profil.poidsKg;
  let lignes;
  if (montees.length) {
    lignes = montees.map(({ segment: g, record: r }) => {
      const x = gainMontee({ distanceM: g.distanceM, penteMoyPct: g.penteMoyPct, dureeS: r.dureeS }, poidsDe(profil, r.debut), kg);
      return `<tr><th scope="row">${echapper(g.nom)}<small>${nombre(g.distanceM / 1000, 1)} km à ${nombre(g.penteMoyPct, 1)} %</small></th><td>${chrono(r.dureeS)}</td><td>${chrono(x.nouveauS)}</td><td><b>−${nombre(x.gainS)} s</b></td></tr>`;
    });
  } else {
    // pas encore de montée enregistrée : une montée d'exemple de 5 km à 7 % en 25 min
    const x = gainMontee({ distanceM: 5000, penteMoyPct: 7, dureeS: 1500 }, poidsKg, kg);
    lignes = [`<tr><th scope="row">Exemple<small>5 km à 7 %</small></th><td>${chrono(1500)}</td><td>${chrono(x.nouveauS)}</td><td><b>−${nombre(x.gainS)} s</b></td></tr>`];
  }
  return `${segments('poidsGain', { 1: '1 kg', 2: '2 kg', 5: '5 kg', 10: '10 kg' }, etat.gain)}
    <table class="records poids-gains"><thead><tr><th>Montée</th><th>Record</th><th>Avec −${kg} kg</th><th>Gain</th></tr></thead><tbody>${lignes.join('')}</tbody></table>
    <p class="bloc-note">Même puissance que le jour de ton record, vélo de 8 kg, pente régulière et sans vent : c'est un ordre de grandeur.</p>`;
}

function htmlListePesees(pesees) {
  return `<ul class="poids-liste">${[...pesees].reverse().slice(0, 60).map((p) => `<li><span>${fmtDate.format(msDuJour(p.j))}</span><b>${kgTxt(p.kg)}</b>
    <button class="btn secondaire petit danger" type="button" data-pesee-suppr="${p.j}" aria-label="Supprimer la pesée du ${fmtDate.format(msDuJour(p.j))}">✕</button></li>`).join('')}</ul>
    ${pesees.length > 60 ? `<p class="bloc-note">Les 60 dernières sur ${pesees.length}.</p>` : ''}`;
}

export function htmlBlocPoids(sorties, profil, montees, maintenantMs = Date.now()) {
  const pts = pointsVue(sorties, profil, maintenantMs);
  const vue = etat.vue === 'poids' ? vuePoids(profil, pts, maintenantMs) : etat.vue === 'wkg' ? vueWkg(profil, pts) : vueEntrainement(pts);
  const kg = etat.gain;
  return `<section class="carte bloc" id="bloc-poids">
    <div class="poids-tete"><h2 class="bloc-titre">Poids</h2><button class="btn principal petit" type="button" data-peser>Me peser</button></div>
    ${segments('poidsVue', VUES, etat.vue)}
    ${segments('poidsPlage', PLAGES, etat.plage)}
    ${vue}
    ${htmlRepli('poids-gain', 'Gain en montée', `avec −${kg} kg`, htmlGainMontee(montees, profil))}
    ${profil.pesees.length ? htmlRepli('poids-liste', 'Mes pesées', `${nombre(profil.pesees.length)}`, htmlListePesees(profil.pesees)) : ''}
  </section>`;
}

export function installerBlocPoids(page, sorties, profil, montees, maintenantMs = Date.now()) {
  const bloc = page.querySelector('#bloc-poids');
  if (!bloc) return;
  suivreReplis(bloc);
  bloc.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pesee-suppr]');
    if (!b) return;
    if (confirm(`Supprimer la pesée du ${fmtDate.format(msDuJour(b.dataset.peseeSuppr))} ?`)) await supprimerPesee(b.dataset.peseeSuppr);
  });
  const graphes = [...bloc.querySelectorAll('[data-poids-graph]')];
  if (!graphes.length) return;
  const donnees = pointsVue(sorties, profil, maintenantMs);
  const position = bloc.querySelector('[data-poids-position]');
  const placer = (clientX, zone) => {
    const r = zone.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    let part;
    if (etat.vue === 'entrainement') {
      const { type, periodes } = donnees;
      const i = Math.min(periodes.length - 1, Math.floor(f * periodes.length));
      const p = periodes[i];
      part = (i + 0.5) / periodes.length;
      position.innerHTML = `${type === 'mois' ? 'Mois' : 'Semaine'} du ${fmtDate.format(p.debut)} · ${p.kg != null ? `<b>${kgTxt(p.kg)}</b> · ` : ''}${MESURES[etat.mesure].texte(p.valeur)}`;
    } else {
      const t0 = donnees[0].tMs; const t1 = donnees[donnees.length - 1].tMs;
      const t = t0 + f * (t1 - t0);
      const p = donnees.reduce((m, q) => (Math.abs(q.tMs - t) < Math.abs(m.tMs - t) ? q : m), donnees[0]);
      part = t1 > t0 ? (p.tMs - t0) / (t1 - t0) : 0.5;
      position.innerHTML = etat.vue === 'poids'
        ? `${fmtDate.format(p.tMs)} · <b>${kgTxt(p.kg)}</b> · moyenne 7 j ${kgTxt(p.moyKg)}`
        : `${fmtDate.format(p.tMs)} · <b>${wkgTxt(p.wkg)} W/kg</b> · ${nombre(p.ftpW)} W pour ${kgTxt(p.kg)}${p.suppose ? ' (poids supposé)' : ''}`;
    }
    for (const g of graphes) { const c = g.querySelector('.curseur'); c.hidden = false; c.style.left = `${(part * 100).toFixed(2)}%`; }
  };
  for (const g of graphes) for (const type of ['pointerdown', 'pointermove']) g.addEventListener(type, (e) => placer(e.clientX, g));
}
