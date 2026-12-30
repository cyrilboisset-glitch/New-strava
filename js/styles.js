// Les styles de l'appli (sans navigateur, testé dans Node) : 0 = GOATout d'origine, puis les 20 planches
// choisies par Cyril. Les couleurs et les polices d'un style deviennent les variables CSS de l'appli
// (voir css/app.css) ; les formes et les mouvements de page propres à chacun sont dans css/styles.css,
// les grandes scènes animées dans scenes-1.js à scenes-4.js (même clé).

/**
 * c : [fond, surface, surface2, ligne, texte, texte2, texte3, accent, accentTexte, accentTrait, second, trace]
 * p : [police des titres et des chiffres, police du texte]   ; charge : polices à attendre avant de dessiner
 * m : mouvement d'arrivée des blocs (mouvements.js) ; clair : thème clair ou sombre
 */
const S = (n, cle, nom, phrase, clair, m, rayon, p, charge, c) => ({ n, cle, nom, phrase, clair, mouvement: m, rayon, polices: p, charge, couleurs: c });

export const STYLES = [
  S(0, 'origine', 'GOATout', "Le style d'origine, noir et or", null, 'aucun', 12, null, [], null),
  S(1, 'cockpit', 'Cockpit', 'Des cadrans qui montent à fond puis se posent', false, 'balayage', 10, ["'Chakra Petch'", "'Chakra Petch'"], ["600 20px 'Chakra Petch'", "700 20px 'Chakra Petch'"],
    ['#0b1014', '#16202a', '#1f2c38', '#2c3b48', '#e9f1f5', '#b3c3ce', '#93a6b3', '#ffb52e', '#1a1204', '#ffb52e', '#27d3c3', '#d9480f']),
  S(2, 'verre', 'Verre', 'Des panneaux de verre qui flottent et prennent la lumière', true, 'flotte', 24, ["'Figtree'", "'Figtree'"], ["500 20px 'Figtree'", "700 20px 'Figtree'", "800 20px 'Figtree'"],
    ['#dfe9e4', '#f8fbf9', '#e6efea', '#c5d5cd', '#10201b', '#38524a', '#4f675f', '#c23a10', '#ffffff', '#b83610', '#1a6b57', '#ff5b2e']),
  S(3, 'mosaique', 'Mosaïque', 'Des tuiles de couleurs qui rebondissent', true, 'rebond', 22, ["'Sora'", "'Sora'"], ["500 20px 'Sora'", "700 20px 'Sora'"],
    ['#f3f1ec', '#ffffff', '#e9e6dd', '#d6d2c6', '#15151a', '#45454f', '#5f5f6a', '#3757ff', '#ffffff', '#2f4be0', '#c2410c', '#3757ff']),
  S(4, 'neon', 'Néon', "L'enseigne grésille, un éclair court dans ton tracé", false, 'gresille', 14, ["'Oxanium'", "'Oxanium'"], ["600 20px 'Oxanium'", "700 20px 'Oxanium'"],
    ['#07060f', '#15122b', '#211c40', '#3a3269', '#f6f3ff', '#c5c0e8', '#a19bc9', '#19f0ff', '#04161a', '#19f0ff', '#ff5cb4', '#e6007e']),
  S(5, 'carbone', 'Carbone et or', "Des plaques qui s'emboîtent, un reflet sur l'or", false, 'plaque', 4, ["'Saira Condensed'", "'Saira Condensed'"], ["600 20px 'Saira Condensed'", "700 20px 'Saira Condensed'"],
    ['#101113', '#1d1f22', '#2a2d31', '#43392a', '#f4efe6', '#cfc6b4', '#aba28f', '#f3d27c', '#221803', '#f3d27c', '#e0b45a', '#c2410c']),
  S(6, 'compteur', 'Compteur', "L'écran d'un compteur de vélo, en grand", true, 'lcd', 3, ["'IBM Plex Sans Condensed'", "'IBM Plex Sans Condensed'"], ["500 20px 'IBM Plex Sans Condensed'", "600 20px 'IBM Plex Sans Condensed'", "700 20px 'DSEG7 Classic'"],
    ['#c9d1bd', '#dfe5d4', '#cbd3be', '#8f9882', '#14170f', '#353a2b', '#474d3b', '#14170f', '#dfe5d4', '#a82b0f', '#a82b0f', '#e2401b']),
  S(7, 'relief', 'Relief', 'Le soleil se lève derrière le profil de ta sortie', false, 'monte', 20, ["'Red Hat Display'", "'Red Hat Text'"], ["800 20px 'Red Hat Display'", "900 20px 'Red Hat Display'", "700 20px 'Red Hat Text'"],
    ['#2b1e4f', '#3d2b63', '#523a78', '#6b4f8f', '#fff7ee', '#e6d3dc', '#cbb4ca', '#ffc27a', '#2b1e4f', '#ffc27a', '#ff9f86', '#d6336c']),
  S(8, 'paddock', 'Paddock', 'Feux de départ, damier au vent, télémétrie', true, 'incline', 2, ["'Archivo Black'", "'Archivo'"], ["400 20px 'Archivo Black'", "500 20px 'Archivo'", "700 20px 'Archivo'"],
    ['#f0f1f3', '#ffffff', '#e8eaee', '#cdd1d8', '#0c0d10', '#3d414a', '#565b66', '#d10027', '#ffffff', '#c80025', '#5f2bd9', '#e4002b']),
  S(9, 'titane', 'Titane', 'La lumière tourne sur le métal usiné', true, 'piston', 18, ["'Manrope'", "'Manrope'"], ["600 20px 'Manrope'", "800 20px 'Manrope'"],
    ['#d5d8dc', '#eef0f2', '#dfe2e6', '#b9bfc6', '#23272d', '#454c55', '#555d67', '#0a5cff', '#ffffff', '#0750e0', '#0750e0', '#0a5cff']),
  S(10, 'plan', 'Plan technique', "Le plan se dessine tout seul, trait par trait", false, 'trace', 0, ["'Instrument Sans'", "'IBM Plex Mono'"], ["600 20px 'Instrument Sans'", "500 20px 'IBM Plex Mono'", "600 20px 'IBM Plex Mono'"],
    ['#0f3fa8', '#1546b3', '#1a4dbc', '#5f8ae6', '#ffffff', '#dbe6ff', '#c3d5ff', '#ffe14a', '#10255e', '#ffe14a', '#ffe14a', '#d6006c']),
  S(11, 'radar', 'Radar', 'Un faisceau tourne et révèle ton tracé', false, 'sonar', 10, ["'Tomorrow'", "'Tomorrow'"], ["500 20px 'Tomorrow'", "600 20px 'Tomorrow'"],
    ['#06262b', '#0d3a40', '#134b52', '#23656c', '#e8fff7', '#b4dcd3', '#93c4bb', '#9dffd6', '#04201d', '#9dffd6', '#ff9a80', '#e8590c']),
  S(12, 'hologramme', 'Hologramme', "Ta sortie en 3D tourne au-dessus d'un socle", false, 'holo', 20, ["'Outfit'", "'Outfit'"], ["500 20px 'Outfit'", "600 20px 'Outfit'"],
    ['#19191f', '#2a2a35', '#383846', '#4e4d61', '#f7f5ff', '#cdcadd', '#b0adc4', '#c9b3ff', '#1b1430', '#c9b3ff', '#ffc9a8', '#7c3aed']),
  S(13, 'liquide', 'Liquide', "Tes objectifs se remplissent d'eau", true, 'vague', 26, ["'Urbanist'", "'Urbanist'"], ["600 20px 'Urbanist'", "800 20px 'Urbanist'"],
    ['#eaf6f7', '#ffffff', '#ddf0f2', '#bcdfe3', '#0c3c54', '#335e72', '#4b7080', '#0b7382', '#ffffff', '#0b7382', '#c93d2a', '#0d8fa0']),
  S(14, 'orbite', 'Orbite', 'Tes objectifs tournent comme des planètes', false, 'orbite', 26, ["'Figtree'", "'Figtree'"], ["700 20px 'Figtree'", "800 20px 'Figtree'", "700 20px 'Syne'", "800 20px 'Syne'"],
    ['#32142f', '#4a2042', '#5f2d54', '#7c4470', '#ffe8c7', '#ecc9bd', '#d8afb2', '#ff9d5c', '#32142f', '#ffae78', '#ff8fa3', '#d6336c']),
  S(15, 'tableau', 'Tableau des départs', 'Les lettres basculent comme dans une gare', false, 'volet', 6, ["'Barlow Condensed'", "'Overpass'"], ["600 20px 'Barlow Condensed'", "500 20px 'Overpass'", "700 20px 'Overpass'"],
    ['#1b1c1e', '#2c2e31', '#3a3d41', '#4d5056', '#ffffff', '#d3d6da', '#b0b4ba', '#ffd21f', '#1b1c1e', '#ffd21f', '#6fe0bf', '#c2410c']),
  S(16, 'route', 'La route', 'La route défile, un cycliste grimpe ta sortie', true, 'route', 14, ["'Overpass'", "'Overpass'"], ["700 20px 'Overpass'", "900 20px 'Overpass'"],
    ['#d5ecf5', '#fffdf6', '#efeadb', '#cfc9b6', '#24282c', '#444b51', '#575e65', '#1f6b45', '#ffffff', '#1f6b45', '#b3261e', '#b3261e']),
  S(17, 'particules', 'Particules', 'Des grains de lumière forment ton tracé', false, 'grains', 18, ["'Plus Jakarta Sans'", "'Plus Jakarta Sans'"], ["500 20px 'Plus Jakarta Sans'", "700 20px 'Plus Jakarta Sans'"],
    ['#120d0b', '#2b1c16', '#3b281f', '#56392c', '#fff1df', '#dcc5b2', '#bda592', '#ffc145', '#231405', '#ffc145', '#ff9468', '#e8480c']),
  S(18, 'cinetique', 'Cinétique', 'Des chiffres géants, des bandes qui défilent', true, 'glisse', 0, ["'Anton'", "'Archivo'"], ["400 20px 'Anton'", "700 20px 'Archivo'"],
    ['#ff5a1f', '#fff7f0', '#ffe3d1', '#e9b797', '#111111', '#41332c', '#5e4a40', '#111111', '#ffe04a', '#b03200', '#b03200', '#ff3d00']),
  S(19, 'pulsation', 'Pulsation', 'Tout bat comme un cœur', true, 'battement', 22, ["'Red Hat Display'", "'Red Hat Text'"], ["800 20px 'Red Hat Display'", "900 20px 'Red Hat Display'", "500 20px 'Red Hat Text'", "700 20px 'Red Hat Text'"],
    ['#fff0f2', '#ffffff', '#ffe3e7', '#f5c3cb', '#3a0a14', '#6b3843', '#84525c', '#c8102e', '#ffffff', '#c8102e', '#a30d25', '#c8102e']),
  S(20, 'circuit', 'Circuit imprimé', 'Le courant circule dans ton tracé en cuivre', false, 'courant', 6, ["'Share Tech Mono'", "'Saira Condensed'"], ["400 20px 'Share Tech Mono'", "600 20px 'Saira Condensed'"],
    ['#0b4a3a', '#0c3a2f', '#125243', '#2a7a63', '#f3fff4', '#c6e3d5', '#a8cdbd', '#ffc890', '#241303', '#ffc890', '#7dff9a', '#c2410c']),
];

