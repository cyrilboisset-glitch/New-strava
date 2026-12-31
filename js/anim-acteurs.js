// Animations des blocs de données : un « acteur » par graphique, tableau ou groupe de chiffres.
// Rien n'est changé dans les données : les effets sont dessinés sur une toile posée par-dessus, ou sont des
// mouvements qui se terminent sur l'état d'origine. Les valeurs lues au passage sont celles que l'appli
// affiche quand on touche le graphique.
// Acteur : { el, dureeS, debut(tour), image(t), fin() } ; t = secondes depuis le début du passage.
import { compter } from './mouvements.js';
import { styleActuel } from './apparence.js';
import { lireChemin, hauteurA, reperes, cumuler, positionA, doux, saut } from './anim-calc.js';

const PI2 = Math.PI * 2;
const TETES = { rebond: 'carre', lcd: 'carre', volet: 'carre', plaque: 'losange', trace: 'croix', piston: 'losange', incline: 'losange' };
const couleurDe = (e, prop = 'stroke') => { const c = getComputedStyle(e)[prop]; return c && c !== 'none' ? c : '#e9a178'; };
const variable = (n, defaut) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || defaut;
const bouger = (e, images, o) => { try { return e.animate(images, { easing: 'ease-out', ...o }); } catch { return null; } };
const aLEcran = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };

// ---- Toile posée sur un élément (débordement `marge` pour les lueurs) ----
function toile(el, marge = 20, haut = marge) {
  const c = document.createElement('canvas'); c.className = 'anim-toile'; c.setAttribute('aria-hidden', 'true');
  if (getComputedStyle(el).position === 'static') el.classList.add('anim-hote');
  const x = c.getContext('2d'); const o = { c, x, l: 0, h: 0 }; let mesure = 0; let g = marge;
  o.preparer = () => {
    if (!c.isConnected) { el.append(c); mesure = 0; }
    const maintenant = performance.now(); o.neuf = maintenant - mesure > 1000 || !mesure;
    if (o.neuf) {
      mesure = maintenant;
      const l = el.clientWidth; const h = el.clientHeight; const r = el.getBoundingClientRect(); o.e = Math.min(2, devicePixelRatio || 1); o.l = l; o.h = h;
      // la toile ne dépasse jamais de l'écran (sinon la page glisserait de côté)
      g = Math.max(0, Math.min(marge, r.left)); const d = Math.max(0, Math.min(marge, document.documentElement.clientWidth - r.right));
      const L = l + g + d; const H = h + haut + marge; const w = Math.round(L * o.e); const hh = Math.round(H * o.e);
      if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; c.style.width = `${L}px`; c.style.height = `${H}px`; }
      c.style.left = `${-g}px`; c.style.top = `${-haut}px`;
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(o.e, 0, 0, o.e, g * o.e, haut * o.e);
    x.globalAlpha = 1; x.lineCap = 'round'; x.lineJoin = 'round';
  };
  o.vider = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); };
  o.retirer = () => c.remove();
  return o;
}

