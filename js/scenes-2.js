// Scènes animées des styles 6 à 10 : Compteur, Relief, Paddock, Titane, Plan technique.
import {
  borne, melange, doux, glisse, rebond, hasard, TOUR, nb, disque, cercle, rond, trait, texte, suivre, aire, voile, degrade, teinte, auPoint, traceVu, couche,
} from './scenes-outils.js';

const compte = (x, t) => (typeof x.v === 'number' ? nb(x.v * doux((t - 0.2) / 1.6), x.d) : x.v);
const signe = (v) => `${v > 0 ? '+' : ''}${nb(v)}`;

// ---------- 6. Compteur : cristaux liquides, tous les segments s'allument puis les mesures ----------
const LCD = '#14170f';
const PLEX = (g, t = 600) => `${t} ${g}px 'IBM Plex Sans Condensed'`;
/** Chiffres à 7 segments, avec les segments éteints en filigrane */
function sept(c, s, x, y, g, t, al = 'right', max = 0) {
  // la police n'a que des chiffres : 3 h 21 -> 3:21, espaces des milliers retirés
  const net = String(s).replace(/\s*h\s*/, ':').replace(/[\s\u202f\u00a0]/g, '').replace(',', '.').replace('−', '-');
  const p = `700 ${g}px 'DSEG7 Classic'`;
  texte(c, net.replace(/\d/g, '8'), x, y, p, voile(LCD, 0.08), al, max);
  texte(c, t < 0.5 ? net.replace(/\d/g, '8') : net, x, y, p, LCD, al, max);
}
const saccade = (t) => Math.floor(t * 9) / 9; // l'écran se rafraîchit par à-coups
const cadreLcd = (c, w, h) => { c.fillStyle = '#c9d1bd'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(20,23,15,.035)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1); };
const filet = (c, x0, y0, x1, y1) => trait(c, x0, y0, x1, y1, LCD, 2);
function pixels(c, t, x, y, w, h, n, r, hauteur, rouge) {
  const l = w / n; const e = h / r;
  for (let i = 0; i < n; i++) { const v = Math.max(1, Math.round(hauteur(i) * r)); for (let j = 0; j < r; j++) { const on = j < v && t > 0.4 + i * 0.03 + j * 0.05; c.fillStyle = on ? (rouge(i, j, v) ? '#e2401b' : LCD) : voile(LCD, 0.07); c.fillRect(x + i * l + 0.8, y + h - (j + 1) * e + 0.8, l - 1.6, e - 1.6); } }
}
const compteur = {
  accueil: { h: 336, d: (c, t, w, h, g) => {
    cadreLcd(c, w, h); const s = saccade(t); const v = (x) => x * doux((s - 0.5) / 1.6);
    texte(c, `KM ${g.an}`, 18, 28, PLEX(16), LCD, 'left'); texte(c, g.pct ? g.butTexte : '', w - 18, 28, PLEX(15, 500), LCD, 'right', 210);
    sept(c, nb(Math.round(v(g.km))), w - 18, 118, 78, t, 'right', w - 36);
    // barre d'avancement par pavés, le pavé suivant clignote
    const N = 30; for (let i = 0; i < N; i++) { const on = i < Math.floor(g.partRonde * N * doux((s - 0.4) / 1.8)); const cl = t > 2.4 && i === Math.floor(g.partRonde * N) && Math.floor(t * 2) % 2; c.fillStyle = on || cl ? LCD : voile(LCD, 0.09); c.fillRect(18 + i * (w - 36) / N, 132, (w - 36) / N - 2.5, 13); }
    filet(c, 0, 158, w, 158); filet(c, 0, 240, w, 240); filet(c, w / 3, 158, w / 3, 240); filet(c, w * 2 / 3, 158, w * 2 / 3, 240);
    g.sat.forEach((q, i) => { const [a, ...u] = q.v.split(' '); texte(c, `${q.n}${u.length && !q.v.includes('/') ? `, ${u.join(' ')}` : ''}`, 12 + i * w / 3, 180, PLEX(14), LCD, 'left', w / 3 - 20); if (/^[\d,.]+$/.test(a) && !q.v.includes('/')) sept(c, a, (i + 1) * w / 3 - 12, 226, 32, t - 0.1 * i, 'right', w / 3 - 24); else texte(c, q.v, (i + 1) * w / 3 - 12, 224, PLEX(28), LCD, 'right', w / 3 - 24); });
    texte(c, 'Km par semaine', 18, 260, PLEX(14), LCD, 'left'); texte(c, String(g.sem[g.iMax]), w - 18, 260, PLEX(14), LCD, 'right');
    pixels(c, t, 18, 266, w - 36, 62, g.sem.length * 3, 8, (i) => (i % 3 === 2 ? 0 : g.sem[Math.floor(i / 3)] / g.semMax), (i, j, m) => i % 3 !== 2 && Math.floor(i / 3) === g.iMax && j === m - 1);
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    cadreLcd(c, w, h); const k = Math.floor(g.k(t) * 59.99) / 59; const l = g.series.slice(0, 3); const p = w / l.length;
    l.forEach((s, i) => { texte(c, `${s.n}, ${s.u}`, i * p + 12, 26, PLEX(14), LCD, 'left', p - 20); sept(c, nb(auPoint(s.v, k), 0), (i + 1) * p - 14, 78, Math.min(44, p * 0.3), t - i * 0.1, 'right', p - 26); if (i) filet(c, i * p, 0, i * p, 94); });
    filet(c, 0, 94, w, 94); texte(c, `${g.relief.n} ${g.reliefTexte(k)}`, 14, 116, PLEX(15), LCD, 'left'); texte(c, g.kmTexte(k), w - 14, 116, PLEX(15), LCD, 'right');
    const col = Math.round(k * 59); const vu = traceVu(t); pixels(c, 9, 10, 124, w - 20, h - 134, 60, 18, (i) => (i / 59 <= vu ? 0.06 + g.altA(i / 59) * 0.94 : 0), (i) => i === col && Math.floor(t * 4) % 4 !== 3);
  } },
  progres: { h: 320, d: (c, t, w, h, g) => {
    cadreLcd(c, w, h); const s = saccade(t); texte(c, g.ecart >= 0 ? `DEVANT ${g.an - 1}, KM` : `DERRIÈRE ${g.an - 1}, KM`, 18, 28, PLEX(16), LCD, 'left'); sept(c, nb(Math.round(Math.abs(g.ecart) * doux((s - 0.5) / 1.6))), w - 18, 92, 54, t, 'right', 220);
    // flèche qui clignote : devant ou derrière l'an passé
    if (Math.floor(t * 2) % 2) { c.fillStyle = LCD; c.beginPath(); const u = g.ecart >= 0 ? 1 : -1; c.moveTo(48, 66 - 22 * u); c.lineTo(72, 66 + 8 * u); c.lineTo(24, 66 + 8 * u); c.fill(); c.fillRect(40, u > 0 ? 74 : 38, 16, 18); }
    filet(c, 0, 108, w, 108); [['Forme', g.forme], ['Fatigue', g.fatigue], ['Fraîcheur', g.fraicheur]].forEach(([n, v], i) => { texte(c, n, i * w / 3 + 12, 128, PLEX(14), LCD, 'left'); sept(c, nb(Math.round(v * doux((s - 0.4) / 1.6))), (i + 1) * w / 3 - 14, 168, 30, t, 'right', w / 3 - 26); if (i) filet(c, i * w / 3, 108, i * w / 3, 182); }); filet(c, 0, 182, w, 182);
    texte(c, 'Km par semaine', 18, 202, PLEX(14), LCD, 'left'); const on = Math.floor(t * 4) % g.sem.length; pixels(c, t, 18, 208, w - 36, 84, g.sem.length, 10, (i) => g.sem[i] / g.semMax, (i, j, m) => j === m - 1 && (i === g.iMax || (t > 3 && i === on)));
    g.sem.forEach((v, i) => texte(c, v, 18 + (i + 0.5) * (w - 36) / g.sem.length, 312, PLEX(14), LCD));
  } },
};

