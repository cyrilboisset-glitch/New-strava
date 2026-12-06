// Fichier de course du simulateur VCT (Virtual Cycling Training) : lecture, contrôle,
// rattachement à la sortie du même moment (le .fit envoyé avec lui). Sans navigateur : testé en Node.
//
// Le simulateur écrit, en plus du .fit, un fichier « …-course.json » avec le résumé de la course :
// classement, temps passé en tête, sprints et montagnes (places, points, bonifications),
// classement général d'une course par étapes, statistiques du coureur. Rien n'est inventé ici :
// on ne garde que ce qui est dans le fichier, nettoyé et borné.

export const FORMAT_COURSE = 'vct-course';
export const VERSION_COURSE_MAX = 1;
export const ECART_RATTACHEMENT_MS = 5 * 60 * 1000; // départ du fichier de course = départ de la sortie, à 5 min près

const MAX_CLASSEMENT = 120;
const MAX_LISTE = 20;

const texte = (v, n = 80) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '');
const nombre = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
const entier = (v) => { const n = nombre(v); return n == null ? null : Math.round(n); };

/** Un fichier est-il (peut-être) un fichier de course ? Contrôle du nom, puis du contenu avec `lireCourse`. */
export const nomFichierCourse = (nom) => /\.(json|vct)$/i.test(nom ?? '');

function ligne(l) {
  if (!l || typeof l !== 'object') return null;
  return {
    pos: entier(l.pos),
    nom: texte(l.nom),
    equipe: texte(l.equipe),
    tempsS: nombre(l.temps_s),
    ecartS: nombre(l.ecart_s),
    points: nombre(l.points),
    bonifS: nombre(l.bonification_s ?? l.secondes),
    moi: !!l.moi,
  };
}

const lignes = (a, max = MAX_LISTE) => (Array.isArray(a) ? a.slice(0, max).map(ligne).filter(Boolean) : []);

function epreuve(e, type) {
  if (!e || typeof e !== 'object') return null;
  const m = e.moi && typeof e.moi === 'object' ? { pos: entier(e.moi.pos), points: nombre(e.moi.points), bonifS: nombre(e.moi.bonification_s) } : null;
  return {
    numero: entier(e.numero),
    nom: texte(e.nom) || (type === 'sprint' ? `Sprint ${entier(e.numero) ?? ''}`.trim() : 'Montagne'),
    km: nombre(e.km ?? e.km_sommet),
    deniveleM: nombre(e.denivele_m),
    longueurM: nombre(e.longueur_m),
    penteMoyPct: nombre(e.pente_moy_pct),
    classement: lignes(e.classement, 10),
    moi: m,
  };
}

/**
 * Texte du fichier -> course normalisée (objet gardé dans `sortie.course`).
 * Lève une erreur si ce n'est pas un fichier de course VCT.
 */
