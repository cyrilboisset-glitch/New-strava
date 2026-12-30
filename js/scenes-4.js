// Scènes animées des styles 16 à 20 : La route, Particules, Cinétique, Pulsation, Circuit imprimé.
import {
  borne, melange, doux, glisse, rebond, hasard, TOUR, nb, disque, cercle, rond, trait, texte, suivre, aire, voile, degrade, auPoint, traceVu, surLigne,
} from './scenes-outils.js';

const signe = (v) => `${v > 0 ? '+' : ''}${nb(v)}`;

// ---------- 16. La route ----------
const OV = (g, t = 700) => `${t} ${g}px 'Overpass'`; const GOUDRON = '#24282c';
const crete = (u) => 0.5 + 0.26 * Math.sin(u * 0.61) + 0.16 * Math.sin(u * 1.37 + 1) + 0.09 * Math.sin(u * 3.1 + 2) + 0.05 * Math.sin(u * 6.3);
const cretes = (c, w, y, amp, dec, coul) => aire(c, (k) => y - crete(k * 9 + dec) * amp, w, y, coul, 1, 78);
function borneKm(c, x, y, s, l1, l2) { c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(-30, 0); c.lineTo(-30, -52); c.arc(0, -52, 30, Math.PI, 0); c.lineTo(30, 0); c.closePath(); c.fillStyle = '#fffdf6'; c.fill(); c.save(); c.clip(); c.fillStyle = '#f7c81e'; c.fillRect(-30, -84, 60, 34); c.fillStyle = '#00000014'; c.fillRect(14, -84, 16, 84); c.restore(); texte(c, l1, 0, -59, OV(15), GOUDRON); texte(c, l2, 0, -21, OV(String(l2).length > 3 ? 19 : 25, 900), GOUDRON, 'center', 54); c.restore(); }
function cycliste(c, x, y, a, t, s = 1) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  for (const q of [-17, 17]) { cercle(c, q, -12, 11.5, GOUDRON, 3); for (let i = 0; i < 3; i++) { const b = t * 6 + i * 2.09; trait(c, q, -12, q + 11 * Math.cos(b), -12 + 11 * Math.sin(b), GOUDRON, 1); } }
  c.lineWidth = 3; c.strokeStyle = '#b3261e'; c.beginPath(); c.moveTo(-17, -12); c.lineTo(-7, -32); c.lineTo(13, -33); c.lineTo(0, -13); c.lineTo(-17, -12); c.moveTo(-7, -32); c.lineTo(0, -13); c.moveTo(12, -37); c.lineTo(17, -12); c.stroke();
  const b = t * 6; const px = 8 * Math.cos(b); const py = -13 + 8 * Math.sin(b); c.strokeStyle = GOUDRON; c.lineWidth = 5; c.beginPath(); c.moveTo(-9, -39); c.quadraticCurveTo(9 + px * 0.4, -34, px, py); c.stroke(); c.strokeStyle = '#f7c81e'; c.lineWidth = 8; c.beginPath(); c.moveTo(-8, -41); c.quadraticCurveTo(-2, -57, 8, -57); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(7, -55); c.lineTo(15, -39); c.stroke(); disque(c, 14, -64, 6.5, GOUDRON); c.restore();
}
const ciel = (c, w, h, y) => { c.fillStyle = degrade(c, 0, 0, 0, y, '#5fb4de', '#d9f0f7'); c.fillRect(0, 0, w, h); };
const route = {
  accueil: { h: 380, d: (c, t, w, h, g) => {
    ciel(c, w, h, 200); disque(c, 322, 58, 25, '#fff6cf'); const hz = 170; cretes(c, w, hz, 92, 2 + t * 0.03, '#a9cbd9'); cretes(c, w, hz, 56, 7 + t * 0.06, '#6fa58c'); c.fillStyle = '#4c9466'; c.fillRect(0, hz, w, h);
    const v = t * 1.5; const vir = (p) => Math.sin(t * 0.5) * 70 * (1 - p) ** 2; const pr = (z) => 1 / z;
    for (let i = 26; i >= 0; i--) { const z = 1 + (((i - v * 2) % 27) + 27) % 27 * 0.5; const y = hz + pr(z) * (h - hz); const y2 = hz + pr(z + 0.25) * (h - hz); c.fillStyle = '#5aa574'; c.fillRect(0, y2, w, y - y2); }
    const bord = (s) => Array.from({ length: 41 }, (_, i) => { const p = i / 40; return [w / 2 + vir(p) + s * (6 + p * 172), hz + p * (h - hz)]; }); const bande = (a, b, coul) => { c.beginPath(); a.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); [...b].reverse().forEach((p) => c.lineTo(...p)); c.closePath(); c.fillStyle = coul; c.fill(); };
    bande(bord(-1.06), bord(1.06), '#fff'); bande(bord(-1), bord(1), '#4a5056'); for (let i = 0; i < 14; i++) { const z = 1 + (((i - v) % 14) + 14) % 14; const q = (p, s) => [w / 2 + vir(p) + s * p * 7, hz + p * (h - hz)]; const p = pr(z); const p2 = pr(z + 0.45); bande([q(p, -1), q(p2, -1)], [q(p, 1), q(p2, 1)], '#fff'); }
    // bornes : les derniers kilomètres de l'année
    for (let i = 5; i >= 0; i--) { const z = 1 + (((i * 2.4 - v) % 14.4) + 14.4) % 14.4; const p = pr(z); if (p < 0.09) continue; const num = Math.floor((v + 14.4 - i * 2.4) / 14.4) * 6 + i; c.globalAlpha = borne((p - 0.09) * 14); borneKm(c, w / 2 + vir(p) + (i % 2 ? 1 : -1) * (12 + p * 205), hz + p * (h - hz), p * 1.75, 'KM', nb(Math.max(0, Math.round(g.km) - 5 + (((num % 6) + 6) % 6)))); c.globalAlpha = 1; }
    rond(c, 16, 14, 184, 78, 14); c.fillStyle = '#fffffff2'; c.fill(); texte(c, nb(Math.round(g.km * doux(t / 2))), 30, 56, OV(38, 900), GOUDRON, 'left', 156); texte(c, g.kmLong, 30, 80, OV(14.5), '#4b5258', 'left', 158);
    // panneaux de direction
    g.sat.forEach((s, i) => { const k = rebond((t - 0.5 - i * 0.18) / 0.9); const L = 122; const x = w - 14 - L; const y = 14 + i * 34; c.save(); c.translate(x + (1 - k) * 160, y); c.beginPath(); c.moveTo(12, 0); c.lineTo(L, 0); c.lineTo(L, 29); c.lineTo(12, 29); c.lineTo(0, 14.5); c.closePath(); c.fillStyle = ['#1f6b45', '#b3261e', '#1f4e8c'][i]; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); texte(c, s.n, 17, 20, OV(12.5), '#fff', 'left', 46); texte(c, s.v, L - 7, 20, OV(14, 900), '#fff', 'right', 58); c.restore(); });
  } },
  sortie: { h: 300, d: (c, t, w, h, g) => {
    ciel(c, w, h, h); disque(c, 60, 104, 22, '#fff6cf'); const k = g.k(t); const L = 0.34; const f = (u) => h - 74 - (g.altA(u) - g.altA(k)) * 330; cretes(c, w, h - 40, 170, k * 6, '#b4d3de'); cretes(c, w, h - 20, 110, k * 13 + 4, '#83b39b'); const x = (u) => (u - k) / L * w + w * 0.42; const y = (q) => f(k + (q - 0.42) * L);
    aire(c, y, w, h + 60, '#2f7a4f', 1, 90); suivre(c, (q) => [q * w, y(q) + 5], 0, 1, '#4a5056', 13, 90); for (let i = 0; i < 9; i++) { const q = ((i - k * 60) % 9 + 9) % 9 / 9; trait(c, q * w, y(q) + 5, q * w + 14, y(q + 14 / w) + 5, '#fff', 1.6); }
    if (g.distanceKm) { const pas = g.distanceKm > 90 ? 5 : g.distanceKm > 40 ? 3 : g.distanceKm > 12 ? 1 : 0.5; for (let n = 0; n * pas <= g.distanceKm; n++) { const u = n * pas / g.distanceKm; if (x(u) > -30 && x(u) < w + 30) borneKm(c, x(u), f(u) + 1, 0.62, 'KM', nb(n * pas, pas < 1 && n % 2 ? 1 : 0)); } }
    cycliste(c, w * 0.42, f(k), borne(Math.atan2(f(k + 0.008) - f(k - 0.008), x(k + 0.008) - x(k - 0.008)), -0.6, 0.6), t * (g.kForce == null ? 1 : 0.4));
    rond(c, 14, 12, w - 28, 60, 14); c.fillStyle = '#fffffff2'; c.fill(); texte(c, g.reliefTexte(k), 28, 42, OV(27, 900), GOUDRON, 'left', 150); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 28, 42, OV(27, 900), '#b3261e', 'right', 150); texte(c, g.kmTexte(k), 28, 62, OV(14), '#4b5258', 'left');
  } },
  progres: { h: 336, d: (c, t, w, h, g) => {
    ciel(c, w, h, h); cretes(c, w, h - 40, 130, 3 + t * 0.05, '#b4d3de'); cretes(c, w, h - 20, 70, 9 + t * 0.1, '#6fa58c');
    // portique d'autoroute
    c.fillStyle = '#8b9299'; c.fillRect(22, 20, 6, h - 40); c.fillRect(w - 28, 20, 6, h - 40); const k = rebond(t / 1.1); c.save(); c.translate(0, (1 - k) * -120); rond(c, 14, 10, w - 28, 82, 10); c.fillStyle = '#1f4e8c'; c.fill(); rond(c, 18, 14, w - 36, 74, 7); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); texte(c, g.ecartTexte, 32, 56, OV(38, 900), '#fff', 'left', 200); texte(c, g.ecartSous, 33, 77, OV(13), '#fff', 'left', 230); texte(c, signe(g.fraicheur), w - 32, 52, OV(28, 900), '#f7c81e', 'right'); texte(c, 'fraîcheur', w - 32, 76, OV(13), '#fff', 'right'); c.restore();
    c.fillStyle = '#4a5056'; c.fillRect(0, h - 24, w, 24); for (let i = -1; i < 12; i++) { c.fillStyle = '#fff'; c.fillRect(i * 38 - (t * 26) % 38 + 38, h - 13, 20, 3); }
    const p = (w - 44) / g.sem.length; g.sem.forEach((v, i) => { const q = rebond((t - 0.2 - i * 0.1) / 1); const x = 22 + i * p + 2; const l = p - 4; const hh = Math.max(20, v / g.semMax * 178) * q; if (hh < 4) return; c.save(); c.beginPath(); c.roundRect(x, h - 24 - hh, l, hh, [l / 2, l / 2, 0, 0]); c.fillStyle = '#fffdf6'; c.fill(); c.strokeStyle = '#c9c4b4'; c.lineWidth = 1.5; c.stroke(); c.clip(); c.fillStyle = i === g.iMax ? '#b3261e' : '#f7c81e'; c.fillRect(x, h - 24 - hh, l, Math.min(24, hh / 2.4)); c.restore(); texte(c, v, x + l / 2, hh > 44 ? h - 31 : h - 30 - hh, OV(13), GOUDRON); }); cycliste(c, ((t * 60) % (w + 80)) - 40, h - 13, 0, t, 0.62);
  } },
};