// ---------- 7. Relief : le soleil se lève derrière le profil de la sortie ----------
const RHD = (g, t = 800) => `${t} ${g}px 'Red Hat Display'`; const RHT = (g, t = 700) => `${t} ${g}px 'Red Hat Text'`;
// montagnes du décor (dessin, pas des données)
const crete = (u) => 0.5 + 0.26 * Math.sin(u * 0.61) + 0.16 * Math.sin(u * 1.37 + 1) + 0.09 * Math.sin(u * 3.1 + 2) + 0.05 * Math.sin(u * 6.3);
function paysage(c, t, w, h, haut, bas, plans) {
  const j = glisse(t / 3.2); c.fillStyle = degrade(c, 0, 0, 0, h, teinte('#150f2e', haut, j), teinte('#3a2558', bas, j)); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { c.globalAlpha = (1 - j) * (0.4 + 0.6 * hasard(i + 3)); disque(c, hasard(i) * w, hasard(i + 90) * h * 0.6, 1.3, '#fff'); } c.globalAlpha = 1;
  const sy = melange(h * 0.8, h * 0.3, doux(t / 3.4)); for (let i = 4; i > 0; i--) disque(c, w * 0.76, sy, 33 + i * (13 + 2.5 * Math.sin(t * 1.3)), '#ffdfa81c'); disque(c, w * 0.76, sy, 33, '#fff0cf');
  const nuage = (x, y, s) => { c.globalAlpha = 0.2; [[0, 0, 17], [20, -8, 21], [42, 0, 18], [22, 6, 20]].forEach(([dx, dy, r]) => { c.beginPath(); c.ellipse(x + dx * s, y + dy * s * 0.5, r * s * 1.3, r * s * 0.55, 0, 0, TOUR); c.fillStyle = '#fff3e6'; c.fill(); }); c.globalAlpha = 1; };
  nuage(((t * 9 + 40) % 520) - 90, h * 0.36, 0.9); nuage(((t * 6 + 330) % 520) - 90, h * 0.22, 0.7);
  plans.forEach(([amp, base, dec, coul, v], n) => { const m = (1 - doux((t - 0.1 * n) / 1.6)) * 90; aire(c, (k) => base * h + m - crete(k * 9 + dec + t * v) * amp, w, h, coul, 1, 80); });
}
/** Le premier plan est le vrai relief de la sortie */
function solSortie(c, t, w, h, g, base, amp, k, mode) {
  const y = (q) => base + (1 - doux((t - 0.2) / 1.5)) * 130 - g.altA(q) * amp; aire(c, y, w, h, '#2b1e4f'); suivre(c, (q) => [q * w, y(q)], 0, mode === 'curseur' ? 1 : Math.max(0.001, k), '#ffc27a', 3.5); const x = k * w;
  if (mode === 'curseur') { c.fillStyle = '#ffffffaa'; c.fillRect(x - 0.8, y(k), 1.6, h); }
  disque(c, x, y(k), 9 + 2 * Math.sin(t * 5), '#ffc27a66'); disque(c, x, y(k), 6, '#fff'); disque(c, x, y(k), 3.6, '#e8735a'); return y;
}
const relief = {
  accueil: { h: 346, d: (c, t, w, h, g) => {
    paysage(c, t, w, h, '#4a2c74', '#ff9f6b', [[70, 0.74, 3, '#b4567b', 0.06], [84, 0.86, 0, '#7a3f7c', 0.12]]); solSortie(c, t, w, h, g, h - 66, 84, g.k(t));
    texte(c, nb(Math.round(g.km * doux(t / 1.8))), 20, 70, RHD(58, 900), '#fff7ee', 'left', 210); texte(c, g.kmLong, 21, 94, RHT(15), '#ffe3cf', 'left', 240);
    texte(c, g.nom, 20, h - 34, RHD(19), '#fff7ee', 'left', 200); texte(c, g.chiffres.map((x) => `${compte(x, t)} ${x.u}`.trim()).join('  '), 20, h - 13, RHT(14.5), '#ffc27a', 'left', 200);
    g.sat.slice(0, 1).concat(g.sat[2]).forEach((s, i) => { const x = w - 100 + i * 82; texte(c, s.n, x, h - 34, RHT(13), '#ffe3cf', 'right'); texte(c, s.v, x, h - 13, RHD(16), '#fff7ee', 'right', 76); });
  } },
  sortie: { h: 270, d: (c, t, w, h, g) => {
    paysage(c, t, w, h, '#4a2c74', '#ff9f6b', [[80, 0.8, 4, '#b4567b', 0.09]]); const k = g.k(t); const y = solSortie(c, t, w, h, g, h - 26, h - 140, k, 'curseur'); const x = borne(k * w, 60, w - 60);
    texte(c, g.reliefTexte(k), x, Math.max(26, y(k) - 38), RHD(23, 900), '#fff'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), x, Math.max(46, y(k) - 17), RHT(16), '#ffe3cf'); texte(c, g.kmTexte(k), w - 14, h - 10, RHT(14), '#ffc27a', 'right');
  } },
  progres: { h: 330, d: (c, t, w, h, g) => {
    paysage(c, t, w, h, '#24406e', '#ffb98a', [[70, 0.7, 5, '#7f86b5', 0.07]]); texte(c, g.ecartTexte, 20, 66, RHD(50, 900), '#fff7ee', 'left', 250); texte(c, g.ecartSous, 21, 90, RHT(15), '#ffe3cf', 'left', 260);
    // douze mois : une chaîne de sommets, l'an passé derrière
    const p = (w - 20) / 12; const mont = (m, coul, d) => m.forEach((v, i) => { const k = rebond((t - d - i * 0.07) / 1.1); const hh = v / g.mMax * 150 * k; if (hh < 1) return; const x = 10 + (i + 0.5) * p; c.beginPath(); c.moveTo(x - p * 0.95, h - 26); c.quadraticCurveTo(x - p * 0.3, h - 26 - hh * 0.55, x, h - 26 - hh); c.quadraticCurveTo(x + p * 0.3, h - 26 - hh * 0.55, x + p * 0.95, h - 26); c.fillStyle = coul; c.fill(); });
    mont(g.M25, 'rgba(107,63,125,.75)', 0.2); mont(g.M26, '#2b1e4f', 0.5);
    g.M26.forEach((v, i) => { const k = doux((t - 1.2 - i * 0.07) / 0.6); const hh = v / g.mMax * 150; if (hh < 24) return; const x = 10 + (i + 0.5) * p; c.globalAlpha = k; c.beginPath(); c.moveTo(x, h - 26 - hh); c.lineTo(x - 4.6, h - 14 - hh); c.lineTo(x, h - 17 - hh); c.lineTo(x + 4.6, h - 14 - hh); c.fillStyle = '#ffc27a'; c.fill(); c.globalAlpha = 1; });
    c.fillStyle = '#2b1e4f'; c.fillRect(0, h - 27, w, 27); [...'JFMAMJJASOND'].forEach((l, i) => texte(c, l, 10 + (i + 0.5) * p, h - 9, RHT(13), '#ffe3cf'));
  } },
};

