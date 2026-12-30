// Scènes animées des styles 1 à 5 : Cockpit, Verre, Mosaïque, Néon, Carbone et or.
// Chaque scène : dessiner(c, t, w, h, g), w = 390 ; g = donneesAnnee() ou donneesSortie().
import {
  borne, melange, doux, glisse, rebond, hasard, TOUR, nb, disque, cercle, rond, trait, texte, suivre, aire, voile, degrade, auPoint, traceVu, couche, fondFlou,
} from './scenes-outils.js';

const compte = (x, t) => (typeof x.v === 'number' ? nb(x.v * doux((t - 0.2) / 1.6), x.d) : x.v);

// ---------- 1. Cockpit : cadrans, balayage au contact, horizon artificiel ----------
const CK = (g, t = 600) => `${t} ${g}px 'Chakra Petch'`;
const AMBRE = '#ffb52e'; const TURQ = '#27d3c3';

/** Cadran de 240° : au démarrage l'aiguille monte à fond puis se pose sur `part` */
function cadran(c, x, y, r, part, t, coul, { n = 40, titre = '', valeur = '', unite = '', taille = r * 0.42 } = {}) {
  const p = borne(part);
  const f = t < 0 ? 0 : t < 0.7 ? glisse(t / 0.7) : t < 1.7 ? melange(1, p, glisse((t - 0.7) / 1)) : borne(p + Math.sin(t * 7) * 0.003 + Math.sin(t * 2.3) * 0.005);
  disque(c, x, y, r, '#101820'); cercle(c, x, y, r, '#2c3b48', 1.5);
  const a = (k) => (-210 + k * 240) * Math.PI / 180;
  for (let i = 0; i <= n; i++) {
    const k = i / n; const b = a(k); const grand = i % 5 === 0;
    const r0 = r * (grand ? 0.78 : 0.84);
    trait(c, x + r0 * Math.cos(b), y + r0 * Math.sin(b), x + r * 0.93 * Math.cos(b), y + r * 0.93 * Math.sin(b), k <= f && t > 0 ? coul : '#2c3b48', grand ? r * 0.034 : r * 0.022);
  }
  const b = a(f);
  c.lineCap = 'round';
  trait(c, x + r * 0.52 * Math.cos(b), y + r * 0.52 * Math.sin(b), x + r * 0.9 * Math.cos(b), y + r * 0.9 * Math.sin(b), '#fff', Math.max(2, r * 0.035));
  texte(c, valeur, x, y + taille * 0.3, CK(taille, 700), '#e9f1f5', 'center', r * 1.0);
  if (unite) texte(c, unite, x, y + taille * 0.3 + Math.max(15, r * 0.2), CK(Math.max(12, r * 0.15)), '#9fb2bf', 'center', r * 1.05);
  if (titre) texte(c, titre, x, y + r * 0.82, CK(Math.max(12, r * 0.16)), coul, 'center', r * 1.0);
}

