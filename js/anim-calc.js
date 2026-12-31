// Animations des blocs de données : calculs sans navigateur (tracés SVG, choix gardés, rythme).

export const PAGES_ANIM = ['progres', 'sortie', 'segment', 'profil', 'traces'];

// ---- Choix : { 'page:progres': true, 'progres/forme-et-fatigue': false } ----
// Une page a une valeur par défaut (« Animer toute la page ») ; chaque bloc peut faire exception.

/** Nom stable d'un bloc à partir de son titre : sans accent, émoji ni chiffre */
export function cleTitre(texte) {
  return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '') || 'bloc';
}

export function nettoyerChoix(c) {
  const r = {};
  for (const [k, v] of Object.entries(c && typeof c === 'object' && !Array.isArray(c) ? c : {})) {
    const page = k.startsWith('page:') ? k.slice(5) : k.split('/')[0];
    if (typeof v === 'boolean' && PAGES_ANIM.includes(page) && k.length < 120) r[k] = v;
  }
  return r;
}

export const estAnime = (choix, page, cle) => choix[`${page}/${cle}`] ?? choix[`page:${page}`] ?? false;

/** Allume ou éteint un bloc (retourne un nouvel objet) */
export function basculerBloc(choix, page, cle) {
  const r = { ...choix }; const oui = !estAnime(choix, page, cle);
  if (oui === (choix[`page:${page}`] ?? false)) delete r[`${page}/${cle}`]; else r[`${page}/${cle}`] = oui;
  return r;
}

/** État de la page : true (tout), false (rien) ou 'mixed' */
export function etatPage(choix, page, cles) {
  const n = cles.filter((c) => estAnime(choix, page, c)).length;
  return n === 0 ? false : n === cles.length ? true : 'mixed';
}

/** Toute la page : allumée si quelque chose est éteint, éteinte si tout est allumé */
export function basculerPage(choix, page, cles) {
  return fixerPage(choix, page, etatPage(choix, page, cles) !== true);
}
function fixerPage(choix, page, oui) {
  const r = Object.fromEntries(Object.entries(choix).filter(([k]) => !k.startsWith(`${page}/`) && k !== `page:${page}`));
  if (oui) r[`page:${page}`] = true;
  return r;
}
export const fixerTout = (oui) => (oui ? Object.fromEntries(PAGES_ANIM.map((p) => [`page:${p}`, true])) : {});

// ---- Tracés SVG ----

/** Points d'un attribut « d » (M, L, H, V, h, v, l, Z) : [[x, y] …], null = trait levé */
export function lireChemin(d) {
  const pts = []; let x = 0; let y = 0;
  for (const m of String(d ?? '').matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = (m[2].match(/-?\d*\.?\d+/g) ?? []).map(Number); const c = m[1];
    if (c === 'M') { if (pts.length) pts.push(null); [x, y] = n; pts.push([x, y]); for (let i = 2; i + 1 < n.length; i += 2) { [x, y] = [n[i], n[i + 1]]; pts.push([x, y]); } }
    else if (c === 'L') for (let i = 0; i + 1 < n.length; i += 2) { [x, y] = [n[i], n[i + 1]]; pts.push([x, y]); }
    else if (c === 'l') for (let i = 0; i + 1 < n.length; i += 2) { x += n[i]; y += n[i + 1]; pts.push([x, y]); }
    else if (c === 'H') { for (const v of n) { x = v; pts.push([x, y]); } }
    else if (c === 'h') { for (const v of n) { x += v; pts.push([x, y]); } }
    else if (c === 'V') { for (const v of n) { y = v; pts.push([x, y]); } }
    else if (c === 'v') { for (const v of n) { y += v; pts.push([x, y]); } }
  }
  return pts;
}

/** Hauteur de la courbe à l'abscisse x (x croissants) ; null hors de la courbe ou dans un trou */
export function hauteurA(pts, x) {
  let a = 0; let b = pts.length - 1;
  while (b > a && !pts[b]) b--;
  if (b < 0 || !pts[a] || x < pts[a][0] - 1e-6 || x > pts[b][0] + 1e-6) return null;
  // premier point à droite de x (les trous sont sautés pendant la recherche)
  while (b - a > 1) {
    let m = (a + b) >> 1; while (m > a && !pts[m]) m--;
    if (m === a) { m = (a + b) >> 1; while (m < b && !pts[m]) m++; if (m === b) return null; }
    if (pts[m][0] <= x) a = m; else b = m;
  }
  const [xa, ya] = pts[a]; const [xb, yb] = pts[b];
  return xb - xa < 1e-9 ? yb : ya + ((yb - ya) * Math.min(1, Math.max(0, (x - xa) / (xb - xa))));
}

/** Point le plus haut (y le plus petit) et dernier point d'une courbe */
export function reperes(pts) {
  let haut = null; let dernier = null;
  for (const p of pts) if (p) { if (!haut || p[1] < haut[1]) haut = p; dernier = p; }
  return { haut, dernier };
}

/** Longueurs cumulées d'une ligne [[x, y] …] ; positionA(ligne, cum, k) avec k de 0 à 1 */
export function cumuler(ligne) {
  const c = [0];
  for (let i = 1; i < ligne.length; i++) c.push(c[i - 1] + Math.hypot(ligne[i][0] - ligne[i - 1][0], ligne[i][1] - ligne[i - 1][1]));
  return c;
}
export function positionA(ligne, cum, k) {
  const but = Math.min(1, Math.max(0, k)) * cum[cum.length - 1];
  let a = 0; let b = cum.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= but) a = m; else b = m; }
  const l = cum[b] - cum[a]; const q = l > 0 ? (but - cum[a]) / l : 0;
  return [ligne[a][0] + (ligne[b][0] - ligne[a][0]) * q, ligne[a][1] + (ligne[b][1] - ligne[a][1]) * q];
}

// ---- Rythme ----

export const doux = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

/** Saut d'une balle d'une barre à l'autre : { i (barre d'arrivée), q (0 à 1 dans le saut), haut (0 à 1) } */
export function saut(t, n, pasS) {
  const k = t / pasS; const i = Math.min(n - 1, Math.floor(k)); const q = i === n - 1 && k >= n ? 1 : k - i;
  return { i, q, haut: 4 * q * (1 - q) };
}
