// Réalisateur de vidéos : dessin des scènes sur un canvas, image par image.
// `preparerMontage` charge ce qu'il faut (polices, logo, tuiles de carte, photos) puis rend une
// fonction `dessiner(ctx, t)` qui peint l'image de la vidéo à l'instant t (en secondes) sans rien
// attendre : elle sert aussi bien à l'aperçu (en direct) qu'à l'encodage (image après image).
import { cadrer, tuiles, versPixels } from './carte-statique.js';
import { C, CHIFFRES, MARQUE, TEXTE, chargerLogo, chargerTuile, couvrir, arrondi, tronquer, lignes } from './image-sortie.js';
import { positionScene, opaciteScene } from './montage.js';
import { nombre } from './format.js';

const ADRESSE = 'cyrilboisset-glitch.github.io/New-strava';
const facile = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3; // arrivée en douceur
const va_et_vient = (x) => { const y = Math.min(1, Math.max(0, x)); return y < 0.5 ? 2 * y * y : 1 - ((-2 * y + 2) ** 2) / 2; };
const borne01 = (x) => Math.min(1, Math.max(0, x));
const etape = (p, debut, fin) => borne01((p - debut) / (fin - debut));

async function chargerPolices() {
  if (!document.fonts?.load) return;
  await Promise.all(['600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', '500 40px "Space Grotesk"', '700 40px "Space Grotesk"']
    .map((f) => document.fonts.load(f, 'GOATout 0123').catch(() => null)));
}

function lettres(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; }

// ---- Cartes (tuiles OpenStreetMap chargées une fois, tracé animé à chaque image) -------------

async function preparerCarte(traces, W, H, hautPx, basPx) {
  const tout = traces.flat();
  if (tout.length < 2) return null;
  const u = Math.min(W, H) / 1080;
  const reg = { l: W, h: Math.max(200, H - hautPx - basPx) };
  const cadre = cadrer(tout, reg.l, reg.h, Math.round(110 * u));
  const x0 = cadre.x0; const y0 = cadre.y0 - hautPx;
  const liste = tuiles({ z: cadre.z, x0, y0 }, W, H);
  const imgs = await Promise.all(liste.map((t) => chargerTuile(`https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`)));
  const fond = document.createElement('canvas');
  fond.width = W; fond.height = H;
  const c = fond.getContext('2d');
  c.fillStyle = '#2a2d33'; c.fillRect(0, 0, W, H);
  liste.forEach((t, k) => { if (imgs[k]) c.drawImage(imgs[k], t.gauche, t.haut, 256, 256); });
  const lignesPts = traces.map((tr) => {
    const pts = tr.map(([la, lo]) => { const [x, y] = versPixels(la, lo, cadre.z); return [x - x0, y - y0]; });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, total: cum[cum.length - 1] || 1 };
  });
  return { fond, lignes: lignesPts, avecTuiles: imgs.some(Boolean) };
}

// Trace dessinée jusqu'à la part `frac` (0 → 1) de sa longueur ; renvoie la position de la tête
function tracerJusque(ctx, l, frac) {
  const cible = l.total * borne01(frac);
  ctx.beginPath();
  ctx.moveTo(l.pts[0][0], l.pts[0][1]);
  let tete = l.pts[0];
  for (let i = 1; i < l.pts.length; i++) {
    if (l.cum[i] <= cible) { ctx.lineTo(l.pts[i][0], l.pts[i][1]); tete = l.pts[i]; continue; }
    const k = (cible - l.cum[i - 1]) / ((l.cum[i] - l.cum[i - 1]) || 1);
    tete = [l.pts[i - 1][0] + (l.pts[i][0] - l.pts[i - 1][0]) * k, l.pts[i - 1][1] + (l.pts[i][1] - l.pts[i - 1][1]) * k];
    ctx.lineTo(tete[0], tete[1]);
    break;
  }
  return tete;
}

// ---- Éléments communs -------------------------------------------------------------------