const cockpit = {
  accueil: { h: 338, d: (c, t, w, h, g) => {
    const K = doux((t - 0.3) / 1.7);
    // tableau de bord : lignes de perspective qui avancent
    for (let i = 0; i < 9; i++) { const k = ((i + t * 0.35) % 9) / 9; const y = h - 90 + k * k * 90; trait(c, 0, y, w, y, voile(TURQ, k * 0.16), 1); }
    for (let i = -6; i <= 6; i++) trait(c, w / 2 + i * 22, h - 90, w / 2 + i * 74, h, voile(TURQ, 0.1), 1);
    cadran(c, w / 2, 140, 128, g.partRonde, t, AMBRE, { n: 60, valeur: nb(Math.round(g.km * K)), unite: g.kmCourt, taille: 52 });
    g.sat.forEach((s, i) => cadran(c, 65 + i * 130, 278 - (i === 1 ? -4 : 0), 52, s.part, t - 0.25 - i * 0.15, TURQ, { n: 30, valeur: s.v, titre: s.n, taille: 18 }));
    // voyants
    [['FORME', g.forme], ['FATIGUE', g.fatigue]].forEach(([n, v], i) => {
      const x = i ? w - 18 : 18; const on = t > 0.6 + i * 0.2 && (t < 1.6 ? Math.floor(t * 8) % 2 : 1);
      disque(c, x + (i ? -4 : 4), 22, 5, on ? (i ? AMBRE : TURQ) : '#2c3b48');
      texte(c, `${n} ${v}`, x + (i ? -16 : 16), 27, CK(13), '#9fb2bf', i ? 'right' : 'left');
    });
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    const k = g.k(t); const l = g.series.filter((s) => s.cle !== 'altitude').slice(0, 3); const cad = l.length ? l : g.series.slice(0, 1);
    const p = w / cad.length; const r = Math.min(62, p / 2 - 5);
    cad.forEach((s, i) => { const v = auPoint(s.v, k); cadran(c, p * (i + 0.5), 68, r, v / (s.max * 1.05 || 1), t - i * 0.12, i % 2 ? TURQ : AMBRE, { valeur: nb(v * doux(t / 1.2), s.d), unite: s.u, titre: s.n, taille: 25 }); });
    const y = (q) => h - 14 - g.altA(q) * 72;
    aire(c, y, w, h, voile(TURQ, 0.14)); suivre(c, (q) => [q * w, y(q)], 0, traceVu(t), TURQ, 2.5);
    for (let i = 0; i <= 20; i++) trait(c, i * w / 20, h, i * w / 20, h - (i % 5 ? 4 : 9), '#3c5060', 1.5);
    const x = k * w; trait(c, x, 142, x, h, AMBRE, 1.5); disque(c, x, y(k), 9, voile(AMBRE, 0.3)); disque(c, x, y(k), 4.5, '#fff');
    texte(c, g.reliefTexte(k), 14, 160, CK(19, 700), '#e9f1f5', 'left'); texte(c, g.kmTexte(k), w - 14, 160, CK(16), AMBRE, 'right');
  } },
  progres: { h: 330, d: (c, t, w, h, g) => {
    // horizon artificiel : le nez monte quand on est frais, l'avion penche du côté de la fatigue
    const x = w / 2; const y = 104; const r = 90; const K = rebond(t / 1.8);
    c.save(); c.beginPath(); c.arc(x, y, r, 0, TOUR); c.clip(); c.translate(x, y);
    c.rotate(borne((g.fatigue - g.forme) / 60, -0.5, 0.5) * K + Math.sin(t * 0.8) * 0.035);
    const dy = borne(g.fraicheur, -40, 40) * 1.3 * K + Math.sin(t * 0.6) * 2;
    c.fillStyle = '#1c6f8f'; c.fillRect(-200, -260 + dy, 400, 260); c.fillStyle = '#7a4a1e'; c.fillRect(-200, dy, 400, 260);
    trait(c, -200, dy, 200, dy, '#fff', 2.5);
    for (let i = -4; i <= 2; i++) if (i) { trait(c, -(i % 2 ? 13 : 24), dy + i * 16, i % 2 ? 13 : 24, dy + i * 16, '#ffffffbb', 1.5); }
    c.restore();
    cercle(c, x, y, r, '#2c3b48', 8);
    trait(c, x - 46, y, x - 16, y, AMBRE, 5); trait(c, x + 16, y, x + 46, y, AMBRE, 5); disque(c, x, y, 4, AMBRE);
    texte(c, `Fraîcheur ${g.fraicheur > 0 ? '+' : ''}${nb(g.fraicheur)}`, x, y + r - 18, CK(16, 700), '#fff');
    [['Forme', g.forme, 46, TURQ], ['Fatigue', g.fatigue, w - 46, AMBRE]].forEach(([n, v, X, co]) => {
      const m = Math.max(g.forme, g.fatigue, 1) * 1.15; const kk = doux((t - 0.3) / 1.4);
      c.fillStyle = '#16202a'; c.fillRect(X - 13, 24, 26, 130); const hh = 130 * v / m * kk;
      for (let i = 0; i < 26; i++) if (i * 5 < hh) { c.fillStyle = co; c.fillRect(X - 13, 151 - i * 5, 26, 3.4); }
      texte(c, Math.round(v * kk), X, 178, CK(24, 700), '#e9f1f5'); texte(c, n, X, 196, CK(13), '#9fb2bf');
    });
    // moteurs : une colonne de voyants par semaine
    const p = (w - 28) / g.sem.length; const N = 12;
    g.sem.forEach((v, i) => { const on = v / g.semMax * N * rebond((t - 0.4 - i * 0.07) / 1.1); for (let j = 0; j < N; j++) { c.fillStyle = j < on - 0.01 ? (i === g.iMax ? AMBRE : TURQ) : '#1a2731'; c.fillRect(14 + i * p + 3, h - 28 - j * 7, p - 6, 5); } texte(c, v, 14 + (i + 0.5) * p, h - 8, CK(12.5), i === g.iMax ? AMBRE : '#9fb2bf'); });
  } },
};