// ---------- 8. Paddock : feux de départ, damier au vent, télémétrie ----------
const AB = (g) => `400 ${g}px 'Archivo Black'`; const AR = (g, t = 700) => `${t} ${g}px 'Archivo'`;
const ROUGE = '#e4002b'; const VIOLET = '#5f2bd9'; const VERT = '#00a651'; const NOIR = '#0c0d10';
const incline = (c, x, y, w, h, d, coul) => { c.beginPath(); c.moveTo(x + d, y); c.lineTo(x + w + d, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); c.fillStyle = coul; c.fill(); };
function damier(c, t, x, y, w, h) { const nx = 14; const ny = 6; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const f = (a, b) => [x + a / nx * w, y + b / ny * h + Math.sin(a * 0.7 - t * 4) * 6 * a / nx]; c.beginPath(); c.moveTo(...f(i, j)); c.lineTo(...f(i + 1.03, j)); c.lineTo(...f(i + 1.03, j + 1.03)); c.lineTo(...f(i, j + 1.03)); const o = 0.5 + 0.5 * Math.sin(i * 0.7 - t * 4); c.fillStyle = (i + j) % 2 ? teinte('#0c0d10', '#3a3d44', o) : teinte('#ffffff', '#cfd3da', 1 - o); c.fill(); } }
const paddock = {
  accueil: { h: 332, d: (c, t, w, h, g) => {
    c.fillStyle = '#f0f1f3'; c.fillRect(0, 0, w, h); damier(c, t, w - 172, 14, 158, 84);
    // cinq feux rouges s'allument, puis s'éteignent : c'est parti
    rond(c, 16, 14, 184, 44, 10); c.fillStyle = NOIR; c.fill(); for (let i = 0; i < 5; i++) { const f = t % 9; const on = f > 0.15 + i * 0.18 && f < 1.35; disque(c, 38 + i * 35, 36, 13, on ? '#ff2a1c' : f >= 1.35 && f < 3 ? '#12c76a' : '#2a2c33'); if (on) disque(c, 38 + i * 35, 36, 18, 'rgba(255,42,28,.3)'); }
    const x = melange(-420, 0, doux((t - 1.2) / 0.8)); incline(c, x - 40, 110, w - 40, 96, 26, ROUGE); incline(c, x + w - 72, 110, 16, 96, 26, NOIR); incline(c, x + w - 48, 110, 8, 96, 26, NOIR);
    c.save(); c.translate(x, 0); texte(c, nb(Math.round(g.km * doux((t - 1.3) / 1.4))), 22, 172, AB(58), '#fff', 'left', 250); texte(c, g.kmLong, 24, 195, AR(15), '#fff', 'left', 290); c.restore();
    // un éclair le long de la bande
    const b = ((t - 2.6) % 3.4); if (t > 2.6 && b < 0.6) { c.save(); c.beginPath(); c.rect(0, 110, w, 96); c.clip(); incline(c, melange(-60, w + 40, b / 0.6), 110, 34, 96, 26, 'rgba(255,255,255,.5)'); c.restore(); }
    g.sat.forEach((s, i) => { const k = doux((t - 1.6 - i * 0.12) / 0.6); const y = 218 + i * 37; const X = (1 - k) * -300; incline(c, X + 14, y, w - 40, 32, 9, '#fff'); incline(c, X + 14, y, 44, 32, 9, [VIOLET, VERT, NOIR][i]); texte(c, i + 1, X + 40, y + 23, AB(19), '#fff'); texte(c, s.n, X + 78, y + 22, AR(17), NOIR, 'left', 90); const L = 90; c.fillStyle = '#dfe1e6'; c.fillRect(X + 160, y + 13, L, 7); c.fillStyle = [VIOLET, VERT, NOIR][i]; c.fillRect(X + 160, y + 13, L * s.part * doux((t - 2 - i * 0.12) / 1), 7); texte(c, s.v, X + w - 36, y + 23, AB(17), NOIR, 'right', 96); });
  } },
  sortie: { h: 270, d: (c, t, w, h, g) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const k = g.k(t); const l = g.series.slice(0, 4); const H = (h - 26) / l.length; const cs = [ROUGE, VIOLET, VERT, NOIR];
    for (let i = 0; i <= 10; i++) trait(c, i * w / 10, 22, i * w / 10, h, '#e6e8ec', 1); texte(c, 'Télémétrie', 14, 17, AB(14), NOIR, 'left'); texte(c, g.kmTexte(k), w - 14, 17, AR(14), NOIR, 'right');
    l.forEach((s, i) => { const y0 = 24 + i * H; const y = (q) => y0 + H - 5 - (auPoint(s.v, q) - s.min) / (s.max - s.min || 1) * (H - 26); trait(c, 0, y0 + H, w, y0 + H, '#d3d6dc', 1); aire(c, y, w, y0 + H, voile(cs[i], 0.12), traceVu(t)); suivre(c, (q) => [q * w, y(q)], 0, traceVu(t), cs[i], 2.4); c.fillStyle = 'rgba(255,255,255,.86)'; c.fillRect(0, y0 + 2, 178, 18); incline(c, 8, y0 + 4, 7, 14, 3, cs[i]); texte(c, s.n, 24, y0 + 16, AR(13), NOIR, 'left'); texte(c, `${nb(auPoint(s.v, k), s.d)} ${s.u}`, 172, y0 + 17, AB(15), cs[i], 'right'); if (k <= traceVu(t) + 0.01 || t > 3) disque(c, k * w, y(k), 5, cs[i]); });
    trait(c, k * w, 22, k * w, h, NOIR, 1.5);
  } },
  progres: { h: 326, d: (c, t, w, h, g) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const x = melange(-420, 0, doux((t - 0.1) / 0.6)); incline(c, x - 20, 10, 262, 78, 22, g.ecart >= 0 ? VERT : ROUGE); incline(c, x + 250, 10, 12, 78, 22, NOIR); incline(c, x + 270, 10, 6, 78, 22, NOIR);
    c.save(); c.translate(x, 0); texte(c, g.ecartTexte, 18, 58, AB(38), '#fff', 'left', 222); texte(c, g.ecartSous, 19, 79, AR(13), '#fff', 'left', 220); c.restore(); texte(c, 'fraîcheur', w - 16, 34, AR(13), NOIR, 'right'); texte(c, signe(g.fraicheur), w - 16, 66, AB(30), NOIR, 'right');
    const m = [...g.sem].sort((a, b) => b - a); const p = (w - 40) / g.sem.length; const b = Math.floor(t * 3) % g.sem.length;
    g.sem.forEach((v, i) => { const k = rebond((t - 0.5 - i * 0.06) / 0.8) * (1 + 0.03 * Math.sin(t * 5 + i * 1.4)); const hh = Math.max(3, v / g.semMax * 164 * k); const rang = m.indexOf(v); incline(c, 12 + i * p, h - 28 - hh, p - 9, hh, hh * 0.13, rang === 0 ? VIOLET : rang < 3 ? VERT : t > 3 && b === i ? '#ff5b77' : ROUGE); texte(c, v, 12 + i * p + p / 2 - 4, h - 9, AR(14), NOIR); });
    texte(c, 'Violet : meilleure semaine. Vert : les deux suivantes.', 14, 112, AR(12.5, 500), '#4a4d55', 'left', w - 28);
  } },
};

