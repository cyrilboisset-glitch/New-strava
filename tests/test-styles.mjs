// Styles de l'appli : catalogue, contrastes, données des scènes, et les 60 scènes dessinées sur un faux
// canvas (aucun NaN, aucun rayon négatif, même avec des données vides). TZ=Europe/Paris node tests/test-styles.mjs
import fs from 'fs';
import { STYLES, styleDe, niveauDe, variables, PAGES_SCENE } from '../js/styles.js';
import { SCENES, dessinerScene } from '../js/scenes.js';
import { donneesAnnee, donneesSortie, echantillonner, derniereAvecTrace, seriesSortie } from '../js/scenes-donnees.js';
import { fausseAnnee, fauxPoints, fausseSortie, fauxProfil, fauxObjectifs } from './faux-styles.mjs';

let echecs = 0;
const verif = (nom, ok, info = '') => { if (!ok) { echecs++; console.log(`✗ ${nom} — ${info}`); } else console.log(`✓ ${nom}`); };

// ---- Catalogue ----
verif('21 styles, numérotés de 0 à 20', STYLES.length === 21 && STYLES.every((s, i) => s.n === i));
verif('clés toutes différentes', new Set(STYLES.map((s) => s.cle)).size === 21);
verif('clé inconnue : style d’origine', styleDe('zzz').n === 0 && styleDe(undefined).n === 0 && niveauDe('x') === 'maximum' && niveauDe('aucune') === 'aucune');
verif('le style d’origine ne change aucune variable', Object.keys(variables(STYLES[0])).length === 0);
const css = fs.readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
for (const s of STYLES.slice(1)) {
  for (const p of s.charge) { const [, poids, nom] = p.match(/^(\d+) \d+px '(.+)'$/) ?? []; if (nom !== 'Barlow Condensed' && !css.includes(`font-family: '${nom}'; font-weight: ${poids};`)) verif(`police ${p} du style ${s.nom}`, false, 'absente de styles.css'); }
}
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const faibles = [];
for (const s of STYLES.slice(1)) {
  const v = variables(s);
  for (const [a, b, min] of [['texte', 'surface', 7], ['texte-2', 'surface', 4.5], ['texte-3', 'surface', 4.5], ['texte', 'surface-2', 7], ['texte-2', 'surface-2', 4.5], ['texte', 'fond', 4.5], ['accent-texte', 'accent', 4.5], ['accent-trait', 'surface', 4.5], ['cuivre', 'surface', 4], ['trace-carte', 'blanc', 3]]) {
    const k = contraste(v[`--${a}`], b === 'blanc' ? '#ffffff' : v[`--${b}`]); if (k < min) faibles.push(`${s.nom} ${a}/${b} ${k.toFixed(2)}`);
  }
}
verif('textes lisibles dans les 20 styles', faibles.length === 0, faibles.join(', '));

// ---- Données ----
const maintenant = new Date(2026, 11, 30, 18).getTime();
const sorties = fausseAnnee(maintenant);
const derniere = derniereAvecTrace(sorties);
const pts = fauxPoints();
const g = donneesAnnee({ sorties, profil: fauxProfil, objectifs: fauxObjectifs, maintenantMs: maintenant, derniere, seriesDerniere: seriesSortie(pts) });
const total = sorties.filter((s) => new Date(s.debut).getFullYear() === 2026).reduce((a, s) => a + s.distanceM / 1000, 0);
verif('km de l’année = somme des sorties', Math.abs(g.km - total) < 1e-6, `${g.km} / ${total}`);
verif('objectif de l’année pris en compte', Math.abs(g.part - total / 6000) < 1e-9 && g.butTexte.startsWith('Objectif 6'));
verif('12 mois, somme juste', g.M26.length === 12 && g.M25.length === 12 && Math.abs(g.M26.reduce((a, b) => a + b, 0) - total) < 1e-6);
verif('11 semaines', g.sem.length === 11 && g.semMax >= Math.max(...g.sem));
verif('FTP, objectif chien, poids', g.sat[0].v === '236 W' && g.sat[1].n === 'Chien' && g.sat[2].v === '95,4 kg', JSON.stringify(g.sat));
verif('courbes de 0 à 1', [...g.c26, ...g.c25].every(([x, y]) => x >= 0 && x <= 1.001 && y >= 0 && y <= 1.001));
const e = echantillonner(pts, 'altitudeM');
verif('échantillons : 120 valeurs, extrêmes proches', e.length === 120 && Math.abs(Math.max(...e) - Math.max(...pts.map((p) => p.altitudeM))) < 12);
verif('capteur absent : null', echantillonner(pts.map((p) => ({ ...p, fc: null })), 'fc') === null);
const troue = echantillonner(pts.map((p, i) => (i > 300 && i < 500 ? { ...p, fc: null } : p)), 'fc');
verif('trous comblés', troue.every((v) => Number.isFinite(v)));
const s = donneesSortie({ s: derniere, pts, profil: fauxProfil });
verif('sortie : mesure principale puissance, relief altitude', s.mesure.cle === 'puissance' && s.relief.cle === 'altitude');
verif('sortie : lecture au curseur', /^\d+ W$/.test(s.mesureTexte(0.5)) && s.reliefTexte(0.5).endsWith(' m') && s.kmTexte(1).startsWith('km '), `${s.mesureTexte(0.5)} ${s.reliefTexte(0.5)}`);
verif('sortie sans points : pas de scène', donneesSortie({ s: derniere, pts: [], profil: fauxProfil }) === null);
const muscu = donneesSortie({ s: { ...derniere, distanceM: 0, nomSport: 'Musculation', nom: '' }, pts: pts.map((p) => ({ tS: p.tS, distanceM: 0, fc: p.fc })), profil: fauxProfil });
verif('séance sans GPS : cardio seul', muscu.series.length === 1 && muscu.relief.cle === 'fc' && muscu.mesure === muscu.relief && !muscu.tracePresente);
const plat = donneesSortie({ s: derniere, pts: pts.map((p) => ({ ...p, altitudeM: 200 + (p.tS % 3) })), profil: fauxProfil });
verif('parcours plat : pas de fausse montagne', Math.max(...[0, 0.2, 0.5, 0.8, 1].map(plat.altA)) < 0.65);

