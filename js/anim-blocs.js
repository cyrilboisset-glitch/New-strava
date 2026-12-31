// Animations des blocs de données, une par bloc : un point rond devant chaque titre l'allume ou l'éteint
// (Progrès, détail d'une sortie, segment, Profil, Tracés), avec tous les styles, celui d'origine compris.
// Éteintes au départ ; le choix est gardé (réglage `animBlocs`) et part dans la sauvegarde.
// Une seule boucle d'images, et seulement pour les blocs allumés qui sont à l'écran.
import { lireReglage, ecrireReglage } from './db.js';
import { niveauActuel, mouvementsCoupes } from './apparence.js';
import { cleTitre, nettoyerChoix, estAnime, basculerBloc, basculerPage, etatPage, fixerTout } from './anim-calc.js';
import * as A from './anim-acteurs.js';

const PAGES = { 'page-progres': 'progres', 'page-detail': 'sortie', 'page-segment': 'segment', 'page-reglages': 'profil', 'page-traces': 'traces' };
const TITRES = '.bloc-titre, .repli-titre, .sous-titre, .periode-titre, .detail-nom, .anim-titre';
const EFFETS = [
  ['.courbe-zone, .forme-graph, .tsb-graph, .an-graph, .objectif-graph, .courbe-puissance, .profil-trace, .vit-courbe', A.courbe],
  ['.barres', A.barres], ['.objectif-cercle', A.anneauVivant], ['.zones, .usage', A.jauges],
  ['table.records, table.tours, table.vit-table, .course-tab table, .passages, .propositions, .poids-liste, .liste-rapports, .zones-reglages', A.lignes],
  ['.stats, .chiffres.grands, .detail-grille, .temp-cases, .course-chiffres, .velos', A.chiffres],
  ['.grille-rapports-defile', A.grilleRapports], ['.nuage-zone', A.nuage], ['.mannequin', A.muscles],
  ['.carte-fond', A.apercu], ['#carte-parcours', A.carteSortie], ['.photos-rangee, .recap-annees, #bloc-montage .synchro-actions', A.vague],
];
const CIBLES = EFFETS.map(([s]) => s).join(', ');
// Blocs sans titre : une petite ligne avec le point est ajoutée juste avant
const SANS_TITRE = [['#courbes-annees', 'Courbes par année'], ['#trace-resume', 'Tracé en cours']];
const REPOS_S = { maximum: 1, douces: 14 };
const PAUSE_DOIGT_MS = 10000; const VEILLE_MS = 60000;

let choix = {};
let dire = () => {};
let unites = new Map();        // blocs allumés de la page affichée : clé -> unité
let affiches = { page: null, cles: [] };
let image = 0; let derniere = 0; let lentes = 0; let simple = false; let impaire = false;
let activite = 0;

const pageAffichee = () => { for (const [id, nom] of Object.entries(PAGES)) { const e = document.getElementById(id); if (e && !e.hidden) return [e, nom]; } return [null, null]; };
const porteeDe = (t) => (t.matches('.repli-titre') ? t.closest('details') : t.matches('.detail-nom') ? t.closest('.page') : t.matches('.anim-titre') ? t.parentElement : t.matches('.sous-titre') ? t.parentElement : t.closest('.carte, .dialogue') ?? t.parentElement);
const texteDe = (t) => (t.matches('.periode-titre') ? 'Bilan' : t.matches('.detail-nom') ? 'En-tête et carte' : t.textContent.trim());
function cleDe(t) {
  if (t.matches('.periode-titre')) return 'bilan';
  if (t.matches('.detail-nom')) return 'entete';
  const repli = t.matches('.repli-titre') ? t.closest('details').dataset.repli : null;
  if (repli) return `repli-${repli}`;
  const objectif = t.closest('.objectif')?.dataset.id;
  if (t.matches('.sous-titre')) { const b = t.closest('.carte'); return `${b?.id || 'bloc'}-${cleTitre(t.textContent)}`; }
  return objectif ? `objectif-${objectif}` : cleTitre(t.textContent);
}

/** Range chaque graphique sous le titre qui le précède : [{ titre, cle, cibles }] */
function inventaire(page) {
  const l = []; const parTitre = new Map();
  for (const e of page.querySelectorAll(`${TITRES}, ${CIBLES}`)) {
    if (e.closest('form, dialog')) continue;
    if (e.matches(TITRES)) { l.push(e); continue; }
    for (let i = l.length - 1; i >= 0; i--) if (porteeDe(l[i])?.contains(e)) { if (!parTitre.has(l[i])) parTitre.set(l[i], []); parTitre.get(l[i]).push(e); break; }
  }
  const vues = new Set();
  return l.filter((t) => parTitre.has(t)).map((titre) => { let cle = cleDe(titre); while (vues.has(cle)) cle += '-bis'; vues.add(cle); return { titre, cle, cibles: parTitre.get(titre) }; });
}

