// Toutes les scènes animées, par clé de style (voir styles.js) : { accueil, sortie, progres }.
import { SCENES_1 } from './scenes-1.js';
import { SCENES_2 } from './scenes-2.js';
import { SCENES_3 } from './scenes-3.js';
import { SCENES_4 } from './scenes-4.js';

export const SCENES = { ...SCENES_1, ...SCENES_2, ...SCENES_3, ...SCENES_4 };
export const LARGEUR = 390; // largeur virtuelle : les scènes sont dessinées à cette taille puis agrandies

/** Dessine une image d'une scène, à l'échelle s, sans rien laisser traîner dans le contexte */
export function dessinerScene(c, scene, t, g, s = 1) {
  c.save();
  c.setTransform(s, 0, 0, s, 0, 0);
  c.clearRect(0, 0, LARGEUR, scene.h);
  c.textBaseline = 'alphabetic'; c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = 1;
  scene.d(c, t, LARGEUR, scene.h, g);
  c.restore();
}