// ---------- 2. Verre : panneaux translucides, reflets qui glissent ----------
const FG = (g, t = 700) => `${t} ${g}px 'Figtree'`;
function taches(c, t, w, h) { fondFlou(c, w, h, (d) => dessinerTaches(d, t, w, h)); }
function dessinerTaches(c, t, w, h) {
  [['#ff8a5e', 0.2, 0.3, 150], ['#5fc7a6', 0.85, 0.25, 170], ['#ffd27a', 0.7, 0.9, 150], ['#7fb5ff', 0.1, 0.95, 140]].forEach(([co, x, y, r], i) => {
    const X = x * w + Math.sin(t * 0.4 + i * 2) * 34; const Y = y * h + Math.cos(t * 0.33 + i) * 26;
    const d = c.createRadialGradient(X, Y, 0, X, Y, r); d.addColorStop(0, voile(co, 0.62)); d.addColorStop(1, voile(co, 0)); c.fillStyle = d; c.fillRect(0, 0, w, h);
  });
}
function panneau(c, x, y, w, h, r, t, i = 0, o = 0.42) {
  const k = doux((t - 0.1 - i * 0.12) / 0.9); const dy = (1 - k) * 60 + Math.sin(t * 1.1 + i * 1.3) * 2;
  c.save(); c.globalAlpha = k; c.translate(0, dy);
  couche(c, `verre${r}/${o}`, x - 30, y - 30, w + 60, h + 60, (q) => { q.shadowColor = 'rgba(16,60,45,.22)'; q.shadowBlur = 22; q.shadowOffsetY = 8; rond(q, 30, 30, w, h, r); q.fillStyle = `rgba(255,255,255,${o})`; q.fill(); });
  rond(c, x + 0.8, y + 0.8, w - 1.6, h - 1.6, r); c.strokeStyle = degrade(c, x, y, x + w, y + h, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.15)', 'rgba(255,255,255,.7)'); c.lineWidth = 1.6; c.stroke();
  // reflet qui traverse
  const b = (((t - 1 - i * 0.2) % 5) + 5) % 5;
  if (t > 1 && b < 1.2) { c.save(); rond(c, x, y, w, h, r); c.clip(); const X = x - 80 + glisse(b / 1.2) * (w + 160); c.fillStyle = degrade(c, X - 50, y, X + 50, y + 30, 'rgba(255,255,255,0)', 'rgba(255,255,255,.75)', 'rgba(255,255,255,0)'); c.fillRect(x, y, w, h); c.restore(); }
  return () => c.restore();
}
const verre = {
  accueil: { h: 336, d: (c, t, w, h, g) => {
    taches(c, t, w, h);
    let fin = panneau(c, 16, 10, w - 32, 206, 28, t, 0, 0.34);
    const f = g.cadre(w - 80, 170, 14); const F = (k) => { const p = f(k); return [p[0] + 40, p[1] + 40]; };
    c.save(); c.translate(0, 7); suivre(c, F, 0, traceVu(t), 'rgba(16,32,27,.07)', 14); suivre(c, F, 0, traceVu(t), 'rgba(16,32,27,.12)', 9); c.restore(); suivre(c, F, 0, traceVu(t), '#ff5b2e', 7);
    suivre(c, F, 0, traceVu(t), 'rgba(255,255,255,.55)', 1.8);
    if (g.tracePresente) { const k = g.k(t); const p = F(k); disque(c, p[0], p[1], 14, 'rgba(255,91,46,.25)'); disque(c, p[0], p[1], 8, '#fff'); disque(c, p[0], p[1], 5, '#ff5b2e'); }
    texte(c, g.nom, 34, 38, FG(17, 800), '#10201b', 'left', w - 70); fin();
    fin = panneau(c, 16, 228, 212, 96, 24, t, 1, 0.5);
    texte(c, nb(Math.round(g.km * doux(t / 1.8))), 34, 278, FG(44, 800), '#10201b', 'left', 178); texte(c, g.kmLong, 34, 302, FG(14), '#3d5a50', 'left', 180); fin();
    g.sat.slice(0, 2).forEach((s, i) => { fin = panneau(c, 238, 228 + i * 50, w - 254, 44, 18, t, 2 + i, 0.5); texte(c, s.n, 250, 255 + i * 50, FG(13), '#3d5a50', 'left', 46); texte(c, s.v, w - 28, 256 + i * 50, FG(16, 800), '#10201b', 'right', 70); fin(); });
  } },
  sortie: { h: 256, d: (c, t, w, h, g) => {
    taches(c, t, w, h); const fin = panneau(c, 14, 10, w - 28, h - 20, 26, t, 0, 0.3);
    c.save(); rond(c, 14, 10, w - 28, h - 20, 26); c.clip();
    // quatre plaques de verre au profil de la sortie
    const K = doux(t / 2); const y = (k, n) => h - 26 - g.altA(k) * (h - 128) * K + n * 13 + Math.sin(t * 1.4 + k * 5 + n) * 2;
    for (let n = 0; n < 4; n++) { aire(c, (k) => y(k, n), w, h, degrade(c, 0, 60, 0, h, 'rgba(255,255,255,.62)', voile(['#ff8a5e', '#5fc7a6', '#7fb5ff', '#ffd27a'][n], 0.45))); suivre(c, (k) => [k * w, y(k, n)], 0, 1, 'rgba(255,255,255,.95)', n ? 1.2 : 3); }
    c.restore();
    const k = g.k(t); const x = borne(k * w, 22, w - 22); const Y = y(k, 0);
    disque(c, x, Y, 13, 'rgba(255,91,46,.28)'); disque(c, x, Y, 8, '#fff'); disque(c, x, Y, 5, '#ff5b2e');
    texte(c, g.reliefTexte(k), 34, 46, FG(27, 800), '#10201b', 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 34, 46, FG(27, 800), '#c23a10', 'right'); texte(c, g.kmTexte(k), 34, 66, FG(14), '#3d5a50', 'left'); fin();
  } },
  progres: { h: 320, d: (c, t, w, h, g) => {
    taches(c, t, w, h); let fin = panneau(c, 14, 8, w - 28, 88, 26, t, 0, 0.42);
    texte(c, `${nb(Math.round(g.km * doux(t / 1.8)))} km`, 34, 58, FG(42, 800), '#10201b', 'left', 210); texte(c, g.ecartPhrase, 34, 80, FG(14), '#3d5a50', 'left', 230);
    texte(c, `${g.fraicheur > 0 ? '+' : ''}${nb(g.fraicheur)}`, w - 34, 52, FG(28, 800), '#1a6b57', 'right'); texte(c, 'fraîcheur', w - 34, 74, FG(13), '#3d5a50', 'right'); fin();
    const p = (w - 28) / g.sem.length;
    g.sem.forEach((v, i) => {
      const k = rebond((t - 0.3 - i * 0.08) / 1.1); const hh = Math.max(8, v / g.semMax * 160 * k); const x = 14 + i * p + 3; const l = p - 6;
      rond(c, x, h - 28 - hh, l, hh, 10); c.fillStyle = degrade(c, x, 0, x + l, 0, voile(i === g.iMax ? '#ff5b2e' : '#1a6b57', 0.75), voile(i === g.iMax ? '#ffb199' : '#8fd6bd', 0.55), voile(i === g.iMax ? '#ff5b2e' : '#1a6b57', 0.7)); c.fill();
      c.fillStyle = 'rgba(255,255,255,.65)'; rond(c, x + 4, h - 24 - hh, 4, Math.max(0, hh - 12), 2); c.fill();
      const b = ((t * 0.9 - i * 0.18) % 3 + 3) % 3; if (b < 1) { c.save(); rond(c, x, h - 28 - hh, l, hh, 10); c.clip(); c.fillStyle = `rgba(255,255,255,${0.6 * Math.sin(b * Math.PI)})`; c.fillRect(x, h - 28 - b * hh - 12, l, 22); c.restore(); }
      texte(c, v, x + l / 2, h - 9, FG(13), '#10201b');
    });
  } },
};