// ---------- 17. Particules ----------
const PJ = (g, t = 700) => `${t} ${g}px 'Plus Jakarta Sans'`; const NG = 1300; const ORANGE = '#ff6b35'; const MIEL = '#ffc145'; const LIN = '#fff1df';
const grain = (c, x, y, r, coul, a) => { c.globalAlpha = borne(a); c.fillStyle = coul; c.fillRect(x - r, y - r, r * 2, r * 2); };
const nuage = (i, t, w, h) => [hasard(i) * w * 1.2 - w * 0.1 + Math.sin(t * 0.7 + i) * 14, hasard(i + 1e3) * h + Math.cos(t * 0.6 + i * 2) * 14];
const particules = {
  accueil: { h: 366, d: (c, t, w, h, g) => {
    const H = 276; const f = g.cadre(w, H, 30); const cy = t % 12;
    for (let i = 0; i < NG; i++) { const q = hasard(i + 5e3); const d = hasard(i + 7) * 0.9; const v = glisse((cy - 0.2 - d) / 1.5) * (1 - glisse((cy - 10.6 - d) / 1.2)); const n = nuage(i, t, w, h); const p = f((q + t * 0.02) % 1); const j = 2.2 + hasard(i + 3) * 5; const x = p[0] + Math.sin(t * 2.1 + i) * j; const y = p[1] + Math.cos(t * 1.8 + i * 1.7) * j; const tour = (1 - v) * v * 3; grain(c, melange(n[0], x, v) + Math.sin(v * 6) * 26 * tour, melange(n[1], y, v) - 30 * tour, 0.8 + hasard(i + 2) * 1.5, i % 9 === 0 ? LIN : i % 3 ? ORANGE : MIEL, 0.3 + v * 0.7); }
    c.globalAlpha = glisse((cy - 2.4) / 0.6) * (1 - glisse((cy - 10.6) / 0.5)); const k = g.k(t); for (let i = 25; i >= 0; i--) { const q = f(Math.max(0, k - i * 0.0035)); disque(c, q[0], q[1], 7 * (1 - i / 26), i ? voile(MIEL, 0.5 * (1 - i / 26)) : LIN); } c.globalAlpha = 1;
    c.fillStyle = degrade(c, 0, H - 26, 0, H + 14, 'rgba(18,13,11,0)', 'rgba(18,13,11,.86)'); c.fillRect(0, H - 26, w, h);
    texte(c, nb(Math.round(g.km * doux(t / 2))), 18, 326, PJ(46), LIN, 'left', 160); texte(c, g.kmLong, 19, 350, PJ(13.5, 500), '#d5bda9', 'left', 178); g.sat.forEach((s, i) => { const X = 226 + i * 62; texte(c, s.n, X, 308, PJ(12, 500), '#d5bda9', 'center', 60); texte(c, s.v, X, 328, PJ(15), i === 1 ? MIEL : LIN, 'center', 60); }); texte(c, g.nom, w - 18, 352, PJ(12.5, 500), ORANGE, 'right', 160);
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    const y = (k) => h - 8 - g.altA(k) * (h - 104);
    for (let i = 0; i < NG; i++) { const q = (hasard(i) + t * 0.012) % 1; const u = Math.sqrt(hasard(i + 40)); const v = glisse(t / 2 - hasard(i + 8) * 0.6); grain(c, q * w, melange(-20 - hasard(i) * 90, h - (h - y(q)) * u + Math.sin(t * 2 + i) * 2, v), 0.9 + hasard(i + 2) * 1.5, g.zoneA(q), 0.35 + u * 0.65); } c.globalAlpha = 1;
    const k = g.k(t); const x = borne(k * w, 8, w - 8); for (let i = 0; i < 16; i++) { const u = (t * 0.9 + hasard(i)) % 1; grain(c, x + (hasard(i + 3) - 0.5) * 44 * u, y(k) - u * 46, 1.6 * (1 - u) + 0.4, MIEL, 1 - u); } c.globalAlpha = 1; disque(c, x, y(k), 11, '#fff1df44'); disque(c, x, y(k), 5.5, LIN);
    texte(c, g.reliefTexte(k), 18, 36, PJ(28), LIN, 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 18, 36, PJ(28), MIEL, 'right'); texte(c, g.kmTexte(k), 19, 56, PJ(13.5, 500), '#d5bda9', 'left');
  } },
  progres: { h: 336, d: (c, t, w, h, g) => {
    // les mêmes grains dessinent les semaines, puis les deux années
    const cy = (t % 10) / 10; const m = glisse((cy - 0.42) / 0.13) * (1 - glisse((cy - 0.92) / 0.08)); const tot = g.sem.reduce((a, b) => a + b, 0) || 1; const cum = []; g.sem.reduce((a, v, i) => (cum[i] = a + v / tot), 0); const p = (w - 40) / g.sem.length; const b = h - 28; const H = h - 156; const A = [g.c26, g.c25.length ? g.c25 : g.c26];
    for (let i = 0; i < NG; i++) { const u = (i + 0.5) / NG; let s = cum.findIndex((v) => u <= v); if (s < 0) s = g.sem.length - 1; const bx = 20 + s * p + 3 + hasard(i + 3) * (p - 6); const by = b - hasard(i + 60) * g.sem[s] / g.semMax * H; const an2 = i % 3 === 0; const L = A[an2 ? 1 : 0]; const j = hasard(i + 21) * (L.length - 1); const a0 = L[Math.floor(j)]; const a1 = L[Math.ceil(j)]; const lx = 20 + melange(a0[0], a1[0], j % 1) * (w - 40) + (hasard(i + 5) - 0.5) * 5; const ly = b - melange(a0[1], a1[1], j % 1) * H + (hasard(i + 6) - 0.5) * (an2 ? 3 : 7); const n = nuage(i, t, w, h); const e = t < 10 ? glisse((t - 0.1 - hasard(i + 9) * 0.8) / 1.3) : 1; const x = melange(bx, lx, m) + Math.sin(t * 2 + i) * 1.4; const y = melange(by, ly, m) - Math.sin(m * Math.PI) * 60 * hasard(i + 11); grain(c, melange(n[0], x, e), melange(n[1], y, e), 0.9 + hasard(i + 2) * 1.5, m > 0.5 ? (an2 ? '#a58d80' : ORANGE) : s === g.iMax ? MIEL : ORANGE, 0.85); }
    c.globalAlpha = 1; texte(c, g.ecartTexte, 18, 50, PJ(44), g.ecart >= 0 ? MIEL : ORANGE, 'left', 240); texte(c, g.ecartSous, 19, 74, PJ(13.5, 500), '#d5bda9', 'left', 250); texte(c, signe(g.fraicheur), w - 18, 46, PJ(28), LIN, 'right'); texte(c, 'fraîcheur', w - 18, 70, PJ(12.5, 500), '#d5bda9', 'right');
    c.globalAlpha = borne(1 - m * 2.4); texte(c, `Kilomètres par semaine, record ${g.sem[g.iMax]}`, 18, 102, PJ(13.5, 500), LIN, 'left'); g.sem.forEach((v, i) => texte(c, v, 20 + (i + 0.5) * p, h - 9, PJ(12.5), LIN)); c.globalAlpha = borne(m * 2.4 - 1.4); texte(c, g.c25.length ? `${g.an} en orange, ${g.an - 1} en gris` : `${g.an}, kilomètres cumulés`, 18, 102, PJ(13.5, 500), LIN, 'left'); c.globalAlpha = 1;
  } },
};

