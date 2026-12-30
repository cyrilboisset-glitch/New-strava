// Scènes animées des styles 11 à 15 : Radar, Hologramme, Liquide, Orbite, Tableau des départs.
import {
  borne, melange, doux, glisse, rebond, hasard, TOUR, nb, disque, cercle, rond, trait, texte, voile, degrade, auPoint,
} from './scenes-outils.js';

const signe = (v) => `${v > 0 ? '+' : ''}${nb(v)}`;

// ---------- 11. Radar ----------
const TM = (g, t = 600) => `${t} ${g}px 'Tomorrow'`; const MENTHE = '#9dffd6'; const CORAIL = '#ff7d5c';
function balai(c, x, y, r, a, coul) { for (let i = 0; i < 36; i++) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a - (i + 1) * 0.034, a - i * 0.034 + 0.004); c.fillStyle = voile(coul, (1 - i / 36) ** 2 * 0.32); c.fill(); } trait(c, x, y, x + r * Math.cos(a), y + r * Math.sin(a), coul, 2); }
const depuis = (a, b) => (((a - b) % TOUR) + TOUR) % TOUR / TOUR; // 0 : le faisceau vient de passer
function ecranRadar(c, x, y, r) { for (const q of [0.25, 0.5, 0.75, 1]) cercle(c, x, y, r * q, voile(MENTHE, q === 1 ? 0.6 : 0.2), 1); trait(c, x - r, y, x + r, y, voile(MENTHE, 0.2)); trait(c, x, y - r, x, y + r, voile(MENTHE, 0.2)); for (let i = 0; i < 72; i++) { const b = i * Math.PI / 36; const q = r - (i % 6 ? 5 : 11); trait(c, x + r * Math.cos(b), y + r * Math.sin(b), x + q * Math.cos(b), y + q * Math.sin(b), voile(MENTHE, 0.5)); } }
const radar = {
  accueil: { h: 384, d: (c, t, w, h, g) => {
    const x = w / 2; const y = 172; const r = 148; const a0 = 1.6; const a = t * 1.7 - a0; ecranRadar(c, x, y, r); balai(c, x, y, r, a, MENTHE);
    const f0 = g.cadre(2 * r, 2 * r, 58); const f = (k) => { const p = f0(k); return [p[0] + x - r, p[1] + y - r]; }; let p = f(0);
    for (let i = 1; i <= 150; i++) { const q = f(i / 150); const b = Math.atan2(q[1] - y, q[0] - x); if (a + a0 > (((b + a0) % TOUR) + TOUR) % TOUR) { const e = (1 - depuis(a, b)) ** 2; c.globalAlpha = 0.42 + 0.58 * e; trait(c, ...p, ...q, '#e8fff7', 4 + 2.5 * e ** 3); } p = q; } c.globalAlpha = 1;
    if (g.tracePresente && a + a0 > TOUR * 0.7) { const q = f(g.k(t)); const e = (t * 0.8) % 1; disque(c, ...q, 5, CORAIL); cercle(c, ...q, 5 + e * 30, voile(CORAIL, (1 - e) ** 2), 2); }
    texte(c, nb(Math.round(g.km * doux(t / 1.8))), 16, 362, TM(36), '#e8fff7', 'left', 122); texte(c, g.kmCourt, 17, 379, TM(12.5, 500), '#93c4bb', 'left', 120);
    g.sat.forEach((s, i) => { const X = 196 + i * 72; texte(c, s.n, X, 348, TM(12.5, 500), '#93c4bb', 'center', 68); texte(c, s.v, X, 369, TM(16), i === 1 ? CORAIL : MENTHE, 'center', 69); });
    texte(c, g.nom, x, 14, TM(14, 500), '#e8fff7', 'center', 190);
  } },
  sortie: { h: 236, d: (c, t, w, h, g) => {
    const n = 65; const k = g.k(t); const B = h - 8; const passe = t > 3 || g.kForce != null;
    for (let i = 0; i < n; i++) { const q = i / (n - 1); const d = k - q; const e = d > -0.01 ? Math.exp(-Math.max(0, d) * 6) : 0; const vu = passe || q <= k; const hh = (g.altA(q) * (h - 100) + 6) * (vu ? 1 : 0.12); c.fillStyle = voile(MENTHE, 0.14 + (vu ? 0.3 : 0) + e * 0.6); c.fillRect(20 + q * (w - 44), B - hh, 3.7, hh); }
    for (let i = 0; i < 5; i++) trait(c, 0, B - i * (h - 100) / 4, w, B - i * (h - 100) / 4, voile(MENTHE, 0.1));
    const x = 21 + k * (w - 44); c.fillStyle = CORAIL; c.fillRect(x, 66, 2, B - 66); const e = (t * 0.7) % 1; const Y = B - g.altA(k) * (h - 100) - 6; disque(c, x + 1, Y, 5, CORAIL); cercle(c, x + 1, Y, 5 + e * 40, voile(CORAIL, (1 - e) ** 2), 2);
    texte(c, g.reliefTexte(k), 20, 36, TM(28), '#e8fff7', 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 20, 36, TM(28), CORAIL, 'right'); texte(c, g.kmTexte(k), 21, 55, TM(13, 500), '#93c4bb', 'left');
  } },
  progres: { h: 402, d: (c, t, w, h, g) => {
    const x = w / 2; const y = 190; const r = 142; const a = t * 1.3 - Math.PI / 2; for (const q of [0.33, 0.66, 1]) cercle(c, x, y, r * q, voile(MENTHE, 0.2)); balai(c, x, y, r, a, MENTHE); const pas = Math.PI / 6;
    g.M26.forEach((v, i) => { const b = -Math.PI / 2 + i * pas; const vu = doux((t * 1.3 - i * pas) / 0.5); const e = (1 - depuis(a, b + pas / 2)) ** 3; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r * v / g.mMax * vu, b + 0.05, b + pas - 0.05); c.closePath(); c.fillStyle = voile(MENTHE, 0.32 + 0.55 * e); c.fill(); if (g.M25[i] > 0) { c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r * g.M25[i] / g.mMax, b + 0.05, b + pas - 0.05); c.globalAlpha = vu; c.strokeStyle = CORAIL; c.lineWidth = 2.5; c.stroke(); c.globalAlpha = 1; } const m = b + pas / 2; texte(c, 'JFMAMJJASOND'[i], x + (r + 15) * Math.cos(m), y + (r + 15) * Math.sin(m) + 5, TM(14), '#e8fff7'); });
    texte(c, g.ecartTexte, 18, 382, TM(32), g.ecart >= 0 ? MENTHE : CORAIL, 'left', 180); texte(c, g.ecartSous, 19, 398, TM(12, 500), '#93c4bb', 'left', 230);
    [['Forme', g.forme], ['Fatigue', g.fatigue], ['Fraîch.', signe(g.fraicheur)]].forEach(([n, v], i) => { const X = 250 + i * 54; texte(c, n, X, 364, TM(12, 500), '#93c4bb', 'center', 52); texte(c, v, X, 385, TM(19), '#e8fff7'); });
    texte(c, `${g.an} en vert, ${g.an - 1} en corail`, w - 12, 12, TM(11.5, 500), '#93c4bb', 'right');
  } },
};

