// Bloc « Course VCT » du détail d'une sortie (texte HTML seulement, testable sans navigateur).
import { nombre, chrono, echapper, htmlRepli } from './format.js';
import { LIBELLES_TYPE, resumeCourse } from './course-vct.js';

const rang = (p) => (p == null ? '–' : p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : `${p}ᵉ`);
const ecart = (s) => (s == null || s <= 0 ? '' : `+${chrono(s)}`);
const n = (v, d = 0, u = '') => (v == null ? '–' : `${nombre(v, d)}${u ? ` ${u}` : ''}`);

function tableau(titre, lignes, colonnes) {
  if (!lignes?.length) return '';
  const tete = colonnes.map((c) => `<th>${c[0]}</th>`).join('');
  const corps = lignes.map((l) => `<tr${l.moi ? ' class="moi"' : ''}>${colonnes.map((c) => `<td>${c[1](l)}</td>`).join('')}</tr>`).join('');
  return `<h4 class="course-titre">${titre}</h4><div class="tableau-defilant"><table class="course-tab"><thead><tr>${tete}</tr></thead><tbody>${corps}</tbody></table></div>`;
}

const colPlace = ['#', (l) => rang(l.pos)];
const colNom = ['Coureur', (l) => `${echapper(l.nom)}${l.equipe ? `<small> ${echapper(l.equipe)}</small>` : ''}`];

function epreuves(liste, titre, icone) {
  return liste.map((e) => {
    const detail = [e.km != null ? `km ${nombre(e.km, 1)}` : '', e.deniveleM ? `${nombre(e.deniveleM)} m D+` : '', e.penteMoyPct ? `${nombre(e.penteMoyPct, 1)} %` : ''].filter(Boolean).join(' · ');
    const moi = e.moi ? `<p class="course-moi">Toi : ${rang(e.moi.pos)}${e.moi.points ? ` · ${e.moi.points} pt${e.moi.points > 1 ? 's' : ''}` : ''}${e.moi.bonifS ? ` · −${e.moi.bonifS} s de bonification` : ''}</p>` : '<p class="course-moi">Pas dans les premiers.</p>';
    return tableau(`${icone} ${echapper(e.nom)}${detail ? ` <small>${detail}</small>` : ''}`, e.classement, [colPlace, colNom, ['Pts', (l) => l.points ?? 0], ['Bonif.', (l) => (l.bonifS ? `−${l.bonifS} s` : '')]]) + moi;
  }).join('');
}

export function htmlBlocCourse(c, ouvert = false) {
  if (!c) return '';
  const m = c.moi;
  const equipe = c.type === 'clm-equipes' && m.equipePlace != null;
  const chiffres = [
    [rang(m.place) + (m.sur ? ` / ${m.sur}` : ''), 'Classement'],
    [m.tempsS != null ? chrono(m.tempsS) : '–', m.ecartS > 0 ? `Temps · ${ecart(m.ecartS)}` : 'Temps'],
    equipe ? [`${rang(m.equipePlace)} ${chrono(m.equipeTempsS)}`, 'Équipe'] : null,
    c.type === 'ligne' ? [m.secondesEnTete != null ? chrono(m.secondesEnTete) : '–', `En tête de course${m.pctEnTete != null ? ` (${nombre(m.pctEnTete, 1)} %)` : ''}`] : null,
    [n(m.puissanceMoyW, 0, 'W'), `Puissance moy. (${n(m.wKg, 2)} W/kg)`],
    [n(m.travailKj, 0, 'kJ'), 'Travail'],
    c.type === 'ligne' ? [n(m.pctDansLesRoues, 0, '%'), 'Dans les roues'] : null,
    c.type === 'ligne' ? [n(m.placeMoyenne, 1), `Place moyenne (meilleure ${m.meilleurePlace ?? '–'})`] : null,
    [n(m.reserveMiniPct, 0, '%'), `Réserve mini${m.secondesReserveBasse > 3 ? ` · ${Math.round(m.secondesReserveBasse)} s à sec` : ''}`],
    c.type === 'ligne' ? [`${n(m.pointsSprint)} / ${n(m.pointsMontagne)} pts`, 'Sprints / montagne'] : null,
    m.bonifS ? [`−${m.bonifS} s`, 'Bonifications'] : null,
  ].filter(Boolean).map(([v, l]) => `<div class="course-chiffre"><b>${v}</b><span>${l}</span></div>`).join('');
  const parcours = [c.parcours.nom, c.parcours.km != null ? `${nombre(c.parcours.km, 1)} km` : '', c.parcours.deniveleM ? `${nombre(c.parcours.deniveleM)} m D+` : '', c.coureurs ? `${c.coureurs} coureurs, ${c.equipes} équipes` : ''].filter(Boolean).map(echapper).join(' · ');
  const etape = c.etape ? `<p class="course-moi">Étape ${c.etape.numero ?? '?'}${c.etape.total ? ` sur ${c.etape.total}` : ''}${c.etape.terminee ? ' · dernière étape' : ''}</p>` : '';
  const contenu = `
    <p class="course-parcours">${echapper(LIBELLES_TYPE[c.type])} · ${parcours}</p>${etape}
    <div class="course-chiffres">${chiffres}</div>
    ${tableau('Classement de l\'étape', c.classement, [colPlace, colNom, ['Temps', (l) => (l.tempsS != null ? chrono(l.tempsS) : '')], ['Écart', (l) => ecart(l.ecartS)]])}
    ${c.type !== 'clm' ? tableau('Classement par équipes', c.classementEquipes, [colPlace, ['Équipe', (l) => echapper(l.equipe)], ['Temps', (l) => (l.tempsS != null ? chrono(l.tempsS) : '')], ['Écart', (l) => ecart(l.ecartS)]]) : ''}
    ${epreuves(c.sprints, 'Sprints', '⚡')}
    ${epreuves(c.montagnes, 'Montagnes', '⛰️')}
    ${tableau('Points de sprint (maillot vert)', c.pointsSprint, [colPlace, colNom, ['Pts', (l) => l.points ?? 0]])}
    ${tableau('Points de la montagne', c.pointsMontagne, [colPlace, colNom, ['Pts', (l) => l.points ?? 0]])}
    ${tableau('Bonifications gagnées', c.bonifications, [colPlace, colNom, ['Secondes', (l) => `−${l.bonifS ?? 0} s`]])}
    ${c.general ? tableau(`Classement général après l'étape ${c.general.apresEtape ?? ''}`, c.general.classement, [colPlace, colNom, ['Temps', (l) => (l.tempsS != null ? chrono(l.tempsS) : '')], ['Écart', (l) => ecart(l.ecartS)]]) : ''}
    ${tableau('Général : points', c.generalPoints, [colPlace, colNom, ['Pts', (l) => l.points ?? 0]])}
    ${tableau('Général : montagne', c.generalMontagne, [colPlace, colNom, ['Pts', (l) => l.points ?? 0]])}`;
  return `<section class="carte bloc" id="bloc-course">${htmlRepli('course-vct', '🏆 Course VCT', echapper(resumeCourse(c)), contenu, ouvert)}</section>`;
}
