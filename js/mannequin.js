// Mannequin des muscles travaillés (style Zepp) : vue de face et de dos, muscle
// principal en rouge, secondaire en orange, non ciblé en gris. On touche une zone
// pour changer son état : aucun -> principal -> secondaire -> aucun.
// Gardé dans la sortie : sortie.muscles = { pecs: 'p', triceps: 's' }.
// Le dessin (SVG à la main) et les états sont testés dans tests/test-mannequin.mjs.
import { completerSortie } from './db.js';
import { echapper } from './format.js';

export const MUSCLES = {
  trapezes: 'Trapèzes', epaules: 'Épaules', pecs: 'Pectoraux', biceps: 'Biceps', triceps: 'Triceps', avantbras: 'Avant-bras',
  abdos: 'Abdominaux', obliques: 'Obliques', dos: 'Dos', lombaires: 'Bas du dos', fessiers: 'Fessiers',
  cuisses: 'Quadriceps', ischios: 'Ischio-jambiers', mollets: 'Mollets',
};
export const ETATS = { p: 'principal', s: 'secondaire' };

/** aucun -> principal -> secondaire -> aucun */
export const etatSuivant = (e) => (e === 'p' ? 's' : e === 's' ? undefined : 'p');

/** Muscles nettoyés : seulement les zones connues, états p / s */
export function nettoyer(muscles) {
  const res = {};
  for (const [m, e] of Object.entries(muscles ?? {})) if (MUSCLES[m] && ETATS[e]) res[m] = e;
  return res;
}

/** « Principaux : Pectoraux · Secondaires : Triceps » ; '' si rien */
export function resumeMuscles(muscles) {
  const m = nettoyer(muscles);
  const liste = (e) => Object.keys(MUSCLES).filter((k) => m[k] === e).map((k) => MUSCLES[k]);
  const p = liste('p'); const s = liste('s');
  return [p.length ? `Principaux : ${p.join(', ')}` : '', s.length ? `Secondaires : ${s.join(', ')}` : ''].filter(Boolean).join(' · ');
}

// ---- Dessin : planche d'anatomie (écorché), moitié gauche (x < 100), la droite est son miroir ----
// Canon d'un adulte athlétique de 8 têtes (une tête = 51) : sommet 6, menton 57, épaules 76,
// mamelons 108, nombril 159, entrejambe 212, genoux 302, chevilles 393, plante 416.
// Épaules ≈ 2,3 têtes de large, taille ≈ 1 tête, bras légèrement écartés.
// Les muscles qu'on peut choisir sont des zones (classe « forme ») ; tous les autres muscles du
// corps sont dessinés en fond, plus sombres. Les fibres suivent le sens des muscles ; un dégradé
// donne le relief.

// la moitié droite chevauche la gauche de 0,4 au milieu : pas de fente entre les deux
const SYM = 'matrix(-1 0 0 1 199.6 0)';

// Silhouette : tête et contour d'une moitié du corps (bras, main, jambe, pied compris)
const TETE = 'M100 6C90 6 84 13.5 83.5 25C83.3 28 83.4 30 83.7 32C81.5 30.5 80 32 80.3 35.5C80.6 39.5 82 42.5 84.2 42.5'
  + 'C85 47.5 88 52.5 92.5 55.5C95 57 97.6 57.6 100 57.6Z';
const CORPS = 'M100 55L90 56C89.5 61 89 65 87.5 68.5C82 71.5 74 74 66 76C59 77.5 50 80 45.5 86C42 91 40.8 98 41 106'
  + 'C41.2 113 41.5 118 41 124C40 133 39.2 143 38.6 152C38.4 156 38 160 37.4 164C35.6 171 34.6 180 34.4 190C34.2 198 34.2 205 34.3 212'
  + 'C33 219 31.2 228 31 237C30.8 246 32 254 34.5 260C36 263.5 39 264.5 41 262.5C42.5 257 43.5 250 44 244C45.5 241 47.5 237 48.5 232'
  + 'C49.2 227 47.8 220 45.5 215.5C45 213 44.5 211.5 44.5 210C46 200 48.5 190 51 180C52.5 174 53.5 168 53.8 162'
  + 'C54.5 156 55.8 149 56.5 141C57.2 132 57.4 122 59 113C59.5 110 61 108 63 107'
  + 'C64 114 65 121 65.5 128C66.5 140 69 152 72 162C73 167 73.2 172 72.6 177C72 183 70.8 187 69.5 191C67 198 65.6 205 65.5 212'
  + 'C63.5 226 63.3 244 64.6 260C66 276 69 290 72.5 300C73.6 304 73.8 309 73 314C70.5 323 69.8 334 70.8 345C72 358 76 374 79.5 388'
  + 'C80.5 392 80 396 79.5 399C78.6 404 78.6 410 80.5 413.5C84 416.5 91 416.8 95.5 415.5C96.8 413 96.6 408 96 403C95.5 399 94.6 395 93.8 391'
  + 'C93.6 383 95.6 370 97 357C98.2 345 98.2 334 96.8 324C95.8 316 95.8 309 96.4 302C97.4 288 98.4 272 99 256C99.5 240 99.8 226 100 212Z';