function fondUni(ctx, W, H, t) {
  ctx.fillStyle = C.fond; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * (0.5 + 0.12 * Math.sin(t * 0.5)), H * 0.32, 0, W / 2, H * 0.4, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(240,207,115,0.16)'); g.addColorStop(1, 'rgba(240,207,115,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function voile(ctx, W, H, haut, bas) {
  let g = ctx.createLinearGradient(0, 0, 0, haut);
  g.addColorStop(0, 'rgba(15,14,13,0.82)'); g.addColorStop(1, 'rgba(15,14,13,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, haut);
  g = ctx.createLinearGradient(0, H - bas, 0, H);
  g.addColorStop(0, 'rgba(15,14,13,0)'); g.addColorStop(1, 'rgba(15,14,13,0.88)');
  ctx.fillStyle = g; ctx.fillRect(0, H - bas, W, bas);
}

function texte(ctx, s, x, y, { police, couleur = C.texte, align = 'left', max = null, ombre = false, espace = 0 }) {
  ctx.font = police; ctx.fillStyle = couleur; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  lettres(ctx, espace);
  if (ombre) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; }
  ctx.fillText(max ? tronquer(ctx, s, max) : s, x, y);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  lettres(ctx, 0);
  ctx.textAlign = 'left';
}

function marquePetite(ctx, logo, W, H, u) {
  const s = 54 * u; const x = 48 * u; const yb = H - 48 * u;
  ctx.save();
  ctx.globalAlpha *= 0.92;
  if (logo) ctx.drawImage(logo, x, yb - s, s, s);
  ctx.font = `700 ${Math.round(s * 0.62)}px ${MARQUE}`; ctx.textBaseline = 'middle';
  ctx.fillStyle = C.texte; ctx.fillText('GOAT', x + s * 1.2, yb - s / 2);
  const l = ctx.measureText('GOAT').width;
  ctx.fillStyle = C.accent; ctx.fillText('out', x + s * 1.2 + l, yb - s / 2);
  ctx.restore();
}

// ---- Scènes -----------------------------------------------------------------------------

const SCENES = {
  intro(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const portrait = H > W;
    const e = facile(etape(p, 0, 0.18)) ;
    const marge = 90 * u;
    const yTitre = H * (portrait ? 0.46 : 0.5);
    texte(ctx, (sc.kicker ?? '').toUpperCase(), marge, yTitre - 190 * u - (1 - e) * 40 * u, { police: `500 ${44 * u}px ${MARQUE}`, couleur: C.cuivre, espace: 6 * u });
    ctx.font = `700 ${150 * u}px ${CHIFFRES}`;
    const ls = lignes(ctx, (sc.titre ?? '').toUpperCase(), W - 2 * marge, 3);
    ls.forEach((l, k) => texte(ctx, l, marge, yTitre + k * 150 * u + (1 - e) * 60 * u, { police: `700 ${150 * u}px ${CHIFFRES}`, couleur: C.texte }));
    const yS = yTitre + ls.length * 150 * u + 20 * u;
    const barre = facile(etape(p, 0.1, 0.35));
    ctx.fillStyle = C.accent; ctx.fillRect(marge, yS - 90 * u, 140 * u * barre, 8 * u);
    texte(ctx, sc.sousTitre ?? '', marge, yS + 20 * u, { police: `500 ${56 * u}px ${TEXTE}`, couleur: C.gris, max: W - 2 * marge });
    if (r.logo) { ctx.globalAlpha *= 0.95; ctx.drawImage(r.logo, marge, 90 * u, 96 * u, 96 * u); }
  },

  carte(ctx, sc, r, p, W, H, u) {
    const carte = r.cartes.get(sc.id);
    if (!carte) { fondUni(ctx, W, H, p * 8); texte(ctx, sc.titre ?? '', W / 2, H / 2, { police: `700 ${90 * u}px ${CHIFFRES}`, align: 'center' }); return; }
    // léger zoom lent sur la carte, centré sur l'image
    const zoom = 1 + 0.05 * p;
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);
    ctx.drawImage(carte.fond, 0, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const n = carte.lignes.length;
    if (n === 1) {
      const frac = va_et_vient(etape(p, 0.08, 0.88));
      const l = carte.lignes[0];
      tracerJusque(ctx, l, frac); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 17 * u; ctx.stroke();
      const tete = tracerJusque(ctx, l, frac); ctx.strokeStyle = C.trace; ctx.lineWidth = 9 * u; ctx.stroke();
      const rond = (pt, col, rayon) => { ctx.beginPath(); ctx.arc(pt[0], pt[1], rayon, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 5 * u; ctx.strokeStyle = '#fff'; ctx.stroke(); };
      rond(l.pts[0], C.depart, 17 * u);
      rond(tete, frac >= 0.999 ? '#15171b' : C.trace, 20 * u);
    } else {
      // plusieurs parcours : ils se tracent l'un après l'autre en se chevauchant
      carte.lignes.forEach((l, k) => {
        const d = (k / n) * 0.62; const frac = etape(p, 0.05 + d, 0.05 + d + 0.3 + 0.08);
        if (frac <= 0) return;
        tracerJusque(ctx, l, facile(frac)); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 8 * u; ctx.stroke();
        tracerJusque(ctx, l, facile(frac)); ctx.strokeStyle = 'rgba(255,106,19,0.82)'; ctx.lineWidth = 4.5 * u; ctx.stroke();
      });
    }
    ctx.restore();
    voile(ctx, W, H, 330 * u, 520 * u);
    texte(ctx, sc.titre ?? '', 60 * u, 150 * u, { police: `700 ${84 * u}px ${CHIFFRES}`, max: W - 120 * u, ombre: true });
    if (sc.pied) {
      const e = facile(etape(p, 0.55, 0.8));
      texte(ctx, sc.pied, 60 * u, H - 150 * u + (1 - e) * 30 * u, { police: `700 ${120 * u}px ${CHIFFRES}`, max: W - 120 * u, ombre: true, couleur: C.accent });
    }
    if (!carte.avecTuiles) texte(ctx, 'carte indisponible hors connexion', W / 2, H - 40 * u, { police: `400 ${28 * u}px ${TEXTE}`, align: 'center', couleur: C.gris });
  },

  plusLongue(ctx, sc, r, p, W, H, u) {
    if (r.cartes.get(sc.id)) {
      SCENES.carte(ctx, { ...sc, titre: sc.titre, pied: sc.valeur }, r, p, W, H, u);
      texte(ctx, sc.texte ?? '', 60 * u, 215 * u, { police: `500 ${40 * u}px ${TEXTE}`, couleur: C.texte, ombre: true, max: W - 120 * u });
      return;
    }
    fondUni(ctx, W, H, p * 8);
    texte(ctx, (sc.titre ?? '').toUpperCase(), W / 2, H * 0.4, { police: `500 ${46 * u}px ${MARQUE}`, align: 'center', couleur: C.cuivre, espace: 5 * u });
    texte(ctx, sc.valeur ?? '', W / 2, H * 0.52, { police: `700 ${230 * u}px ${CHIFFRES}`, align: 'center', couleur: C.accent });
    texte(ctx, sc.texte ?? '', W / 2, H * 0.6, { police: `500 ${42 * u}px ${TEXTE}`, align: 'center', couleur: C.gris, max: W - 120 * u });
  },

  chiffres(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const items = sc.items ?? [];
    const portrait = H > W;
    texte(ctx, (sc.titre ?? '').toUpperCase(), 70 * u, 160 * u, { police: `500 ${46 * u}px ${MARQUE}`, couleur: C.cuivre, espace: 5 * u });
    const colonnes = portrait ? 1 : 2;
    const lignesN = Math.ceil(items.length / colonnes);
    const zoneH = H - 360 * u - 140 * u;
    const pas = Math.min(portrait ? 300 * u : 330 * u, zoneH / Math.max(1, lignesN));
    items.forEach((it, k) => {
      const col = k % colonnes; const lig = Math.floor(k / colonnes);
      const x = 70 * u + col * ((W - 140 * u) / colonnes);
      const y = 300 * u + lig * pas;
      const e = facile(etape(p, 0.06 + k * 0.1, 0.24 + k * 0.1));
      ctx.save(); ctx.globalAlpha *= e;
      texte(ctx, it.label.toUpperCase(), x, y + (1 - e) * 40 * u, { police: `500 ${40 * u}px ${TEXTE}`, couleur: C.gris, espace: 3 * u });
      // le nombre monte jusqu'à sa valeur, puis la valeur exacte s'affiche
      const monte = it.nb != null && etape(p, 0.06 + k * 0.1, 0.5 + k * 0.1) < 1;
      const v = it.nb != null && monte ? nombre(it.nb * facile(etape(p, 0.06 + k * 0.1, 0.5 + k * 0.1)), it.dec ?? 0) : it.valeur;
      const tailleV = 175 * u;
      ctx.font = `700 ${tailleV}px ${CHIFFRES}`;
      texte(ctx, v, x, y + tailleV * 0.95 + (1 - e) * 40 * u, { police: `700 ${tailleV}px ${CHIFFRES}`, couleur: C.texte });
      if (it.unite) {
        const lv = ctx.measureText(v).width;
        texte(ctx, it.unite, x + lv + 14 * u, y + tailleV * 0.95 + (1 - e) * 40 * u, { police: `600 ${tailleV * 0.42}px ${CHIFFRES}`, couleur: C.accent });
      }
      ctx.restore();
    });
  },

  jours(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const barres = sc.barres ?? [];
    texte(ctx, (sc.titre ?? '').toUpperCase(), 70 * u, 160 * u, { police: `500 ${46 * u}px ${MARQUE}`, couleur: C.cuivre, espace: 5 * u });
    const max = Math.max(1, ...barres.map((b) => b.valeur));
    const x0 = 70 * u; const largeur = W - 140 * u;
    const zoneH = Math.min(H * 0.5, 900 * u); const yBas = H * 0.72;
    const pasX = largeur / barres.length; const lb = Math.min(pasX * 0.72, 110 * u);
    barres.forEach((b, k) => {
      const e = facile(etape(p, 0.08 + (k / barres.length) * 0.45, 0.3 + (k / barres.length) * 0.45));
      const h = Math.max(b.valeur > 0 ? 8 * u : 3 * u, (b.valeur / max) * zoneH * e);
      const x = x0 + k * pasX + (pasX - lb) / 2;
      ctx.fillStyle = b.valeur > 0 ? C.accent : 'rgba(255,255,255,0.12)';
      arrondi(ctx, x, yBas - h, lb, h, Math.min(lb / 2, 14 * u)); ctx.fill();
      if (barres.length <= 12 || k % 5 === 0 || k === barres.length - 1) texte(ctx, b.label, x + lb / 2, yBas + 56 * u, { police: `500 ${Math.min(40 * u, pasX * 0.9)}px ${TEXTE}`, align: 'center', couleur: C.gris });
    });
    const imax = barres.findIndex((b) => b.valeur === max && max > 0);
    if (imax >= 0 && etape(p, 0.6, 0.8) > 0) {
      ctx.save(); ctx.globalAlpha *= facile(etape(p, 0.6, 0.8));
      const x = x0 + imax * pasX + pasX / 2;
      texte(ctx, barres[imax].texte, Math.min(W - 160 * u, Math.max(160 * u, x)), yBas - zoneH - 36 * u, { police: `600 ${64 * u}px ${CHIFFRES}`, align: 'center', couleur: C.texte });
      ctx.restore();
    }
  },

  sports(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const barres = sc.barres ?? [];
    texte(ctx, (sc.titre ?? '').toUpperCase(), 70 * u, 160 * u, { police: `500 ${46 * u}px ${MARQUE}`, couleur: C.cuivre, espace: 5 * u });
    const max = Math.max(1, ...barres.map((b) => b.valeur));
    const pas = Math.min(210 * u, (H - 520 * u) / Math.max(1, barres.length));
    barres.forEach((b, k) => {
      const y = 300 * u + k * pas;
      const e = facile(etape(p, 0.06 + k * 0.1, 0.4 + k * 0.1));
      texte(ctx, b.label, 70 * u, y, { police: `600 ${64 * u}px ${CHIFFRES}`, max: W - 340 * u });
      texte(ctx, b.texte, W - 70 * u, y, { police: `600 ${64 * u}px ${CHIFFRES}`, align: 'right', couleur: C.accent });
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; arrondi(ctx, 70 * u, y + 24 * u, W - 140 * u, 26 * u, 13 * u); ctx.fill();
      ctx.fillStyle = k === 0 ? C.accent : C.cuivre; arrondi(ctx, 70 * u, y + 24 * u, Math.max(26 * u, (W - 140 * u) * (b.valeur / max) * e), 26 * u, 13 * u); ctx.fill();
    });
  },

  records(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const e = facile(etape(p, 0.05, 0.3));
    const cx = W / 2; const cy = H * 0.42; const R = 250 * u * (0.6 + 0.4 * e);
    ctx.save(); ctx.globalAlpha *= e;
    // étoile dorée
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? R * 0.46 : R; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = C.accent; ctx.fill(); ctx.lineWidth = 10 * u; ctx.strokeStyle = '#c99a34'; ctx.lineJoin = 'round'; ctx.stroke();
    texte(ctx, String(sc.n), cx, cy + 62 * u, { police: `700 ${190 * u}px ${CHIFFRES}`, align: 'center', couleur: '#2a2007' });
    ctx.restore();
    texte(ctx, (sc.titre ?? '').toUpperCase(), cx, cy + R + 150 * u, { police: `700 ${100 * u}px ${CHIFFRES}`, align: 'center', couleur: C.texte, max: W - 100 * u });
    texte(ctx, sc.texte ?? '', cx, cy + R + 220 * u, { police: `500 ${46 * u}px ${TEXTE}`, align: 'center', couleur: C.gris });
  },

  photo(ctx, sc, r, p, W, H, u) {
    const img = r.photos.get(sc.id);
    ctx.fillStyle = C.fond; ctx.fillRect(0, 0, W, H);
    if (img) {
      const z = 1 + 0.08 * p;
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      couvrir(ctx, img, 0, 0, W, H);
      ctx.restore();
    }
    voile(ctx, W, H, 120 * u, 420 * u);
    if (sc.legende) texte(ctx, sc.legende, 60 * u, H - 170 * u, { police: `600 ${64 * u}px ${CHIFFRES}`, max: W - 120 * u, ombre: true });
  },

  outro(ctx, sc, r, p, W, H, u) {
    fondUni(ctx, W, H, p * 8);
    const e = facile(etape(p, 0, 0.25));
    const cx = W / 2; const cy = H * 0.42;
    if (r.logo) { const s = 260 * u * (0.85 + 0.15 * e); ctx.drawImage(r.logo, cx - s / 2, cy - s - 40 * u, s, s); }
    ctx.font = `700 ${130 * u}px ${MARQUE}`;
    const wG = ctx.measureText('GOAT').width; const wO = ctx.measureText('out').width;
    texte(ctx, 'GOAT', cx - (wG + wO) / 2, cy + 90 * u, { police: `700 ${130 * u}px ${MARQUE}`, couleur: C.texte });
    texte(ctx, 'out', cx - (wG + wO) / 2 + wG, cy + 90 * u, { police: `700 ${130 * u}px ${MARQUE}`, couleur: C.accent });
    texte(ctx, sc.texte ?? '', cx, cy + 190 * u, { police: `500 ${52 * u}px ${MARQUE}`, align: 'center', couleur: C.cuivre });
    texte(ctx, ADRESSE, cx, cy + 270 * u, { police: `400 ${34 * u}px ${TEXTE}`, align: 'center', couleur: C.gris, max: W - 100 * u });
  },
};

/**
 * Prépare le montage : charge polices, logo, cartes et photos.
 * @param {object[]} scenes  scénario (les scènes inactives sont ignorées)
 * @param {{l: number, h: number, photo: (id: string) => Promise<ImageBitmap|null>, progression?: (t: string) => void, cache?: Map}} o
 *   `cache` : cartes et photos déjà chargées, gardées d'une préparation à l'autre
 * @returns {Promise<{dureeS: number, scenes: object[], dessiner: (ctx: CanvasRenderingContext2D, t: number) => void, liberer: () => void}>}
 */
export async function preparerMontage(scenes, { l: W, h: H, photo, progression = () => {}, cache = new Map() }) {
  const u = Math.min(W, H) / 1080;
  progression('Préparation des polices…');
  await chargerPolices();
  const logo = await chargerLogo();
  const r = { logo, cartes: new Map(), photos: new Map() };
  const gardees = [];
  let k = 0;
  const actives = scenes.filter((s) => s.actif);
  for (const sc of actives) {
    k++;
    progression(`Préparation : scène ${k} / ${actives.length}`);
    if (sc.type === 'photo') {
      const cle = `photo:${sc.photoId}`;
      if (!cache.has(cle)) cache.set(cle, await photo?.(sc.photoId).catch(() => null));
      const img = cache.get(cle);
      if (!img) continue; // photo introuvable : la scène saute
      r.photos.set(sc.id, img);
    } else if ((sc.type === 'carte' || sc.type === 'plusLongue') && sc.traces?.length) {
      const cle = `carte:${sc.id}:${W}x${H}`;
      if (!cache.has(cle)) cache.set(cle, await preparerCarte(sc.traces, W, H, 300 * u, 480 * u));
      const c = cache.get(cle);
      if (c) r.cartes.set(sc.id, c);
      else if (sc.type === 'carte') continue;
    } else if (sc.type === 'carte') continue;
    gardees.push(sc);
  }
  const liste = gardees;
  const dureeActive = () => liste.filter((s) => s.actif).reduce((t, s) => t + s.dureeS, 0);
  return {
    get dureeS() { return dureeActive(); },
    scenes: liste,
    dessiner(ctx, t) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = C.fond; ctx.fillRect(0, 0, W, H);
      const pos = positionScene(liste, Math.min(t, Math.max(0, dureeActive() - 1e-6)));
      if (!pos) return;
      const { scene: sc, localS, p } = pos;
      ctx.save();
      ctx.globalAlpha = opaciteScene(localS, sc.dureeS, pos.i === 0);
      (SCENES[sc.type] ?? (() => {}))(ctx, sc, r, p, W, H, u);
      if (sc.type !== 'intro' && sc.type !== 'outro') marquePetite(ctx, logo, W, H, u);
      ctx.restore();
    },
    liberer() { r.photos.clear(); r.cartes.clear(); }, // les images restent dans `cache` (libéré par l'appelant)
  };
}
