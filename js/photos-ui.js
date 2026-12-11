// Bloc « Photos » du détail d'une sortie : vignettes, ajout (galerie ou appareil photo),
// visionneuse plein écran (glisser pour passer d'une photo à l'autre), suppression.
import { ajouterPhotos, supprimerPhoto, urlPhoto, textePlace, PHOTOS_MAXI_SORTIE } from './photos.js';
import { km, fmtDateCourte, echapper } from './format.js';

const resumePhotos = (n) => (n ? `${n} photo${n > 1 ? 's' : ''}` : 'aucune');

export function htmlBlocPhotos(s, htmlRepli) {
  const photos = s.photos ?? [];
  return `<section class="carte bloc" id="bloc-photos">${htmlRepli('photos', '📷 Photos', resumePhotos(photos.length), '<div class="photos-contenu"></div>', photos.length > 0)}</section>`;
}

function htmlContenu(photos) {
  return `
    ${photos.length ? `<div class="photos-rangee">${photos.map((p, k) => `
      <button type="button" class="photo-mini" data-voir="${k}" aria-label="Voir la photo ${k + 1}${p.dansSortie && p.distanceM != null ? `, km ${km(p.distanceM)}` : ''}">
        <img alt="" data-photo="${echapper(p.id)}" width="${p.largeur}" height="${p.hauteur}">
        ${p.dansSortie ? `<span class="photo-num">${k + 1}</span>` : ''}
      </button>`).join('')}</div>` : '<p class="aide">Ajoute les photos prises pendant la sortie : elles sont placées sur la carte par leur position ou leur heure.</p>'}
    ${photos.length < PHOTOS_MAXI_SORTIE ? `<label class="btn secondaire ajout-photos">＋ Ajouter des photos<input type="file" id="photos-sortie" accept="image/*" multiple hidden></label>` : `<p class="aide">${PHOTOS_MAXI_SORTIE} photos au plus par sortie.</p>`}
    <p class="bloc-note">Les photos sont réduites (1 600 px) et gardées sur ton téléphone avec la sortie, et dans tes sauvegardes ; l'original reste dans ta galerie.</p>`;
}

async function chargerImages(zone) {
  for (const img of zone.querySelectorAll('img[data-photo]')) {
    const url = await urlPhoto(img.dataset.photo).catch(() => null);
    if (url && img.isConnected) img.src = url;
  }
}

/**
 * @param {HTMLElement} bloc  #bloc-photos
 * @param {object} s  sortie (s.photos mis à jour ici)
 * @param {object[]} pts  points de la sortie
 * @param {{toast, auChangement: (photos) => void}} o
 */
export function installerPhotos(bloc, s, pts, { toast, auChangement = () => {} }) {
  const zone = bloc.querySelector('.photos-contenu');
  const resume = bloc.querySelector('.repli-resume');
  const rendre = () => {
    zone.innerHTML = htmlContenu(s.photos ?? []);
    if (resume) resume.textContent = resumePhotos((s.photos ?? []).length);
    chargerImages(zone);
  };
  const changer = (photos) => { s.photos = photos; rendre(); auChangement(photos); };
  rendre();
  zone.addEventListener('click', (e) => {
    const b = e.target.closest('[data-voir]');
    if (b) ouvrirVisionneuse(s, Number(b.dataset.voir), { toast, apresSuppression: changer });
  });
  zone.addEventListener('change', async (e) => {
    if (e.target.id !== 'photos-sortie') return;
    const fichiers = [...e.target.files];
    e.target.value = '';
    if (!fichiers.length) return;
    const label = zone.querySelector('.ajout-photos');
    label?.classList.add('en-cours');
    try {
      const r = await ajouterPhotos(s.id, fichiers, pts, s.debut, (t) => { if (label?.firstChild) label.firstChild.textContent = t; });
      changer(r.photos);
      if (r.ajoutees) bloc.querySelector('details.repli')?.setAttribute('open', '');
      if (r.erreurs.length) toast(`Photo illisible : ${r.erreurs.join(', ')}`);
      else if (r.tropDePhotos) toast(`${PHOTOS_MAXI_SORTIE} photos au plus par sortie.`);
      else toast(`${r.ajoutees} photo${r.ajoutees > 1 ? 's' : ''} ajoutée${r.ajoutees > 1 ? 's' : ''}.`);
    } catch (err) {
      console.error(err);
      toast(`Photos non enregistrées : ${err.message}`);
      rendre();
    }
  });
  return { ouvrir: (k) => ouvrirVisionneuse(s, k, { toast, apresSuppression: changer }) };
}

// ---- Visionneuse ------------------------------------------------------------------------

