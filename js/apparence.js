// Style de l'appli : choix gardé dans les réglages (`styleAppli`, `animations`, `scenesVisibles`), appliqué à
// la page entière. Une copie dans localStorage est lue par index.html avant le premier affichage : pas de
// flash avec l'ancien style au démarrage.
import { lireReglage, ecrireReglage } from './db.js';
import { styleDe, niveauDe, variables, STYLES } from './styles.js';

const COPIE = 'goatout-style';
const doux = matchMedia('(prefers-reduced-motion: reduce)');
let cle = 'origine';
let niveau = 'maximum';
let scenes = true;
try { const c = JSON.parse(localStorage.getItem(COPIE) ?? 'null'); if (c) { cle = styleDe(c.cle).cle; niveau = niveauDe(c.niveau); scenes = c.scenes !== false; } } catch { /* pas de copie */ }

export const styleActuel = () => styleDe(cle);
export const niveauChoisi = () => niveau;
/** Android réglé sur « supprimer les animations » : rien ne bouge, quel que soit le choix */
export const mouvementsCoupes = () => doux.matches;
export const niveauActuel = () => (doux.matches ? 'aucune' : niveau);
export const scenesVisibles = () => scenes && cle !== 'origine';
export const scenesVoulues = () => scenes;

function appliquer() {
  const s = styleActuel(); const r = document.documentElement; const v = variables(s);
  for (const n of Object.keys(variables(STYLES[1]))) r.style.removeProperty(n);
  if (s.n) { r.dataset.style = s.cle; r.dataset.theme = s.clair ? 'light' : 'dark'; } else { delete r.dataset.style; delete r.dataset.theme; }
  for (const [n, x] of Object.entries(v)) r.style.setProperty(n, x);
  r.dataset.anim = niveauActuel();
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) { m.dataset.origine ??= m.content; m.content = v['--fond'] ?? m.dataset.origine; }
  try { localStorage.setItem(COPIE, JSON.stringify({ cle: s.cle, niveau, scenes, theme: r.dataset.theme ?? null, anim: r.dataset.anim, v })); } catch { /* navigation privée */ }
}
const prevenir = () => window.dispatchEvent(new CustomEvent('goatout:style'));
doux.addEventListener?.('change', () => { appliquer(); prevenir(); });

/** Au démarrage et après une restauration : les réglages gardés ont raison sur la copie */
export async function chargerApparence() {
  try {
    cle = styleDe((await lireReglage('styleAppli')) ?? 'origine').cle;
    niveau = niveauDe((await lireReglage('animations')) ?? 'maximum');
    scenes = (await lireReglage('scenesVisibles')) !== false;
  } catch { /* style de la copie */ }
  appliquer();
}

/** Change le style tout de suite, en l'ouvrant en cercle depuis le doigt */
export async function changerStyle(nouvelle, ou = null) {
  const s = styleDe(nouvelle);
  if (s.cle === cle) return;
  cle = s.cle;
  const r = document.documentElement; delete r.dataset.lent;
  if (document.startViewTransition && niveauActuel() !== 'aucune' && ou) {
    r.style.setProperty('--sx', `${ou.x}px`); r.style.setProperty('--sy', `${ou.y}px`); r.dataset.sens = 'style';
    const t = document.startViewTransition(() => { appliquer(); prevenir(); });
    t.finished.catch(() => {}).finally(() => { if (r.dataset.sens === 'style') delete r.dataset.sens; });
    await t.updateCallbackDone.catch(() => {});
  } else { appliquer(); prevenir(); }
  await ecrireReglage('styleAppli', s.cle);
}
export async function changerNiveau(n) { niveau = niveauDe(n); appliquer(); prevenir(); await ecrireReglage('animations', niveau); }
export async function changerScenes(oui) { scenes = oui; appliquer(); prevenir(); await ecrireReglage('scenesVisibles', oui); }

// sauvegarde restaurée : le style qu'elle contient s'applique tout de suite
window.addEventListener('goatout:reglages', () => chargerApparence().then(prevenir));

appliquer();
