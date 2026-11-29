// Fichier de course VCT : lecture, rattachement, texte du bloc (node tests/test-course.mjs)
import assert from 'node:assert/strict';
import { lireCourse, sortieCorrespondante, resumeCourse } from '../js/course-vct.js';
import { htmlBlocCourse } from '../js/course-ui.js';

const t0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const brut = {
  format: 'vct-course', version: 1, debut: t0, nom: 'Tour test', type: 'ligne', monde: 'space',
  parcours: { nom: 'Boucle', km: 9, denivele_m: 195, tours: 1 }, coureurs: 30, equipes: 6,
  moi: { place: 3, sur: 30, temps_s: 1200.4, ecart_s: 12.3, puissance_moy_w: 210, w_kg: 2.4, secondes_en_tete_de_course: 95, pct_en_tete_de_course: 7.9, points_sprint: 6, points_montagne: 5, bonifications_s: 3 },
  classement: [{ pos: 1, nom: 'A <b>', equipe: 'X', temps_s: 1188, ecart_s: 0 }, { pos: 3, nom: 'Toi', equipe: 'VCT', temps_s: 1200.4, ecart_s: 12.3, moi: true }],
  sprints: [{ numero: 1, km: 3, classement: [{ pos: 1, nom: 'Toi', points: 10, bonification_s: 3, moi: true }], moi: { pos: 1, points: 10, bonification_s: 3 } }],
  montagnes: [{ numero: 1, nom: 'Côte', km_sommet: 4.5, denivele_m: 195, pente_moy_pct: 5.6, classement: [], moi: null }],
  bonifications: [{ pos: 1, nom: 'Toi', secondes: 3, moi: true }],
  etape: { numero: 2, total: 3, terminee_la_course: false },
  general: { apres_etape: 2, classement: [{ pos: 1, nom: 'Toi', temps_s: 2400, ecart_s: 0, moi: true }], moi: { pos: 1, temps_s: 2400, ecart_s: 0 } },
};
const c = lireCourse(JSON.stringify(brut));
assert.equal(c.moi.place, 3); assert.equal(c.moi.secondesEnTete, 95);
assert.equal(c.sprints[0].classement[0].bonifS, 3); assert.equal(c.bonifications[0].bonifS, 3);
assert.equal(c.etape.numero, 2); assert.equal(c.general.classement.length, 1);
assert.match(resumeCourse(c), /^3ᵉ sur 30/);
const h = htmlBlocCourse(c, true);
assert.ok(h.includes('Course VCT') && h.includes('Sprints') && h.includes('Classement général après l\'étape 2'));
assert.ok(!h.includes('<b>A') && h.includes('A &lt;b&gt;'), 'noms échappés');
// rattachement : à 5 min près, jamais une saisie à la main
const sorties = [{ id: 'm', source: 'manuel', debut: t0 }, { id: 'a', debut: t0 + 120000 }, { id: 'b', debut: t0 + 3600000 }];
assert.equal(sortieCorrespondante(c, sorties).id, 'a');
assert.equal(sortieCorrespondante(c, [sorties[2]]), null);
// refus
for (const x of ['pas du json', '{}', JSON.stringify({ ...brut, format: 'autre' }), JSON.stringify({ ...brut, debut: 5 })]) assert.throws(() => lireCourse(x));
console.log('test-course : OK');