// ---------- 3. Mosaïque : tuiles de couleurs qui rebondissent ----------
const SO = (g, t = 700) => `${t} ${g}px 'Sora'`;
const COUL_M = ['#ff6a3d', '#3757ff', '#c9f04d', '#ffc9de', '#15151a'];
const ENCRE_M = ['#15151a', '#ffffff', '#15151a', '#15151a', '#ffffff'];
function tuile(c, x, y, w, h, i, t, dessin) {
  const k = rebond((t - 0.08 - i * 0.1) / 0.9); if (k <= 0) return;
  const b = (t - 2.6 - i * 0.22) % 4.5; const s = k * (t > 2.6 && b > 0 && b < 0.6 ? 1 - 0.035 * Math.sin(b / 0.6 * Math.PI) : 1);
  c.save(); c.translate(x + w / 2, y + h / 2); c.scale(s, s); c.translate(-w / 2, -h / 2);
  rond(c, 0, 0, w, h, 24); c.fillStyle = COUL_M[i % 5]; c.fill(); c.clip();
  // ronds qui flottent dans la tuile
  disque(c, w * 0.6 + Math.sin(t * 0.5 + i * 2) * w * 0.35, h * 0.4 + Math.cos(t * 0.6 + i) * h * 0.4, h * 0.45, 'rgba(255,255,255,.17)');
  disque(c, w * 0.4 + Math.sin(t * 0.8 + i * 3) * w * 0.4, h * 0.7 + Math.cos(t * 0.7 + i) * h * 0.3, h * 0.26, 'rgba(0,0,0,.08)');
  dessin(ENCRE_M[i % 5], w, h); c.restore();
}
const mosaique = {
  accueil: { h: 342, d: (c, t, w, h, g) => {
    tuile(c, 14, 6, 218, 156, 0, t, (e) => { texte(c, nb(Math.round(g.km * doux((t - 0.2) / 1.7))), 18, 82, SO(56), e, 'left', 182); texte(c, g.kmLong, 19, 108, SO(14, 500), e, 'left', 182); c.fillStyle = 'rgba(0,0,0,.16)'; rond(c, 18, 126, 182, 12, 6); c.fill(); c.fillStyle = e; rond(c, 18, 126, Math.max(12, 182 * g.partRonde * doux((t - 0.5) / 1.6)), 12, 6); c.fill(); });
    tuile(c, 242, 6, w - 256, 156, 1, t, (e, W, H) => { const f = g.cadre(W, H, 20); suivre(c, f, 0, traceVu(t), '#fff', 5); const p = f(g.k(t)); disque(c, p[0], p[1], 10, 'rgba(255,255,255,.3)'); disque(c, p[0], p[1], 6, '#c9f04d'); });
    g.sat.forEach((s, i) => { const W = (w - 48) / 3; tuile(c, 14 + i * (W + 10), 172, W, 78, i + 2, t, (e) => { texte(c, s.n, 14, 28, SO(13, 500), e, 'left', W - 26); texte(c, s.v, 14, 57, SO(21), e, 'left', W - 26); }); });
    tuile(c, 14, 260, w - 28, 76, 5, t, (e, W, H) => { const p = (W - 90) / g.sem.length; texte(c, 'Semaines', 16, 32, SO(13, 500), e, 'left', 70); texte(c, `${nb(g.sem.at(-1))} km`, 16, 56, SO(16), e, 'left', 66); g.sem.forEach((v, i) => { const hh = Math.max(6, v / g.semMax * (H - 22) * rebond((t - 0.8 - i * 0.05) / 0.9) * (1 + 0.05 * Math.sin(t * 3 + i))); c.fillStyle = i === g.iMax ? '#c9f04d' : e; rond(c, 86 + i * p, H - 10 - hh, p - 6, hh, 5); c.fill(); }); });
  } },
  sortie: { h: 270, d: (c, t, w, h, g) => {
    const k = g.k(t); const l = g.series.slice(0, 4); const deux = l.length > 1; const W = deux ? (w - 38) / 2 : w - 28; const H = l.length > 2 ? (h - 22) / 2 : h - 12;
    l.forEach((s, i) => tuile(c, 14 + (i % 2) * (W + 10), 6 + Math.floor(i / 2) * (H + 10), W, H, i, t, (e) => {
      const y = (q) => H - 8 - (auPoint(s.v, q) - s.min) / (s.max - s.min || 1) * (H - 70) * doux(t / 1.6);
      aire(c, y, W, H, e === '#ffffff' ? 'rgba(255,255,255,.28)' : 'rgba(21,21,26,.2)'); suivre(c, (q) => [q * W, y(q)], 0, traceVu(t), e, 3);
      texte(c, s.n, 14, 24, SO(13, 500), e, 'left'); texte(c, `${nb(auPoint(s.v, k), s.d)} ${s.u}`, 14, 50, SO(23), e, 'left', W - 26);
      disque(c, borne(k * W, 8, W - 8), y(k), 7, e); disque(c, borne(k * W, 8, W - 8), y(k), 3.4, e === '#ffffff' ? '#15151a' : '#fff');
    }));
  } },
  progres: { h: 336, d: (c, t, w, h, g) => {
    tuile(c, 14, 6, w - 28, 92, 4, t, (e, W) => { texte(c, g.ecartTexte, 18, 58, SO(42), '#c9f04d', 'left', 220); texte(c, g.ecartSous, 19, 80, SO(13, 500), e, 'left', 280); texte(c, `${nb(g.fraicheur)}`, W - 18, 52, SO(26), e, 'right'); texte(c, 'fraîcheur', W - 18, 72, SO(12, 500), e, 'right'); });
    const p = (w - 28 + 8) / 6; const noms = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    g.M26.forEach((v, i) => {
      const x = 14 + (i % 6) * p; const y = 110 + Math.floor(i / 6) * 112; const W = p - 8; const H = 102; const k = rebond((t - 0.3 - i * 0.06) / 0.9); if (k <= 0) return;
      c.save(); c.translate(x + W / 2, y + H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2); rond(c, 0, 0, W, H, 16); c.fillStyle = '#e4e1d8'; c.fill(); c.clip();
      const hh = H * v / g.mMax * doux((t - 0.6 - i * 0.06) / 1.2) * (1 + 0.02 * Math.sin(t * 2.4 + i)); c.fillStyle = ['#ff6a3d', '#7d92ff', '#c9f04d', '#ffa9ca'][i % 4]; c.fillRect(0, H - hh, W, hh);
      texte(c, noms[i], W / 2, 20, SO(12, 500), '#15151a'); texte(c, nb(Math.round(v)), W / 2, H - 12, SO(16), '#15151a', 'center', W - 6); c.restore();
    });
  } },
};