// ---------- 9. Titane : lumière qui tourne sur le métal usiné, pistons ----------
const MA = (g, t = 800) => `${t} ${g}px 'Manrope'`; const ACIER = '#23272d'; const BLEU_T = '#0a5cff';
const conique = (c, x, y, a) => { const q = c.createConicGradient(a, x, y); ['#fbfcfd', '#b9c0c8', '#f3f5f6', '#aab1ba', '#fafbfc', '#bdc4cb', '#fbfcfd'].forEach((co, i) => q.addColorStop(i / 6, co)); return q; };
function plaqueT(c, x, y, w, h, r, t) { couche(c, `ombreT${r}`, x - 24, y - 24, w + 48, h + 48, (q) => { q.shadowColor = 'rgba(35,39,45,.3)'; q.shadowBlur = 14; q.shadowOffsetY = 6; rond(q, 24, 24, w, h, r); q.fillStyle = '#d3d7dc'; q.fill(); }); c.save(); rond(c, x, y, w, h, r); const k = Math.sin(t * 0.7) * 60; c.fillStyle = degrade(c, x + k, y, x + w - k, y + h, '#f7f8f9', '#d3d7dc', '#eef0f2', '#c4c9cf'); c.fill(); c.restore(); rond(c, x + 1, y + 1, w - 2, h - 2, r - 1); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1.4; c.stroke(); }
function disqueT(c, x, y, r, a, s = 1) { if (r * s <= 1) return; c.save(); c.translate(x, y); c.scale(s, s); const e = r + 26; couche(c, 'ombreD', -e, -e, 2 * e, 2 * e, (q) => { q.shadowColor = 'rgba(35,39,45,.35)'; q.shadowBlur = 16; q.shadowOffsetY = 7; disque(q, e, e, r - 0.5, '#c4c9cf'); }); c.rotate(a); couche(c, 'metal', -r - 1, -r - 1, 2 * r + 2, 2 * r + 2, (q) => disque(q, r + 1, r + 1, r, conique(q, r + 1, r + 1, 0))); c.restore(); for (let i = 1; i < 6; i++) cercle(c, x, y, r * s * (1 - i * 0.045), 'rgba(35,39,45,.08)', 1); cercle(c, x, y, r * s - 1, 'rgba(255,255,255,.9)', 1.5); }
const vis = (c, x, y, a) => { disque(c, x, y, 5.5, '#aeb5bd'); cercle(c, x, y, 5.5, '#8d959e', 1); trait(c, x - 3.6 * Math.cos(a), y - 3.6 * Math.sin(a), x + 3.6 * Math.cos(a), y + 3.6 * Math.sin(a), '#5c646d', 1.6); };
const creux = (c, x, y, w, h, r) => { rond(c, x, y, w, h, r); c.fillStyle = degrade(c, 0, y, 0, y + h, '#a4abb4', '#c9ced4', '#dfe2e6'); c.fill(); };
const titane = {
  accueil: { h: 336, d: (c, t, w, h, g) => {
    plaqueT(c, 14, 6, w - 28, h - 14, 26, t); [[32, 24], [w - 32, 24], [32, h - 26], [w - 32, h - 26]].forEach(([x, y], i) => vis(c, x, y, doux((t - 0.3) / 1.4) * 9 + i));
    const x = 142; const y = 122; const s = rebond(t / 1.1); creux(c, x - 104, y - 104, 208, 208, 104); const K = doux((t - 0.4) / 1.7);
    c.lineCap = 'round'; c.beginPath(); c.arc(x, y, 96, -Math.PI / 2, -Math.PI / 2 + TOUR * Math.max(0.001, g.partRonde * K)); c.strokeStyle = BLEU_T; c.lineWidth = 9; c.stroke(); disqueT(c, x, y, 86, t * 0.6, s);
    if (s > 0.6) { texte(c, nb(Math.round(g.km * K)), x, y + 10, MA(43), ACIER, 'center', 144); texte(c, g.kmCourt, x, y + 34, MA(15, 600), '#4d555f', 'center', 130); }
    g.sat.forEach((q, i) => { const Y = 42 + i * 58; creux(c, 262, Y, w - 292, 46, 14); c.save(); rond(c, 262, Y, w - 292, 46, 14); c.clip(); const X = (1 - doux((t - 0.4 - i * 0.14) / 0.7)) * -120; texte(c, q.n, 272 + X, Y + 18, MA(12.5, 600), '#3d444d', 'left', 80); texte(c, q.v, 272 + X, Y + 37, MA(16), ACIER, 'left', w - 312); c.restore(); });
    const p = (w - 84) / g.sem.length; g.sem.forEach((v, i) => { const X = 42 + i * p; creux(c, X + 2, 242, p - 4, 66, 8); const hh = borne(v / g.semMax * 60 * rebond((t - 0.6 - i * 0.07) / 1.1) * (1 + 0.03 * Math.sin(t * 2.2 + i * 0.8)), 8, 62); rond(c, X + 4, 306 - hh, p - 8, hh, 6); c.fillStyle = i === g.iMax ? BLEU_T : degrade(c, X, 0, X + p, 0, '#fff', '#99a1ab', '#f1f3f5'); c.fill(); });
  } },
  sortie: { h: 256, d: (c, t, w, h, g) => {
    plaqueT(c, 14, 6, w - 28, h - 14, 26, t); const y = (k) => h - 40 - g.altA(k) * (h - 138) * doux(t / 1.7); const X = (k) => 34 + k * (w - 68);
    c.save(); rond(c, 28, 78, w - 56, h - 106, 16); c.clip(); creux(c, 28, 78, w - 56, h - 106, 16); aire(c, y, w - 68, h, degrade(c, Math.sin(t * 0.8) * 80, 0, w, h, '#ffffff', '#b4bbc3', '#f0f2f4', '#a9b0b9'), 1, 119, 34); c.restore();
    suivre(c, (k) => [X(k), y(k)], 0, traceVu(t), BLEU_T, 3.5); const k = g.k(t); const x = X(k); trait(c, x, 84, x, h - 34, 'rgba(35,39,45,.5)', 1.5); disqueT(c, x, y(k), 13, t * 3); disque(c, x, y(k), 4, BLEU_T);
    texte(c, g.reliefTexte(k), 34, 52, MA(29), ACIER, 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 34, 52, MA(29), BLEU_T, 'right'); texte(c, g.kmTexte(k), 35, 70, MA(13, 600), '#4d555f', 'left');
  } },
  progres: { h: 326, d: (c, t, w, h, g) => {
    plaqueT(c, 14, 6, w - 28, 86, 24, t); texte(c, g.ecartTexte, 32, 54, MA(40), g.ecart >= 0 ? BLEU_T : ACIER, 'left', 210); texte(c, g.ecartSous, 33, 76, MA(13, 600), '#4d555f', 'left', 230);
    disqueT(c, w - 66, 49, 34, t * 0.8, rebond(t / 1)); texte(c, signe(g.fraicheur), w - 66, 57, MA(22), ACIER); texte(c, 'fraîcheur', w - 108, 54, MA(12, 600), '#4d555f', 'right');
    plaqueT(c, 14, 102, w - 28, h - 110, 24, t + 2); const p = (w - 60) / g.sem.length; const H = h - 166;
    g.sem.forEach((v, i) => { const x = 30 + i * p; creux(c, x + 2, 116, p - 4, H, 10); const hh = borne(v / g.semMax * (H - 6) * rebond((t - 0.5 - i * 0.08) / 1.1) * (1 + 0.022 * Math.sin(t * 2.2 + i * 0.8)), 16, H - 2); rond(c, x + 4, 114 + H - hh, p - 8, hh, 8); c.fillStyle = i === g.iMax ? degrade(c, x, 0, x + p, 0, '#6b9dff', BLEU_T, '#4a86ff') : degrade(c, x, 0, x + p, 0, '#fdfdfe', '#929aa5', '#f1f3f5'); c.fill(); trait(c, x + 9, 122 + H - hh, x + p - 9, 122 + H - hh, 'rgba(35,39,45,.35)', 2); texte(c, v, x + p / 2, h - 24, MA(14), ACIER); });
  } },
};