let visionneuse = null;

/** Photo `k` de la sortie en plein écran ; glisser à gauche / à droite, ✕ ou retour pour fermer. */
export function ouvrirVisionneuse(s, k, { toast = () => {}, apresSuppression = () => {} } = {}) {
  visionneuse?.fermer(true);
  const photos = () => s.photos ?? [];
  if (!photos().length) return;
  let i = Math.max(0, Math.min(k, photos().length - 1));
  const div = document.createElement('div');
  div.className = 'visionneuse';
  div.setAttribute('role', 'dialog');
  div.setAttribute('aria-modal', 'true');
  div.setAttribute('aria-label', 'Photos de la sortie');
  div.innerHTML = `
    <div class="visionneuse-haut">
      <span class="visionneuse-compte" aria-live="polite"></span>
      <button type="button" class="visionneuse-btn" data-v="supprimer" aria-label="Supprimer cette photo">🗑</button>
      <button type="button" class="visionneuse-btn" data-v="fermer" aria-label="Fermer">✕</button>
    </div>
    <div class="visionneuse-scene"><img alt=""></div>
    <button type="button" class="visionneuse-fleche precedente" data-v="precedente" aria-label="Photo précédente">‹</button>
    <button type="button" class="visionneuse-fleche suivante" data-v="suivante" aria-label="Photo suivante">›</button>
    <p class="visionneuse-legende"></p>`;
  document.body.append(div);
  const img = div.querySelector('img');
  const montrer = async (sens = 0) => {
    const liste = photos();
    if (!liste.length) { fermer(); return; }
    i = (i + liste.length) % liste.length;
    const p = liste[i];
    div.querySelector('.visionneuse-compte').textContent = `${i + 1} / ${liste.length}`;
    div.querySelector('.visionneuse-legende').textContent = [textePlace(p, km), p.priseMs ? fmtDateCourte.format(p.priseMs) : ''].filter(Boolean).join(' · ');
    div.querySelector('.precedente').hidden = liste.length < 2;
    div.querySelector('.suivante').hidden = liste.length < 2;
    const url = await urlPhoto(p.id).catch(() => null);
    if (!url) return;
    img.src = url;
    img.classList.remove('glisse-gauche', 'glisse-droite');
    if (sens) { void img.offsetWidth; img.classList.add(sens > 0 ? 'glisse-gauche' : 'glisse-droite'); }
  };
  const auRetour = () => fermer(true);
  const auClavier = (e) => {
    if (e.key === 'Escape') fermer();
    else if (e.key === 'ArrowRight') { i++; montrer(1); } else if (e.key === 'ArrowLeft') { i--; montrer(-1); }
  };
  const fermer = (silencieux = false) => {
    if (!visionneuse) return;
    visionneuse = null;
    window.removeEventListener('popstate', auRetour);
    document.removeEventListener('keydown', auClavier);
    div.remove();
    if (!silencieux && history.state?.photo) history.back();
  };
  div.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-v]')?.dataset.v;
    if (a === 'fermer') fermer();
    else if (a === 'suivante') { i++; montrer(1); } else if (a === 'precedente') { i--; montrer(-1); } else if (a === 'supprimer') {
      // eslint-disable-next-line no-alert
      if (!confirm('Supprimer cette photo de la sortie ? (Elle reste dans la galerie du téléphone.)')) return;
      try {
        const reste = await supprimerPhoto(s.id, photos()[i].id);
        apresSuppression(reste);
        toast('Photo supprimée.');
        if (!reste.length) fermer(); else montrer();
      } catch (err) { console.error(err); toast('Photo non supprimée.'); }
    }
  });
  // glisser : photo suivante / précédente ; vers le bas : fermer
  let depart = null;
  const scene = div.querySelector('.visionneuse-scene');
  scene.addEventListener('pointerdown', (e) => { depart = { x: e.clientX, y: e.clientY }; });
  scene.addEventListener('pointerup', (e) => {
    if (!depart) return;
    const dx = e.clientX - depart.x; const dy = e.clientY - depart.y;
    depart = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { i += dx < 0 ? 1 : -1; montrer(dx < 0 ? 1 : -1); } else if (dy > 90) fermer();
  });
  window.addEventListener('popstate', auRetour);
  document.addEventListener('keydown', auClavier);
  history.pushState({ ...(history.state ?? {}), photo: true }, ''); // le bouton retour d'Android ferme la visionneuse
  visionneuse = { fermer };
  montrer();
  div.querySelector('[data-v="fermer"]').focus();
}

export function fermerVisionneuse() { visionneuse?.fermer(true); }