export const NIVEAUX = [
  ['maximum', 'Maximum', "Tout bouge, tout le temps, tant que l'écran est regardé"],
  ['douces', 'Douces', 'Une animation à chaque page, puis tout se calme (moins de batterie)'],
  ['aucune', 'Aucune', 'Rien ne bouge'],
];
export const PAGES_SCENE = ['accueil', 'sortie', 'progres'];

/** Style gardé dans les réglages (clé) ; le style d'origine si la clé est inconnue */
export const styleDe = (cle) => STYLES.find((s) => s.cle === cle) ?? STYLES[0];
export const niveauDe = (n) => (NIVEAUX.some(([k]) => k === n) ? n : 'maximum');

const NOMS = ['fond', 'surface', 'surface-2', 'ligne', 'texte', 'texte-2', 'texte-3', 'accent', 'accent-texte', 'accent-trait', 'cuivre', 'trace-carte'];
/** Variables CSS d'un style : { '--fond': '#0b1014', … } ; vide pour le style d'origine */
export function variables(s) {
  if (!s.couleurs) return {};
  const v = Object.fromEntries(NOMS.map((n, i) => [`--${n}`, s.couleurs[i]]));
  return { ...v, '--or': s.clair ? s.couleurs[9] : '#f0cf73', '--rayon': `${s.rayon}px`, '--police-chiffres': `${s.polices[0]}, system-ui, sans-serif`, '--police-marque': `${s.polices[0]}, system-ui, sans-serif`, '--police-texte': `${s.polices[1]}, system-ui, sans-serif` };
}