export function lireCourse(contenu) {
  let o;
  try { o = typeof contenu === 'string' ? JSON.parse(contenu) : contenu; } catch { throw new Error('fichier de course illisible'); }
  if (!o || typeof o !== 'object' || o.format !== FORMAT_COURSE) throw new Error('ce n\'est pas un fichier de course VCT');
  if (!(Number(o.version) >= 1)) throw new Error('version du fichier de course inconnue');
  const debut = nombre(o.debut);
  if (debut == null || debut < 946684800000) throw new Error('fichier de course sans date de départ');
  const m = o.moi && typeof o.moi === 'object' ? o.moi : {};
  const e = o.etape && typeof o.etape === 'object' ? o.etape : null;
  const g = o.general && typeof o.general === 'object' ? o.general : null;
  return {
    format: FORMAT_COURSE,
    version: Math.min(Number(o.version), VERSION_COURSE_MAX),
    debut,
    nom: texte(o.nom) || 'Course',
    type: ['ligne', 'clm', 'clm-equipes'].includes(o.type) ? o.type : 'ligne',
    monde: texte(o.monde, 20),
    versionAppli: texte(o.version_appli, 40),
    parcours: {
      nom: texte(o.parcours?.nom),
      km: nombre(o.parcours?.km),
      deniveleM: nombre(o.parcours?.denivele_m),
      tours: entier(o.parcours?.tours) ?? 1,
    },
    coureurs: entier(o.coureurs),
    equipes: entier(o.equipes),
    niveau: nombre(o.niveau_adversaires),
    moi: {
      place: entier(m.place), sur: entier(m.sur), tempsS: nombre(m.temps_s), ecartS: nombre(m.ecart_s), equipe: texte(m.equipe),
      equipePlace: entier(m.equipe_place), equipeTempsS: nombre(m.equipe_temps_s), equipeEcartS: nombre(m.equipe_ecart_s),
      puissanceMoyW: nombre(m.puissance_moy_w), puissanceMaxW: nombre(m.puissance_max_w), travailKj: nombre(m.travail_kj), wKg: nombre(m.w_kg),
      vitesseMoyKmh: nombre(m.vitesse_moy_kmh),
      pctDansLesRoues: nombre(m.pct_dans_les_roues), pctEnTeteGroupe: nombre(m.pct_en_tete_de_son_groupe),
      secondesEnTete: nombre(m.secondes_en_tete_de_course), pctEnTete: nombre(m.pct_en_tete_de_course),
      placeMoyenne: nombre(m.place_moyenne), meilleurePlace: entier(m.meilleure_place),
      pctTop3: nombre(m.pct_dans_les_3_premiers), pctTop10: nombre(m.pct_dans_les_10_premiers),
      reserveMiniPct: nombre(m.reserve_w_mini_pct), secondesReserveBasse: nombre(m.secondes_reserve_basse),
      pointsSprint: nombre(m.points_sprint), pointsMontagne: nombre(m.points_montagne), bonifS: nombre(m.bonifications_s),
    },
    classement: lignes(o.classement, MAX_CLASSEMENT),
    classementEquipes: lignes(o.classement_equipes, MAX_LISTE),
    sprints: Array.isArray(o.sprints) ? o.sprints.slice(0, MAX_LISTE).map((x) => epreuve(x, 'sprint')).filter(Boolean) : [],
    montagnes: Array.isArray(o.montagnes) ? o.montagnes.slice(0, MAX_LISTE).map((x) => epreuve(x, 'montagne')).filter(Boolean) : [],
    pointsSprint: lignes(o.points_sprint),
    pointsMontagne: lignes(o.points_montagne),
    bonifications: lignes(o.bonifications),
    etape: e ? { numero: entier(e.numero), total: entier(e.total), terminee: !!e.terminee_la_course, nom: texte(e.nom) } : null,
    general: g ? {
      apresEtape: entier(g.apres_etape),
      classement: lignes(g.classement),
      moi: g.moi && typeof g.moi === 'object' ? { pos: entier(g.moi.pos), tempsS: nombre(g.moi.temps_s), ecartS: nombre(g.moi.ecart_s) } : null,
    } : null,
    generalPoints: lignes(o.general_points, 5),
    generalMontagne: lignes(o.general_montagne, 5),
  };
}

/** Sortie qui correspond à ce fichier de course : la plus proche du départ, à 5 min près (activités saisies à la main exclues). */
export function sortieCorrespondante(course, sorties) {
  let meilleure = null;
  let ecart = Infinity;
  for (const s of sorties) {
    if (s.source === 'manuel' || !s.debut) continue;
    const d = Math.abs(s.debut - course.debut);
    if (d <= ECART_RATTACHEMENT_MS && d < ecart) { meilleure = s; ecart = d; }
  }
  return meilleure;
}

export const LIBELLES_TYPE = { ligne: 'Course en ligne', clm: 'Contre-la-montre', 'clm-equipes': 'Contre-la-montre par équipes' };

/** Phrase courte pour la liste et le résumé du menu : « 3ᵉ sur 30 · course en ligne ». */
export function resumeCourse(c) {
  const m = c.moi;
  const rang = m.place != null ? `${m.place}${m.place === 1 ? 'ᵉʳ' : 'ᵉ'}${m.sur ? ` sur ${m.sur}` : ''}` : 'Course VCT';
  return `${rang} · ${LIBELLES_TYPE[c.type].toLowerCase()}`;
}

/** Nom proposé pour la sortie si elle n'en a pas : celui de la course (et de l'étape) */
export function nomProposeCourse(c) {
  return c.etape?.numero ? `${c.nom} · étape ${c.etape.numero}` : c.nom;
}
