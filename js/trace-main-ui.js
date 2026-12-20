// Écran « Tracer le parcours » (fenêtre « Ajouter une activité ») : carte plein écran, toucher = ajouter un
// point, glisser un point = le déplacer, toucher un point = le retirer ; itinéraire calculé par BRouter
// (seuls les points placés sont envoyés) ou en lignes droites. Renvoie le parcours, ou null si on annule.
import { calculerRoute } from './routage.js';
import { PROFILS_ACTIVITE, chiffresTrace } from './trace-main.js';
import { lireReglage, toutesLesSorties } from './db.js';
import { km, nombre, echapper } from './format.js';

let ouvert = null;

/** Ferme l'écran s'il est ouvert (sans rien garder) */
export function fermerTraceMain() { ouvert?.fermer(null, true); }

// Point de départ de la carte : chez moi, sinon le départ de la dernière sortie avec une trace, sinon la France
async function centreInitial() {
  const domicile = await lireReglage('domicile').catch(() => null);
  if (domicile?.lat != null) return { centre: [domicile.lat, domicile.lon], zoom: 14 };
  const sorties = (await toutesLesSorties().catch(() => [])).filter((s) => s.trace?.length > 1).sort((a, b) => b.debut - a.debut);
  if (sorties[0]) return { centre: sorties[0].trace[0], zoom: 13 };
  return { centre: [46.6, 2.4], zoom: 6 };
}

/**
 * @param {{parcours?: {points: [number, number][], profil: string}|null, profil: string, toast: (t: string) => void}} o
 * @returns {Promise<{points, profil, coords, distanceM, denivelePosM}|null>}
 */