// ---------- 10. Plan technique : la planche se dessine au traceur ----------
const MO = (g, t = 500) => `${t} ${g}px 'IBM Plex Mono'`; const IS = (g, t = 600) => `${t} ${g}px 'Instrument Sans'`; const JAUNE = '#ffe14a'; const PALE = '#a9c4ff';
function papier(c, w, h) { c.fillStyle = '#0f3fa8'; c.fillRect(0, 0, w, h); for (let i = 0; i * 13 < w; i++) trait(c, i * 13, 0, i * 13, h, i % 5 ? 'rgba(169,196,255,.09)' : 'rgba(169,196,255,.2)', 1); for (let i = 0; i * 13 < h; i++) trait(c, 0, i * 13, w, i * 13, i % 5 ? 'rgba(169,196,255,.09)' : 'rgba(169,196,255,.2)', 1); }
/** Texte tapé lettre à lettre */
const tape = (c, s, x, y, police, coul, al, t, d, max) => texte(c, String(s).slice(0, Math.floor(borne((t - d) * 26 / String(s).length) * String(s).length)), x, y, police, coul, al, max);
/** Cote : trait à deux flèches et valeur */
function cote(c, x0, y0, x1, y1, s, t, d) { const k = glisse((t - d) / 0.8); if (k <= 0) return; const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2; const X = (q) => melange(mx, q, k); const Y = (q) => melange(my, q, k); trait(c, X(x0), Y(y0), X(x1), Y(y1), JAUNE, 1.3); const v = Math.abs(x1 - x0) < 1; for (const [x, y, e] of [[X(x0), Y(y0), 1], [X(x1), Y(y1), -1]]) { c.beginPath(); c.moveTo(x, y); if (v) { c.lineTo(x - 3.5, y + 8 * e); c.lineTo(x + 3.5, y + 8 * e); } else { c.lineTo(x + 8 * e, y - 3.5); c.lineTo(x + 8 * e, y + 3.5); } c.fillStyle = JAUNE; c.fill(); } c.save(); c.globalAlpha = k; c.translate(mx, my); if (v) c.rotate(-Math.PI / 2); c.font = MO(13, 600); const l = c.measureText(s).width; c.fillStyle = '#0f3fa8'; c.fillRect(-l / 2 - 5, -8, l + 10, 16); texte(c, s, 0, 4.5, MO(13, 600), JAUNE); c.restore(); }
const viseur = (c, x, y, w, h) => { c.setLineDash([7, 5]); trait(c, 0, y, w, y, voile(JAUNE, 0.5), 1.1); trait(c, x, 0, x, h, voile(JAUNE, 0.5), 1.1); c.setLineDash([]); cercle(c, x, y, 8, JAUNE, 2.2); disque(c, x, y, 2.4, JAUNE); };
const hachures = (c, t, w, h) => { for (let i = -h; i < w + h; i += 8) trait(c, i + (t * 5) % 8, h, i + h + (t * 5) % 8, 0, 'rgba(169,196,255,.45)', 1); };
const plan = {
  accueil: { h: 336, d: (c, t, w, h, g) => {
    papier(c, w, h); const f0 = g.cadre(w - 96, 188, 10); const f = (k) => { const p = f0(k); return [p[0] + 58, p[1] + 24]; };
    suivre(c, f, 0, 1, 'rgba(255,255,255,.16)', 1.2); suivre(c, f, 0, traceVu(t), '#fff', 2.8); const k = g.k(t); const p = f(k); c.save(); c.beginPath(); c.rect(12, 8, w - 24, 216); c.clip(); viseur(c, p[0], p[1], w, 224); c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.strokeRect(12, 8, w - 24, 216); if (g.distanceKm) cote(c, 58, 212, w - 38, 212, `${nb(g.distanceKm, 1)} km`, t, 2.2); if (g.series.length) cote(c, 32, 34, 32, 200, g.relief?.cle === 'altitude' ? `${nb(Math.round(g.relief.max - g.relief.min))} m` : '', t, 2.4);
    c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.strokeRect(12, 232, w - 24, 96); trait(c, 176, 232, 176, 328, '#fff', 1.4); tape(c, `Km ${g.an}`, 24, 252, MO(13), PALE, 'left', t, 0.2); texte(c, nb(Math.round(g.km * doux(t / 1.8))), 24, 292, IS(40), '#fff', 'left', 142); tape(c, g.pct ? `${g.pct} · ${g.butTexte}` : '', 24, 316, MO(12), JAUNE, 'left', t, 0.8, 146);
    g.sat.forEach((s, i) => { const y = 232 + i * 32; if (i) trait(c, 176, y, w - 12, y, 'rgba(255,255,255,.5)', 1); tape(c, s.n, 188, y + 21, MO(13), PALE, 'left', t, 0.4 + i * 0.2); tape(c, s.v, w - 24, y + 22, IS(17), '#fff', 'right', t, 0.7 + i * 0.2, 120); });
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    papier(c, w, h); const X = (k) => 44 + k * (w - 60); const y = (k) => h - 44 - g.altA(k) * (h - 128);
    c.save(); c.beginPath(); const vu = traceVu(t); c.moveTo(X(0), h - 44); for (let i = 0; i <= 119; i++) c.lineTo(X(i / 119 * vu), y(i / 119 * vu)); c.lineTo(X(vu), h - 44); c.clip(); hachures(c, t, w, h); c.restore(); suivre(c, (k) => [X(k), y(k)], 0, vu, '#fff', 2.8); trait(c, 44, h - 44, w - 16, h - 44, '#fff', 1.6); trait(c, 44, 66, 44, h - 44, '#fff', 1.6);
    const k = g.k(t); c.save(); c.beginPath(); c.rect(44, 62, w - 60, h - 106); c.clip(); viseur(c, X(k), y(k), w, h - 44); c.restore();
    if (g.distanceKm) cote(c, 44, h - 18, w - 16, h - 18, `${nb(g.distanceKm, 1)} km`, t, 2.2); if (g.relief) cote(c, 22, 84, 22, h - 44, `${nb(Math.round(g.relief.max - g.relief.min))} ${g.relief.u}`, t, 2.4);
    texte(c, g.reliefTexte(k), 44, 40, IS(29), '#fff', 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 16, 40, IS(29), JAUNE, 'right'); texte(c, g.kmTexte(k), 45, 58, MO(13), PALE, 'left');
  } },
  progres: { h: 326, d: (c, t, w, h, g) => {
    papier(c, w, h); texte(c, g.ecartTexte, 18, 52, IS(44), '#fff', 'left', 240); tape(c, g.ecartSous, 19, 74, MO(12.5), JAUNE, 'left', t, 0.4, 250); tape(c, 'Fraîcheur', w - 18, 28, MO(12.5), PALE, 'right', t, 0.4); texte(c, signe(g.fraicheur), w - 18, 60, IS(28), '#fff', 'right');
    const p = (w - 66) / g.sem.length; const b = h - 34; const H = b - 112;
    g.sem.forEach((v, i) => { const k = glisse((t - 0.5 - i * 0.12) / 0.8); const hh = Math.max(2, v / g.semMax * H); const x = 48 + i * p; const l = p - 8; if (k <= 0) return; c.save(); c.beginPath(); c.rect(x, b - hh * k, l, hh * k); c.clip(); if (i === g.iMax) { c.fillStyle = voile(JAUNE, 0.9); c.fillRect(x, b - hh, l, hh); } else hachures(c, t, w, h); c.restore(); c.strokeStyle = i === g.iMax ? JAUNE : '#fff'; c.lineWidth = 1.8; c.strokeRect(x, b - hh * k, l, hh * k); texte(c, v, x + l / 2, h - 13, MO(13, 600), '#fff'); });
    trait(c, 40, b, w - 14, b, '#fff', 1.8); cote(c, 24, 112, 24, b, `${g.sem[g.iMax]} km`, t, 1.8); const k = (t * 0.12) % 1; if (t > 2.5) { c.save(); c.beginPath(); c.rect(40, 100, w - 54, b - 98); c.clip(); const i = Math.min(g.sem.length - 1, Math.floor(k * g.sem.length)); viseur(c, 48 + k * (w - 66), b - g.sem[i] / g.semMax * H, w, b); c.restore(); }
  } },
};

export const SCENES_2 = { compteur, relief, paddock, titane, plan };
