// Fenêtre « Style de l'appli » (bouton 🎨 de l'accueil, bloc Apparence du Profil) : une vignette par style,
// dessinée avec les données de Cyril ; toucher = appliquer tout de suite.
import { STYLES, NIVEAUX } from './styles.js';
import { styleActuel, niveauChoisi, mouvementsCoupes, scenesVoulues, changerStyle, changerNiveau, changerScenes } from './apparence.js';
import { SCENES, LARGEUR, dessinerScene } from './scenes.js';
import { chargerPolices, creerScene } from './scene.js';
import { donneesApercu } from './scene-pages.js';
import { animerToutesLesPages } from './anim-blocs.js';
import { lireReglage, ecrireReglage } from './db.js';
import { echapper } from './format.js';

let ouverte = null;

const htmlTuile = (s) => `<button type="button" class="style-tuile" data-style-cle="${s.cle}" aria-pressed="${s.cle === styleActuel().cle}">
  <span class="style-vue" style="background:${s.couleurs?.[0] ?? '#0f0e0d'}">${s.n ? '' : '<img src="icons/icone-192.png" alt="">'}</span>
  <span class="style-nom">${s.n ? `${s.n}. ` : ''}${echapper(s.nom)}</span><span class="style-phrase">${echapper(s.phrase)}</span></button>`;

export function ouvrirStyles() {
  if (ouverte) return;
  const d = document.createElement('dialog');
  d.className = 'dialogue dialogue-styles'; d.id = 'dialogue-styles'; d.setAttribute('aria-labelledby', 'styles-titre');
  d.innerHTML = `
  <div class="styles-tete"><h2 id="styles-titre">Style de l'appli</h2><button type="button" class="icone-btn" data-fermer aria-label="Fermer">✕</button></div>
  <div class="styles-corps">
    <fieldset><legend>Animations</legend>
      <div class="segments" id="styles-niveau">${NIVEAUX.map(([c, n]) => `<button type="button" data-niveau="${c}">${n}</button>`).join('')}</div>
      <p class="aide" id="styles-aide" aria-live="polite"></p>
      <label class="case"><input type="checkbox" id="styles-scenes"${scenesVoulues() ? ' checked' : ''}> Grands tableaux animés en haut des pages</label>
      <p class="aide">Blocs de données (Progrès, sorties, segments…) : chacun a son point ○ devant le titre pour l'animer.</p>
      <div class="synchro-actions"><button type="button" class="btn secondaire petit" data-points="oui">● Animer tous les blocs</button><button type="button" class="btn secondaire petit" data-points="non">○ Aucun</button></div>
      <p class="aide" id="styles-points" role="status"></p>
    </fieldset>
    <div class="styles-grille">${STYLES.map(htmlTuile).join('')}</div>
  </div>`;
  document.body.append(d);
  ouverte = d;
  const g = donneesApercu(null);
  let animee = null; // la vignette du style choisi bouge, les autres sont fixes (batterie)
  const dessines = new Set();

  const fixe = async (tuile) => {
    const s = STYLES.find((x) => x.cle === tuile.dataset.styleCle); if (!s.n) return;
    await chargerPolices(s);
    if (!d.isConnected || tuile.querySelector('canvas')) return;
    const v = tuile.querySelector('.style-vue'); const l = v.clientWidth; const c = document.createElement('canvas'); const e = 2;
    c.width = Math.round(l * e); c.height = Math.round(l * SCENES[s.cle].accueil.h / LARGEUR * e); c.setAttribute('aria-hidden', 'true');
    try { dessinerScene(c.getContext('2d'), SCENES[s.cle].accueil, 7.5, g, c.width / LARGEUR); v.replaceChildren(c); } catch (err) { console.warn('Aperçu', s.cle, err); }
  };
  const vue = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting && !dessines.has(e.target)) { dessines.add(e.target); fixe(e.target); } }, { root: d, rootMargin: '300px' });

  const marquer = () => {
    animee?.detruire(); animee = null;
    for (const t of d.querySelectorAll('.style-tuile')) {
      const oui = t.dataset.styleCle === styleActuel().cle; t.setAttribute('aria-pressed', String(oui));
      if (!oui && dessines.has(t) && !t.querySelector('canvas')) fixe(t);
      if (oui && styleActuel().n) { dessines.add(t); animee = creerScene(t.querySelector('.style-vue'), 'accueil', { donnees: g, titre: `Aperçu du style ${styleActuel().nom}` }); if (animee) animee.toile.dataset.apercu = 'oui'; }
    }
    for (const b of d.querySelectorAll('[data-niveau]')) b.setAttribute('aria-pressed', String(b.dataset.niveau === niveauChoisi()));
    d.querySelector('#styles-aide').textContent = mouvementsCoupes()
      ? 'Ton téléphone est réglé pour supprimer les animations (Android : Accessibilité), donc rien ne bouge ici. Change ce réglage du téléphone pour les voir.'
      : NIVEAUX.find(([c]) => c === niveauChoisi())[2] + '.';
  };
  const fermer = () => { d.close(); };
  d.addEventListener('close', () => { vue.disconnect(); animee?.detruire(); d.remove(); ouverte = null; window.dispatchEvent(new CustomEvent('goatout:style-ferme')); });
  d.addEventListener('click', async (e) => {
    if (e.target === d || e.target.closest('[data-fermer]')) { fermer(); return; }
    const n = e.target.closest('[data-niveau]'); if (n) { await changerNiveau(n.dataset.niveau); marquer(); return; }
    const pt = e.target.closest('[data-points]'); if (pt) { const oui = pt.dataset.points === 'oui'; await animerToutesLesPages(oui); d.querySelector('#styles-points').textContent = oui ? 'Tous les blocs de données sont animés.' : 'Plus aucun bloc animé.'; return; }
    const t = e.target.closest('.style-tuile');
    if (t) { const r = t.getBoundingClientRect(); await changerStyle(t.dataset.styleCle, { x: e.clientX || r.left + r.width / 2, y: e.clientY || r.top + r.height / 2 }); marquer(); }
  });
  d.querySelector('#styles-scenes').addEventListener('change', (e) => changerScenes(e.target.checked));
  d.showModal();
  marquer();
  for (const t of d.querySelectorAll('.style-tuile')) vue.observe(t);
  d.querySelector('.style-tuile[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
  document.getElementById('btn-style')?.classList.remove('nouveau');
  ecrireReglage('styleVu', true).catch(() => {});
}

/** Bouton 🎨 de l'accueil : il attire l'œil tant que la fenêtre n'a jamais été ouverte */
export async function installerBoutonStyle() {
  const b = document.getElementById('btn-style');
  if (!b) return;
  b.addEventListener('click', ouvrirStyles);
  if (!(await lireReglage('styleVu').catch(() => true))) b.classList.add('nouveau');
}

export const htmlBlocApparence = () => `<section class="carte reglages" id="bloc-apparence">
  <h2 class="bloc-titre">Apparence</h2>
  <p class="aide">Style actuel : <b id="style-actuel">${echapper(styleActuel().nom)}</b>. ${STYLES.length - 1} autres façons d'habiller l'appli, animées avec tes sorties.</p>
  <button type="button" class="btn secondaire" id="btn-apparence">🎨 Changer de style</button>
</section>`;
export function installerBlocApparence(page) {
  page.querySelector('#btn-apparence')?.addEventListener('click', ouvrirStyles);
}
window.addEventListener('goatout:style', () => { const e = document.getElementById('style-actuel'); if (e) e.textContent = styleActuel().nom; });
