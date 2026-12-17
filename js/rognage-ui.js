// Écran « Raccourcir l'activité » : carte avec la trace, repères de départ et d'arrivée déplaçables,
// curseur à deux poignées en bas (sur le profil d'altitude), aperçu des chiffres, enregistrement.
// Les calculs sont dans rognage.js ; le fichier d'origine n'est jamais modifié.
import { completerSortie } from './db.js';
import { decoderComplet } from './fichier.js';
import {
  pointsDates, cumulsPoints, indicesRognage, apercuRognage, indicePlusProche, champsRognage, champsActiviteComplete, appliquerRognage,
} from './rognage.js';
import { reanalyserSortie } from './segments.js';
import { calculerEstimationsManquantes } from './profil.js';
import { calculerVitessesManquantes } from './transmission-usage.js';
import { km, duree, nombre, fmtHeure } from './format.js';

let ouvert = null; // l'écran ouvert : { fermer }

/** Ferme l'écran s'il est ouvert (en quittant la page de détail) */
export function fermerRognage() { ouvert?.fermer(true); }

/** Bouton du détail : seulement pour une sortie importée (avec son fichier) d'au moins deux points */
export function htmlBoutonRognage(s, nbPoints) {
  if (s.source === 'manuel' || nbPoints < 2) return '';
  const o = s.rognage?.avant;
  return `<div class="actions-sortie">
    <button type="button" class="lien-type" id="btn-rognage">✂ Raccourcir l'activité</button>
    ${o ? `<span class="rognage-note">Raccourcie${o.distanceM ? ` (d'origine : ${km(o.distanceM)} km)` : ''}</span>` : ''}
  </div>`;
}

// Profil d'altitude (ou de vitesse) du fichier entier, pour le fond du curseur
function profilSvg(pts, cumuls) {
  const n = pts.length;
  const pas = Math.max(1, Math.floor(n / 400));
  let valeurs = pts.map((p) => (typeof p.altitudeM === 'number' ? p.altitudeM : null));
  if (valeurs.filter((v) => v != null).length < n / 2) { // pas d'altitude : vitesse
    valeurs = pts.map((_, i) => (i ? (cumuls.distanceM[i] - cumuls.distanceM[i - 1]) / Math.max(1, (cumuls.tMs[i] - cumuls.tMs[i - 1]) / 1000) : 0));
  }
  const ech = [];
  for (let i = 0; i < n; i += pas) ech.push([i, valeurs[i]]);
  if (ech.at(-1)[0] !== n - 1) ech.push([n - 1, valeurs[n - 1]]);
  const v = ech.map(([, x]) => x).filter((x) => x != null);
  const min = Math.min(...v);
  const max = Math.max(...v);
  const y = (x) => (x == null ? 100 : 95 - ((x - min) / (max - min || 1)) * 85);
  const xs = (i) => (i / (n - 1)) * 1000;
  const ligne = ech.map(([i, x]) => `${xs(i).toFixed(1)},${y(x).toFixed(1)}`).join(' ');
  return `<svg class="rognage-profil" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
    <polygon points="0,100 ${ligne} 1000,100" class="rognage-aire"/>
    <rect class="rognage-masque" data-m="avant" x="0" y="0" width="0" height="100"/>
    <rect class="rognage-masque" data-m="apres" x="1000" y="0" width="0" height="100"/>
  </svg>`;
}

/**
 * @param {{s: object, fichier: object, toast: (t: string) => void, apres: () => void}} o
 */