// Avant-bras, même dessin de face et de dos : muscles du dehors (long supinateur, extenseurs)
// et du dedans (fléchisseurs)
const AVANT_BRAS = [
  'M45.5 162C42 164 39 168 37.5 175C36 185 35.5 197 35.6 209L39.4 210C40 198 41.5 186 43.6 176C44.6 171 45.5 166.5 45.5 162Z',
  'M46.5 162C45.2 170 43.4 180 41.8 190C40.6 198 40 205 40 210.5L44.4 211C45.6 202 47.8 192 50.2 182C51.6 176 53 169 53.6 163C51.3 161.8 48.8 161.6 46.5 162Z',
];

// Muscles de fond (non choisissables) : { face, dos } -> chemins de la moitié gauche
const FOND = {
  face: [
    // muscles du devant du cou
    'M99.8 58.5L96 59.5C96 65 96.8 69.5 98.2 73L99.8 73.5Z',
    // sterno-cléido-mastoïdien
    'M85 43C87.5 51 92 61 97.5 71.5L98.5 74L95 74.5C90.5 66 86.5 56 83.8 47Z',
    // bord du grand dorsal, sous l'aisselle
    'M63 107C64.2 114 65.3 121 65.8 129L68 126C67 119 65.5 112 63 107Z',
    // dentelé antérieur : quatre digitations sur les côtes
    'M65.5 108.5C68.5 109.5 71 111.8 72.3 115L68.8 116C67.8 113.5 66.8 111 65.5 108.5Z',
    'M66.4 117C69.6 118 72.2 120.5 73.4 123.8L69.8 124.6C68.8 122 67.6 119.4 66.4 117Z',
    'M67.2 125.5C70.4 126.5 73 129 74.2 132.3L70.6 133C69.6 130.5 68.4 128 67.2 125.5Z',
    'M68 134C71 135 73.4 137.5 74.6 140.5L71.2 141C70.3 138.7 69.2 136.3 68 134Z',
    // tenseur du fascia lata
    'M68.5 197C66.2 204 65.3 213 65.8 222C68.5 218 70.6 212 71.8 206C71.3 202 70.2 199 68.5 197Z',
    // couturier : de la hanche au dedans du genou
    'M69.5 196C75.5 207 82 218 87.2 230C91.5 241 94.5 257 96.2 273C97.2 285 97.2 296 96.6 305L94 305C94 295 93.6 284 92.4 272C90.6 256 87 242 82.5 231C78.5 221 74 210 69.5 196Z',
    // adducteurs
    'M99 214C94.5 220 89.5 229 86.5 240C88.5 249 91.5 256 94.6 260C97.5 250 99.3 234 99.7 220Z',
    // rotule
    'M80.5 299.5C80 304.5 81.5 309.5 85.5 311.5C89.5 309.5 91 304.5 90.5 299.5C88.5 296.5 82.5 296.5 80.5 299.5Z',
    // jambier antérieur
    'M75 318C74 332 75 346 77.5 360C79 368 81 376 83 385L85.5 385C84.5 373 83.5 359 83 345C82.5 335 81 325 79 317Z',
    // soléaire, côté intérieur
    'M93 371C91.6 378 91.1 384 91.5 390L94 390C94.4 382 95.5 374 96.6 364C95.6 367.5 94.5 369.5 93 371Z',
  ],
  dos: [
    // bandelette ilio-tibiale
    'M65.5 226C65 244 65.6 262 67.2 278C68.2 287 69.8 294 71.4 299.5L73 296.5C71.5 284.5 70.4 268.5 69.9 252C69.6 242 69 233 65.5 226Z',
    // grand adducteur
    'M90.2 252.5C93 262.5 95.4 274.5 96.9 286.5C98.3 276.5 99.2 264.5 99.4 252.5Z',
    // creux du genou
    'M79.5 308C82.5 312 86.5 313.5 90.5 312C89 315 85.5 316.5 82 315.5C80.5 314 79.7 311 79.5 308Z',
    // soléaire et tendon d'Achille
    'M76.5 364C78.5 372 81.5 380 84 388.5L88.4 388.5C90.4 380 93 372 95.2 364C92 370 88.4 373.5 85.8 374.5C82.2 373.5 79 369 76.5 364Z',
  ],
};