// ---------- 4. Néon : enseignes qui grésillent, éclair dans le tube, grille qui défile ----------
const OX = (g, t = 700) => `${t} ${g}px 'Oxanium'`;
const CYAN = '#19f0ff'; const ROSE = '#ff2fa0';
const gresille = (t, n) => (t < 0.1 ? 0 : t < 1.15 ? (hasard(Math.floor(t * 20) + n) > 0.42 ? 1 : 0.14) : 0.92 + 0.08 * Math.sin(t * 2.4 + n));
/** Trait lumineux : halo large et pâle, cœur clair (sans flou du navigateur, trop lent sur téléphone) */
function tube(c, f, k0, k1, coul, l, n = 140) { suivre(c, f, k0, k1, voile(coul, 0.1), l * 5.5, n); suivre(c, f, k0, k1, voile(coul, 0.22), l * 3, n); suivre(c, f, k0, k1, coul, l, n); suivre(c, f, k0, k1, 'rgba(255,255,255,.8)', l * 0.35, n); }
const enseigne = (c, s, x, y, police, coul, al, max) => { c.save(); c.shadowColor = coul; c.shadowBlur = 18; texte(c, s, x, y, police, '#fff', al, max); c.restore(); };
function grille(c, t, w, h, y0) {
  c.save(); c.beginPath(); c.rect(0, y0, w, h - y0); c.clip();
  for (let i = 0; i < 10; i++) { const k = ((i + t * 0.8) % 10) / 10; const y = y0 + k * k * (h - y0); trait(c, 0, y, w, y, voile(ROSE, 0.08 + k * 0.5), 1.4); }
  for (let i = -9; i <= 9; i++) trait(c, w / 2 + i * 16, y0, w / 2 + i * 82, h, voile(ROSE, 0.3), 1.2);
  c.restore();
}
const neon = {
  accueil: { h: 344, d: (c, t, w, h, g) => {
    grille(c, t, w, h, h - 78);
    const f0 = g.cadre(w - 60, 196, 12); const f = (k) => { const p = f0(k); return [p[0] + 30, p[1] + 14]; };
    c.globalAlpha = gresille(t, 1); tube(c, f, 0, 1, CYAN, 4); c.globalAlpha = 1;
    if (t > 1.3) for (let i = 0; i < 2; i++) { const k = ((t - 1.3) * 0.2 + i / 2) % 1; tube(c, f, Math.max(0, k - 0.05), k, '#ffffff', 5, 12); const p = f(k); for (let j = 0; j < 5; j++) disque(c, p[0] + (hasard(Math.floor(t * 18) + j) - 0.5) * 26, p[1] + (hasard(Math.floor(t * 18) + j + 40) - 0.5) * 26, 1.6, '#fff'); }
    c.globalAlpha = gresille(t - 0.15, 50); enseigne(c, `${nb(Math.round(g.km * doux(t / 1.8)))} km`, w / 2, 262, OX(52), ROSE, 'center', w - 40); c.globalAlpha = 1;
    texte(c, `${g.nom}`, w / 2, 288, OX(15, 600), '#b9b4e0', 'center', w - 40);
    g.sat.forEach((s, i) => { c.globalAlpha = gresille(t - 0.3 - i * 0.12, 80 + i * 30); const x = w * (i + 0.5) / 3; texte(c, s.n, x, 312, OX(13, 600), CYAN); texte(c, s.v, x, 333, OX(18), '#f6f3ff', 'center', 112); c.globalAlpha = 1; });
  } },
  sortie: { h: 262, d: (c, t, w, h, g) => {
    // soleil rayé et grille : le profil de la sortie est l'horizon
    const sy = melange(h, 104, doux(t / 2)); c.save(); c.beginPath(); c.arc(w / 2, sy, 66, 0, TOUR); c.clip(); c.fillStyle = degrade(c, 0, sy - 66, 0, sy + 66, '#ffd14a', ROSE); c.fillRect(0, 0, w, h); c.fillStyle = '#07060f'; for (let i = 0; i < 7; i++) { const y = sy - 6 + ((i * 12 + t * 7) % 84); c.fillRect(0, y, w, 1.5 + (y - sy + 6) * 0.07); } c.restore();
    const b = h - 46; const y = (k) => b - g.altA(k) * (h - 128) * doux(t / 1.8);
    aire(c, y, w, h, '#0b0918'); grille(c, t, w, h, b); c.globalAlpha = gresille(t, 7); tube(c, (k) => [k * w, y(k)], 0, 1, CYAN, 3); c.globalAlpha = 1;
    const k = g.k(t); const x = borne(k * w, 8, w - 8); tube(c, (q) => [x, melange(56, h, q)], 0, 1, ROSE, 1.4, 2); disque(c, x, y(k), 12, voile('#ffffff', 0.3)); disque(c, x, y(k), 5, '#fff');
    enseigne(c, g.reliefTexte(k), 18, 38, OX(26), CYAN, 'left'); if (g.mesure && g.mesure !== g.relief) enseigne(c, g.mesureTexte(k), w - 18, 38, OX(26), ROSE, 'right');
    texte(c, g.kmTexte(k), w / 2, 36, OX(14, 600), '#b9b4e0');
  } },
  progres: { h: 320, d: (c, t, w, h, g) => {
    c.globalAlpha = gresille(t, 3); enseigne(c, g.ecartTexte, 18, 50, OX(46), g.ecart >= 0 ? CYAN : ROSE, 'left', 230); c.globalAlpha = 1; texte(c, g.ecartSous, 18, 74, OX(14, 600), '#b9b4e0', 'left', 250);
    [['Forme', g.forme, CYAN], ['Fatigue', g.fatigue, ROSE]].forEach(([n, v, co], i) => { c.globalAlpha = gresille(t - 0.3 * i, 20 + i * 9); texte(c, `${n} `, w - 56, 34 + i * 28, OX(13, 600), '#b9b4e0', 'right'); enseigne(c, v, w - 18, 36 + i * 28, OX(21), co, 'right'); c.globalAlpha = 1; });
    grille(c, t, w, h, h - 60); const p = (w - 28) / g.sem.length;
    g.sem.forEach((v, i) => { const co = i === g.iMax ? ROSE : CYAN; const N = 18; const on = v / g.semMax * N * doux((t - 0.4 - i * 0.06) / 0.9) * (0.95 + 0.05 * Math.sin(t * 4.2 + i * 1.7)); for (let j = 0; j < N; j++) { const a = j < on; c.fillStyle = a ? voile(co, 0.25) : 'rgba(255,255,255,.04)'; if (a) c.fillRect(14 + i * p + 1, h - 34 - j * 10, p - 2, 9); c.fillStyle = a ? co : 'rgba(255,255,255,.05)'; c.fillRect(14 + i * p + 4, h - 32 - j * 10, p - 8, 5); } texte(c, v, 14 + (i + 0.5) * p, h - 10, OX(14), '#f6f3ff'); });
  } },
};

