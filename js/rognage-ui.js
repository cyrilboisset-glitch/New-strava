// Écran « Raccourcir l'activité » : carte avec la trace, repères de départ et d'arrivée déplaçables,
// curseur à deux poignées en bas (sur le profil d'altitude), aperçu des chiffres, enregistrement.
// Les calculs sont dans rognage.js ; le fichier d'origine n'est jamais modifié.
// Sorties à pied dehors : on peut aussi rallonger (points tracés à la main avant le départ enregistré,
// jusqu'au vrai départ, ou après l'arrivée), le temps ajouté étant déduit de la vitesse moyenne mesurée.
import { completerSortie, toutesLesSorties, lireFichier } from './db.js';
import { decoderComplet, decoderFichier } from './fichier.js';
import {
  pointsDates, cumulsPoints, indicesRognage, apercuRognage, indicePlusProche, champsRognage, champsActiviteComplete, appliquerRognage,
  vitesseMesuree, recalerAltitudes, apercuARefaire, VERSION_APERCU,
} from './rognage.js';
import { peutAvoirChien, traceSimplifiee } from './sortie.js';
import { calculerRoute, longueurTrace } from './routage.js';
import { PROFILS_ACTIVITE } from './trace-main.js';
import { reanalyserSortie } from './segments.js';
import { calculerEstimationsManquantes } from './profil.js';
import { calculerVitessesManquantes } from './transmission-usage.js';
import { km, duree, nombre, fmtHeure, echapper } from './format.js';

let ouvert = null; // l'écran ouvert : { fermer }

/** Refait l'aperçu (liste) des sorties rallongées avant la v0.39.33 ; renvoie le nombre de sorties refaites */
export async function refaireApercusRallonges() {
  let n = 0;
  for (const s of (await toutesLesSorties()).filter(apercuARefaire)) {
    try {
      const fichier = await lireFichier(s.id);
      if (!fichier) continue;
      const { records } = await decoderFichier(fichier, s.rognage);
      const trace = traceSimplifiee(records);
      await completerSortie(s.id, (x) => (x.rognage ? { trace, rognage: { ...x.rognage, versionApercu: VERSION_APERCU } } : {}));
      n++;
    } catch (e) { console.warn('Aperçu', s.id, e); }
  }
  return n;
}

/** Ferme l'écran s'il est ouvert (en quittant la page de détail) */
export function fermerRognage() { ouvert?.fermer(true); }

/** Rallonger a du sens pour les sorties à pied dehors (marche, rando, course, balade du chien) */
export const peutRallonger = (s) => s.source !== 'manuel' && peutAvoirChien(s);