// Traits fins (os, tendons, sillons) : { face, dos }
const DOIGTS = 'M35.5 248L37.2 259.5M38.6 247L39.8 261.5M41.5 245.5L41.8 259';
const TRAITS = {
  face: [
    'M98 75.5C91 74.8 82 75.6 66 78', // clavicule
    'M99.8 118L99.8 208', // ligne blanche, entre les abdominaux
    'M98.6 160C98.6 158.3 101 158.3 101 160C101 162 98.6 162 98.6 160', // nombril
    'M69.8 190C78 196 88 204 96.5 211', // pli de l'aine
    'M85.5 311.5L85.5 318', // tendon de la rotule
    'M86.5 318C85.8 334 86 354 87.5 376', // tibia
    DOIGTS,
    'M44.5 241C45.8 236 46.8 231 47.2 226', // pouce
    'M83 413.5L83.5 409.5M87 415L87 410.5M91 415.5L90.8 411', // orteils
  ],
  dos: [
    'M100 58L100 210', // colonne (dessinée deux fois, au même endroit)
    'M91 90C86.5 96.5 81 100.5 74.5 102.5', // épine de l'omoplate
    'M95 50C93.5 56 92.5 61 92 65', // muscles de la nuque
    'M99.5 214C95 222 92 232 90 245', // pli fessier
    'M45.2 158.8C44.6 160.8 44.2 162.3 44 163.5', // olécrane (coude)
    DOIGTS,
  ],
};