// ---------- 12. Hologramme ----------
const OU = (g, t = 600) => `${t} ${g}px 'Outfit'`;
const irise = (k, a = 1) => { const P = [[255, 201, 168], [201, 179, 255], [168, 236, 255]]; const x = (((k % 1) + 1) % 1) * 3; const i = Math.floor(x) % 3; const p = P[i]; const q = P[(i + 1) % 3]; const f = x - Math.floor(x); return `rgba(${p.map((v, j) => Math.round(melange(v, q[j], f))).join(',')},${a})`; };
// projection : (x, y) au sol, z en hauteur
const vue = (w, cy, ech, ang, inc) => (x, y, z) => { const X = x * Math.cos(ang) - y * Math.sin(ang); const Y = x * Math.sin(ang) + y * Math.cos(ang); const p = 3.6 / (3.6 + Y * Math.cos(inc)); return [w / 2 + X * ech * p, cy + (Y * Math.sin(inc) - z * Math.cos(inc)) * ech * p, Y]; };
function socle(c, v, t) { for (let i = 0; i < 3; i++) { c.beginPath(); for (let j = 0; j <= 80; j++) { const a = j / 80 * TOUR; const r = 1.1 + i * 0.13; const p = v(r * Math.cos(a), r * Math.sin(a), -0.06); j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.strokeStyle = irise(t * 0.15 + i * 0.2, 0.5 - i * 0.14); c.lineWidth = 2; c.stroke(); } for (let i = 0; i < 36; i++) { const a = i / 36 * TOUR + t * 0.25; const p = v(1.23 * Math.cos(a), 1.23 * Math.sin(a), -0.06); disque(c, p[0], p[1], 1.6, irise(i / 36, 0.8)); } }
const irisTexte = (c, x0, x1, t) => degrade(c, x0, 0, x1, 0, irise(t * 0.1), irise(t * 0.1 + 0.33), irise(t * 0.1 + 0.66));
const hologramme = {
  accueil: { h: 380, d: (c, t, w, h, g) => {
    const v = vue(w, 200, 138, t * 0.55 + 0.4, 0.5); const [x0, y0, x1, y1] = g.boite; const m = Math.max(x1 - x0, y1 - y0) / 2 || 1;
    const T = (k) => { const p = g.surTrace(k); return [(p[0] - (x0 + x1) / 2) / m, (p[1] - (y0 + y1) / 2) / m, 0.08 + g.altA(k) * 0.77]; };
    socle(c, v, t); const K = glisse(t / 2.6); const n = 160;
    for (let i = 0; i < n * K; i++) { const [x, y, z] = T(i / n); const a = v(x, y, 0); const b = v(x, y, z * K); trait(c, a[0], a[1], b[0], b[1], irise(i / n + t * 0.12, 0.2), 2); }
    let p = null; for (let i = 0; i <= n * K; i++) { const [x, y, z] = T(i / n); const q = v(x, y, z * K); if (p) trait(c, p[0], p[1], q[0], q[1], irise(i / n + t * 0.12), q[2] < 0 ? 3 : 4.6); p = q; }
    const k = t < 2.6 ? K : g.k(t); const [x, y, z] = T(k); const q = v(x, y, z * K); const s = v(x, y, 0); trait(c, s[0], s[1], q[0], q[1], '#fff', 1.5); disque(c, q[0], q[1], 11, '#ffffff44'); disque(c, q[0], q[1], 5.5, '#fff'); if (g.relief) { const X = borne(q[0], 40, w - 40); rond(c, X - 36, q[1] - 38, 72, 25, 12.5); c.fillStyle = 'rgba(25,25,31,.82)'; c.fill(); texte(c, g.reliefTexte(k), X, q[1] - 20, OU(16), '#fff', 'center', 64); }
    texte(c, nb(Math.round(g.km * doux(t / 1.8))), 18, 338, OU(46), irisTexte(c, 18, 160, t), 'left', 150); texte(c, g.kmLong, 19, 362, OU(14, 500), '#b9b6cb', 'left', 165);
    g.sat.forEach((q2, i) => { const X = 222 + i * 62; texte(c, q2.n, X, 322, OU(12.5, 500), '#b9b6cb', 'center', 60); texte(c, q2.v, X, 342, OU(16), '#f7f5ff', 'center', 60); }); texte(c, g.nom, w - 18, 366, OU(13.5, 500), '#f7f5ff', 'right', 172);
  } },
  sortie: { h: 270, d: (c, t, w, h, g) => {
    const v = vue(w, h * 0.82, 140, Math.sin(t * 0.6) * 0.42, 0.32); const K = doux(t / 2);
    for (let r = 5; r >= 0; r--) { c.beginPath(); for (let i = 0; i <= 90; i++) { const k = i / 90; const p = v(k * 2.2 - 1.1, r * 0.17 - 0.4, g.altA(k) * K * (1 - r * 0.13) + Math.sin(t * 2 + i * 0.2 + r) * 0.008); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.strokeStyle = irise(r * 0.12 + t * 0.15, r ? 0.5 - r * 0.07 : 1); c.lineWidth = r ? 1.6 : 4; c.stroke(); if (!r) { c.lineTo(...v(1.1, -0.4, 0).slice(0, 2)); c.lineTo(...v(-1.1, -0.4, 0).slice(0, 2)); c.fillStyle = irise(t * 0.15, 0.16); c.fill(); } }
    const k = g.k(t); const p = v(k * 2.2 - 1.1, -0.4, g.altA(k) * K); const s = v(k * 2.2 - 1.1, -0.4, 0); trait(c, s[0], s[1], p[0], p[1], '#ffffffaa', 1.5); disque(c, p[0], p[1], 12, '#ffffff40'); disque(c, p[0], p[1], 6, '#fff');
    texte(c, g.reliefTexte(k), 18, 36, OU(28), irisTexte(c, 18, 120, t), 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 18, 36, OU(28), '#fff', 'right'); texte(c, g.kmTexte(k), 19, 56, OU(14, 500), '#b9b6cb', 'left');
  } },
  progres: { h: 372, d: (c, t, w, h, g) => {
    const v = vue(w, 206, 132, Math.sin(t * 0.55) * 0.6, 0.55); socle(c, v, t); const l = []; const s = 0.052;
    for (let i = 0; i < 12; i++) for (const [r, m] of [[0, g.M25], [1, g.M26]]) { const x = (i - 5.5) * 0.15; const y = r ? -0.2 : 0.2; l.push({ x, y, v: m[i] / g.mMax, r, i, z: v(x, y, 0)[2] }); }
    l.sort((a, b) => b.z - a.z).forEach((b) => {
      const k = rebond((t - 0.2 - b.i * 0.09) / 1.1) * b.v; const f = (dx, dy, z) => v(b.x + dx * s, b.y + dy * s, z).slice(0, 2); const face = (pts, coul) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fillStyle = coul; c.fill(); };
      const co = (a) => (b.r ? irise(b.i / 12 + t * 0.1, a) : `rgba(190,186,215,${a * 0.5})`); const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; const loin = (A) => v(b.x + (A[0][0] + A[1][0]) * s, b.y + (A[0][1] + A[1][1]) * s, 0)[2];
      cs.map((q, i) => [q, cs[(i + 1) % 4], i]).sort((A, B) => loin(B) - loin(A)).forEach(([p, q, i]) => face([f(...p, 0), f(...q, 0), f(...q, k), f(...p, k)], co(0.45 + i * 0.1))); face(cs.map((q) => f(...q, k)), co(1));
    });
    texte(c, g.ecartTexte, 18, 336, OU(40), irisTexte(c, 18, 190, t), 'left', 190); texte(c, g.ecartSous, 19, 358, OU(13.5, 500), '#b9b6cb', 'left', 220);
    [['Forme', g.forme], ['Fatigue', g.fatigue], ['Fraîch.', signe(g.fraicheur)]].forEach(([n, q], i) => { const X = 258 + i * 52; texte(c, n, X, 316, OU(12.5, 500), '#b9b6cb', 'center', 50); texte(c, q, X, 338, OU(20), '#f7f5ff'); }); texte(c, `${g.an} devant, ${g.an - 1} derrière`, w - 14, 16, OU(12.5, 500), '#b9b6cb', 'right');
  } },
};

// ---------- 13. Liquide ----------
const UR = (g, t = 800) => `${t} ${g}px 'Urbanist'`; const NUIT = '#0c3c54';
const houle = (u, t, amp, ph = 0) => Math.sin(u * 7 + t * 2.4 + ph) * amp + Math.sin(u * 13 - t * 1.7 + ph) * amp * 0.45;
function vague(c, x, w, y, bas, t, amp, coul, ph = 0) { c.beginPath(); c.moveTo(x, bas); for (let i = 0; i <= 40; i++) { const u = i / 40; c.lineTo(x + u * w, y + houle(u, t, amp, ph)); } c.lineTo(x + w, bas); c.closePath(); if (coul) { c.fillStyle = coul; c.fill(); } }
/** Bidon qui se remplit jusqu'à `part` ; le texte change de couleur sous l'eau */
function bidon(c, t, x, y, w, h, part, coul, fond, gros, sous, taille) {
  c.save(); c.translate(x, y); rond(c, 0, 0, w, h, Math.min(34, h / 3)); c.fillStyle = '#d8f1f2'; c.fill(); c.clip();
  const k = rebond(t / 2.6) * borne(part); const Y = h - k * h * 0.96; const amp = 4 + 9 * Math.exp(-Math.max(0, t)); vague(c, 0, w, Y - 5, h, t, amp, fond, 2); vague(c, 0, w, Y, h, t, amp, coul);
  for (let i = 0; i < 12; i++) { const u = (t * (0.16 + hasard(i) * 0.2) + hasard(i + 50)) % 1; const b = h - u * h; if (b > Y + 12) disque(c, hasard(i + 9) * w, b, 2 + hasard(i + 3) * 5, '#ffffff40'); }
  const ecrit = (co) => { texte(c, gros, 18, h * 0.62, UR(taille), co, 'left', w - 32); texte(c, sous, 19, h * 0.62 + Math.max(20, taille * 0.42), UR(taille > 50 ? 17 : 15, 600), co, 'left', w - 34); };
  ecrit(NUIT); c.save(); vague(c, 0, w, Y, h, t, amp, null); c.clip(); ecrit('#fff'); c.restore(); c.restore();
}
const liquide = {
  accueil: { h: 346, d: (c, t, w, h, g) => {
    bidon(c, t, 16, 6, w - 32, 218, g.partRonde, '#0d7f90', '#6ccbd4', nb(Math.round(g.km * doux(t / 2))), g.kmLong, 80); const W = (w - 52) / 3;
    [['#0c3c54', '#5a93a8'], ['#c93d2a', '#ffb0a3'], ['#8a5a00', '#ffd98e']].forEach(([co, f], i) => { const s = g.sat[i]; bidon(c, t - 0.25 - i * 0.18, 16 + i * (W + 10), 236, W, 102, s.part, co, f, s.v, s.n, 25); });
  } },
  sortie: { h: 272, d: (c, t, w, h, g) => {
    const K = doux(t / 2); for (const [d, co, a] of [[26, '#bfe6ea', 0.7], [12, '#6ccbd4', 0.8], [0, '#0d7f90', 1]]) { c.beginPath(); c.moveTo(0, h); for (let i = 0; i <= 90; i++) { const u = i / 90; c.lineTo(u * w, h - 24 - g.altA(u) * (h - 128) * K * a - d + Math.sin(u * 16 + t * 2.6 + d) * 4); } c.lineTo(w, h); c.fillStyle = co; c.fill(); }
    for (let i = 0; i < 14; i++) { const u = (t * (0.1 + hasard(i) * 0.12) + hasard(i + 20)) % 1; disque(c, hasard(i + 4) * w, h - u * 40, 2 + hasard(i) * 4, '#ffffff38'); }
    const k = g.k(t); const x = borne(k * w, 12, w - 12); const y = h - 24 - g.altA(k) * (h - 128) * K + Math.sin(k * 16 + t * 2.6) * 4; const e = (t * 0.9) % 1; c.beginPath(); c.ellipse(x, y + 4, 12 + e * 26, 4 + e * 7, 0, 0, TOUR); c.strokeStyle = `rgba(255,255,255,${1 - e})`; c.lineWidth = 2; c.stroke(); disque(c, x, y, 12, '#fff'); disque(c, x, y, 8, '#ff6f59');
    texte(c, g.reliefTexte(k), 18, 38, UR(32), NUIT, 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 18, 38, UR(32), '#c93d2a', 'right'); texte(c, g.kmTexte(k), 19, 58, UR(15, 600), '#4b7384', 'left');
  } },
  progres: { h: 334, d: (c, t, w, h, g) => {
    texte(c, g.ecartTexte, 18, 50, UR(50), g.ecart >= 0 ? '#0e8596' : '#c93d2a', 'left', 230); texte(c, g.ecartSous, 19, 74, UR(15, 600), '#4b7384', 'left', 250); texte(c, signe(g.fraicheur), w - 18, 46, UR(32), NUIT, 'right'); texte(c, 'fraîcheur', w - 18, 70, UR(14, 600), '#4b7384', 'right');
    const p = (w - 30) / g.sem.length; const y0 = 90; const H = h - 120;
    g.sem.forEach((v, i) => { const x = 15 + i * p + 3; const l = p - 6; c.save(); rond(c, x, y0, l, H, 13); c.fillStyle = '#d8f1f2'; c.fill(); c.clip(); const k = rebond((t - i * 0.1) / 1.8) * Math.max(0.03, v / g.semMax * 0.93); vague(c, x, l, y0 + H - k * H, y0 + H, t + i, 3.5, i === g.iMax ? '#ff6f59' : '#13a5b8', i); const u = (t * 0.35 + hasard(i)) % 1; if (u < k) disque(c, x + l * (0.3 + hasard(i + 8) * 0.4), y0 + H - u * H, 3, '#ffffff66'); c.restore(); texte(c, v, x + l / 2, h - 10, UR(14.5), NUIT); });
  } },
};

// ---------- 14. Orbite ----------
const FI = (g, t = 800) => `${t} ${g}px 'Figtree'`; const CREME = '#ffe8c7';
const etoiles = (c, t, w, h) => { for (let i = 0; i < 46; i++) { c.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.3 + i)); disque(c, hasard(i) * w, hasard(i + 99) * h, 1 + hasard(i + 7), CREME); } c.globalAlpha = 1; };
const planete = (c, x, y, r, coul, ombre) => { if (r <= 0.5) return; disque(c, x, y, r, coul); c.save(); c.beginPath(); c.arc(x, y, r, 0, TOUR); c.clip(); disque(c, x + r * 0.5, y + r * 0.5, r * 1.05, ombre); c.restore(); };
const orbite = {
  accueil: { h: 392, d: (c, t, w, h, g) => {
    etoiles(c, t, w, h); const x = w / 2; const y = 190; const s = rebond(t / 1.2); for (let i = 3; i > 0; i--) disque(c, x, y, (64 + i * 9 + Math.sin(t * 2) * 2) * s, '#ff9d5c22'); planete(c, x, y, 64 * s, '#ffb877', '#ff9d5c');
    if (s > 0.5) { texte(c, nb(Math.round(g.km * doux(t / 2))), x, y + 8, FI(36), '#32142f', 'center', 112); texte(c, g.kmCourt, x, y + 29, FI(15, 700), '#32142f', 'center', 100); }
    [[106, 15, CREME, '#c98f8a'], [138, 19, '#f25f7a', '#a83360'], [170, 12, '#9ec9ff', '#5b7fc0']].forEach(([r, G, co, om], i) => { const q = g.sat[i]; const K = doux((t - 0.3 - i * 0.2) / 1.6); const a = t * (0.62 - i * 0.1) + i * 2.1; cercle(c, x, y, r, '#ffe8c726', 2); c.beginPath(); c.arc(x, y, r, a - Math.max(0.001, q.part * TOUR * 0.999 * K), a); c.strokeStyle = co; c.globalAlpha = 0.75; c.lineWidth = 4; c.stroke(); c.globalAlpha = 1; const px = x + r * Math.cos(a); const py = y + r * Math.sin(a); planete(c, px, py, G * K, co, om); const lx = borne(px, 42, w - 42); const ly = Math.max(14, py > y && py + G + 40 < h - 18 ? py + G + 17 : py - G - 22); c.globalAlpha = K; texte(c, q.n, lx, ly, FI(13, 700), CREME); texte(c, q.v, lx, ly + 16, FI(15.5), CREME); c.globalAlpha = 1; });
    texte(c, g.nom, x, h - 8, FI(14, 700), '#dbb5b4', 'center', w - 40);
  } },
  sortie: { h: 366, d: (c, t, w, h, g) => {
    etoiles(c, t, w, h); const x = w / 2; const y = h / 2; const a0 = t * 0.12 - Math.PI / 2; const vu = t / 2.4; const k = g.k(t); c.lineCap = 'butt';
    for (let i = 0; i < 120; i++) { const q = i / 120; const v = glisse((vu - q) * 4); const a = a0 + q * TOUR; const r = 113 + g.altA(q) * 52 * v; const pres = Math.exp(-(((((q - k) % 1) + 1.5) % 1 - 0.5) ** 2) * 900); trait(c, x + 110 * Math.cos(a), y + 110 * Math.sin(a), x + (r + pres * 7) * Math.cos(a), y + (r + pres * 7) * Math.sin(a), g.zoneA(q), 5); }
    const a = a0 + k * TOUR; const r = 124 + g.altA(k) * 52; planete(c, x + r * Math.cos(a), y + r * Math.sin(a), 11, CREME, '#c98f8a'); cercle(c, x, y, 98, '#ffe8c733', 1.5);
    texte(c, g.mesureTexte(k), x, y - 4, FI(38), CREME, 'center', 170); if (g.relief && g.relief !== g.mesure) texte(c, g.reliefTexte(k), x, y + 26, FI(20, 700), '#ff9d5c'); texte(c, g.kmTexte(k), x, y + 50, FI(14, 700), '#dbb5b4');
  } },
  progres: { h: 388, d: (c, t, w, h, g) => {
    etoiles(c, t, w, h); const x = w / 2; const y = 172; const S = g.semainesAnnee; const m = Math.max(...S, 1);
    for (let i = 0; i < 52; i++) { const a = i / 52 * TOUR - Math.PI / 2; const k = rebond((t - i * 0.035) / 1); const r = 82 + (S[i] ?? 0) / m * 62 * k + Math.sin(t * 2 + i * 0.5) * 1.5; trait(c, x + 77 * Math.cos(a), y + 77 * Math.sin(a), x + r * Math.cos(a), y + r * Math.sin(a), i < 13 ? '#9ec9ff' : i < 26 ? CREME : i < 39 ? '#ff9d5c' : '#f25f7a', 6); }
    [['janv.', -Math.PI / 2], ['avr.', 0], ['juil.', Math.PI / 2], ['oct.', Math.PI]].forEach(([s, a]) => texte(c, s, x + 163 * Math.cos(a), y + 160 * Math.sin(a) + 5, FI(13, 700), '#dbb5b4')); const a = t * 0.8 - Math.PI / 2; planete(c, x + 66 * Math.cos(a), y + 66 * Math.sin(a), 6, CREME, '#c98f8a');
    texte(c, nb(Math.round(g.km * doux(t / 2))), x, y + 6, FI(34), CREME, 'center', 112); texte(c, `km en ${g.an}`, x, y + 27, FI(14, 700), '#dbb5b4');
    // forme et fatigue se tournent autour
    const K = rebond(t / 1.4); const b = t * 1.1; const mx = Math.max(g.forme, g.fatigue, 1); [[g.forme, '#9ec9ff', '#5b7fc0', b, w - 62], [g.fatigue, '#f25f7a', '#a83360', b + Math.PI, w - 62]].map(([v, co, om, q, X]) => [X + 22 * Math.cos(q), 354 + 6 * Math.sin(q), v, co, om, Math.sin(q)]).sort((p, q) => p[5] - q[5]).forEach(([X, Y, v, co, om]) => { planete(c, X, Y, (13 + 12 * v / mx) * K, co, om); texte(c, v, X, Y + 5, FI(14), '#32142f'); });
    texte(c, g.ecartTexte, 18, 362, FI(28), g.ecart >= 0 ? '#ff9d5c' : '#f25f7a', 'left', 140); texte(c, g.ecartSous, 19, 380, FI(12.5, 700), '#dbb5b4', 'left', 210); texte(c, `Forme ${g.forme}`, w - 116, 352, FI(13, 700), '#9ec9ff', 'right'); texte(c, `Fatigue ${g.fatigue}`, w - 116, 370, FI(13, 700), '#ff8fa3', 'right');
  } },
};