// ---------- 5. Carbone et or : plaques qui s'emboîtent, lumière sur le métal ----------
const SC = (g, t = 700) => `${t} ${g}px 'Saira Condensed'`;
function carbone(c, x, y, w, h) { c.fillStyle = '#17181a'; c.fillRect(x, y, w, h); for (let j = 0; j * 8 < h; j++) for (let i = 0; i * 8 < w; i++) { c.fillStyle = (i + j) % 2 ? '#1f2124' : '#131416'; c.fillRect(x + i * 8, y + j * 8, 8, 8); c.fillStyle = (i + j) % 2 ? '#26282c' : '#191a1c'; if ((i + j) % 2) c.fillRect(x + i * 8, y + j * 8 + 2, 8, 2); else c.fillRect(x + i * 8 + 2, y + j * 8, 2, 8); } }
/** Or qui prend la lumière : le reflet se promène avec t */
const or = (c, x0, y0, x1, y1, t, d = 0) => { const g = c.createLinearGradient(x0, y0, x1, y1); const k = 0.5 + 0.42 * Math.sin(t * 1.1 + d); g.addColorStop(0, '#a87a2a'); g.addColorStop(borne(k - 0.16, 0.01, 0.97), '#d9ab50'); g.addColorStop(borne(k, 0.02, 0.98), '#fff3c9'); g.addColorStop(borne(k + 0.16, 0.03, 0.99), '#e0b45a'); g.addColorStop(1, '#94681f'); return g; };
function plaque(c, x, y, w, h, i, t, dessin) {
  const k = doux((t - 0.05 - i * 0.13) / 0.75); c.save(); c.translate((1 - k) * (i % 2 ? 420 : -420), 0);
  const ch = 14; c.beginPath(); c.moveTo(x + ch, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - ch); c.lineTo(x + w - ch, y + h); c.lineTo(x, y + h); c.lineTo(x, y + ch); c.closePath();
  c.save(); c.clip(); couche(c, 'carbone', x, y, w, h, (q) => carbone(q, 0, 0, w, h)); const b = (((t - 1 - i * 0.22) % 4.5) + 4.5) % 4.5; if (t > 1 && b < 1.1) { const X = x - 60 + glisse(b / 1.1) * (w + 120); c.fillStyle = degrade(c, X - 40, y, X + 40, y + 20, 'rgba(255,232,170,0)', 'rgba(255,232,170,.2)', 'rgba(255,232,170,0)'); c.fillRect(x, y, w, h); } c.restore();
  c.strokeStyle = or(c, x, y, x + w, y + h, t, i); c.lineWidth = 1.6; c.stroke(); dessin(); c.restore();
}
const carbor = {
  accueil: { h: 340, d: (c, t, w, h, g) => {
    plaque(c, 14, 6, w - 28, 230, 0, t, () => {
      const x = 128; const y = 121; const r = 88; cercle(c, x, y, r, '#2b2c2f', 17);
      c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TOUR * g.partRonde * doux((t - 0.4) / 1.8)); const q = c.createConicGradient(t * 0.9, x, y); ['#a87a2a', '#fff3c9', '#d9ab50', '#94681f', '#f3d27c', '#a87a2a'].forEach((co, i) => q.addColorStop(i / 5, co)); c.strokeStyle = q; c.lineWidth = 17; c.stroke();
      for (let i = 0; i < 60; i++) { const a = i / 60 * TOUR; const e = Math.exp(-((((t * 14) % 80) - i) ** 2) / 8); trait(c, x + 70 * Math.cos(a), y + 70 * Math.sin(a), x + 74 * Math.cos(a), y + 74 * Math.sin(a), voile('#f3d27c', 0.25 + e), 1.6); }
      texte(c, nb(Math.round(g.km * doux(t / 1.8))), x, y + 12, SC(46), or(c, x - 50, 0, x + 50, 0, t), 'center', 124); texte(c, g.kmCourt, x, y + 34, SC(16, 600), '#c9bfa8', 'center', 120);
      g.sat.forEach((s, i) => { const Y = 42 + i * 64; c.fillStyle = or(c, 244, 0, 252, 40, t, i); c.beginPath(); c.moveTo(240, Y); c.lineTo(246, Y); c.lineTo(240, Y + 42); c.lineTo(234, Y + 42); c.fill(); texte(c, s.n, 256, Y + 14, SC(16, 600), '#c9bfa8', 'left', 108); texte(c, s.v, 256, Y + 40, SC(27), '#f4efe6', 'left', 108); });
    });
    plaque(c, 14, 246, w - 28, 88, 1, t, () => {
      const f0 = g.cadre(92, 76, 8); const f = (k) => { const p = f0(k); return [p[0] + 22, p[1] + 252]; }; suivre(c, f, 0, traceVu(t), or(c, 20, 250, 110, 330, t, 2), 4); const p = f(g.k(t)); disque(c, p[0], p[1], 5, '#fff3c9');
      texte(c, g.nom, 126, 278, SC(21), '#f4efe6', 'left', 230); texte(c, g.date, 126, 297, SC(15, 600), '#c9bfa8', 'left', 230); texte(c, g.chiffres.map((x) => `${compte(x, t)} ${x.u}`.trim()).join('   '), 126, 321, SC(18), '#f3d27c', 'left', 230);
    });
  } },
  sortie: { h: 258, d: (c, t, w, h, g) => plaque(c, 14, 6, w - 28, h - 12, 0, t, () => {
    const K = doux(t / 1.8); const y = (k) => h - 24 - g.altA(k) * (h - 122) * K; const L = w - 28; const n = 44;
    for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; const e = Math.exp(-((((t * 12) % 66) - i) ** 2) / 10); const Y = y(k); const x = 14 + i * L / n; c.fillStyle = degrade(c, 0, Y, 0, h - 8, e > 0.2 ? '#fff3c9' : '#e6bd66', '#4a3512'); c.beginPath(); c.moveTo(x + 1, Y + 3); c.lineTo(x + L / n - 1, Y - 1); c.lineTo(x + L / n - 1, h - 8); c.lineTo(x + 1, h - 8); c.fill(); }
    const k = g.k(t); const x = borne(14 + k * L, 20, w - 20); trait(c, x, 72, x, h - 8, '#f4efe6', 1.5); disque(c, x, y(k), 7, '#101113'); cercle(c, x, y(k), 7, '#fff3c9', 2.5);
    texte(c, g.reliefTexte(k), 30, 46, SC(34), '#f4efe6', 'left'); if (g.mesure && g.mesure !== g.relief) texte(c, g.mesureTexte(k), w - 30, 46, SC(34), or(c, w - 120, 0, w - 30, 0, t), 'right'); texte(c, g.kmTexte(k), 31, 66, SC(16, 600), '#c9bfa8', 'left');
  }) },
  progres: { h: 330, d: (c, t, w, h, g) => {
    plaque(c, 14, 6, w - 28, 96, 0, t, () => { texte(c, g.ecartTexte, 30, 62, SC(52), or(c, 30, 0, 220, 0, t), 'left', 220); texte(c, g.ecartSous, 31, 86, SC(16, 600), '#c9bfa8', 'left', 250); texte(c, `${g.fraicheur > 0 ? '+' : ''}${nb(g.fraicheur)}`, w - 32, 54, SC(34), '#f4efe6', 'right'); texte(c, 'fraîcheur', w - 32, 76, SC(15, 600), '#c9bfa8', 'right'); });
    plaque(c, 14, 112, w - 28, h - 118, 1, t, () => { const p = (w - 60) / g.sem.length; texte(c, `Kilomètres par semaine, record ${g.sem[g.iMax]}`, 30, 138, SC(17, 600), '#c9bfa8', 'left', w - 60);
      g.sem.forEach((v, i) => { const k = rebond((t - 0.5 - i * 0.07) / 1); const hh = Math.max(3, v / g.semMax * (h - 210) * k); const x = 30 + i * p; const l = p - 7; const y = h - 34 - hh; const d = 7; c.fillStyle = '#6b4c17'; c.beginPath(); c.moveTo(x + l, y); c.lineTo(x + l + d * 0.7, y - d); c.lineTo(x + l + d * 0.7, h - 34 - d); c.lineTo(x + l, h - 34); c.fill(); c.fillStyle = '#fff0c0'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + d * 0.7, y - d); c.lineTo(x + l + d * 0.7, y - d); c.lineTo(x + l, y); c.fill(); const e = Math.exp(-((((t * 6) % 18) - i) ** 2) / 1.5); c.fillStyle = degrade(c, x, y, x + l, h - 34, e > 0.3 ? '#fff3c9' : i === g.iMax ? '#ffe39a' : '#d9ab50', '#94681f'); c.fillRect(x, y, l, hh); texte(c, v, x + l / 2, h - 16, SC(15), i === g.iMax ? '#f3d27c' : '#c9bfa8'); }); });
  } },
};

export const SCENES_1 = { cockpit, verre, mosaique, neon, carbone: carbor };