export async function ouvrirRognage({ s, fichier, toast, apres }) {
  if (ouvert) return;
  let lu;
  try { lu = await decoderComplet(fichier); } catch (e) { toast(`Fichier illisible : ${e.message}`); return; }
  const pts = pointsDates(lu.records);
  if (pts.length < 2) { toast('Pas assez de points pour raccourcir cette activité.'); return; }
  const n = pts.length;
  const cumuls = cumulsPoints(pts);
  let [i0, i1] = indicesRognage(pts, s.rognage);
  const depart = [i0, i1];
  const gps = pts.some((p) => typeof p.lat === 'number');

  const ecran = document.createElement('div');
  ecran.className = 'rognage';
  ecran.setAttribute('role', 'dialog');
  ecran.setAttribute('aria-modal', 'true');
  ecran.setAttribute('aria-label', 'Raccourcir l\'activité');
  ecran.innerHTML = `
    <div class="rognage-haut">
      <button type="button" class="icone-btn petit" data-a="fermer" aria-label="Annuler">✕</button>
      <h2>Raccourcir l'activité</h2>
      <button type="button" class="btn principal petit" data-a="enregistrer">Enregistrer</button>
    </div>
    ${gps ? '<div class="rognage-carte"></div>' : '<p class="rognage-sans-gps">Pas de position GPS dans ce fichier : choisis le départ et l\'arrivée avec le curseur.</p>'}
    <div class="rognage-bas">
      <div class="rognage-chiffres" aria-live="polite"></div>
      <div class="rognage-curseur">
        ${profilSvg(pts, cumuls)}
        <input type="range" class="rognage-poignee" data-p="debut" min="0" max="${n - 1}" step="1" value="${i0}" aria-label="Départ">
        <input type="range" class="rognage-poignee" data-p="fin" min="0" max="${n - 1}" step="1" value="${i1}" aria-label="Arrivée">
      </div>
      <div class="rognage-heures"><span data-h="debut"></span><span data-h="fin"></span></div>
      <p class="aide">Glisse les deux poignées, ou les repères vert (départ) et noir (arrivée) sur la carte. Le fichier d'origine est gardé : tu pourras revenir à l'activité complète.</p>
      ${s.rognage ? '<button type="button" class="btn secondaire petit" data-a="complete">Revenir à l\'activité complète</button>' : ''}
    </div>`;
  document.body.append(ecran);
  document.body.classList.add('rognage-ouvert');
  const poigneeDebut = ecran.querySelector('[data-p="debut"]');
  const poigneeFin = ecran.querySelector('[data-p="fin"]');

  // ---- Carte ----
  const L = globalThis.L;
  let carte = null; let toute = null; let gardee = null; let repDebut = null; let repFin = null;
  const latlng = (i) => { // le point GPS le plus proche en arrière (sinon en avant)
    for (let k = i; k >= 0; k--) if (typeof pts[k].lat === 'number') return [pts[k].lat, pts[k].lon];
    for (let k = i; k < n; k++) if (typeof pts[k].lat === 'number') return [pts[k].lat, pts[k].lon];
    return null;
  };
  const pas = Math.max(1, Math.ceil(n / 4000));
  const morceau = (a, b) => { // points GPS de a à b (un sur `pas` pour les très longs fichiers)
    const l = [];
    const ajouter = (k) => { if (typeof pts[k].lat === 'number') l.push([pts[k].lat, pts[k].lon]); };
    for (let k = a; k < b; k += pas) ajouter(k);
    ajouter(b);
    return l;
  };
  if (gps && L) {
    carte = L.map(ecran.querySelector('.rognage-carte'), { attributionControl: true, zoomControl: false });
    carte.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(carte);
    const trait = getComputedStyle(document.documentElement).getPropertyValue('--trace-carte').trim() || '#e4572e';
    toute = L.polyline(morceau(0, n - 1), { color: '#7d7f86', weight: 4, opacity: 0.7, dashArray: '6 6' }).addTo(carte);
    gardee = L.polyline(morceau(i0, i1), { color: trait, weight: 5, opacity: 1 }).addTo(carte);
    const icone = (classe, titre) => L.divIcon({ className: `rognage-repere ${classe}`, html: `<span aria-hidden="true"></span>`, iconSize: [30, 30], iconAnchor: [15, 15], title: titre });
    repDebut = L.marker(latlng(i0), { icon: icone('depart', 'Départ'), draggable: true, keyboard: false, zIndexOffset: 1000, title: 'Départ' }).addTo(carte);
    repFin = L.marker(latlng(i1), { icon: icone('arrivee', 'Arrivée'), draggable: true, keyboard: false, zIndexOffset: 900, title: 'Arrivée' }).addTo(carte);
    repDebut.on('drag', (e) => {
      const k = indicePlusProche(pts, e.latlng.lat, e.latlng.lng, 0, i1 - 1);
      if (k >= 0) { i0 = k; poigneeDebut.value = k; planifier(false); }
    });
    repFin.on('drag', (e) => {
      const k = indicePlusProche(pts, e.latlng.lat, e.latlng.lng, i0 + 1, n - 1);
      if (k >= 0) { i1 = k; poigneeFin.value = k; planifier(false); }
    });
    for (const r of [repDebut, repFin]) r.on('dragend', () => planifier(true));
    carte.fitBounds(toute.getBounds(), { padding: [30, 30] });
    setTimeout(() => carte?.invalidateSize(), 50);
  }

  // ---- Mise à jour (au plus une fois par image) ----
  let attente = 0;
  let replacer = false;
  function planifier(reperes = true) {
    replacer = replacer || reperes;
    if (attente) return;
    attente = requestAnimationFrame(() => { attente = 0; rendre(replacer); replacer = false; });
  }
  function rendre(reperes) {
    const a = apercuRognage(cumuls, i0, i1);
    const coupeS = ((cumuls.tMs[n - 1] - cumuls.tMs[0]) / 1000) - a.dureeS;
    ecran.querySelector('.rognage-chiffres').innerHTML = `
      <span class="chiffre">${km(a.distanceM)}<small>km</small></span>
      <span class="chiffre">${duree(a.dureeS)}</span>
      <span class="chiffre">${nombre(a.denivelePosM)}<small>m D+</small></span>
      ${coupeS > 0 ? `<span class="rognage-coupe">− ${duree(coupeS)} coupées</span>` : ''}`;
    ecran.querySelector('[data-h="debut"]').textContent = `Départ ${fmtHeure.format(a.debutMs)}`;
    ecran.querySelector('[data-h="fin"]').textContent = `Arrivée ${fmtHeure.format(a.finMs)}`;
    const x0 = (i0 / (n - 1)) * 1000;
    const x1 = (i1 / (n - 1)) * 1000;
    const av = ecran.querySelector('[data-m="avant"]');
    const ap = ecran.querySelector('[data-m="apres"]');
    av.setAttribute('width', x0.toFixed(1));
    ap.setAttribute('x', x1.toFixed(1));
    ap.setAttribute('width', (1000 - x1).toFixed(1));
    poigneeDebut.setAttribute('aria-valuetext', `Départ ${fmtHeure.format(a.debutMs)}, km ${km(cumuls.distanceM[i0])}`);
    poigneeFin.setAttribute('aria-valuetext', `Arrivée ${fmtHeure.format(a.finMs)}, km ${km(cumuls.distanceM[i1])}`);
    if (carte) {
      gardee.setLatLngs(morceau(i0, i1));
      if (reperes) { repDebut.setLatLng(latlng(i0)); repFin.setLatLng(latlng(i1)); }
    }
  }
  const surCurseur = (e) => {
    const v = Number(e.target.value);
    if (e.target === poigneeDebut) { i0 = Math.min(v, i1 - 1); poigneeDebut.value = i0; } else { i1 = Math.max(v, i0 + 1); poigneeFin.value = i1; }
    planifier(true);
  };
  poigneeDebut.addEventListener('input', surCurseur);
  poigneeFin.addEventListener('input', surCurseur);
  rendre(true);

  // ---- Enregistrer, revenir à l'activité complète, fermer ----
  const enregistrer = async (champs, message) => {
    try {
      await completerSortie(s.id, () => champs);
      await reanalyserSortie(s.id);
      calculerEstimationsManquantes().then(() => calculerVitessesManquantes()).catch((e) => console.warn('Recalculs', e));
      fermer();
      toast(message);
      apres();
    } catch (e) { console.error(e); toast(`Non enregistré : ${e.message}`); }
  };
  ecran.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'fermer') fermer();
    else if (a === 'complete') enregistrer(champsActiviteComplete(s), 'Activité complète remise.');
    else if (a === 'enregistrer') {
      if (i0 === depart[0] && i1 === depart[1]) { fermer(); return; }
      const nbTours = appliquerRognage(lu, { debutMs: cumuls.tMs[i0], finMs: cumuls.tMs[i1] }).tours.length;
      let champs;
      try { champs = champsRognage(s, lu.records, i0, i1, { nbTours }); } catch (err) { toast(err.message); return; }
      enregistrer(champs, champs.rognage ? `Activité raccourcie : ${km(champs.distanceM ?? 0)} km, ${duree(champs.dureeTotaleS ?? 0)}.` : 'Activité complète remise.');
    }
  });
  const auClavier = (e) => { if (e.key === 'Escape') { e.preventDefault(); fermer(); } };
  const auRetour = () => fermer(true);
  document.addEventListener('keydown', auClavier);
  window.addEventListener('popstate', auRetour);
  history.pushState({ ...(history.state ?? {}), rognage: true }, ''); // le bouton retour d'Android ferme l'écran
  poigneeFin.focus({ preventScroll: true });

  // silencieux : l'entrée d'historique est déjà retirée (bouton retour) ou on quitte la page
  function fermer(silencieux) {
    if (!ouvert) return;
    ouvert = null;
    cancelAnimationFrame(attente);
    document.removeEventListener('keydown', auClavier);
    window.removeEventListener('popstate', auRetour);
    carte?.remove(); carte = null;
    ecran.remove();
    document.body.classList.remove('rognage-ouvert');
    if (!silencieux && history.state?.rognage) history.back();
  }
  ouvert = { fermer };
}