// Zones choisissables : { face: [chemins gauche], dos: [chemins gauche] } ; plusieurs chemins = un seul muscle
const ZONES = {
  trapezes: {
    face: ['M89.8 58C89.4 63 88.4 67 86.5 70C81 73 73.5 75 66 76.8C72.5 78 79.5 77.5 85 75.6C89 74 91.6 70.5 92.6 65.5Z'],
    dos: ['M100 44C96.5 45 93 47 91 50C90.3 57 89.5 63 87.8 68.5C82 72 74 74.5 65.5 76.5C71.5 79.5 77.5 82.5 82.5 86C87.2 92 90.4 102 92.7 113C95.2 125 97.6 139 100 152Z'],
  },
  epaules: {
    face: ['M70 77.5C61 77.2 52.5 80 47.2 86.5C43.2 91.5 41.8 99 42.2 107C42.6 114 43.8 120 46 125C48.6 120 51.5 113 54.5 106C57.5 99 61.5 92 66.5 86.5C69 83.5 70.2 80.5 70 77.5Z'],
    dos: ['M65.5 76.5C57 77 50 80 46 86C42.8 91 41.8 98.5 42.2 106.5C42.6 113.5 43.8 120 46 125C49.5 116 54 107 59.5 99.5C63.5 94 69 89.5 74.5 86.5C71.5 82 68.8 78.6 65.5 76.5Z'],
  },
  // grand pectoral : chef claviculaire et chef sternal, en éventail vers le bras
  pecs: { face: ['M98.6 77.8C90 76.5 80 77 71.5 78.5C67.5 80.5 64.5 84 62.5 88.5C60.8 92.5 59.8 96.5 59.6 100C63.5 101 66.5 102.5 68.5 105C71.5 110.5 77 115.5 84.5 117C90.5 118 95.5 117.6 98.6 116Z'] },
  // biceps et, dessous côté extérieur, brachial
  biceps: { face: [
    'M53.5 114C50.2 122 48.4 132 48.4 143C48.4 151 50.5 157 53.5 160.5C55.4 157 56.2 150 56.4 142C56.6 132 55.8 122 53.5 114Z',
    'M44.2 127C42.5 135 41.4 144 41.6 152C42.4 157 44.5 160.5 47 162C45.8 155 45.4 146 46 137C45.6 133 45 129.5 44.2 127Z',
  ] },
  // triceps : chef long (dedans) et chef latéral (dehors)
  triceps: { dos: [
    'M53 116C50 124 48.4 134 48.6 144C48.8 151.5 51.2 157 54.2 160C56 155 56.6 147.5 56.5 139C56.4 130 55.3 122 53 116Z',
    'M45.2 118C43 126 41.6 136 41.4 146C41.6 151.5 43 156 45.2 158.8C45 150 45.4 140 47 130C46.9 125.5 46.2 121 45.2 118Z',
  ] },
  avantbras: { face: AVANT_BRAS, dos: AVANT_BRAS },
  // grand droit : quatre rangées séparées par les intersections tendineuses
  abdos: { face: [
    'M99.4 120C95.6 119.4 92.2 119.8 90 121.2C89.3 125.8 89.3 130.2 89.8 134.5C92.6 135.8 96 136 99.4 135.5Z',
    'M99.4 138.8C95.6 138.3 92.2 138.6 90 139.8C89.5 144.4 89.5 148.6 90 152.6C93 153.9 96.2 154.1 99.4 153.6Z',
    'M99.4 156.4C95.8 156 92.6 156.3 90.4 157.4C90 161.6 90.1 165.4 90.6 169.2C93.4 170.3 96.6 170.5 99.4 170.2Z',
    'M99.4 173.6C95.8 173.1 92.6 173.6 90.6 175C90.7 185 92 195 94.6 202.5C96 205.8 97.6 207.6 99.4 208.2Z',
  ] },
  // grand oblique : flanc, des côtes à la crête iliaque (aussi visible de dos)
  obliques: {
    face: ['M87.5 120C81.5 121 76 123.5 72.5 127.5C70.5 131 70 135 70.8 140C71.8 150 73 160 73 168C73 175.5 71.6 182.5 69.8 189.5C75.5 191.5 82 195 88 199.5C89.3 192 89.6 182 89.6 172C89.6 156 89 138 87.5 120Z'],
    dos: ['M74.8 177C72.4 184 70.4 190.5 69.2 197.5C74.6 196 80.5 195.6 86.4 196C86.6 190.6 87.8 185.4 88.6 181.4C83.6 181.4 79 180 74.8 177Z'],
  },
  // grand dorsal, sous-épineux et grand rond
  dos: { dos: [
    'M62.6 112C64 122.5 66 133.5 68.8 145C71 155 72.6 165.5 74.2 175.5C79 179 84.6 181 89 180.2C92.6 171 95.5 161 97.8 152C95.2 140.5 92.6 129.5 89.8 119.2C86.6 116.8 82.5 116.6 78.5 117.4C72.5 118.4 66.8 116.3 62.6 112Z',
    'M75.5 87C70 90 65 95 62.8 101.5C66.5 106 72.5 109 79.5 110.5C84.5 111.5 88.6 110.8 91.2 109C89.5 101 86.5 93.5 81.5 88.5C79.5 87.4 77.5 87 75.5 87Z',
    'M62.5 104.5C65.5 109 70 112 75.5 113.6C79 114.5 82 114.4 84.5 113.4C81.5 117.6 76.5 119.4 71 119C67 118.5 64.2 115.5 62.8 111.5Z',
  ] },
  // érecteurs du rachis
  lombaires: { dos: ['M98.9 152C96.6 160.5 94.5 170 92.3 179.5C90.4 188.5 90 197 91.5 205.5C94.4 206.6 96.7 207 98.9 207Z'] },
  // grand fessier et moyen fessier
  fessiers: { dos: [
    'M90.6 206.2C82 205.6 74.2 208 69 214C66 221 65.6 231 67.5 240C71.2 247.5 80.5 251.5 89.5 251.5C94.5 251.5 97.8 250.6 99.3 248.6L99.3 210.8C96.8 208.4 94 206.8 90.6 206.2Z',
    'M86.4 196C79.5 196 73.5 197.8 69.3 200.5C67.8 205 67.3 209.5 68.6 214C73.4 208 81.2 205.6 90.6 206.2C89.4 202.2 87.9 199 86.4 196Z',
  ] },
  // vaste externe, droit fémoral, vaste interne (la « goutte » au-dessus du genou)
  cuisses: { face: [
    'M66.5 216C64.6 231 64.4 248 65.7 263C67.1 278 70 291 73 300.5C77 298.5 79.2 292.5 79.6 285C80 269 78.2 249 75.4 231C74 223 70.8 218 66.5 216Z',
    'M75 220C77.8 238 80 258 81 277C81.8 286 83.2 292.6 85.6 297.2C88.2 293 89.5 286.5 89.6 277C89.8 258 87.8 238 83.2 223C80.5 218.5 77.5 218.2 75 220Z',
    'M90.6 258C89 270 88 283.5 87.8 293C89.6 300 92.8 304 96 303C97.8 296.5 97.9 286.5 96.7 277.5C95.6 268.5 93.3 261.2 90.6 258Z',
  ] },
  // biceps fémoral (dehors), semi-tendineux et semi-membraneux (dedans)
  ischios: { dos: [
    'M68.5 251C67 263 67.6 277 69.7 289C71.3 297 74.4 303 78 307.5C80.6 303 82 296 82 287.5C82 274.5 80.4 261.5 78 252C74.8 250.6 71.6 250.4 68.5 251Z',
    'M80.8 252C83.4 264.6 85 278.6 85.4 290.6C85.9 297.6 87.4 303 90 306.2C93 301.6 94.2 294.6 94.2 286.6C94.2 273.6 92.6 261.6 90 252C87 251 83.8 251 80.8 252Z',
  ] },
  // jumeaux : vus de face sur les bords, de dos en entier
  mollets: {
    face: [
      'M95 320C97.5 330 98 342 97 354C96 362 94.6 368 93 372C90.4 364 89.3 352 89.3 342C89.3 332 91.4 324 95 320Z',
      'M73 320C71 330 71 342 72.5 352C73.5 358 75 362 76.5 364C75.5 352 75 340 75 330C74.5 326 73.9 322 73 320Z',
    ],
    dos: [
      'M73.4 316C70.6 326 70.2 338 72.2 350C73.7 358 76.7 364 80.2 367C82.7 360 84.2 350 84.2 340C84.2 330 82.2 322 79.2 316C77.2 315 75.2 315 73.4 316Z',
      'M85.2 316C86.7 326 87.2 340 86.7 352C86.2 360 86.2 366 87.7 372C91.9 370 95.4 362 96.9 352C98 340 97 326 94 317C91 315.5 88 315.5 85.2 316Z',
    ],
  },
};

