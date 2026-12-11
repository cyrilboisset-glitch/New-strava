// FIT fabriqué avec des changements de vitesse (événements 42 / 43), pour test-transmission.mjs et les essais dans le navigateur.
// 10 min à 250 W, 90 tr/min, 8 m/s ; file_id, session et records ; forme : 'champs' (champs 9 à 12) ou 'donnee' (champ 3 compacté).
export const DEBUT_VITESSES = Date.UTC(2026, 11, 10, 8, 0, 0);
const EPOQUE_FIT_S = 631065600;
const tFit = (ms) => Math.round(ms / 1000) - EPOQUE_FIT_S;

// FIT fabriqué : un enregistrement par seconde pendant 10 min (250 W, 90 tr/min, 8 m/s), et des événements de vitesse
// forme : 'champs' (champs 9 à 12 séparés) ou 'donnee' (champ 3 compacté)
export function fauxFitVitesses(evenements, forme = 'champs', { debutMs = DEBUT_VITESSES, serie = 4321, sport = 2, sousSport = 0 } = {}) {
  const DEBUT = debutMs;
  const morceaux = [];
  const ecrire = (taille, f) => { const b = new DataView(new ArrayBuffer(taille)); f(b); morceaux.push(new Uint8Array(b.buffer)); };
  const definir = (local, global, champs) => ecrire(6 + champs.length * 3, (v) => {
    v.setUint8(0, 0x40 | local); v.setUint16(3, global, true); v.setUint8(5, champs.length);
    champs.forEach(([num, taille, type], i) => { v.setUint8(6 + i * 3, num); v.setUint8(7 + i * 3, taille); v.setUint8(8 + i * 3, type); });
  });
  const donnees = (local, champs, valeurs) => ecrire(1 + champs.reduce((a, c) => a + c[1], 0), (v) => {
    v.setUint8(0, local);
    let o = 1;
    champs.forEach(([, t], i) => { if (t === 1) v.setUint8(o, valeurs[i]); else if (t === 2) v.setUint16(o, valeurs[i], true); else v.setUint32(o, valeurs[i], true); o += t; });
  });
  const fileId = [[0, 1, 0x00], [1, 2, 0x84], [3, 4, 0x8c], [4, 4, 0x86]];
  definir(0, 0, fileId);
  donnees(0, fileId, [4, 1, serie, tFit(DEBUT)]);
  const record = [[253, 4, 0x86], [3, 1, 0x02], [4, 1, 0x02], [5, 4, 0x86], [6, 2, 0x84], [7, 2, 0x84]];
  definir(1, 20, record);
  for (let s = 0; s <= 600; s++) donnees(1, record, [tFit(DEBUT + s * 1000), 140, 90, s * 800, 8000, 250]);
  const champsEvt = forme === 'donnee'
    ? [[253, 4, 0x86], [0, 1, 0x00], [1, 1, 0x00], [3, 4, 0x86]]
    : [[253, 4, 0x86], [0, 1, 0x00], [1, 1, 0x00], [9, 1, 0x0a], [10, 1, 0x0a], [11, 1, 0x0a], [12, 1, 0x0a]];
  definir(2, 21, champsEvt);
  for (const e of evenements) {
    const evt = e.evt;
    if (forme === 'donnee') {
      const data = (e.arriereNum | (e.arriereDents << 8) | (e.avantNum << 16) | (e.avantDents << 24)) >>> 0;
      donnees(2, champsEvt, [tFit(DEBUT + e.t * 1000), evt, 3, data]);
    } else donnees(2, champsEvt, [tFit(DEBUT + e.t * 1000), evt, 3, e.avantNum, e.avantDents, e.arriereNum, e.arriereDents]);
  }
  const session = [[253, 4, 0x86], [2, 4, 0x86], [5, 1, 0x00], [6, 1, 0x00], [7, 4, 0x86], [8, 4, 0x86], [9, 4, 0x86], [20, 2, 0x84], [16, 1, 0x02]];
  definir(3, 18, session);
  donnees(3, session, [tFit(DEBUT + 600000), tFit(DEBUT), sport, sousSport, 600000, 600000, 480000, 250, 140]);
  const taille = morceaux.reduce((a, m) => a + m.length, 0);
  const entete = new DataView(new ArrayBuffer(14));
  entete.setUint8(0, 14); entete.setUint8(1, 0x10); entete.setUint16(2, 2100, true); entete.setUint32(4, taille, true);
  '.FIT'.split('').forEach((c, i) => entete.setUint8(8 + i, c.charCodeAt(0)));
  const res = new Uint8Array(14 + taille + 2);
  res.set(new Uint8Array(entete.buffer), 0);
  let o = 14;
  for (const m of morceaux) { res.set(m, o); o += m.length; }
  return res.buffer;
}