// ---------- 18. Cinétique ----------
const AN = (n) => `400 ${n}px 'Anton'`; const AV = (g, t = 700) => `${t} ${g}px 'Archivo'`; const FEU = '#ff5a1f'; const NOIR = '#111111';
function bande(c, s, y, hh, x, police, fond, coul, rot, w) { c.save(); c.translate(w / 2, y); c.rotate(rot); c.fillStyle = fond; c.fillRect(-w, -hh / 2, w * 2, hh); c.font = police; const L = Math.max(40, c.measureText(s).width); const d = ((x % L) + L) % L; for (let i = -Math.ceil(w / L); i < Math.ceil(2 * w / L) + 1; i++) texte(c, s, i * L - d - w / 2, hh * 0.33, police, coul, 'left'); c.restore(); }
const cinetique = {
  accueil: { h: 372, d: (c, t, w, h, g) => {
    c.fillStyle = FEU; c.fillRect(0, 0, w, h); const s = String(Math.round(g.km)); const n = s.length; const l = Math.min(98, (w - 24) / n); const T = l * 2.1; const H = 196; const x0 = (w - n * l) / 2;
    // rouleaux : chaque chiffre défile avant de s'arrêter
    [...s].forEach((d, i) => { const k = glisse((t - 0.15 - i * 0.22) / 1.7); const pos = +d - (1 - k) * (10 + i * 6); const base = Math.floor(pos); const f = pos - base; c.save(); c.beginPath(); c.rect(x0 + i * l, 6, l, H); c.clip(); for (let j = 0; j <= 1; j++) texte(c, (((base + j) % 10) + 10) % 10, x0 + (i + 0.5) * l, 6 + H / 2 + T * 0.42 + (j - f) * (T * 1.05) + (k === 1 ? Math.sin(t * 2.2 + i * 0.9) * 4 : 0), AN(T), NOIR); c.restore(); });
    texte(c, g.kmLong, w / 2, 228, AV(17), NOIR, 'center', w - 30); bande(c, `${g.nom}   `, 268, 60, t * 90, AN(44), NOIR, '#fff7f0', -0.04, w); bande(c, `${g.sat.map((q) => `${q.n} ${q.v}`).join('   ')}   `, 330, 50, -t * 70, AN(32), '#ffe04a', NOIR, 0.03, w);
  } },
  sortie: { h: 296, d: (c, t, w, h, g) => {
    c.fillStyle = '#fff7f0'; c.fillRect(0, 0, w, h); const k = g.k(t); const s = g.mesure ?? g.relief; const v = nb(auPoint(s.v, k), 0);
    // le chiffre géant, découpé par le profil : plein au-dessus, inversé dedans
    const y = (q) => h - 40 - g.altA(q) * 150 * rebond(t / 1.4); const gros = (coul) => { c.save(); c.translate(w / 2, 214); c.scale(1, melange(0.2, 1, rebond(t / 1.2))); texte(c, v, 0, 0, AN(208), coul, 'center', w - 30); c.restore(); }; gros(NOIR); c.save(); aire(c, y, w, h, FEU); c.beginPath(); c.moveTo(0, h); for (let i = 0; i <= 119; i++) c.lineTo(i / 119 * w, y(i / 119)); c.lineTo(w, h); c.clip(); gros('#fff7f0'); c.restore();
    const x = k * w; c.fillStyle = NOIR; c.fillRect(x - 2.5, y(k), 5, h); disque(c, x, y(k), 10, NOIR); disque(c, x, y(k), 5, '#ffe04a'); bande(c, `${s.n}, ${s.u}     ${g.kmTexte(k)}     ${g.reliefTexte(k)}     `, h - 18, 36, t * 60, AN(21), NOIR, '#ffe04a', 0, w);
  } },
  progres: { h: 372, d: (c, t, w, h, g) => {
    c.fillStyle = '#ffb3d1'; c.fillRect(0, 0, w, 134); c.fillStyle = FEU; c.fillRect(0, 134, w, h - 134); c.save(); c.translate(16, 92); c.scale(Math.max(0.02, rebond((t - 0.1) / 1.3)), 1); texte(c, g.ecartTexte, 0, 0, AN(82), NOIR, 'left', w - 32); c.restore(); texte(c, g.ecartSous, 18, 120, AV(16), NOIR, 'left', 240); texte(c, `Fraîcheur ${signe(g.fraicheur)}`, w - 16, 120, AV(16), NOIR, 'right');
    const l = w / g.sem.length; const on = (t * 1.2) % g.sem.length; g.sem.forEach((v, i) => { const e = Math.abs(on - i - 0.5); const d = Math.min(e, g.sem.length - e); const hh = Math.max(4, v / g.semMax * (h - 190) * rebond((t - i * 0.07) / 0.9) * (1 + 0.06 * Math.exp(-d * d * 2))); c.fillStyle = i === g.iMax ? '#ffe04a' : NOIR; c.fillRect(i * l + 1, h - hh, l - 2, hh); c.save(); c.translate(i * l + l / 2, h - (hh > 46 ? 8 : hh + 6)); c.rotate(-Math.PI / 2); texte(c, hh < 92 ? v : `${v} km`, 0, 8.5, AN(23), hh > 46 && i !== g.iMax ? '#fff7f0' : NOIR, 'left'); c.restore(); }); texte(c, 'Kilomètres par semaine', w - 16, 162, AV(16), NOIR, 'right');
  } },
};

