// Mouvements de la page dans les 20 styles (pas dans celui d'origine) : chaque bloc arrive à la façon du
// style quand on le découvre, les chiffres montent, les tracés et les courbes se dessinent, et une onde
// répond au doigt. Une seule fois par visite de page ; rien n'est modifié durablement dans la page.
import { styleActuel, niveauActuel } from './apparence.js';

const BLOCS = '.carte, .sortie, .objectif-mini, .mois-entete, .detail-entete, .carte-parcours, .trace-carte';
const CHIFFRES = '.stat-val, .chiffre, .detail dd, .objectif-centre b, .effort-w, .poids-mini-val';
const COURBES = '.courbe-svg, .forme-graph svg, .courbe-puissance svg, .an-graph svg, .poids-graph svg, .objectif-graph svg, .profil-trace svg';
const D = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

// Arrivée d'un bloc : [images clés (i = rang dans la page), durée, courbe]
const ARRIVEES = {
  balayage: () => [[{ clipPath: 'inset(0 0 100% 0)', filter: 'brightness(2.2)' }, { clipPath: 'inset(0 0 0% 0)', filter: 'brightness(1)' }], 520, D],
  flotte: () => [[{ opacity: 0, transform: 'translateY(46px) scale(0.94)' }, { opacity: 1, transform: 'none' }], 800, D],
  rebond: () => [[{ opacity: 0, transform: 'scale(0.55)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.5 }, { transform: 'scale(0.98)', offset: 0.75 }, { transform: 'none' }], 640, 'ease-out'],
  gresille: () => [[{ opacity: 0 }, { opacity: 0.9, offset: 0.1 }, { opacity: 0.1, offset: 0.18 }, { opacity: 0.8, offset: 0.32 }, { opacity: 0.2, offset: 0.4 }, { opacity: 1, offset: 0.58 }, { opacity: 0.6, offset: 0.7 }, { opacity: 1 }], 720, 'linear'],
  plaque: (i) => [[{ transform: `translateX(${i % 2 ? 110 : -110}%)` }, { transform: `translateX(${i % 2 ? -1.5 : 1.5}%)`, offset: 0.78 }, { transform: 'none' }], 620, D],
  lcd: () => [[{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, clipPath: 'inset(0 0 0% 0)' }], 480, 'steps(8)'],
  monte: () => [[{ opacity: 0, transform: 'translateY(90px)' }, { opacity: 1, transform: 'none' }], 760, D],
  incline: () => [[{ transform: 'translateX(-105%) skewX(-18deg)' }, { transform: 'translateX(2%) skewX(4deg)', offset: 0.72 }, { transform: 'none' }], 520, D],
  piston: () => [[{ transform: 'translateY(70px) scaleY(0.7)', opacity: 0 }, { transform: 'translateY(-6px) scaleY(1.02)', opacity: 1, offset: 0.65 }, { transform: 'none' }], 620, 'ease-out'],
  trace: () => [[{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], 700, 'linear'],
  sonar: () => [[{ clipPath: 'circle(0% at 50% 50%)', filter: 'brightness(1.9)' }, { clipPath: 'circle(110% at 50% 50%)', filter: 'brightness(1)' }], 760, 'ease-out'],
  holo: (i) => [[{ opacity: 0, transform: `perspective(800px) rotateY(${i % 2 ? 60 : -60}deg) scale(0.9)`, filter: 'hue-rotate(120deg)' }, { opacity: 1, transform: 'none', filter: 'none' }], 780, D],
  vague: (i) => [[{ opacity: 0, transform: `translateY(60px) rotate(${i % 2 ? 2.5 : -2.5}deg)` }, { opacity: 1, transform: `translateY(-7px) rotate(${i % 2 ? -0.8 : 0.8}deg)`, offset: 0.6 }, { transform: 'none' }], 880, 'ease-out'],
  orbite: (i) => [[{ opacity: 0, transform: `translate(${i % 2 ? 70 : -70}%, 40px) rotate(${i % 2 ? 26 : -26}deg) scale(0.5)` }, { opacity: 1, transform: 'none' }], 860, D],
  volet: () => [[{ opacity: 0, transform: 'perspective(900px) rotateX(-90deg)' }, { opacity: 1, transform: 'perspective(900px) rotateX(16deg)', offset: 0.6 }, { transform: 'perspective(900px) rotateX(-7deg)', offset: 0.8 }, { transform: 'perspective(900px) rotateX(0deg)' }], 640, 'ease-out'],
  route: () => [[{ opacity: 0, transform: 'translateY(-26px) scale(0.45)' }, { opacity: 1, transform: 'none' }], 700, D],
  grains: () => [[{ opacity: 0, filter: 'blur(14px)', transform: 'scale(1.12)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], 780, 'ease-out'],
  glisse: (i) => [[{ transform: `translateX(${i % 2 ? 110 : -110}%) skewX(${i % 2 ? 14 : -14}deg)` }, { transform: `translateX(${i % 2 ? -3 : 3}%) skewX(${i % 2 ? -5 : 5}deg)`, offset: 0.7 }, { transform: 'none' }], 560, D],
  battement: () => [[{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 1, transform: 'scale(1.05)', offset: 0.35 }, { transform: 'scale(0.985)', offset: 0.55 }, { transform: 'scale(1.025)', offset: 0.75 }, { transform: 'none' }], 760, 'ease-in-out'],
  courant: () => [[{ clipPath: 'inset(0 100% 88% 0)' }, { clipPath: 'inset(0 0% 88% 0)', offset: 0.45 }, { clipPath: 'inset(0 0% 0% 0)' }], 640, 'linear'],
};
// Façon de dévoiler une courbe
const devoile = (m) => (m === 'lcd' ? 'steps(16)' : m === 'trace' || m === 'courant' ? 'linear' : 'cubic-bezier(0.4, 0, 0.2, 1)');

const actif = () => styleActuel().n > 0 && niveauActuel() !== 'aucune';
let vus = new WeakSet();   // éléments déjà animés pendant cette visite
let cles = new Set();      // blocs refaits par l'appli (même identifiant) : pas de nouvelle arrivée
let rang = 0;

// nombres en train de monter : jamais deux fois à la fois (le texte de départ serait faux)
const enCompte = new WeakSet();
/** Fait monter le premier nombre d'un texte, puis remet exactement le texte d'origine */
export function compter(noeud, dureeMs = 750) {
  if (!noeud || enCompte.has(noeud)) return false;
  const texte = noeud?.nodeType === 3 ? noeud.data : null;
  const m = texte?.match(/^([^\d]*)(\d[\d\u202f\u00a0 ]*)(,\d+)?([^\d]*)$/);
  if (!m) return false;
  const dec = m[3] ? m[3].length - 1 : 0;
  const brut = m[2].replace(/[^\d]+$/, ''); const fin = m[2].slice(brut.length);
  const but = Number(brut.replace(/\D/g, '') + (m[3] ?? '').replace(',', '.'));
  if (!(but > 0)) return false;
  const debut = performance.now(); let ecrit = null;
  const pas = (ms) => {
    if (!noeud.isConnected || (ecrit !== null && noeud.data !== ecrit)) { enCompte.delete(noeud); return; } // l'appli a changé le texte entre-temps
    const k = Math.min(1, Math.max(0, (ms - debut) / dureeMs));
    if (k === 1) { noeud.data = texte; enCompte.delete(noeud); return; }
    ecrit = m[1] + (but * (1 - (1 - k) ** 3)).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: brut.length > 3 }) + fin + m[4];
    noeud.data = ecrit;
    requestAnimationFrame(pas);
  };
  enCompte.add(noeud);
  requestAnimationFrame(pas);
  return true;
}

function cleDe(b) {
  const id = b.id || b.dataset.id; if (id) return id;
  const t = b.querySelector('.bloc-titre, .repli-titre, .mois-titre, .objectif-mini-nom')?.textContent;
  return t ? `${b.className}|${t}` : null;
}

function animerBloc(b, attente = 0) {
  if (vus.has(b)) return;
  vus.add(b);
  const cle = cleDe(b);
  if (cle) { if (cles.has(cle)) return; cles.add(cle); }
  const { mouvement } = styleActuel();
  const [images, duree, courbe] = ARRIVEES[mouvement]?.(rang++) ?? [];
  // la carte Leaflet se mesure pendant son arrivée : pas de déformation, un fondu suffit
  const leaflet = b.matches('.carte-parcours');
  if (images) b.animate(leaflet ? [{ opacity: 0 }, { opacity: 1 }] : images, { duration: duree, delay: attente, easing: courbe, fill: 'backwards' });
  setTimeout(() => {
    if (!b.isConnected) return;
    let n = 0;
    for (const e of b.querySelectorAll(CHIFFRES)) { if (n++ > 24) break; compter(e.firstChild); }
    for (const t of b.querySelectorAll('.apercu-trace')) {
      const l = t.getTotalLength?.() ?? 0;
      if (l) t.animate([{ strokeDasharray: `${l} ${l}`, strokeDashoffset: l }, { strokeDasharray: `${l} ${l}`, strokeDashoffset: 0 }], { duration: 1300, easing: 'ease-in-out' });
    }
    for (const s of b.querySelectorAll(COURBES)) s.animate([{ clipPath: 'inset(-10% 100% -10% 0)' }, { clipPath: 'inset(-10% 0% -10% 0)' }], { duration: 1000, easing: devoile(mouvement) });
    for (const z of b.querySelectorAll('.zone-barre > *, .usage-barre > *')) z.animate([{ transform: 'scaleX(0)', transformOrigin: 'left' }, { transform: 'scaleX(1)', transformOrigin: 'left' }], { duration: 800, easing: D });
  }, attente + (images ? duree * 0.35 : 0));
}

const vue = 'IntersectionObserver' in window ? new IntersectionObserver((entrees) => {
  if (!actif()) return;
  let i = 0;
  for (const e of entrees) if (e.isIntersecting) { vue.unobserve(e.target); animerBloc(e.target, (i++) * 60); }
}) : null;
const surveiller = (racine) => { if (!vue) return; for (const b of racine.matches?.(BLOCS) ? [racine, ...racine.querySelectorAll(BLOCS)] : racine.querySelectorAll?.(BLOCS) ?? []) if (!vus.has(b) && !b.parentElement?.closest('.carte, .dialogue, .sortie')) vue.observe(b); };

/** Nouvelle page : les blocs visibles arrivent en cascade tout de suite, les autres en défilant */
export function animerPage(retour = false) {
  if (!actif()) return;
  vus = new WeakSet(); cles = new Set(); rang = 0;
  const principal = document.querySelector('main');
  if (retour) { for (const b of principal.querySelectorAll(BLOCS)) { const r = b.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) vus.add(b); } }
  let i = 0;
  for (const b of principal.querySelectorAll(BLOCS)) {
    if (vus.has(b) || b.parentElement.closest('.carte, .dialogue, .sortie')) continue;
    const r = b.getBoundingClientRect();
    if (r.height && r.bottom > 0 && r.top < innerHeight) animerBloc(b, Math.min(420, (i++) * 70));
  }
  surveiller(principal);
}

// ---- Réponse au doigt : une forme par style, à l'endroit touché ----
const TOUCHERS = '.btn, .icone-btn, .onglet, .segments button, .filtre, a.sortie, .objectif-mini, .menu-item, .barre-col, .passage, summary, .style-tuile';
const FORMES = { rebond: 'carre', plaque: 'losange', lcd: 'carre', incline: 'trait', trace: 'croix', courant: 'eclats', grains: 'eclats', gresille: 'eclats', orbite: 'eclats', cinetique: 'trait', glisse: 'trait', volet: 'carre' };
function onde(x, y) {
  const { mouvement } = styleActuel(); const forme = FORMES[mouvement] ?? 'rond';
  const poser = (css, images, duree) => {
    const e = document.createElement('span'); e.setAttribute('aria-hidden', 'true');
    e.style.cssText = `position:fixed;left:${x}px;top:${y}px;pointer-events:none;z-index:9999;color:var(--accent-trait);${css}`;
    (document.querySelector('dialog[open]') ?? document.body).append(e);
    e.animate(images, { duration: duree, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).finally(() => e.remove());
  };
  if (forme === 'eclats') { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; const r = 26 + (i % 3) * 12; poser('width:6px;height:6px;margin:-3px;border-radius:50%;background:currentColor;', [{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(0.2)`, opacity: 0 }], 460); } return; }
  if (forme === 'croix') { poser('width:90px;height:1.5px;margin:-0.75px -45px;background:currentColor;', [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)', offset: 0.5 }, { transform: 'scaleX(1)', opacity: 0 }], 460); poser('width:1.5px;height:90px;margin:-45px -0.75px;background:currentColor;', [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.5 }, { transform: 'scaleY(1)', opacity: 0 }], 460); return; }
  if (forme === 'trait') { poser('width:120px;height:10px;margin:-5px -60px;background:currentColor;', [{ transform: 'skewX(-24deg) scaleX(0)', opacity: 0.8 }, { transform: 'skewX(-24deg) scaleX(1)', opacity: 0 }], 340); return; }
  const rayon = forme === 'rond' ? '50%' : '4px'; const tourne = forme === 'losange' ? 'rotate(45deg) ' : '';
  poser(`width:80px;height:80px;margin:-40px;border:3px solid currentColor;border-radius:${rayon};`, [{ transform: `${tourne}scale(0.1)`, opacity: 0.9 }, { transform: `${tourne}scale(1)`, opacity: 0 }], 460);
}

export function installerMouvements() {
  const principal = document.querySelector('main');
  new MutationObserver((l) => { if (!actif()) return; for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1) surveiller(n); }).observe(principal, { childList: true, subtree: true });
  document.addEventListener('pointerdown', (e) => { if (actif() && e.target.closest?.(TOUCHERS)) onde(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('goatout:style', () => animerPage());
  animerPage();
}