/** Bouton du détail : seulement pour une sortie importée (avec son fichier) d'au moins deux points */
export function htmlBoutonRognage(s, nbPoints) {
  if (s.source === 'manuel' || nbPoints < 2) return '';
  const r = s.rognage;
  const o = r?.avant;
  const ajouteM = (r?.ajoutDebut?.distanceM ?? 0) + (r?.ajoutFin?.distanceM ?? 0);
  const ajouteS = (r?.ajoutDebut?.dureeS ?? 0) + (r?.ajoutFin?.dureeS ?? 0);
  const note = !o ? '' : ajouteM
    ? `Rallongée à la main de ${km(ajouteM)} km (${duree(ajouteS)} à ${km((r.ajoutDebut ?? r.ajoutFin).vitesseMs * 3600)} km/h)${o.distanceM ? ` · d'origine : ${km(o.distanceM)} km` : ''}`
    : `Raccourcie${o.distanceM ? ` (d'origine : ${km(o.distanceM)} km)` : ''}`;
  return `<div class="actions-sortie">
    <button type="button" class="lien-type" id="btn-rognage">✂ ${peutRallonger(s) ? 'Raccourcir ou rallonger' : 'Raccourcir l\'activité'}</button>
    ${note ? `<span class="rognage-note">${note}</span>` : ''}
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
  const rallonge = gps && peutRallonger(s) && !!globalThis.L;
  // Morceaux ajoutés à la main : points placés « vers l'extérieur » (le 1er est le plus près de la trace)
  const ajouts = {
    debut: { points: [...(s.rognage?.ajoutDebut?.points ?? [])].reverse(), coords: s.rognage?.ajoutDebut?.coords ?? null, profil: s.rognage?.ajoutDebut?.profil },
    fin: { points: [...(s.rognage?.ajoutFin?.points ?? [])], coords: s.rognage?.ajoutFin?.coords ?? null, profil: s.rognage?.ajoutFin?.profil },
  };
  let mode = null; // null, 'debut' ou 'fin' : de quel côté un toucher sur la carte ajoute un point
  let profilAjout = ajouts.debut.profil ?? ajouts.fin.profil ?? 'hiking-mountain';
  let modifie = false;
  let vitesse = rallonge ? vitesseMesuree(pts, cumuls.tMs[i0], cumuls.tMs[i1]) : null;
  let messageAjout = '';
  let enCalcul = false; // itinéraire d'un morceau ajouté en cours de calcul
  let minuterieAjout = 0;
  const numeros = { debut: 0, fin: 0 }; // pour ignorer une réponse dépassée

  const ecran = document.createElement('div');
  ecran.className = 'rognage';
  ecran.setAttribute('role', 'dialog');
  ecran.setAttribute('aria-modal', 'true');
  ecran.setAttribute('aria-label', 'Raccourcir l\'activité');
  ecran.innerHTML = `
    <div class="rognage-haut">
      <button type="button" class="icone-btn petit" data-a="fermer" aria-label="Annuler">✕</button>
      <h2>${rallonge ? 'Raccourcir ou rallonger' : 'Raccourcir l\'activité'}</h2>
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
      <p class="aide" data-aide-rognage>Glisse les deux poignées, ou les repères vert (départ) et noir (arrivée) sur la carte. Le fichier d'origine est gardé : tu pourras revenir à l'activité complète.</p>
      ${rallonge ? `<div class="rognage-rallonge">
        <div class="rognage-rallonge-choix" role="group" aria-label="Rallonger">
          <button type="button" class="btn secondaire petit" data-a="mode-debut" aria-pressed="false">＋ Avant le départ</button>
          <button type="button" class="btn secondaire petit" data-a="mode-fin" aria-pressed="false">＋ Après l'arrivée</button>
        </div>
        <div class="rognage-rallonge-outils" hidden>
          <select data-profil aria-label="Calcul de l'itinéraire ajouté">
            ${Object.entries(PROFILS_ACTIVITE).map(([cle, nom]) => `<option value="${cle}"${cle === profilAjout ? ' selected' : ''}>${echapper(nom)}</option>`).join('')}
          </select>
          <button type="button" class="btn secondaire petit" data-a="ajout-annuler">↶ Dernier point</button>
          <button type="button" class="btn secondaire petit danger" data-a="ajout-effacer">Effacer l'ajout</button>
        </div>
        <p class="aide" data-aide-rallonge>Tu as lancé l'enregistrement en retard ? Touche « ＋ Avant le départ » puis la carte, en remontant depuis le départ enregistré jusqu'au vrai départ. Le temps ajouté est calculé avec ta vitesse moyenne mesurée.</p>
      </div>` : ''}
      ${s.rognage ? '<button type="button" class="btn secondaire petit" data-a="complete">Revenir à l\'activité complète</button>' : ''}
    </div>`;
  document.body.append(ecran);
  document.body.classList.add('rognage-ouvert');
  const poigneeDebut = ecran.querySelector('[data-p="debut"]');
  const poigneeFin = ecran.querySelector('[data-p="fin"]');

  // ---- Carte ----
  const L = globalThis.L;
  let carte = null; let toute = null; let gardee = null; let repDebut = null; let repFin = null;
  let ligneDebut = null; let ligneFin = null; let coucheAjouts = null;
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
    for (const r of [repDebut, repFin]) r.on('dragend', () => { planifier(true); if (rallonge) calculerAjouts(); });
    if (rallonge) {
      ligneDebut = L.polyline([], { color: trait, weight: 5, opacity: 0.9, dashArray: '9 7' }).addTo(carte);
      ligneFin = L.polyline([], { color: trait, weight: 5, opacity: 0.9, dashArray: '9 7' }).addTo(carte);
      coucheAjouts = L.layerGroup().addTo(carte);
      carte.on('click', (e) => {
        if (!mode) return;
        ajouts[mode].points.push([e.latlng.lat, e.latlng.lng]);
        modifie = true;
        dessinerAjouts();
        calculerAjouts(mode);
      });
    }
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
    const ajD = mesureAjout('debut');
    const ajF = mesureAjout('fin');
    const plusM = ajD.distanceM + ajF.distanceM;
    const plusS = ajD.dureeS + ajF.dureeS;
    ecran.querySelector('.rognage-chiffres').innerHTML = `
      <span class="chiffre">${km(a.distanceM + plusM)}<small>km</small></span>
      <span class="chiffre">${duree(a.dureeS + plusS)}</span>
      <span class="chiffre">${nombre(a.denivelePosM)}<small>m D+</small></span>
      ${coupeS > 0 ? `<span class="rognage-coupe">− ${duree(coupeS)} coupées</span>` : ''}
      ${plusM ? `<span class="rognage-ajoute">+ ${km(plusM)} km ajoutés · ${duree(plusS)}${vitesse ? ` à ${km(vitesse * 3600)} km/h` : ''}</span>` : ''}
      ${enCalcul ? '<span class="rognage-coupe">calcul…</span>' : ''}
      ${messageAjout ? `<span class="aide trace-main-message">${echapper(messageAjout)}</span>` : ''}`;
    ecran.querySelector('[data-h="debut"]').textContent = `Départ ${fmtHeure.format(a.debutMs - ajD.dureeS * 1000)}`;
    ecran.querySelector('[data-h="fin"]').textContent = `Arrivée ${fmtHeure.format(a.finMs + ajF.dureeS * 1000)}`;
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
  for (const p of [poigneeDebut, poigneeFin]) p.addEventListener('change', () => { if (rallonge) calculerAjouts(); });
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
      if (i0 === depart[0] && i1 === depart[1] && !modifie) { fermer(); return; }
      if (enCalcul) { toast('Calcul de l\'itinéraire en cours, réessaie dans un instant.'); return; }
      const nbTours = appliquerRognage(lu, { debutMs: cumuls.tMs[i0], finMs: cumuls.tMs[i1] }).tours.length;
      const morceau = (cote) => (ajouts[cote].points.length && ajouts[cote].coords?.length > 1
        ? { points: cote === 'debut' ? [...ajouts.debut.points].reverse() : ajouts.fin.points, coords: ajouts[cote].coords, profil: profilAjout }
        : null);
      let champs;
      try { champs = champsRognage(s, lu.records, i0, i1, { nbTours, ajoutDebut: morceau('debut'), ajoutFin: morceau('fin') }); } catch (err) { toast(err.message); return; }
      const rallongee = champs.rognage?.ajoutDebut || champs.rognage?.ajoutFin;
      enregistrer(champs, !champs.rognage ? 'Activité complète remise.'
        : `Activité ${rallongee ? 'modifiée' : 'raccourcie'} : ${km(champs.distanceM ?? 0)} km, ${duree(champs.dureeTotaleS ?? 0)}.`);
    } else if (a === 'mode-debut' || a === 'mode-fin') {
      const cote = a === 'mode-debut' ? 'debut' : 'fin';
      mode = mode === cote ? null : cote;
      majMode();
    } else if (a === 'ajout-annuler' && mode) {
      ajouts[mode].points.pop(); modifie = true; dessinerAjouts(); calculerAjouts(mode);
    } else if (a === 'ajout-effacer' && mode) {
      ajouts[mode].points = []; modifie = true; dessinerAjouts(); calculerAjouts(mode);
    }
  });
  ecran.querySelector('[data-profil]')?.addEventListener('change', (e) => { profilAjout = e.target.value; modifie = true; calculerAjouts(); });

  // ---- Rallonger : boutons, points ajoutés, itinéraires ----
  function majMode() {
    for (const [cle, cote] of [['mode-debut', 'debut'], ['mode-fin', 'fin']]) {
      ecran.querySelector(`[data-a="${cle}"]`)?.setAttribute('aria-pressed', String(mode === cote));
    }
    const outils = ecran.querySelector('.rognage-rallonge-outils');
    if (outils) outils.hidden = !mode;
    const aide = ecran.querySelector('[data-aide-rallonge]');
    if (aide) {
      aide.textContent = mode === 'debut' ? 'Touche la carte en remontant depuis le début du trait orange (départ enregistré) jusqu\'au vrai départ. Glisse un point pour le déplacer, touche-le pour le retirer.'
        : mode === 'fin' ? 'Touche la carte en partant de la fin du trait orange (arrivée enregistrée) jusqu\'à la vraie arrivée. Glisse un point pour le déplacer, touche-le pour le retirer.'
          : 'Tu as lancé l\'enregistrement en retard ? Touche « ＋ Avant le départ » puis la carte, en remontant depuis le départ enregistré jusqu\'au vrai départ. Le temps ajouté est calculé avec ta vitesse moyenne mesurée.';
    }
    ecran.querySelector('.rognage-carte')?.classList.toggle('ajout-actif', !!mode);
    const aideRognage = ecran.querySelector('[data-aide-rognage]');
    if (aideRognage) aideRognage.hidden = !!mode; // place gardée pour la carte
  }
  // Distance et temps d'un morceau ajouté, à la vitesse moyenne mesurée
  function mesureAjout(cote) {
    const c = ajouts[cote];
    if (!c.points.length || !c.coords || c.coords.length < 2) return { distanceM: 0, dureeS: 0 };
    const d = longueurTrace(c.coords);
    return { distanceM: d, dureeS: vitesse > 0 ? d / vitesse : 0 };
  }
  // Points de passage d'un morceau, dans le sens de la marche, avec la jonction sur la trace enregistrée
  function passages(cote) {
    const c = ajouts[cote];
    if (!c.points.length) return [];
    return cote === 'debut' ? [...[...c.points].reverse(), latlng(i0)] : [latlng(i1), ...c.points];
  }
  function dessinerAjouts() {
    if (!coucheAjouts) return;
    coucheAjouts.clearLayers();
    for (const cote of ['debut', 'fin']) {
      const l = ajouts[cote].points;
      l.forEach((p, i) => {
        const bout = i === l.length - 1;
        const classe = bout ? (cote === 'debut' ? 'depart' : 'arrivee') : '';
        const icone = L.divIcon({ className: `trace-main-point ${classe}`, html: `<span>${bout ? '' : i + 1}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] });
        const titre = bout ? (cote === 'debut' ? 'Vrai départ' : 'Vraie arrivée') : `Point ajouté ${i + 1}`;
        const m = L.marker(p, { icon: icone, draggable: true, keyboard: false, title: titre }).addTo(coucheAjouts);
        m.on('dragend', (e) => { l[i] = [e.target.getLatLng().lat, e.target.getLatLng().lng]; modifie = true; dessinerAjouts(); calculerAjouts(cote); });
        m.on('click', () => { l.splice(i, 1); modifie = true; dessinerAjouts(); calculerAjouts(cote); });
      });
    }
    // le départ / l'arrivée enregistrés deviennent des jonctions quand un morceau est ajouté de ce côté
    repDebut?.getElement()?.classList.toggle('jonction', ajouts.debut.points.length > 0);
    repFin?.getElement()?.classList.toggle('jonction', ajouts.fin.points.length > 0);
  }
  function calculerAjouts(seulement = null) {
    if (!rallonge) return;
    clearTimeout(minuterieAjout);
    const cotes = seulement ? [seulement] : ['debut', 'fin'];
    for (const cote of cotes) if (!ajouts[cote].points.length) { ajouts[cote].coords = null; numeros[cote]++; }
    const aCalculer = cotes.filter((cote) => ajouts[cote].points.length);
    traits();
    if (!aCalculer.length) { enCalcul = false; planifier(false); return; }
    enCalcul = true;
    planifier(false);
    minuterieAjout = setTimeout(async () => {
      vitesse = vitesseMesuree(pts, cumuls.tMs[i0], cumuls.tMs[i1]);
      messageAjout = '';
      await Promise.all(aCalculer.map(async (cote) => {
        const n0 = ++numeros[cote];
        const via = passages(cote);
        let r;
        try { r = await calculerRoute(via, profilAjout); } catch (e) {
          r = await calculerRoute(via, 'droit');
          messageAjout = `Itinéraire non calculé (${e.message}) : lignes droites entre les points.`;
        }
        if (n0 !== numeros[cote] || !ouvert) return;
        const jonction = pts[cote === 'debut' ? i0 : i1]?.altitudeM;
        ajouts[cote].coords = recalerAltitudes(r.coords, jonction, cote);
      }));
      if (!ouvert) return;
      enCalcul = false;
      traits();
      planifier(false);
    }, 350);
  }
  function traits() {
    ligneDebut?.setLatLngs(ajouts.debut.points.length && ajouts.debut.coords ? ajouts.debut.coords.map(([la, lo]) => [la, lo]) : []);
    ligneFin?.setLatLngs(ajouts.fin.points.length && ajouts.fin.coords ? ajouts.fin.coords.map(([la, lo]) => [la, lo]) : []);
  }
  if (rallonge) {
    dessinerAjouts();
    traits();
    const tout = [...(toute?.getLatLngs() ?? []), ...ajouts.debut.points, ...ajouts.fin.points];
    if (carte && (ajouts.debut.points.length || ajouts.fin.points.length)) carte.fitBounds(L.latLngBounds(tout), { padding: [30, 30] });
  }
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
    clearTimeout(minuterieAjout);
    document.removeEventListener('keydown', auClavier);
    window.removeEventListener('popstate', auRetour);
    carte?.remove(); carte = null;
    ecran.remove();
    document.body.classList.remove('rognage-ouvert');
    if (!silencieux && history.state?.rognage) history.back();
  }
  ouvert = { fermer };
}