// Fibres : traits fins dans le sens des muscles
const FIBRES = {
  trapezes: {
    face: ['M88.5 61C86.5 67 82 71 74 74.5M87.5 64C83.5 70 78 73.5 70.5 75.8'],
    dos: ['M93 52C90.5 63 83 70.5 70 75.5M96.5 66C93 75 87 82 79 85.5M98.5 90C96 100 93.5 108 92.2 112M99.4 114C97.8 126 98.4 138 99.6 148'],
  },
  epaules: {
    face: ['M64 82C57 90 52 102 49.2 117M58.5 80.5C52.5 88.5 48.6 99.5 47.2 113M67 86C62 94 57 104 53 114'],
    dos: ['M68 80.5C60 88 54.5 100 50.5 116M61 79C54.5 87 50 98.5 48 112M72 84.5C65.5 90.5 59.5 100 54.5 111'],
  },
  pecs: { face: ['M97 82C86 84 74 88 62.5 94M97 90C86 92 74 95.5 61.5 98.6M96.6 98.5C86 100 75 101 64.5 101.8M96 107C86.5 108 77 107 68.5 104.6M92 115C84 113.5 76.5 110 70 106', 'M96 86.2C88 87 79.5 88.5 72 90.5'] },
  biceps: { face: ['M52 121C50.5 131 50.4 143 52.4 154M54.6 121C54.6 131 54.8 143 55.2 152', 'M43.8 136C43.2 143 43.4 150 45 157'] },
  triceps: { dos: ['M51.8 123C50.4 133 50.4 145 52.8 155M54.8 124C54.8 134 55 144 55.4 151', 'M44 128C43.2 137 43.2 146 44.4 153'] },
  avantbras: {
    face: ['M43 168C40 180 38 194 37.5 207M50.8 166C48 178 45.6 192 43 207M48 168C46 180 44 194 42.2 207'],
    dos: ['M43 168C40 180 38 194 37.5 207M50.8 166C48 178 45.6 192 43 207M48 168C46 180 44 194 42.2 207'],
  },
  obliques: { face: ['M85 124C81 136 77.5 148 75 160M87 137C83 151 79.5 167 76 183M88 153C85 167 82 183 80 195'] },
  dos: { dos: ['M66.5 121C72.5 135 78.5 151 82.5 169M72.5 121C78.5 133 84.5 147 88.5 163M80.5 119C85.5 129 90.5 141 93.5 153', 'M72 92C76 98.5 82 104.5 88 107.5', 'M66.5 109.5C71.5 113.5 76.5 115.5 81 115.8'] },
  lombaires: { dos: ['M96.6 158C94.6 172 93.2 188 93.6 203M98.2 158C97.4 172 96.9 188 97.3 204'] },
  fessiers: { dos: ['M95.5 211C86.5 219 77.5 229 70.5 237M98.6 221C90.6 229 82.6 239 76.6 247M97.6 235C92.6 241 86.6 246 80.6 250', 'M85.5 199C79.5 202 74.5 206 70.5 210'] },
  cuisses: { face: ['M69 224C67.5 244 68 266 71.5 290M72 226C71 246 72 268 75 290', 'M78 228C79.5 246 81.5 266 84 290M83.6 230C84.8 248 85.8 266 86.4 286', 'M91.8 268C90.8 278 90.3 288 90.8 296M94.8 274C94.8 282 94.8 290 94.3 298'] },
  ischios: { dos: ['M71.5 257C71 271 72.5 287 76 301M74.5 257C75 271 76.5 287 78 301', 'M83.5 258C85 272 86 288 88 301M87.5 258C89 272 90 286 90.5 299'] },
  mollets: {
    face: ['M94 328C95.5 340 95.5 352 94 364', 'M73.5 328C73 338 73.5 348 75 358'],
    dos: ['M76 322C74 334 74.5 348 78 360M79.5 322C79.5 336 80 350 81.5 362', 'M89.5 322C90.5 336 91 350 90 366M93 324C94.5 336 94.5 350 93 362'],
  },
};