// ---------- 19. Pulsation ----------
const RD = (g, t = 900) => `${t} ${g}px 'Red Hat Display'`; const RT = (g, t = 700) => `${t} ${g}px 'Red Hat Text'`; const SANG = '#c8102e'; const LIE = '#3a0a14';
const BPS = 1.25; // battements montrés par seconde (lent exprès, pour ne pas fatiguer)
const pouls = (t) => { const x = (t * BPS) % 1; return Math.exp(-(((x - 0.1) / 0.05) ** 2)) + 0.55 * Math.exp(-(((x - 0.3) / 0.07) ** 2)); };
const onde = (x) => { const u = ((x % 1) + 1) % 1; const g = (m, s, a) => a * Math.exp(-(((u - m) / s) ** 2)); return g(0.2, 0.035, 0.13) + g(0.33, 0.012, -0.16) + g(0.37, 0.014, 1) + g(0.41, 0.014, -0.3) + g(0.62, 0.055, 0.24); };
function trembleur(c, t, w, y, a, l, coul, per) { const tete = (t * per * BPS) % 1; const n = 220; for (let i = 0; i < n; i++) { const u = i / n; if (t * per * BPS < u) continue; const age = (((tete - u) % 1) + 1) % 1; c.globalAlpha = Math.max(0.08, age < 0.93 ? (1 - age) ** 0.7 : 0); trait(c, u * w, y - onde(u / per) * a, (i + 1) / n * w, y - onde((i + 1) / n / per) * a, coul, l); } c.globalAlpha = 1; disque(c, tete * w, y - onde(tete / per) * a, l * 2, coul); }
const quadrille = (c, w, h) => { c.fillStyle = '#fff5f6'; c.fillRect(0, 0, w, h); for (let x = 0; x <= w; x += 18) trait(c, x, 0, x, h, '#ffd9de'); for (let y = 7; y <= h; y += 18) trait(c, 0, y, w, y, '#ffd9de'); };
const pulsation = {
  accueil: { h: 372, d: (c, t, w, h, g) => {
    const x = w / 2; const y = 142; const p = pouls(t); for (let i = 0; i < 3; i++) { const u = (t * BPS / 2 + i / 3) % 1; cercle(c, x, y, 98 + u * 90, voile(SANG, 0.3 * (1 - u)), 3); } const r = (98 + p * 7) * rebond(t / 1.2); disque(c, x, y, r, SANG); const K = doux((t - 0.3) / 1.8); cercle(c, x, y, r - 14, '#ffffff33', 10); if (r > 16) { c.beginPath(); c.arc(x, y, r - 14, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, g.partRonde * TOUR * K)); c.strokeStyle = '#fff'; c.lineWidth = 10; c.stroke(); }
    texte(c, nb(Math.round(g.km * doux(t / 2))), x, y + 10, RD(46), '#fff', 'center', 146); texte(c, g.kmCourt, x, y + 35, RT(16), '#fff', 'center', 130);
    [...g.sat, { n: 'Fraîcheur', v: signe(g.fraicheur) }].forEach((s, i) => { const X = i % 2 ? w - 48 : 48; const Y = i < 2 ? 34 : 250; c.globalAlpha = doux((t - 0.5 - i * 0.15) / 0.6); texte(c, s.n, X, Y - 10, RT(13.5, 500), '#84525c', 'center', 88); texte(c, s.v, X, Y + 12, RD(20, 800), LIE, 'center', 90); c.globalAlpha = 1; });
    c.save(); c.translate(0, 282); quadrille(c, w, 90); trembleur(c, t, w, 68, 56, 3.2, SANG, 0.25); c.restore();
  } },
  sortie: { h: 290, d: (c, t, w, h, g) => {
    quadrille(c, w, h); const k = g.k(t); const fc = g.series.find((s) => s.cle === 'fc'); const s = fc ?? g.mesure ?? g.relief; const p = pouls(t); const mi = s.min - (s.max - s.min) * 0.12; const y = (q) => h - (auPoint(s.v, q) - mi) / (s.max - mi || 1) * (h - 160) * (1 + p * 0.03);
    aire(c, y, w, h, '#ffd2d9', traceVu(t)); suivre(c, (q) => [q * w, y(q)], 0, traceVu(t), SANG, 3.5); disque(c, borne(k * w, 8, w - 8), y(k), 7 + p * 3, LIE); trembleur(c, t, w, 122, 44, 2.6, '#ff8fa0', 0.25);
    texte(c, `${nb(auPoint(s.v, k), s.d)} ${s.u}`, 18, 40, RD(33), SANG, 'left'); texte(c, `${s.n}, ${g.kmTexte(k)}`, 19, 60, RT(14), '#84525c', 'left'); const l = [g.mesure, g.relief].filter((q) => q && q !== s); l.slice(0, 1).forEach((q) => { texte(c, `${nb(auPoint(q.v, k), q.d)} ${q.u}`, w - 18, 38, RD(25, 800), LIE, 'right'); texte(c, q.n, w - 18, 58, RT(14), '#84525c', 'right'); });
  } },
  progres: { h: 384, d: (c, t, w, h, g) => {
    texte(c, g.ecartTexte, 18, 50, RD(46), g.ecart >= 0 ? SANG : LIE, 'left', 240); texte(c, g.ecartSous, 19, 74, RT(14, 500), '#84525c', 'left', 250); texte(c, signe(g.fraicheur), w - 18, 46, RD(30), LIE, 'right'); texte(c, 'fraîcheur', w - 18, 70, RT(13, 500), '#84525c', 'right');
    // forme et fatigue respirent en opposition
    const r = Math.sin(t * 1.5); const m = Math.max(g.forme, g.fatigue, 1); [[106, g.forme, 'Forme', SANG, '#fff', r], [284, g.fatigue, 'Fatigue', '#ffc2cb', LIE, -r]].forEach(([x, v, n, co, tx, s], i) => { const b = (42 + 32 * v / m) * rebond((t - i * 0.2) / 1.2); if (b < 1) return; for (let j = 3; j > 0; j--) disque(c, x, 166, b + j * (5 + s * 2.5), i ? '#ffc2cb3a' : '#c8102e1a'); disque(c, x, 166, b + s * 3, co); texte(c, Math.round(v * doux(t / 1.5)), x, 174, RD(38), tx); texte(c, n, x, 195, RT(14), tx); });
    const l = (w - 28) / g.sem.length; const M = 312; const b = Math.floor(t * BPS); g.sem.forEach((v, i) => { const on = i === b % g.sem.length; const hh = Math.max(4, v / g.semMax * 104 * doux((t - i * 0.07) / 0.7) * (1 + (on ? pouls(t) * 0.14 : 0))); rond(c, 14 + i * l + 4, M - hh / 2, l - 8, hh, 10); c.fillStyle = i === g.iMax ? SANG : on ? '#ff6f84' : '#ffb7c1'; c.fill(); texte(c, v, 14 + (i + 0.5) * l, h - 6, RT(13), LIE); });
  } },
};