// Lueur ronde d'une couleur, dessinée une fois puis recopiée (pas d'ombre recalculée à chaque image)
const lueurs = new Map();
function lueur(couleur) {
  let c = lueurs.get(couleur);
  if (!c) {
    c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = couleur; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'destination-in';
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(0.35, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); if (lueurs.size > 60) lueurs.clear(); lueurs.set(couleur, c);
  }
  return c;
}
function tete(x, px, py, couleur, r = 4.5, alpha = 1) {
  x.globalAlpha = alpha; x.drawImage(lueur(couleur), px - r * 4, py - r * 4, r * 8, r * 8);
  const f = TETES[styleActuel().mouvement] ?? 'rond';
  x.fillStyle = '#fff'; x.strokeStyle = couleur; x.lineWidth = 2; x.beginPath();
  if (f === 'carre') x.rect(px - r * 0.85, py - r * 0.85, r * 1.7, r * 1.7);
  else if (f === 'losange') { x.moveTo(px, py - r * 1.25); x.lineTo(px + r * 1.25, py); x.lineTo(px, py + r * 1.25); x.lineTo(px - r * 1.25, py); x.closePath(); }
  else x.arc(px, py, r, 0, PI2);
  x.fill(); x.stroke();
  if (f === 'croix') { x.lineWidth = 1; x.beginPath(); x.moveTo(px - 13, py); x.lineTo(px + 13, py); x.moveTo(px, py - 13); x.lineTo(px, py + 13); x.stroke(); }
  x.globalAlpha = 1;
}
function ondes(x, px, py, couleur, t) {
  x.strokeStyle = couleur; x.lineWidth = 2;
  for (let i = 0; i < 3; i++) { const q = ((t * 0.9 + i / 3) % 1); x.globalAlpha = (1 - q) * 0.9; x.beginPath(); x.arc(px, py, 4 + q * 20, 0, PI2); x.stroke(); }
  x.globalAlpha = 1;
}
function etincelles(x, px, py, couleurs, t, n = 14) {
  if (t < 0 || t > 1.1) return;
  for (let i = 0; i < n; i++) { const a = i / n * PI2 + i * 0.7; const v = 26 + ((i * 37) % 23); const r = v * doux(t); x.globalAlpha = Math.max(0, 1 - t / 1.1); x.fillStyle = couleurs[i % couleurs.length]; x.beginPath(); x.arc(px + Math.cos(a) * r, py + Math.sin(a) * r + 24 * t * t, 2.2, 0, PI2); x.fill(); }
  x.globalAlpha = 1;
}
function etiquette(x, texte, px, py, l, couleur, police) {
  x.font = `600 13px ${police}`; const w = x.measureText(texte).width + 14; const g = Math.max(-6, Math.min(l - w + 6, px - w / 2));
  x.fillStyle = 'rgba(12,12,14,.86)'; x.beginPath(); x.roundRect(g, py - 11, w, 22, 7); x.fill();
  x.strokeStyle = couleur; x.lineWidth = 1.2; x.stroke();
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(texte, g + 7, py + 0.5);
}
const police = () => variable('--police-chiffres', "'Barlow Condensed', sans-serif");

// ---- Lecture : le graphique est parcouru, l'appli affiche elle-même la vraie valeur à cet endroit ----
// Textes d'origine gardés par zone et non par graphique : en défilant, une autre courbe prend le relais de la lecture
const gardes = new WeakMap();
function lecteur(el) {
  const zone = () => (el.parentElement.querySelector('.courbes-position') ? el.parentElement : el.closest('.repli-contenu, .carte, .page'));
  let zoneLue = null; let dernier = 0;
  const lire = (x, force = false) => {
    const ms = performance.now(); if (!force && ms - dernier < 85) return; dernier = ms;
    const z = zone(); if (!z) return;
    zoneLue = z; if (!gardes.has(z)) gardes.set(z, [...z.querySelectorAll('.courbes-position, .courbe-valeur')].map((e) => [e, e.innerHTML]).concat([...z.querySelectorAll('.curseur, .an-curseur')].map((e) => [e, null, e.hidden, e.style.left])));
    z.classList.add('anim-lecture');
    envoyer('pointermove', x);
    // le texte peut prendre une ligne de plus : la place est gardée, la page ne saute pas
    const p = z.querySelector('.courbes-position'); if (p) { const h = p.offsetHeight; if (h > (parseFloat(p.style.minHeight) || 0)) p.style.minHeight = `${h}px`; }
  };
  const envoyer = (type, x) => { const e = new PointerEvent(type, { clientX: el.getBoundingClientRect().left + x, pointerType: 'mouse', bubbles: false }); e.lecture = true; el.dispatchEvent(e); };
  const rendre = () => {
    const garde = zoneLue && gardes.get(zoneLue); if (!garde) return;
    envoyer('pointerleave', 0);
    for (const [e, html, cache, gauche] of garde) { if (html === null) { e.hidden = cache; e.style.left = gauche; } else e.innerHTML = html; }
    gardes.delete(zoneLue); zoneLue.classList.remove('anim-lecture'); zoneLue = null;
  };
  return { lire, rendre };
}

const TRAITS = '.courbe-trait, .ligne-forme, .ligne-fatigue, .ligne-record, .ligne-recent, .ligne-ftp, .objectif-ligne, .objectif-reel, .an-ligne, .poids-ligne, .profil-ligne';