function point(nom, etat, donnees) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'point-anim'; b.setAttribute('role', 'checkbox');
  Object.assign(b.dataset, donnees); b.setAttribute('aria-label', nom); b.title = nom; b.setAttribute('aria-checked', String(etat));
  return b;
}
function poserPoint(hote, nom, etat, donnees) {
  const b = hote.querySelector(':scope > .point-anim');
  if (!b) hote.prepend(point(nom, etat, donnees));
  else if (b.getAttribute('aria-checked') !== String(etat)) b.setAttribute('aria-checked', String(etat));
}

// ---- Une unité = un bloc allumé, avec ses acteurs qui jouent ensemble ----
const vue = new IntersectionObserver((l) => {
  for (const e of l) for (const u of unites.values()) for (const a of u.acteurs) if (a.el === e.target) a.visible = e.isIntersecting;
  reveiller();
}, { rootMargin: '-30px 0px -60px 0px' });

function creerUnite(cibles) {
  const acteurs = [];
  for (const c of cibles) for (const [s, creer] of EFFETS) if (c.matches(s)) { try { const a = creer(c); if (a) acteurs.push(a); } catch (e) { console.warn('Animation', s, e); } break; }
  const u = { cibles, acteurs, tour: 0, t0: null, pauseMs: performance.now() + 350 };
  u.dureeS = Math.max(0, ...acteurs.map((a) => a.dureeS));
  for (const a of acteurs) { a.visible = false; vue.observe(a.el); }
  return u;
}
const finir = (u) => { if (u.t0 === null) return; u.t0 = null; for (const a of u.acteurs) try { a.fin(); } catch { /* bloc déjà retiré */ } };
const detruire = (u) => { finir(u); for (const a of u.acteurs) { vue.unobserve(a.el); try { a.detruire(); } catch { /* bloc déjà retiré */ } } };

/** Met les points devant les titres et (ré)installe les animations allumées ; sans effet si rien n'a changé */
export function majAnimations(force = false) {
  const [page, nom] = pageAffichee();
  if (force || nom !== affiches.page) { for (const u of unites.values()) detruire(u); unites.clear(); }
  if (!page) { affiches = { page: null, cles: [] }; return; }
  for (const [s, texte] of SANS_TITRE) {
    const e = page.querySelector(s); if (!e) continue;
    const avant = e.previousElementSibling?.matches('.anim-titre') ? e.previousElementSibling : null; const plein = !!e.querySelector(CIBLES);
    if (plein && !avant) { const d = document.createElement('p'); d.className = 'anim-titre'; d.textContent = texte; e.before(d); } else if (!plein && avant) avant.remove();
  }
  const blocs = inventaire(page); const cles = blocs.map((b) => b.cle);
  for (const b of blocs) poserPoint(b.titre, `Animer : ${texteDe(b.titre)}`, estAnime(choix, nom, b.cle), { anim: b.cle });
  // Ligne « Animer toute la page »
  let tete = page.querySelector(':scope > .anim-page, .editeur-trace > .anim-page');
  if (!blocs.length) { tete?.remove(); tete = null; } else {
    if (!tete) {
      tete = document.createElement('div'); tete.className = 'anim-page'; tete.innerHTML = '<span>Animer toute la page</span>';
      const carte = page.querySelector('.editeur-trace > .carte-plein'); if (carte) carte.after(tete); else page.prepend(tete);
    }
    poserPoint(tete, 'Animer toute la page', etatPage(choix, nom, cles), { animPage: nom });
  }
  affiches = { page: nom, cles };
  // unités : gardées si leurs graphiques sont les mêmes, refaites si l'appli a redessiné le bloc
  const actives = niveauActuel() === 'aucune' ? [] : blocs.filter((b) => estAnime(choix, nom, b.cle)); const gardees = new Set(actives.map((b) => b.cle));
  for (const [cle, u] of unites) if (!gardees.has(cle)) { detruire(u); unites.delete(cle); }
  for (const b of actives) {
    const u = unites.get(b.cle);
    if (u && u.cibles.length === b.cibles.length && u.cibles.every((c, i) => c === b.cibles[i])) continue;
    if (u) detruire(u);
    unites.set(b.cle, creerUnite(b.cibles));
  }
  for (const b of page.querySelectorAll('.point-anim')) b.classList.toggle('joue', gardees.has(b.dataset.anim));
  reveiller();
}