// ---------- 20. Circuit imprimé ----------
const PCB = (g) => `400 ${g}px 'Share Tech Mono'`; const SA = (g, t = 600) => `${t} ${g}px 'Saira Condensed'`; const CUIVRE = '#e6a96b'; const LED = '#7dff9a';
function puce(c, x, y, w, h, l1, l2, on) { c.fillStyle = CUIVRE; for (let i = 0; i < Math.floor(w / 12); i++) c.fillRect(x + 6 + i * 12, y - 7, 6, h + 14); c.fillStyle = '#161a19'; rond(c, x, y, w, h, 5); c.fill(); disque(c, x + 9, y + 9, 3, on ? LED : '#3a4441'); texte(c, l1, x + w / 2 + 4, y + 18, SA(15.5), '#b9c4bf', 'center', w - 30); texte(c, l2, x + w / 2, y + h - 9, PCB(22), '#fff', 'center', w - 12); }
function impulsion(c, f, k, coul, L = 0.07, l = 5) { for (let i = 0; i < 14; i++) { const a = k - L * (1 - i / 14); if (a < 0 || a > 1) continue; c.globalAlpha = (i + 1) / 14; trait(c, ...f(a), ...f(Math.min(1, a + L / 13)), coul, l); } c.globalAlpha = 1; if (k >= 0 && k <= 1) { const p = f(k); disque(c, ...p, 10, '#fff6d855'); disque(c, ...p, 4.5, '#fff6d8'); } }
const pastille = (c, x, y) => { disque(c, x, y, 8, CUIVRE); disque(c, x, y, 3.4, '#0b4a3a'); };
const circuit = {
  accueil: { h: 386, d: (c, t, w, h, g) => {
    const g0 = g.cadre(w - 96, 214, 6); const f = (k) => { const p = g0(k); return [p[0] + 48, p[1] + 82]; }; const N = Array.from({ length: 160 }, (_, i) => i / 159); const pire = (cout) => N.reduce((m, k) => (cout(f(k)) < cout(f(m)) ? k : m), 0);
    const a = pire(([x, y]) => x + y); const b = pire(([x, y]) => -x + y); const d = pire(([x, y]) => x - y); const e = pire(([x, y]) => -x - y); const P = [[f(a), [f(a)[0], 74], [66, 62]], [f(b), [f(b)[0], 74], [w - 62, 62]], [f(d), [66, Math.max(f(d)[1], 306)], [66, 330]], [f(e), [w - 62, Math.max(f(e)[1], 306)], [w - 62, 330]]].map(surLigne);
    P.forEach((q) => { suivre(c, q, 0, 1, CUIVRE, 3, 60); for (let j = 1; j < 3; j++) suivre(c, (k) => { const p = q(k); return [p[0] + j * 8, p[1]]; }, 0.35, 1, '#1a765d', 3, 40); }); const K = traceVu(t); suivre(c, f, 0, 1, '#1a765d', 13); suivre(c, f, 0, 1, '#9c6a3a', 6); suivre(c, f, 0, K, '#ffc890', 6); [a, b, d, e].forEach((k) => pastille(c, ...f(k)));
    if (t > 2.6) for (let i = 0; i < 3; i++) impulsion(c, f, ((t - 2.6) * 0.28 + i / 3) % 1, '#fff6d8'); P.forEach((q, i) => impulsion(c, q, ((t - 0.6 - i * 0.2) * 0.7) % 1.6, '#fff6d8', 0.3, 3)); const al = (i) => (t * 1.6 + i * 0.5) % 2 < 1.4;
    puce(c, 14, 10, 118, 52, `Km ${g.an}`, nb(Math.round(g.km * doux(t / 2))), al(0)); puce(c, w - 124, 10, 110, 52, g.sat[0].n, g.sat[0].v, al(1)); puce(c, 14, 324, 112, 52, g.sat[2].n, g.sat[2].v, al(2)); puce(c, w - 124, 324, 110, 52, g.sat[1].n, g.sat[1].v, al(3));
    for (let i = 0; i < 9; i++) { const on = t > 0.8 + i * 0.14 && i < Math.round(g.partRonde * 9); if (on) disque(c, 147 + i * 12, 340, 7.5, '#7dff9a44'); disque(c, 147 + i * 12, 340, 4.3, on ? LED : '#083a2d'); } texte(c, g.pct || g.an, w / 2, 368, SA(17), '#f3fff4');
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    // oscilloscope : deux voies
    c.save(); rond(c, 14, 6, w - 28, h - 12, 8); c.fillStyle = '#101312'; c.fill(); c.strokeStyle = CUIVRE; c.lineWidth = 3; c.stroke(); c.clip(); const L = w - 28; for (let i = 1; i < 10; i++) trait(c, 14 + i * L / 10, 0, 14 + i * L / 10, h, '#2b3532'); for (let i = 1; i < 6; i++) trait(c, 0, i * h / 6, w, i * h / 6, '#2b3532'); const k = g.k(t); const vu = traceVu(t);
    const voies = [[g.relief, (q) => g.altA(q), LED], [g.mesure !== g.relief ? g.mesure : null, (q) => auPoint(g.mesure.v, q) / (g.mesure.max * 1.15 || 1), '#ffc890']].filter((v) => v[0]);
    voies.forEach(([, f, co]) => { const y = (q) => h - 18 - f(q) * (h - 92) + Math.sin(t * 30 + q * 40) * 0.5; suivre(c, (q) => [14 + q * L, y(q)], 0, vu, voile(co, 0.18), 8, 119); suivre(c, (q) => [14 + q * L, y(q)], 0, vu, co, 2.6, 119); disque(c, 14 + k * L, y(k), 5, '#fff'); });
    c.fillStyle = '#ffffff30'; c.fillRect(13 + k * L, 58, 2, h); voies.forEach(([s, , co], i) => texte(c, `${nb(auPoint(s.v, k), s.d)} ${s.u}`, i ? w - 28 : 28, 42, PCB(27), co, i ? 'right' : 'left')); texte(c, g.kmTexte(k), w / 2, 40, PCB(16), '#fff'); c.restore();
  } },
  progres: { h: 372, d: (c, t, w, h, g) => {
    // matrice de diodes : une colonne double par semaine
    c.save(); rond(c, 14, 6, w - 28, 200, 8); c.fillStyle = '#101312'; c.fill(); texte(c, 'Kilomètres par semaine', 28, 32, SA(18), '#f3fff4', 'left'); texte(c, g.sem[g.iMax], w - 28, 33, PCB(22), '#ffc890', 'right'); const n = g.sem.length * 2; const r = 13; const sx = (w - 56) / n; const sy = 150 / r; const bal = (t * 9) % (n + 14);
    for (let i = 0; i < n; i++) { const s = Math.floor(i / 2); const v = g.sem[s] / g.semMax * r; const co = s === g.iMax ? '#ffc890' : LED; for (let j = 0; j < r; j++) { const on = j < v && t > 0.3 + i * 0.06 + j * 0.05; const x = 28 + (i + 0.5) * sx; const y = 196 - (j + 0.5) * sy; const e = Math.exp(-((bal - i) ** 2) * 0.5); if (on) { c.globalAlpha = 0.16 + e * 0.3; disque(c, x, y, 7.2, co); c.globalAlpha = 0.72 + e * 0.28; } disque(c, x, y, 4.5, on ? co : '#242b29'); c.globalAlpha = 1; } } c.restore();
    // le courant circule dans les deux années
    const y0 = h - 16; const X = ([x, y]) => [150 + x * (w - 178), y0 - y * 118]; const b = surLigne(g.c26.map(X)); if (g.c25.length) { const a = surLigne(g.c25.map(X)); suivre(c, a, 0, 1, '#1a765d', 6); pastille(c, ...a(1)); } suivre(c, b, 0, 1, '#9c6a3a', 6); suivre(c, b, 0, Math.max(0.001, glisse(t / 2.4)), '#ffc890', 6); pastille(c, ...b(0)); pastille(c, ...b(1)); if (t > 2.4) for (let i = 0; i < 2; i++) impulsion(c, b, ((t - 2.4) * 0.35 + i / 2) % 1, '#fff6d8', 0.12);
    texte(c, g.ecartTexte, 18, 258, PCB(32), g.ecart >= 0 ? LED : '#ffc890', 'left', 170); texte(c, `sur ${g.an - 1}, même jour`, 19, 280, SA(16), '#ffc890', 'left', 160); texte(c, `Forme ${g.forme}`, 19, 312, SA(17), '#f3fff4', 'left'); texte(c, `Fatigue ${g.fatigue}`, 19, 334, SA(17), '#f3fff4', 'left'); texte(c, `Fraîcheur ${signe(g.fraicheur)}`, 19, 356, SA(17), '#f3fff4', 'left');
  } },
};

export const SCENES_4 = { route, particules, cinetique, pulsation, circuit };
