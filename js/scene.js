// Moteur des scènes animées : un canvas dessiné à la largeur de la page, une boucle d'images seulement
// quand on le regarde. Le téléphone chauffe moins : arrêt hors de l'écran, appli cachée, et après une
// minute sans toucher ; si le dessin prend trop de temps, la finesse baisse toute seule.
import { SCENES, LARGEUR, dessinerScene } from './scenes.js';
import { styleActuel, niveauActuel } from './apparence.js';

const T_FIXE = 7.5;            // instant montré quand rien ne bouge : tout est en place
const DUREE_DOUCE_S = 9;       // niveau « Douces »
const REPOS_MS = 60000;        // « Maximum » : pause sans toucher
let dernierToucher = performance.now();
const reveils = new Set();
for (const t of ['pointerdown', 'scroll', 'keydown']) window.addEventListener(t, () => { dernierToucher = performance.now(); for (const r of reveils) r(); }, { passive: true, capture: true });

const polices = new Map();
/** Attend les polices d'un style (sinon le canvas dessine avec une police de secours) */
export function chargerPolices(style) {
  if (!polices.has(style.cle)) polices.set(style.cle, Promise.race([Promise.all(style.charge.map((p) => document.fonts.load(p, 'Aé09'))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {}));
  return polices.get(style.cle);
}

/**
 * @param {HTMLElement} hote  élément vide (section .scene)
 * @param {'accueil'|'sortie'|'progres'} page
 * @param {{ donnees: object, titre: string, style?: object, niveau?: string, auDeplacement?: (k:number)=>void }} options
 *   auDeplacement : scène de sortie, le doigt parcourt la sortie (k de 0 à 1)
 * @returns {{ detruire(), donnees(g), placer(k), rejouer() }}
 */
export function creerScene(hote, page, { donnees, titre, style = styleActuel(), niveau = niveauActuel(), auDeplacement = null, attendre = true }) {
  const scene = SCENES[style.cle]?.[page];
  if (!scene) return null;
  const toile = document.createElement('canvas');
  toile.className = 'scene-toile';
  toile.setAttribute('role', 'img');
  toile.setAttribute('aria-label', titre);
  hote.replaceChildren(toile);
  const ctx = toile.getContext('2d');
  let g = donnees; let debut = null; let image = 0; let visible = false; let vivant = true; let finesse = Math.min(2, window.devicePixelRatio || 1);
  let couts = 0; let nImages = 0; let ecarts = 0; let lentes = 0; let derniere = 0; let figee = false; let libere = 0;

  const taille = () => {
    const l = hote.clientWidth;
    if (!l) return false;
    toile.style.height = `${(l * scene.h / LARGEUR).toFixed(1)}px`;
    const w = Math.round(l * finesse); const h = Math.round(l * scene.h / LARGEUR * finesse);
    if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; }
    return true;
  };
  const dessiner = (t) => {
    if (!taille()) return;
    try { dessinerScene(ctx, scene, t, g, toile.width / LARGEUR); } catch (e) { console.warn(`Scène ${style.cle}/${page}`, e); hote.hidden = true; detruire(); }
  };
  const duree = () => (niveau === 'maximum' ? Infinity : DUREE_DOUCE_S);
  const boucle = (ms) => {
    image = 0;
    if (!vivant || !visible || document.hidden) return;
    if (ms - derniere > 13) { // 60 images par seconde au plus, même sur un écran à 144 Hz
      // après une pause, l'animation reprend où elle en était
      if (debut === null) debut = ms; else if (ms - derniere > 400 && derniere) debut += ms - derniere;
      if (derniere) ecarts += Math.min(200, ms - derniere);
      derniere = ms;
      const t = (ms - debut) / 1000;
      const a = performance.now();
      if (t >= duree() && g.kForce == null) { dessiner(Math.max(t, T_FIXE)); figee = true; return; }
      dessiner(t);
      couts += performance.now() - a; nImages++;
      if (nImages === 45) {
        // deux mesures lentes de suite (un import ou un calcul peut ralentir un instant) : moins de finesse
        lentes = couts / nImages > 9 || ecarts / nImages > 24 ? lentes + 1 : 0;
        if (lentes >= 2) { if (finesse > 1) finesse = Math.max(1, finesse * 0.75); else if (ecarts / nImages > 30) document.documentElement.dataset.lent = ''; lentes = 0; }
        couts = 0; ecarts = 0; nImages = 0;
      }
      if (ms - dernierToucher > REPOS_MS && t > 4 && niveau === 'maximum' && !toile.dataset.apercu) return; // repris au prochain toucher
    }
    image = requestAnimationFrame(boucle);
  };
  const lancer = () => { if (vivant && !image && !figee && visible && niveau !== 'aucune' && !document.hidden) image = requestAnimationFrame(boucle); };
  reveils.add(lancer);
  document.addEventListener('visibilitychange', lancer);
  const vue = new IntersectionObserver((e) => { visible = e.at(-1).isIntersecting; if (visible) { if (niveau === 'aucune') dessiner(T_FIXE); else lancer(); } });
  const mesure = new ResizeObserver(() => { if (vivant && (niveau === 'aucune' || figee)) dessiner(T_FIXE); });

  const rejouer = () => { if (niveau === 'aucune') return; debut = null; derniere = 0; figee = false; lancer(); };
  const placer = (k) => {
    if (!vivant) return;
    g.kForce = k; clearTimeout(libere);
    if (k !== null) libere = setTimeout(() => { g.kForce = null; if (niveau === 'aucune' || figee) dessiner(T_FIXE); }, 3500);
    if (niveau === 'aucune' || figee) dessiner(T_FIXE); else lancer();
  };
  if (page === 'sortie' && auDeplacement) {
    // le doigt sur la scène parcourt la sortie ; un glissement vertical fait défiler la page
    const suivre = (e) => { const r = toile.getBoundingClientRect(); const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); placer(k); auDeplacement(k); };
    toile.addEventListener('pointerdown', suivre);
    toile.addEventListener('pointermove', (e) => { if (e.pressure > 0 || e.buttons) suivre(e); });
  } else if (page !== 'sortie') toile.addEventListener('click', rejouer);

  function detruire() {
    vivant = false; cancelAnimationFrame(image); image = 0; clearTimeout(libere);
    vue.disconnect(); mesure.disconnect(); reveils.delete(lancer); document.removeEventListener('visibilitychange', lancer);
    toile.remove();
  }
  taille();
  (attendre ? chargerPolices(style) : Promise.resolve()).then(() => { if (!vivant) return; vue.observe(toile); mesure.observe(hote); });
  return { detruire, donnees: (n) => { g = n; if (niveau === 'aucune' || figee) dessiner(T_FIXE); }, placer, rejouer, toile };
}
