// Données fabriquées pour les scènes animées : deux ans de sorties, une sortie avec capteurs.
export function fausseSortie(debut, km, i = 0) {
  const n = 160; const la = 45.18; const lo = 5.72;
  const trace = Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; const r = 0.05 + 0.018 * Math.sin(3 * a + i) + 0.01 * Math.sin(7 * a); return [la + r * Math.sin(a), lo + 1.4 * r * Math.cos(a)]; });
  return { id: `f${i}`, debut, fin: debut + km * 144e3, sport: 2, sousSport: 7, nomSport: 'Vélo de route', nom: i ? `Sortie ${i}` : 'Montée de Chamrousse', distanceM: km * 1000, denivelePosM: Math.round(km * 14), dureeChronoS: km * 144, dureeMouvementS: km * 144, vitesseMoyMs: 6.94, fcMoy: 142, puissanceMoyW: 171, puissanceNormW: 189, cadenceMoy: 82, effortsW: { 1200: 220 + (i % 9) * 3 }, trace };
}
export const fauxPoints = (n = 900) => Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return { tS: i * 8, distanceM: k * 48000, lat: 45.18 + 0.05 * Math.sin(k * 6.28) + 0.008 * Math.sin(k * 40), lon: 5.72 + 0.07 * Math.cos(k * 6.28), altitudeM: 420 + 900 * Math.sin(k * Math.PI) ** 2 + 60 * Math.sin(k * 19), vitesseMs: 7 - 3 * Math.sin(k * Math.PI) + Math.sin(k * 60), puissanceW: 190 + 60 * Math.sin(k * 30) + 30 * Math.sin(k * 91), fc: 138 + 22 * Math.sin(k * Math.PI) + 5 * Math.sin(k * 44), cadence: 80 + 9 * Math.sin(k * 50) }; });
export function fausseAnnee(maintenant) {
  const l = []; const an = new Date(maintenant).getFullYear(); let i = 0;
  for (let t = new Date(an - 1, 0, 3, 9).getTime(); t < maintenant; t += (2.2 + (i % 5) * 0.6) * 864e5) { i++; const m = new Date(t).getMonth(); l.push(fausseSortie(t, Math.round((18 + (i * 37) % 52) * (0.6 + 0.6 * Math.sin((m + 1) / 13 * Math.PI))), i)); }
  l.at(-1).nom = 'Montée de Chamrousse';
  return l;
}
export const fauxProfil = { ftpW: 236, fcMaxBpm: 184, poidsKg: 95.4, pesees: [{ j: '2026-01-05', kg: 98 }, { j: '2026-12-20', kg: 95.4 }] };
export const fauxObjectifs = [{ id: 'a', type: 'distance', periode: 'annee', cible: 6000 }, { id: 'b', type: 'chiendistance', periode: 'annee', cible: 300 }, { id: 'c', type: 'ftp', periode: 'annee', cible: 250 }, { id: 'd', type: 'poids', periode: 'annee', cible: 90 }];