// ---- Les 60 scènes sur un faux canvas ----
let fautes = []; let ou = '';
const fini = (nom, a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) fautes.push(`${ou} ${nom}(${a.join(',')})`); };
let appels = 0;
const proto = {
  arc(...a) { fini('arc', a); if (a[2] < 0) fautes.push(`${ou} rayon négatif`); }, ellipse(...a) { fini('ellipse', a); if (a[2] < 0 || a[3] < 0) fautes.push(`${ou} rayon négatif`); },
  measureText: (t) => ({ width: String(t).length * 10 }), createLinearGradient(...a) { fini('degrade', a); return { addColorStop(k, co) { if (!(k >= 0 && k <= 1)) fautes.push(`${ou} arrêt ${k}`); if (/NaN|undefined/.test(co)) fautes.push(`${ou} couleur ${co}`); } }; },
  createRadialGradient(...a) { return this.createLinearGradient(...a); }, createConicGradient(...a) { return this.createLinearGradient(...a); },
  fillText(t, ...a) { fini('texte', a); if (/NaN|undefined|null/.test(t)) fautes.push(`${ou} texte « ${t} »`); },
};
const faux = new Proxy({}, { get: (_, n) => proto[n]?.bind(proto) ?? ((...a) => { appels++; fini(n, a); }), set: (_, n, v) => { if (typeof v === 'number' && !Number.isFinite(v)) fautes.push(`${ou} ${String(n)}=${v}`); if (typeof v === 'string' && /NaN|undefined/.test(v)) fautes.push(`${ou} ${String(n)}=${v}`); return true; } });
const vide = donneesAnnee({ sorties: [], profil: { ftpW: 236, fcMaxBpm: 180, poidsKg: 98, pesees: [] }, maintenantMs: maintenant });
const premier = donneesAnnee({ sorties: [fausseSortie(new Date(2026, 0, 1, 10).getTime(), 30)], profil: fauxProfil, maintenantMs: new Date(2026, 0, 1, 12).getTime(), derniere: fausseSortie(new Date(2026, 0, 1, 10).getTime(), 30) });
verif('année vide : aucun texte faux', vide.km === 0 && vide.pct === '' && vide.kmLong === 'km en 2026' && vide.c25.length === 0);
const jeux = { accueil: [g, vide, premier], progres: [g, vide, premier], sortie: [s, muscu, plat] };
for (const st of STYLES.slice(1)) for (const p of PAGES_SCENE) {
  const sc = SCENES[st.cle]?.[p]; if (!sc) { verif(`scène ${st.cle}/${p}`, false, 'absente'); continue; }
  jeux[p].forEach((d, i) => { for (const t of [0, 0.02, 0.3, 0.7, 1.3, 2.2, 2.7, 4.1, 7.5, 11.3, 63.7]) { ou = `${st.cle}/${p} jeu ${i} t=${t}`; try { dessinerScene(faux, sc, t, d, 1); } catch (err) { fautes.push(`${ou} : ${err.message}`); } } d.kForce = 0.37; dessinerScene(faux, sc, 5, d, 1); d.kForce = null; });
}
verif('60 scènes × 3 jeux de données × 12 instants sans erreur', fautes.length === 0, `${fautes.length} fautes, dont ${[...new Set(fautes)].slice(0, 12).join(' | ')}`);
verif('les scènes dessinent vraiment', appels > 100000, String(appels));

console.log(echecs ? `${echecs} échec(s)` : '0 échec'); process.exit(echecs ? 1 : 0);