/** Courbe : une comète la parcourt, les barres s'allument à son passage, la valeur défile ; puis le point fort */
export function courbe(el) {
  const svg = el.querySelector('svg'); if (!svg) return null;
  const { width: vw, height: vh } = svg.viewBox.baseVal;
  const sortie = el.matches('.courbe-zone'); const annees = el.matches('.an-graph');
  const lignes = [...svg.querySelectorAll(el.matches('.vit-courbe') ? 'path' : TRAITS)].map((p) => ({ e: p, pts: lireChemin(p.getAttribute('d')), couleur: couleurDe(p), nom: p.dataset.nom, discret: p.matches('.objectif-ligne, .ligne-recent') })).filter((l) => l.pts.length > 1);
  const parClasse = new Map();
  const teinte = (r) => { const f = r.getAttribute('fill'); if (f) return f; const c = r.getAttribute('class'); if (!parClasse.has(c)) parClasse.set(c, couleurDe(r, 'fill')); return parClasse.get(c); };
  const barres = [...svg.querySelectorAll('rect')].map((r) => ({ x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height'), couleur: teinte(r) })).filter((b) => b.h > 0);
  if (!lignes.length && !barres.length) return null;
  for (const l of lignes) l.r = reperes(l.pts);
  const c = toile(el, 18, 26); const lect = lecteur(el); let boite = null; let premier = false; let fort = false; let pol;
  const dureeS = sortie ? 15 : annees ? 8 : 7; const parcoursS = dureeS * (sortie ? 0.88 : 0.68);
  // point fort : maximum, ou « où j'en suis » pour le poids et les objectifs
  const maintenant = el.matches('.poids-graph, .objectif-graph') || annees;
  const principal = lignes.find((l) => !l.discret) ?? lignes[0];
  const clef = principal ? (maintenant ? principal.r.dernier : principal.r.haut) : null;
  const versX = (x) => boite.x + (x / vw) * boite.l; const versY = (y) => boite.y + (y / vh) * boite.h;
  const mesurer = () => { const a = el.getBoundingClientRect(); const b = svg.getBoundingClientRect(); boite = { x: b.left - a.left - el.clientLeft, y: b.top - a.top - el.clientTop, l: b.width, h: b.height }; };
  return {
    el, dureeS, lit: true,
    debut(tour) { premier = tour === 1; fort = false; pol = police(); mesurer(); },
    image(t, { meneur, simple }) {
      c.preparer(); if (c.neuf) mesurer();
      const { x } = c; const q = Math.min(1, t / parcoursS); const k = sortie ? q : doux(q); const vx = k * vw; const px = versX(vx);
      if (premier && !simple) svg.style.clipPath = q < 1 ? `inset(-30px ${((1 - k) * 100).toFixed(2)}% -30px -30px)` : '';
      if (q < 1) {
        // barres et reliefs éclairés autour de la comète
        const demi = Math.max(vw * 0.05, 6);
        for (const b of barres) { const d = Math.abs(b.x + b.w / 2 - vx); if (d > demi) continue; const f = 1 - d / demi; x.globalAlpha = 0.25 + 0.75 * f; x.fillStyle = b.couleur; const h = b.h / vh * boite.h; const g = h * 0.22 * f; x.fillRect(versX(b.x), versY(b.y) - (b.y + b.h > vh * 0.51 && b.y >= vh * 0.49 && vh === 100 && b.y + b.h < vh ? 0 : g), Math.max(1, b.w / vw * boite.l), h + g); }
        x.globalAlpha = 0.55; const g = x.createLinearGradient(0, boite.y - 8, 0, boite.y + boite.h); g.addColorStop(0, 'transparent'); g.addColorStop(0.5, principal?.couleur ?? barres[0].couleur); g.addColorStop(1, 'transparent');
        x.fillStyle = g; x.fillRect(px - 0.75, boite.y - 8, 1.5, boite.h + 8); x.globalAlpha = 1;
      }
      const noms = [];
      for (const l of lignes) {
        const fx = l.r.dernier[0]; const lx = Math.min(vx, fx); const y = hauteurA(l.pts, lx);
        if (q < 1 && vx <= fx + 0.5) {
          // traîne : la courbe elle-même, de plus en plus vive jusqu'à la tête
          x.strokeStyle = l.couleur; const N = 16; const long = vw * 0.16; let avant = null;
          for (let i = 0; i <= N; i++) { const xi = lx - long * (1 - i / N); const yi = xi < 0 ? null : hauteurA(l.pts, xi); if (avant && yi !== null) { x.globalAlpha = (i / N) * (l.discret ? 0.5 : 0.95); x.lineWidth = 1.5 + 4 * (i / N) * (l.discret ? 0.4 : 1); x.beginPath(); x.moveTo(avant[0], avant[1]); x.lineTo(versX(xi), versY(yi)); x.stroke(); } avant = yi === null ? null : [versX(xi), versY(yi)]; }
          x.globalAlpha = 1;
        }
        if (y === null) continue;
        const tx = versX(lx); const ty = versY(y);
        if (annees) { tete(x, tx, ty, l.couleur, 4.5); if (l.nom) noms.push([tx, ty - 4, l]); }
        else if (q < 1) { if (vx <= fx + 0.5) tete(x, tx, ty, l.couleur, l.discret ? 3 : 4.5); }
      }
      // courbes proches : les noms des années sont écartés pour rester lisibles
      noms.sort((a, b) => a[1] - b[1]).forEach((n, i) => { if (i && n[1] < noms[i - 1][1] + 13) n[1] = noms[i - 1][1] + 13; });
      for (const [tx, ty, l] of noms) { const g = tx > boite.l - 44; x.font = `700 12px ${pol}`; x.fillStyle = l.couleur; x.textAlign = g ? 'right' : 'left'; x.textBaseline = 'bottom'; x.fillText(l.nom, tx + (g ? -8 : 8), ty); }
      if (q >= 1) {
        const f = t - parcoursS;
        if (sortie) { const h = principal?.r.haut; if (h) { ondes(x, versX(h[0]), versY(h[1]), principal.couleur, f); tete(x, versX(h[0]), versY(h[1]), principal.couleur, 4); } }
        else if (clef) { ondes(x, versX(clef[0]), versY(clef[1]), principal.couleur, f); tete(x, versX(clef[0]), versY(clef[1]), principal.couleur, 5); if (!simple) etincelles(x, versX(clef[0]), versY(clef[1]), [principal.couleur, '#fff'], f, 12); }
      }
      if (meneur) { if (q < 1) lect.lire(px); else if (!fort) { fort = true; if (clef && !sortie) lect.lire(versX(clef[0]), true); else lect.rendre(); } }
    },
    fin() { svg.style.clipPath = ''; c.vider(); lect.rendre(); },
    detruire() { this.fin(); c.retirer(); },
  };
}

/** Barres du bilan : une balle saute de barre en barre, avec la valeur de chaque période */
export function barres(el) {
  const cols = [...el.querySelectorAll('.barre-col')].map((b) => ({ b, barre: b.querySelector('.bilan-barre'), zone: b.querySelector('.barre-zone'), texte: (b.getAttribute('aria-label') ?? '').split(' : ').pop(), vide: /^height:0/.test(b.querySelector('.bilan-barre')?.getAttribute('style') ?? '') }));
  if (cols.length < 2) return null;
  const n = cols.length; const pasS = Math.max(0.34, Math.min(0.6, 6 / n)); const c = toile(el, 10, 44);
  let pos = []; let pol; let couleur; let fait = -1; let meilleure = 0;
  const mesurer = () => { const a = el.getBoundingClientRect(); pos = cols.map(({ zone, barre }) => { const z = zone.getBoundingClientRect(); return [z.left - a.left + z.width / 2, z.bottom - a.top - (parseFloat(barre.style.height) / 100) * z.height]; }); meilleure = pos.reduce((m, p, i) => (p[1] < pos[m][1] ? i : m), 0); };
  return {
    el, dureeS: n * pasS + 2,
    debut() { fait = -1; pol = police(); couleur = variable('--accent-trait', '#f0cf73'); mesurer(); },
    image(t) {
      c.preparer(); if (c.neuf) mesurer();
      const { x } = c; const s = saut(t, n, pasS);
      if (t < n * pasS) {
        const [x1, y1] = pos[s.i]; const [x0, y0] = s.i ? pos[s.i - 1] : [x1 - 30, y1 - 60];
        const bx = x0 + (x1 - x0) * s.q; const by = y0 + (y1 - y0) * s.q - 34 * s.haut - 7;
        for (let i = 1; i < 7; i++) { const q = Math.max(0, s.q - i * 0.07); x.globalAlpha = 0.3 * (1 - i / 7); x.fillStyle = couleur; x.beginPath(); x.arc(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - 34 * 4 * q * (1 - q) - 7, 5 - i * 0.5, 0, PI2); x.fill(); }
        tete(x, bx, by, couleur, 5.5);
        const posee = s.i - 1;
        if (posee >= 0) { if (posee !== fait) this.poser(posee); if (!cols[posee].vide) etiquette(x, cols[posee].texte, pos[posee][0], Math.max(-30, pos[posee][1] - 26), c.l, couleur, pol); }
      } else {
        if (fait !== n - 1) this.poser(n - 1);
        const f = t - n * pasS; const [mx, my] = pos[meilleure];
        etincelles(x, mx, my, [couleur, '#fff', '#37c27b'], f, 18); ondes(x, mx, my - 4, couleur, f);
        etiquette(x, `★ ${cols[meilleure].texte}`, mx, Math.max(-30, my - 24), c.l, couleur, pol);
      }
    },
    poser(i) { fait = i; if (cols[i].vide) return; bouger(cols[i].barre, [{ transform: 'scaleY(1)', filter: 'brightness(1.9)' }, { transform: 'scaleY(0.88) scaleX(1.12)', filter: 'brightness(1.6)', offset: 0.25 }, { transform: 'scaleY(1.07) scaleX(0.96)', offset: 0.6 }, { transform: 'scaleY(1)', filter: 'brightness(1)' }], { duration: 480 }); },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Anneau d'objectif : l'arc se remplit derrière une comète ; feu d'artifice s'il est atteint */
export function anneauVivant(el) {
  const arcs = [...el.querySelectorAll('.anneau-fait, .anneau-attendu')].map((a) => { const [p, tour] = a.getAttribute('stroke-dasharray').split(' ').map(Number); return { a, p, tour, k: p / tour, r: +a.getAttribute('r'), couleur: couleurDe(a) }; });
  if (!arcs.length) return null;
  const c = toile(el, 14); const atteint = !!el.querySelector('.atteint'); const S = 2.2;
  const jouer = (o) => bouger(o.a, [{ strokeDasharray: `0 ${o.tour}` }, { strokeDasharray: `${o.p} ${o.tour}` }], { duration: S * 1000, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
  let mouvements = [];
  return {
    el, dureeS: 6.5,
    debut() { mouvements = arcs.map(jouer); const b = el.querySelector('.objectif-centre b'); if (b) { compter(b.firstChild, S * 900); bouger(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.8 }, { transform: 'scale(1)' }], { duration: S * 1100 }); } },
    image(t) {
      c.preparer(); const { x, l, h } = c; const e = l / 120; const k = Math.min(1, t / S);
      arcs.forEach((o, i) => {
        const p = mouvements[i]?.effect?.getComputedTiming().progress ?? 1; const f = k < 1 ? p : 1; // même avancée que l'arc
        const angle = -Math.PI / 2 + f * o.k * PI2; const R = o.r * e; x.strokeStyle = '#fff'; x.lineWidth = 4;
        if (k < 1) for (let j = 0; j < 10; j++) { const a = angle - (j + 1) * 0.045; if (a < -Math.PI / 2) break; x.globalAlpha = 0.6 * (1 - j / 10); x.beginPath(); x.arc(l / 2, h / 2, R, a, a + 0.05); x.stroke(); }
        const px = l / 2 + Math.cos(angle) * R; const py = h / 2 + Math.sin(angle) * R; x.globalAlpha = 1;
        if (k >= 1) ondes(x, px, py, o.couleur, (t - S) * 0.7 + i * 0.3);
        tete(x, px, py, o.couleur, 4 + (k >= 1 ? 0.8 * Math.sin((t - S) * 4 + i) : 0));
        if (k >= 1 && !i) etincelles(x, px, py, [o.couleur, '#fff'], t - S, 14);
      });
      if (atteint && t > S) for (let i = 0; i < 3; i++) etincelles(x, l * (0.25 + 0.25 * i), h * (0.4 - 0.12 * (i % 2)), ['#f0cf73', '#fff', '#e9a178', '#37c27b'], t - S - 0.4 - i * 0.55, 20);
    },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Zones et usage des vitesses : chaque barre se remplit à son tour, un reflet passe, la plus longue bat */
export function jauges(el) {
  const l = [...el.querySelectorAll('.zone-barre > span, .usage-barre > i')].filter((b) => !/width:0/.test(b.getAttribute('style') ?? ''));
  if (!l.length) return null;
  const long = l.reduce((m, b) => (parseFloat(b.style.width) > parseFloat(m.style.width) ? b : m), l[0]); let minuteries = [];
  return {
    el, dureeS: 1.6 + l.length * 0.16 + 2.6,
    debut() {
      l.forEach((b, i) => {
        bouger(b, [{ transform: 'scaleX(0)', transformOrigin: 'left' }, { transform: 'scaleX(1.04)', transformOrigin: 'left', offset: 0.8 }, { transform: 'scaleX(1)', transformOrigin: 'left' }], { duration: 900, delay: i * 160, fill: 'backwards' });
        bouger(b, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 520, delay: 1000 + l.length * 160 + i * 110 });
        const nb = b.closest('.zone, li, .usage-ligne')?.querySelector('.zone-temps small'); if (nb) minuteries.push(setTimeout(() => compter(nb.firstChild, 800), i * 160));
      });
      minuteries.push(setTimeout(() => bouger(long.parentElement, [{ transform: 'none' }, { transform: 'scale(1.03, 1.7)' }, { transform: 'none' }, { transform: 'scale(1.02, 1.4)' }, { transform: 'none' }], { duration: 1100 }), 1500 + l.length * 270));
    },
    fin() { minuteries.forEach(clearTimeout); minuteries = []; }, detruire() { this.fin(); },
  };
}

/** Tableaux et listes : chaque ligne s'allume à son tour, ses nombres montent, les records brillent */
export function lignes(el) {
  const toutes = el.matches('table') ? el.querySelectorAll('tbody tr') : el.children;
  if (!toutes.length) return null;
  let minuteries = [];
  const choisir = () => { const v = [...toutes].filter(aLEcran); return (v.length ? v : [...toutes]).slice(0, 14); };
  return {
    el, dureeS: 0.17 * Math.min(14, toutes.length) + 3.4,
    debut() {
      const accent = variable('--accent-trait', '#f0cf73');
      choisir().forEach((r, i) => {
        const delay = i * 170; const cible = r.matches('tr') ? [...r.children] : [r];
        for (const e of cible) bouger(e, [{ backgroundColor: 'transparent', transform: 'none' }, { backgroundColor: `color-mix(in srgb, ${accent} 34%, transparent)`, transform: 'translateX(7px)', offset: 0.3 }, { backgroundColor: 'transparent', transform: 'none' }], { duration: 720, delay });
        minuteries.push(setTimeout(() => {
          for (const b of [...r.querySelectorAll('td b, .passage-temps, li > b, dd')].slice(0, 4)) compter(b.firstChild, 620);
          for (const o of r.querySelectorAll('.rang.or')) { if (getComputedStyle(o).display === 'inline') o.classList.add('anim-bloc'); bouger(o, [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'scale(1.28) rotate(-5deg)', filter: 'brightness(1.8)', offset: 0.35 }, { transform: 'scale(0.96) rotate(3deg)', offset: 0.65 }, { transform: 'none', filter: 'brightness(1)' }], { duration: 900 }); }
        }, delay + 100));
      });
    },
    fin() { minuteries.forEach(clearTimeout); minuteries = []; }, detruire() { this.fin(); },
  };
}

const NOMBRES = '.stat-val, .chiffre, .detail dd, .temp-val, .course-chiffre b, .velo-km b';
/** Chiffres : ils remontent de zéro l'un après l'autre */
export function chiffres(el) {
  const l = [...el.querySelectorAll(NOMBRES)].slice(0, 24);
  if (!l.length) return null;
  let minuteries = [];
  return {
    el, dureeS: 0.12 * l.length + 6,
    debut() {
      const accent = variable('--accent-trait', '#f0cf73');
      l.forEach((e, i) => minuteries.push(setTimeout(() => {
        if (!e.isConnected) return;
        const bloc = getComputedStyle(e).display !== 'inline';
        if (!compter(e.firstChild, 950) && bloc) bouger(e, [{ transform: 'translateY(9px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420 });
        bouger(e, [{ color: accent }, { color: getComputedStyle(e).color }], { duration: 1500 });
        if (bloc) setTimeout(() => bouger(e, [{ transform: 'none' }, { transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 360 }), 900);
      }, i * 120)));
    },
    fin() { minuteries.forEach(clearTimeout); minuteries = []; }, detruire() { this.fin(); },
  };
}

/** Grille plateaux × pignons : la sortie rejouée, la chaîne saute de rapport en rapport */
export function grilleRapports(el) {
  const cases = new Map([...el.querySelectorAll('.case-rapport')].map((b) => [`${b.dataset.avant}|${b.dataset.arriere}`, b]));
  if (!cases.size) return null;
  let suite = (el.closest('#bloc-transmission')?.sequenceRapports ?? []).map(([a, b]) => cases.get(`${a ?? ''}|${b}`)).filter(Boolean);
  if (suite.length < 2) suite = [...cases.values()].sort((a, b) => parseFloat(b.style.getPropertyValue('--i')) - parseFloat(a.style.getPropertyValue('--i')));
  const c = toile(el, 0); const n = suite.length; const dureeS = n < 30 ? 6 : 13; let centres = new Map(); let couleur; let cur = null; let x0 = 0; let y0 = 0; let passes = [];
  const mesurer = () => { const a = el.getBoundingClientRect(); centres = new Map([...cases.values()].map((b) => { const r = b.getBoundingClientRect(); return [b, [r.left - a.left + r.width / 2 + el.scrollLeft, r.top - a.top + r.height / 2, r.width, r.height]]; })); };
  return {
    el, dureeS,
    debut() { couleur = variable('--accent-trait', '#f0cf73'); mesurer(); cur = null; passes = []; },
    image(t) {
      c.preparer(); if (c.neuf) mesurer();
      const { x } = c; const b = suite[Math.min(n - 1, Math.floor(t / (dureeS - 0.6) * n))]; const [bx, by, bl, bh] = centres.get(b);
      if (b !== cur) { if (!cur) { x0 = bx; y0 = by; } else passes.push([x0, y0, bx, by, t]); if (passes.length > 6) passes.shift(); cur = b; bouger(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 420 }); }
      x0 += (bx - x0) * 0.3; y0 += (by - y0) * 0.3;
      for (const [a1, b1, a2, b2, tt] of passes) { const age = (t - tt) / 1.2; if (age > 1) continue; x.globalAlpha = 0.7 * (1 - age); x.strokeStyle = couleur; x.lineWidth = 2.5; x.setLineDash([3, 5]); x.lineDashOffset = -t * 40; x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
      x.setLineDash([]); x.globalAlpha = 0.9; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.roundRect(x0 - bl / 2 + 1, y0 - bh / 2 + 1, bl - 2, bh - 2, 6); x.stroke();
      x.globalAlpha = 0.5; x.drawImage(lueur(couleur), x0 - bl, y0 - bl, bl * 2, bl * 2); x.globalAlpha = 1;
    },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Nuage puissance / cadence : les instants de la sortie s'allument dans l'ordre */
export function nuage(el) {
  const svg = el.querySelector('svg'); const l = [...(svg?.querySelectorAll('circle') ?? [])].map((p) => [+p.getAttribute('cx'), +p.getAttribute('cy'), p.getAttribute('fill')]);
  if (l.length < 10) return null;
  const c = toile(el, 4); let m = null; const dureeS = 11;
  const mesurer = () => { const a = el.getBoundingClientRect(); const k = svg.getScreenCTM(); m = k && { a: k.a, d: k.d, e: k.e - a.left, f: k.f - a.top }; };
  return {
    el, dureeS, debut: mesurer,
    image(t) {
      c.preparer(); if (c.neuf) mesurer(); if (!m) return;
      const { x } = c; const i1 = Math.min(l.length - 1, Math.floor(t / (dureeS - 0.5) * l.length)); const de = Math.max(0, i1 - 34); let av = null;
      for (let i = de; i <= i1; i++) { const [cx, cy, f] = l[i]; const px = cx * m.a + m.e; const py = cy * m.d + m.f; const k = (i - de + 1) / (i1 - de + 1); x.globalAlpha = 0.35 * k; if (av) { x.strokeStyle = f; x.lineWidth = 1.2; x.beginPath(); x.moveTo(av[0], av[1]); x.lineTo(px, py); x.stroke(); } x.globalAlpha = k; x.fillStyle = f; x.beginPath(); x.arc(px, py, 2.5 + 3 * k, 0, PI2); x.fill(); av = [px, py, f]; }
      if (av) tete(x, av[0], av[1], av[2], 5);
    },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Mannequin : un balayage de haut en bas, puis les muscles travaillés battent (le principal plus fort) */
export function muscles(el) {
  const z = [...el.querySelectorAll('.mz')]; if (!z.length) return null;
  return {
    el, dureeS: 6,
    debut() {
      for (const m of z) {
        const haut = m.ownerSVGElement.getBoundingClientRect(); const r = m.getBoundingClientRect(); const k = (r.top - haut.top) / (haut.height || 1); const e = m.dataset.etat;
        bouger(m, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.75)' }, { filter: 'brightness(1)' }], { duration: 480, delay: k * 1300 });
        if (e) bouger(m, [{ filter: 'brightness(1)' }, { filter: `brightness(${e === 'p' ? 1.8 : 1.4}) drop-shadow(0 0 ${e === 'p' ? 7 : 3}px ${e === 'p' ? '#ff5a4d' : '#f2b035'})` }, { filter: 'brightness(1)' }], { duration: 760, delay: 1900, iterations: e === 'p' ? 5 : 3 });
      }
    },
    fin() {}, detruire() {},
  };
}

function comete(x, versPoint, k, couleur, longueur = 0.09) {
  const N = 22; let av = null;
  for (const [ep, coul] of [[8, '#fff'], [5, couleur]]) { av = null; for (let i = 0; i <= N; i++) { const q = k - longueur * (1 - i / N); if (q < 0) continue; const p = versPoint(q); if (av) { x.globalAlpha = 0.95 * (i / N); x.strokeStyle = coul; x.lineWidth = ep * (0.3 + 0.7 * i / N); x.beginPath(); x.moveTo(av[0], av[1]); x.lineTo(p[0], p[1]); x.stroke(); } av = p; } }
  if (av) tete(x, av[0], av[1], couleur, 6);
}

/** Petite carte : le parcours refait en quelques secondes */
export function apercu(el) {
  const p = el.querySelector('.apercu-trace, .apercu-contour'); const svg = el.querySelector('svg'); if (!p || !svg) return null;
  const pts = lireChemin(p.getAttribute('d')).filter(Boolean); if (pts.length < 2) return null;
  const cum = cumuler(pts); const { width: vw, height: vh } = svg.viewBox.baseVal; const c = toile(el, 0); let couleur = '#1e88e5'; const S = 5.5;
  return {
    el, dureeS: S + 1.6, debut() { couleur = '#1e6fe0'; },
    image(t) {
      c.preparer(); const { x, l, h } = c; const vers = (q) => { const [a, b] = positionA(pts, cum, q); return [a / vw * l, b / vh * h]; };
      if (t < S) comete(x, vers, doux(t / S), couleur); else { const f = vers(1); ondes(x, f[0], f[1], couleur, t - S); etincelles(x, f[0], f[1], [couleur, '#fff', '#e4572e'], t - S); }
    },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Carte de la sortie (Leaflet) : une comète refait le parcours, au rythme de la sortie */
export function carteSortie(el) {
  if (!el.parcoursAnime) return null;
  const { ligne } = el.parcoursAnime; const c = toile(el, 0); c.c.classList.add('sur-carte'); const S = 12; let couleur;
  return {
    el, dureeS: S + 1.8, debut() { couleur = '#1e6fe0'; },
    image(t) {
      const { carte } = el.parcoursAnime; c.preparer(); if (carte._animatingZoom) return;
      const { x } = c; const n = ligne.length - 1;
      const vers = (q) => { const i = Math.min(n, q * n); const a = Math.floor(i); const b = Math.min(n, a + 1); const f = i - a; const p = carte.latLngToContainerPoint([ligne[a][0] + (ligne[b][0] - ligne[a][0]) * f, ligne[a][1] + (ligne[b][1] - ligne[a][1]) * f]); return [p.x, p.y]; };
      if (t < S) comete(x, vers, t / S, couleur, 0.06); else { const f = vers(1); ondes(x, f[0], f[1], couleur, t - S); etincelles(x, f[0], f[1], [couleur, '#fff', '#e4572e'], t - S); }
    },
    fin() { c.vider(); }, detruire() { c.retirer(); },
  };
}

/** Vignettes et boutons : ils se soulèvent l'un après l'autre */
export function vague(el) {
  const l = [...el.children].filter((e) => e.matches('button, a')); if (!l.length) return null;
  return {
    el, dureeS: 0.14 * l.length + 4.5,
    debut() { l.slice(0, 20).forEach((e, i) => { bouger(e, [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'translateY(-7px) scale(1.05)', filter: 'brightness(1.3)', offset: 0.4 }, { transform: 'translateY(1px)', offset: 0.75 }, { transform: 'none', filter: 'brightness(1)' }], { duration: 620, delay: i * 140 }); const img = e.querySelector('img'); if (img) bouger(img, [{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 3600, delay: i * 140, easing: 'ease-in-out' }); }); },
    fin() {}, detruire() {},
  };
}
