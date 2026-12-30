// Outils de dessin des scènes animées (un canvas par page, voir scenes.js) : courbes de temps,
// textes ajustés à la place, formes. Tout dépend d'un seul temps t (secondes) : aucune mémoire
// d'une image à l'autre, donc rejouable, et l'état final se dessine en donnant un grand t.

export const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const melange = (a, b, k) => a + (b - a) * k;
export const doux = (x) => 1 - (1 - borne(x)) ** 3;
export const glisse = (x) => { const v = borne(x); return v * v * (3 - 2 * v); };
// arrive en rebondissant ; jamais négatif
export const rebond = (x) => { const v = borne(x); return v === 1 ? 1 : Math.max(0, 1 - Math.cos(v * 9) * Math.exp(-5 * v)); };
// hasard toujours pareil pour un même numéro
export const hasard = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const TOUR = Math.PI * 2;

const formats = new Map();
export const nb = (v, d = 0) => {
  if (!formats.has(d)) formats.set(d, new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return formats.get(d).format(Object.is(v, -0) ? 0 : v).replace('-', '−');
};

/** Moyenne glissante sur ± n valeurs */
export const lisse = (v, n = 1) => v.map((_, i) => { const l = v.slice(Math.max(0, i - n), i + n + 1); return l.reduce((a, b) => a + b, 0) / l.length; });
/** Valeur d'une liste à la position k (0 à 1), interpolée */
export const auPoint = (v, k) => { const x = borne(k) * (v.length - 1); const i = Math.floor(x); return melange(v[i], v[Math.min(v.length - 1, i + 1)], x - i); };

// Zones de puissance ou de FC : facile (gris) à maximal (violet)
export const COULEURS_ZONES = ['#8fa3b8', '#3f8efc', '#2bb673', '#f2b632', '#f07b2c', '#e2374b', '#a43fd0'];

export const disque = (c, x, y, r, coul) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TOUR); c.fillStyle = coul; c.fill(); };
export const cercle = (c, x, y, r, coul, l = 1) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TOUR); c.strokeStyle = coul; c.lineWidth = l; c.stroke(); };
export const rond = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
export const trait = (c, x0, y0, x1, y1, coul, l = 1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = coul; c.lineWidth = l; c.stroke(); };

/** Police réduite pour que le texte tienne dans `max` pixels (police : « 600 16px 'Nom' ») */
export function ajuste(c, s, police, max) {
  c.font = police;
  const l = c.measureText(s).width;
  if (!max || l <= max) return police;
  const p = police.replace(/([\d.]+)px/, (_, t) => `${Math.max(9, t * max / l).toFixed(1)}px`);
  c.font = p;
  return p;
}
export const texte = (c, s, x, y, police, coul, al = 'center', max = 0) => {
  let t = String(s);
  ajuste(c, t, police, max);
  if (max) while (t.length > 2 && c.measureText(t).width > max + 1) t = `${t.slice(0, -2)}…`;
  c.fillStyle = coul; c.textAlign = al; c.fillText(t, x, y);
};

/** Chemin f(k), k de k0 à k1, en n morceaux (sans le tracer) */
export const poly = (c, f, k0 = 0, k1 = 1, n = 160) => { c.beginPath(); for (let i = 0; i <= n; i++) { const p = f(melange(k0, k1, i / n)); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } };
export const suivre = (c, f, k0, k1, coul, l, n = 160) => { if (k1 <= k0) return; poly(c, f, k0, k1, n); c.strokeStyle = coul; c.lineWidth = l; c.stroke(); };
/** Aire sous y(k) sur toute la largeur, jusqu'à `bas` */
export const aire = (c, y, w, bas, coul, k1 = 1, n = 119, x0 = 0) => { c.beginPath(); c.moveTo(x0, bas); for (let i = 0; i <= n; i++) { const k = (i / n) * k1; c.lineTo(x0 + k * w, y(k)); } c.lineTo(x0 + k1 * w, bas); c.closePath(); c.fillStyle = coul; c.fill(); };
/** Position le long d'une ligne brisée, en part de sa longueur */
export const surLigne = (pts) => {
  const l = [0];
  for (let i = 1; i < pts.length; i++) l.push(l[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = l[l.length - 1];
  return (k) => {
    const v = borne(k) * total;
    let a = 0; let b = l.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (l[m] < v) a = m; else b = m; }
    const f = borne((v - l[a]) / (l[b] - l[a] || 1));
    return [melange(pts[a][0], pts[b][0], f), melange(pts[a][1], pts[b][1], f)];
  };
};
const hex = (a) => [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
export const teinte = (a, b, k) => { const p = hex(a); const q = hex(b); return `rgb(${p.map((v, i) => Math.round(melange(v, q[i], borne(k)))).join(',')})`; };
export const voile = (a, o) => `rgba(${hex(a).join(',')},${borne(o).toFixed(3)})`;
export const degrade = (c, x0, y0, x1, y1, ...cs) => { const g = c.createLinearGradient(x0, y0, x1, y1); cs.forEach((q, i) => g.addColorStop(cs.length > 1 ? i / (cs.length - 1) : 0, q)); return g; };

/** Curseur de la sortie : la courbe se trace (0,4 à 3 s) puis le point la parcourt en boucle (9 s) */
export const curseurAuto = (t) => (t < 3 ? glisse((t - 0.4) / 2.6) : ((t - 3) % 9) / 9);
/** Part de la courbe déjà tracée */
export const traceVu = (t) => Math.max(0.001, glisse((t - 0.4) / 2.6));

// ---- Fluidité : ce qui ne change pas (ombres floues, textures) est dessiné une fois puis recopié ----
const couches = new Map();
const toileNeuve = (l, h) => { const e = document.createElement('canvas'); e.width = Math.max(1, Math.ceil(l)); e.height = Math.max(1, Math.ceil(h)); return e; };
const horsPage = () => typeof document === 'undefined'; // tests dans Node : dessin direct
/** Image gardée en mémoire de `dessin(c)` (zone de l x h à partir de 0,0), posée en x, y */
export function couche(c, cle, x, y, l, h, dessin) {
  if (horsPage()) { c.save(); c.translate(x, y); dessin(c); c.restore(); return; }
  const e = Math.min(3, c.canvas.width / 390); const k = `${cle}|${l}|${h}|${e.toFixed(2)}`;
  let image = couches.get(k);
  if (!image) {
    if (couches.size > 80) couches.clear();
    image = toileNeuve(l * e, h * e); const d = image.getContext('2d'); d.scale(e, e); dessin(d); couches.set(k, image);
  }
  c.drawImage(image, x, y, l, h);
}
let petite = null;
/** Fond très flou et mobile : dessiné huit fois plus petit puis agrandi, l'œil ne voit pas la différence */
export function fondFlou(c, w, h, dessin) {
  if (horsPage()) { dessin(c); return; }
  petite ??= toileNeuve(1, 1); const l = Math.ceil(w / 8); const m = Math.ceil(h / 8);
  if (petite.width !== l || petite.height !== m) { petite.width = l; petite.height = m; }
  const d = petite.getContext('2d'); d.setTransform(l / w, 0, 0, m / h, 0, 0); d.clearRect(0, 0, w, h); dessin(d);
  c.imageSmoothingEnabled = true; c.drawImage(petite, 0, 0, w, h);
}