const double = (d, classe) => `<path class="${classe}" d="${d}"/><path class="${classe}" d="${d}" transform="${SYM}"/>`;
// chaque forme a un voile de relief (clair en haut, sombre en bas) posé par-dessus sa couleur
const forme = (d, classe) => double(d, classe) + double(d, 'relief');

const DEFS = '<defs>'
  + '<linearGradient id="mq-relief" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/>'
  + '<stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>'
  + '<radialGradient id="mq-tete" gradientUnits="userSpaceOnUse" cx="96" cy="24" r="40"><stop offset="0" stop-color="#3a3e47"/><stop offset="1" stop-color="#1c1f24"/></radialGradient>'
  + '</defs>';

// cheveux, vus de dos
const CHEVEUX = 'M100 7C91 7 84.8 14 84.2 25C84 31 84.6 37 86.4 42C90.5 45 95 46.5 100 46.5Z';

function vue(nom, muscles, interactif) {
  const silhouette = double(TETE, 'tete') + double(CORPS, 'peau');
  const fond = FOND[nom].map((d) => forme(d, 'fond')).join('')
    + (nom === 'dos' ? double(CHEVEUX, 'cheveux') : '')
    + TRAITS[nom].map((d) => double(d, 'trait')).join('');
  const zones = Object.entries(ZONES).filter(([, z]) => z[nom]).map(([id, z]) => {
    const e = muscles[id];
    const fibres = (FIBRES[id]?.[nom] ?? []).map((d) => double(d, 'fibre')).join('');
    return `<g class="mz" data-m="${id}"${e ? ` data-etat="${e}"` : ''}${interactif ? ` role="button" tabindex="0" aria-label="${MUSCLES[id]}${e ? ` : ${ETATS[e]}` : ''}"` : ''}>${z[nom].map((d) => forme(d, 'forme')).join('')}${fibres}</g>`;
  }).join('');
  return `<figure class="mq-vue"><svg class="mq" viewBox="0 0 200 430" role="img" aria-label="Mannequin, vue ${nom === 'face' ? 'de face' : 'de dos'}">
    ${DEFS}<ellipse class="ombre" cx="100" cy="420" rx="34" ry="4"/><g class="mq-contour">${silhouette}</g><g class="mq-corps">${silhouette}</g><g class="mq-fond">${fond}</g>${zones}</svg>
    <figcaption>${nom === 'face' ? 'Face' : 'Dos'}</figcaption></figure>`;
}