// ---- Boucle d'images ----
function reveiller() { if (!image && unites.size && !document.hidden) { derniere = 0; image = requestAnimationFrame(boucle); } }
function boucle(ms) {
  image = 0;
  if (document.hidden) return;
  // téléphone à la peine : une image sur deux, sans étincelles
  const ecart = derniere ? ms - derniere : 16; derniere = ms;
  if (ecart < 400) { lentes = Math.max(0, lentes + (ecart > 34 ? 1 : -0.5)); if (lentes > 40) simple = true; }
  const veille = performance.now() - activite > VEILLE_MS; const niveau = niveauActuel(); let vivantes = false;
  impaire = !impaire;
  for (const u of unites.values()) {
    if (!u.acteurs.some((a) => a.visible)) { finir(u); continue; }
    if (document.documentElement.dataset.transition) { vivantes = true; continue; }
    if (u.t0 === null) {
      if (veille) continue; // une minute sans toucher : on finit le passage en cours et on se repose
      vivantes = true;
      if (ms < u.pauseMs) continue;
      u.t0 = ms; u.tour++;
      for (const a of u.acteurs) try { a.debut(u.tour); } catch (e) { console.warn('Animation', e); }
    }
    vivantes = true;
    const t = (ms - u.t0) / 1000;
    if (t >= u.dureeS) { finir(u); u.pauseMs = ms + REPOS_S[niveau] * 1000; continue; }
    if (simple && impaire) continue;
    const meneur = u.acteurs.find((a) => a.visible && a.lit);
    for (const a of u.acteurs) if (a.visible && a.image) try { a.image(Math.min(t, a.dureeS), { meneur: a === meneur, simple: simple || niveau === 'douces' }); } catch (e) { console.warn('Animation', e); a.image = null; }
  }
  if (vivantes) image = requestAnimationFrame(boucle);
}

// ---- Choix ----
async function garder(nouveau) {
  choix = nouveau; activite = performance.now(); majAnimations();
  if (niveauActuel() === 'aucune' && Object.values(choix).some(Boolean)) {
    dire(mouvementsCoupes() ? 'Ton téléphone supprime les animations (réglages Android, Accessibilité) : rien ne bougera tant que c\'est actif.' : 'Les animations sont sur « Aucune » : choisis Maximum ou Douces dans 🎨.');
  }
  await ecrireReglage('animBlocs', choix).catch(() => dire('Choix non enregistré.'));
}
/** Tous les blocs de toutes les pages (fenêtre 🎨) */
export const animerToutesLesPages = (oui) => garder(fixerTout(oui));

function toucher(e) {
  const b = e.target.closest?.('.point-anim'); const ligne = b ? null : e.target.closest?.('.anim-page');
  const p = b ?? ligne?.querySelector('.point-anim'); if (!p) return;
  // dans un titre repliable, le point ne doit ni ouvrir ni fermer le bloc
  e.preventDefault(); e.stopImmediatePropagation();
  garder(p.dataset.animPage ? basculerPage(choix, affiches.page, affiches.cles) : basculerBloc(choix, affiches.page, p.dataset.anim));
}

export async function installerAnimations({ toast }) {
  dire = toast; activite = performance.now();
  const relire = async () => { choix = nettoyerChoix(await lireReglage('animBlocs').catch(() => null)); };
  await relire();
  document.addEventListener('click', toucher, true);
  // le doigt sur un graphique a la priorité : son animation s'arrête le temps de lire
  const doigt = (e) => {
    if (!e.isTrusted) return;
    activite = performance.now();
    if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
    if (unites.size && e.target.closest) for (const u of unites.values()) if (u.acteurs.some((a) => a.lit && a.el.contains(e.target))) { finir(u); u.pauseMs = performance.now() + PAUSE_DOIGT_MS * (e.target.closest('.courbe-zone') ? 3 : 1); }
    reveiller();
  };
  document.addEventListener('pointerdown', doigt, true); document.addEventListener('pointermove', doigt, { capture: true, passive: true });
  window.addEventListener('scroll', () => { activite = performance.now(); reveiller(); }, { passive: true });
  document.addEventListener('visibilitychange', reveiller);
  // l'appli redessine ses blocs : les points reviennent (les textes que les animations font défiler ne comptent pas)
  let prevu = 0;
  const bientot = () => { if (!prevu) prevu = requestAnimationFrame(() => { prevu = 0; majAnimations(); }); };
  new MutationObserver((l) => {
    for (const m of l) {
      if (m.type === 'attributes') { if (m.target.classList.contains('page')) { bientot(); return; } continue; }
      if (m.target.closest?.('.courbes-position, .courbe-valeur, .leaflet-container, .scene, #accueil')) continue;
      for (const n of [...m.addedNodes, ...m.removedNodes]) if (n.nodeType === 1 && !n.matches('.anim-toile, .point-anim, .anim-page, .anim-titre')) { bientot(); return; }
    }
  }).observe(document.querySelector('main'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('goatout:style', () => majAnimations(true));
  window.addEventListener('goatout:reglages', async () => { await relire(); majAnimations(true); });
  majAnimations();
}