// ---------- 15. Tableau des départs ----------
const BA = (g, t = 600) => `${t} ${g}px 'Barlow Condensed'`; const OV = (g, t = 700) => `${t} ${g}px 'Overpass'`; const LETTRES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** Une rangée de volets : chaque lettre tourne plusieurs fois avant de tomber sur la bonne */
function volets(c, s, x, y, l, h, t, t0, coul, germe = 0) {
  [...s].forEach((fin, i) => {
    const n = 5 + Math.floor(hasard(germe + i) * 6); const k = (t - t0 - i * 0.07) / 0.085; const j = Math.floor(k); const tourne = k > 0 && j < n; const a = k < 0 ? ' ' : j >= n ? fin : LETTRES[Math.floor(hasard(germe + i + j * 7) * 36)];
    const X = x + i * (l + 3); rond(c, X, y, l, h, l * 0.16); c.fillStyle = degrade(c, 0, y, 0, y + h, '#3f4146', '#34363a', '#2a2c2f'); c.fill(); c.save(); c.beginPath(); c.rect(X, y, l, h); c.clip(); const e = tourne ? Math.max(0.15, Math.abs(Math.cos((k - j) * Math.PI))) : 1; c.translate(X + l / 2, y + h / 2); c.scale(1, e); texte(c, a, 0, h * 0.31, BA(h * 0.86), tourne ? '#ffffffb0' : coul); c.restore(); c.fillStyle = '#0e0f10'; c.fillRect(X, y + h / 2 - 0.8, l, 1.6);
  });
}
/** Casier de petits volets : une colonne par valeur */
function casier(c, t, x, y, w, h, n, r, f, coul) { const l = w / n; const e = h / r; for (let i = 0; i < n; i++) { const v = Math.round(borne(f(i / (n - 1), i)) * r); for (let j = 0; j < r; j++) { const k = borne((t - 0.3 - i * 0.04 - j * 0.06) / 0.28); const Y = y + h - (j + 0.5) * e; const hh = (e - 3) * (k < 1 ? Math.max(0.08, Math.abs(Math.cos(k * Math.PI))) : 1); c.fillStyle = j < v && k > 0.5 ? coul(i, j) : '#2c2e31'; rond(c, x + i * l + 1, Y - hh / 2, l - 3, hh, 2.5); c.fill(); if (k >= 1) { c.fillStyle = '#0e0f1066'; c.fillRect(x + i * l + 1, Y - 0.7, l - 3, 1.4); } } } }
const bandeau = (c, a, b, y, w) => { c.fillStyle = '#ffd21f'; c.fillRect(0, y, w, 32); texte(c, a, 16, y + 22, OV(16), '#1b1c1e', 'left', 230); if (b) texte(c, b, w - 16, y + 22, OV(16), '#1b1c1e', 'right', 120); };
const plat = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[−]/g, '-').replace(/[\u202f\u00a0]/g, ' ');
const large = (s, n, droite = true) => (droite ? plat(s).slice(0, n).padStart(n) : plat(s).slice(0, n).padEnd(n));
const tableau = {
  accueil: { h: 336, d: (c, t, w, h, g) => {
    bandeau(c, `Kilomètres en ${g.an}`, g.pct, 4, w); const s = large(String(Math.round(g.km)), 5); const L = (w - 28 - 12) / 5; volets(c, s, 14, 44, L, 88, t, 0.2, '#ffd21f', 3);
    bandeau(c, 'Dernière sortie', g.chiffres[0] ? `${nb(g.chiffres[0].v, g.chiffres[0].d)} ${g.chiffres[0].u}` : '', 142, w); const n = 14; volets(c, large(g.nom.replace(/^(sortie|boucle|montee|montée)\s+(du|de la|de|d')?\s*/i, ''), n, false), 14, 182, (w - 28 - 3 * (n - 1)) / n, 40, t, 0.6, '#fff', 40);
    g.sat.forEach((q, i) => { const X = 14 + i * (w - 20) / 3; texte(c, q.n, X, 246, OV(14), '#c4c7cc', 'left'); const v = plat(q.v).replace(/ (W|KG|KM)$/, '').replace(/\s/g, ''); const m = Math.max(4, v.length); const l = Math.min(26, ((w - 20) / 3 - 10 - 3 * (m - 1)) / m); volets(c, v.padStart(m), X, 254, l, 44, t, 0.9 + i * 0.25, ['#ffd21f', '#6fe0bf', '#fff'][i], 80 + i * 20); }); texte(c, `FTP en watts, poids en kilos`, 14, 322, OV(12.5, 500), '#9a9da3', 'left');
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    const k = g.k(t); const n = 40; const pos = Math.round(k * (n - 1)); casier(c, t, 14, 78, w - 28, h - 88, n, 16, (q) => 0.08 + g.altA(q) * 0.92, (i) => (i === pos ? '#fff' : '#ffd21f'));
    const l = [g.relief, g.mesure !== g.relief ? g.mesure : null].filter(Boolean); l.forEach((s, i) => { const v = large(Math.round(auPoint(s.v, pos / (n - 1))), 4); const X = 14 + i * 190; texte(c, `${s.n}, ${s.u}`, X, 18, OV(14), '#c4c7cc', 'left', 170); volets(c, v, X, 26, 30, 44, 9, 0, i ? '#6fe0bf' : '#ffd21f'); });
  } },
  progres: { h: 336, d: (c, t, w, h, g) => {
    bandeau(c, `${g.ecart >= 0 ? 'Avance' : 'Retard'} sur ${g.an - 1}`, 'km', 4, w); const s = `${g.ecart >= 0 ? '+' : '-'}${Math.abs(g.ecart)}`; const n = Math.max(5, s.length); volets(c, s.padStart(n), 14, 44, (w - 28 - 3 * (n - 1)) / n, 76, t, 0.2, g.ecart >= 0 ? '#6fe0bf' : '#ffd21f', 7);
    bandeau(c, 'Kilomètres par semaine', `record ${g.sem[g.iMax]}`, 130, w); const on = Math.floor(t * 2.2) % g.sem.length; casier(c, t, 14, 170, w - 28, 92, g.sem.length, 9, (q, i) => g.sem[i] / g.semMax, (i) => (i === g.iMax ? '#ffd21f' : t > 3 && i === on ? '#6fe0bf' : '#e9eaec'));
    [['Forme', g.forme], ['Fatigue', g.fatigue], ['Fraîcheur', g.fraicheur]].forEach(([q, v], i) => { const X = 14 + i * 126; texte(c, q, X, 282, OV(14), '#c4c7cc', 'left'); volets(c, large(nb(v), 4), X, 290, 25, 40, t, 0.6 + i * 0.3, ['#ffd21f', '#fff', '#6fe0bf'][i], 60 + i * 9); });
  } },
};

export const SCENES_3 = { radar, hologramme, liquide, orbite, tableau };