/**
 * Mannequin de face et de dos.
 * @param {Object<string, 'p'|'s'>} muscles
 * @param {{interactif?: boolean, legende?: boolean, classe?: string}} options
 */
export function htmlMannequin(muscles = {}, { interactif = false, legende = false, classe = '' } = {}) {
  const m = nettoyer(muscles);
  return `<div class="mannequin ${classe}${interactif ? ' interactif' : ''}">
    <div class="mq-vues">${vue('face', m, interactif)}${vue('dos', m, interactif)}</div>
    ${legende ? `<ul class="mq-legende"><li><span class="mq-puce p"></span>Muscle primaire</li><li><span class="mq-puce s"></span>Muscle secondaire</li><li><span class="mq-puce"></span>Non ciblé</li></ul>` : ''}
  </div>`;
}

// ---- Bloc du détail d'une sortie ------------------------------------------------------

/** Faut-il proposer le choix des muscles ? (pas pour les sorties vélo ni course) */
export const avecMuscles = (famille) => !['sport-2', 'velo-virtuel', 'sport-1', 'sport-11', 'chien', 'sport-17', 'sport-5', 'neige', 'eau'].includes(famille.cle);

export function htmlBlocMuscles(s, htmlRepli, ouvrir = false) {
  const n = Object.keys(nettoyer(s.muscles)).length;
  return htmlRepli('muscles', 'Muscles travaillés', n ? `${n} zone${n > 1 ? 's' : ''}` : 'À choisir', '<div class="muscles-contenu"></div>', ouvrir);
}

/**
 * Rend et rend interactif le mannequin dans `conteneur` ; enregistre à chaque changement.
 * @param {HTMLElement} conteneur
 * @param {object} s  la sortie
 * @param {(texte: string) => void} toast
 * @param {(muscles: object) => void} apres  appelé après chaque enregistrement
 */
export function installerMuscles(conteneur, s, toast, apres = () => {}) {
  let muscles = nettoyer(s.muscles);
  const rendre = () => {
    const r = resumeMuscles(muscles);
    conteneur.innerHTML = `
      <p class="aide">Touche un muscle : 1 fois = <b class="mq-p">principal</b> (rouge), 2 fois = <b class="mq-s">secondaire</b> (orange), 3 fois = effacé.</p>
      ${htmlMannequin(muscles, { interactif: true, legende: true })}
      <p class="mq-resume">${r ? echapper(r) : 'Aucun muscle choisi.'}</p>
      ${Object.keys(muscles).length ? '<button class="btn secondaire petit" type="button" data-mq="effacer">Tout effacer</button>' : ''}`;
  };
  const garder = async () => {
    s.muscles = muscles;
    try { await completerSortie(s.id, () => ({ muscles })); } catch (e) { console.error(e); toast('Muscles non enregistrés.'); }
    const repli = conteneur.closest('details');
    if (repli) {
      const n = Object.keys(muscles).length;
      repli.querySelector('.repli-resume').textContent = n ? `${n} zone${n > 1 ? 's' : ''}` : 'À choisir';
    }
    apres(muscles);
  };
  const changer = (id) => {
    const e = etatSuivant(muscles[id]);
    if (e) muscles[id] = e; else delete muscles[id];
    rendre();
    garder();
  };
  conteneur.onclick = (ev) => {
    const z = ev.target.closest('.mz');
    if (z) { changer(z.dataset.m); return; }
    if (ev.target.closest('[data-mq="effacer"]')) { muscles = {}; rendre(); garder(); }
  };
  conteneur.onkeydown = (ev) => {
    const z = ev.target.closest?.('.mz');
    if (z && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); changer(z.dataset.m); z.focus?.(); }
  };
  rendre();
}