export function ouvrirTraceMain({ parcours = null, profil, toast }) {
  if (ouvert) return Promise.resolve(null);
  return new Promise((resoudre) => {
    const L = globalThis.L;
    let points = (parcours?.points ?? []).map(([la, lo]) => [la, lo]);
    let profilChoisi = parcours?.profil ?? profil;
    let route = null; // { coords, distanceM, denivelePosM }
    let numeroCalcul = 0;
    let enCalcul = false;
    let message = '';

    const ecran = document.createElement('div');
    ecran.className = 'rognage trace-main';
    ecran.setAttribute('role', 'dialog');
    ecran.setAttribute('aria-modal', 'true');
    ecran.setAttribute('aria-label', 'Tracer le parcours');
    ecran.innerHTML = `
      <div class="rognage-haut">
        <button type="button" class="icone-btn petit" data-a="fermer" aria-label="Annuler">✕</button>
        <h2>Tracer le parcours</h2>
        <button type="button" class="btn principal petit" data-a="valider">Valider</button>
      </div>
      <div class="rognage-carte trace-main-carte"></div>
      <div class="rognage-bas">
        <div class="rognage-chiffres" aria-live="polite"></div>
        <div class="trace-main-outils">
          <select data-profil aria-label="Calcul de l'itinéraire">
            ${Object.entries(PROFILS_ACTIVITE).map(([cle, nom]) => `<option value="${cle}"${cle === profilChoisi ? ' selected' : ''}>${echapper(nom)}</option>`).join('')}
          </select>
          <button type="button" class="btn secondaire petit" data-a="annuler-point">↶ Dernier point</button>
          <button type="button" class="btn secondaire petit" data-a="boucle">⟲ Retour au départ</button>
          <button type="button" class="btn secondaire petit" data-a="position">◎ Ma position</button>
          <button type="button" class="btn secondaire petit danger" data-a="effacer">Effacer</button>
        </div>
        <p class="aide">Touche la carte pour placer les points dans l'ordre de ton trajet. Glisse un point pour le déplacer, touche-le pour le retirer. L'itinéraire suit les routes et les chemins (calcul en ligne par BRouter).</p>
      </div>`;
    document.body.append(ecran);
    document.body.classList.add('rognage-ouvert');

    let carte = null; let ligne = null; let couchePoints = null;
    const trait = getComputedStyle(document.documentElement).getPropertyValue('--trace-carte').trim() || '#e4572e';
    if (L) {
      carte = L.map(ecran.querySelector('.trace-main-carte'), { attributionControl: true, zoomControl: false });
      carte.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a> · itinéraire <a href="https://brouter.de">BRouter</a>');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(carte);
      carte.setView([46.6, 2.4], 6); // tout de suite une vue (remplacée ensuite)
      ligne = L.polyline([], { color: trait, weight: 5, opacity: 1 }).addTo(carte);
      couchePoints = L.layerGroup().addTo(carte);
      carte.on('click', (e) => { points.push([e.latlng.lat, e.latlng.lng]); majPoints(); calculer(); });
      setTimeout(() => carte?.invalidateSize(), 50);
    }

    function dessinerPoints() {
      if (!carte) return;
      couchePoints.clearLayers();
      points.forEach((p, i) => {
        const classe = i === 0 ? 'depart' : i === points.length - 1 ? 'arrivee' : '';
        const icone = L.divIcon({ className: `trace-main-point ${classe}`, html: `<span>${i === 0 || i === points.length - 1 ? '' : i + 1}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] });
        const m = L.marker(p, { icon: icone, draggable: true, keyboard: false, title: `Point ${i + 1}` }).addTo(couchePoints);
        m.on('dragend', (e) => { points[i] = [e.target.getLatLng().lat, e.target.getLatLng().lng]; majPoints(); calculer(); });
        m.on('click', () => { points.splice(i, 1); majPoints(); calculer(); });
      });
    }
    function majPoints() { dessinerPoints(); rendre(); }

    function rendre() {
      const zone = ecran.querySelector('.rognage-chiffres');
      if (points.length < 2) {
        zone.innerHTML = `<span class="aide">${points.length ? 'Touche l\'endroit suivant de ton trajet.' : 'Touche la carte à ton point de départ.'}</span>`;
      } else if (route) {
        zone.innerHTML = `<span class="chiffre">${km(route.distanceM)}<small>km</small></span>
          ${route.denivelePosM != null ? `<span class="chiffre">${nombre(route.denivelePosM)}<small>m D+</small></span>` : ''}
          ${enCalcul ? '<span class="rognage-coupe">calcul…</span>' : ''}
          ${message ? `<span class="aide trace-main-message">${echapper(message)}</span>` : ''}`;
      } else {
        zone.innerHTML = '<span class="aide">Calcul de l\'itinéraire…</span>';
      }
      ecran.querySelector('[data-a="valider"]').disabled = points.length < 2 || !route || enCalcul;
    }

    let minuterie = 0;
    function calculer() {
      clearTimeout(minuterie);
      if (points.length < 2) { route = null; ligne?.setLatLngs([]); rendre(); return; }
      enCalcul = true;
      rendre();
      minuterie = setTimeout(async () => {
        const n = ++numeroCalcul;
        let r; let msg = '';
        try {
          r = await calculerRoute(points, profilChoisi);
        } catch (e) {
          r = await calculerRoute(points, 'droit');
          msg = `Itinéraire non calculé (${e.message}) : lignes droites entre les points.`;
        }
        if (n !== numeroCalcul || !ouvert) return;
        const ch = chiffresTrace(r.coords);
        route = { coords: r.coords, distanceM: ch.distanceM, denivelePosM: ch.denivelePosM };
        message = msg;
        enCalcul = false;
        ligne?.setLatLngs(r.coords.map(([la, lo]) => [la, lo]));
        rendre();
      }, 350);
    }

    ecran.querySelector('[data-profil]').addEventListener('change', (e) => { profilChoisi = e.target.value; calculer(); });
    ecran.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'fermer') fermer(null);
      else if (a === 'valider') {
        if (!route || points.length < 2) return;
        fermer({ points, profil: profilChoisi, coords: route.coords, distanceM: route.distanceM, denivelePosM: route.denivelePosM });
      } else if (a === 'annuler-point') { points.pop(); majPoints(); calculer(); }
      else if (a === 'boucle') {
        if (points.length < 2) { toast('Place d\'abord au moins deux points.'); return; }
        points.push([...points[0]]); majPoints(); calculer();
      } else if (a === 'effacer') {
        if (points.length && !confirm('Effacer tous les points du parcours ?')) return;
        points = []; majPoints(); calculer();
      } else if (a === 'position') {
        if (!navigator.geolocation) { toast('Position indisponible sur cet appareil.'); return; }
        navigator.geolocation.getCurrentPosition(
          (p) => carte?.setView([p.coords.latitude, p.coords.longitude], 15),
          () => toast('Position refusée ou indisponible.'),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
        );
      }
    });

    const auClavier = (e) => { if (e.key === 'Escape') { e.preventDefault(); fermer(null); } };
    const auRetour = () => fermer(null, true);
    document.addEventListener('keydown', auClavier);
    window.addEventListener('popstate', auRetour);
    history.pushState({ ...(history.state ?? {}), traceMain: true }, ''); // le bouton retour d'Android ferme l'écran

    function fermer(resultat, silencieux = false) {
      if (!ouvert) return;
      ouvert = null;
      clearTimeout(minuterie);
      document.removeEventListener('keydown', auClavier);
      window.removeEventListener('popstate', auRetour);
      carte?.remove(); carte = null;
      ecran.remove();
      document.body.classList.remove('rognage-ouvert');
      if (!silencieux && history.state?.traceMain) history.back();
      resoudre(resultat);
    }
    ouvert = { fermer };

    // Vue de départ : le parcours déjà tracé, sinon chez moi / la dernière sortie
    dessinerPoints();
    rendre();
    if (points.length >= 2) {
      carte?.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
      calculer();
    } else {
      centreInitial().then(({ centre, zoom }) => { if (carte && !points.length) carte.setView(centre, zoom); });
      if (points.length === 1) carte?.setView(points[0], 14);
    }
  });
}
