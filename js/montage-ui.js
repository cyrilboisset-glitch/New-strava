// Réalisateur de vidéos : la fenêtre « 🎬 Réaliser une vidéo ».
// Période (une sortie, une semaine, un mois, une année) + format (reel / story, YouTube, carré),
// montage automatique (scénario construit tout seul, durée visée) ou manuel (scènes à retirer,
// déplacer, rallonger, textes à changer), aperçu en direct, fabrication du .mp4, partage.
import { toutesLesSorties, lireReglage, ecrireReglage } from './db.js';
import { recordsDesSorties } from './segments.js';
import { imagePhoto } from './photos.js';
import { telecharger } from './sauvegarde.js';
import {
  FORMATS_VIDEO, QUALITES, TYPES_PERIODE, DUREES_CIBLES, FPS, bornes, periodesProposees, sortiesProposees, creerScenario,
  dureeTotale, deplacer, changerDuree, libelleScene, nomFichierVideo, tailleVideo, DUREE_MIN_S, DUREE_MAX_S,
} from './montage.js';
import { preparerMontage } from './montage-rendu.js';
import { fabriquerVideo, videoPossible, encodageRapide } from './montage-video.js';
import { echapper, km, fmtDate } from './format.js';

export const htmlBoutonMontage = () => '<button class="btn secondaire" type="button" id="btn-montage-sortie">🎬 Réaliser une vidéo</button>';

/** Bloc de Progrès : semaine, mois, année en un toucher */
export const htmlBlocMontage = () => `
  <section class="carte bloc" id="bloc-montage">
    <h2 class="bloc-titre">🎬 Vidéos (reels, stories, YouTube)</h2>
    <p class="aide">Un montage prêt à publier : carte animée, chiffres, photos. Automatique ou à ta main.</p>
    <div class="synchro-actions">
      <button class="btn secondaire" type="button" data-montage="semaine">Ma semaine</button>
      <button class="btn secondaire" type="button" data-montage="mois">Mon mois</button>
      <button class="btn secondaire" type="button" data-montage="annee">Mon année</button>
    </div>
  </section>`;

/** Bouton du détail d'une sortie */
export function installerMontageSortie(page, { s, pts, toast }) {
  const b = page.querySelector('#btn-montage-sortie');
  if (!b) return;
  b.onclick = () => ouvrirMontage({ type: 'sortie', sortie: s, pts, toast });
}

const tempsTexte = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Tracé détaillé (1 500 points au plus) d'une sortie ouverte dans le détail
function traceDe(pts) {
  const avec = pts.filter((p) => typeof p.lat === 'number');
  const pas = Math.max(1, Math.ceil(avec.length / 1500));
  return avec.filter((_, k) => k % pas === 0 || k === avec.length - 1).map((p) => [p.lat, p.lon]);
}

let ouvert = null;

/**
 * @param {{type?: string, sortie?: object, pts?: object[], toast?: (t: string) => void}} o
 */
export async function ouvrirMontage({ type = 'sortie', sortie = null, pts = null, toast = () => {} } = {}) {
  ouvert?.fermer();
  if (!videoPossible()) { toast('Ce navigateur ne sait pas fabriquer de vidéo.'); return; }
  const toutes = await toutesLesSorties();
  if (!toutes.length) { toast('Aucune activité pour faire une vidéo.'); return; }
  const recordsSegments = await recordsDesSorties().catch(() => new Map());
  const reglages = (await lireReglage('montage').catch(() => null)) ?? {};

  const e = {
    type, format: FORMATS_VIDEO[reglages.format] ? reglages.format : 'reel', qualite: QUALITES[reglages.qualite] ? reglages.qualite : 'standard',
    mode: 'auto', dureeCibleS: DUREES_CIBLES.includes(reglages.dureeCibleS) ? reglages.dureeCibleS : 30,
    sortieId: sortie?.id ?? null, refMs: null, scenes: [], borne: null,
    montage: null, cache: new Map(), jeton: 0, lecture: null, temps: 0, resultat: null, enCours: null,
  };
  const traceDetaillee = sortie && pts ? traceDe(pts) : null;

  const dlg = document.createElement('dialog');
  dlg.className = 'dialogue montage';
  dlg.setAttribute('aria-label', 'Réaliser une vidéo');
  document.body.append(dlg);
  dlg.innerHTML = `
    <div class="montage-tete"><h2>🎬 Réaliser une vidéo</h2><button class="btn secondaire petit" type="button" data-m="fermer" aria-label="Fermer">✕</button></div>
    <div class="montage-reglages">
      <div class="segments defile" role="group" data-segments="type">${Object.entries(TYPES_PERIODE).map(([k, t]) => `<button type="button" data-valeur="${k}">${t.nom}</button>`).join('')}</div>
      <label class="champ-ligne"><span>Laquelle ?</span><select id="montage-laquelle"></select></label>
      <div class="segments defile" role="group" data-segments="format">${Object.entries(FORMATS_VIDEO).map(([k, f]) => `<button type="button" data-valeur="${k}">${f.nom}</button>`).join('')}</div>
      <p class="aide" id="montage-usage"></p>
      <div class="montage-ligne">
        <label class="champ-ligne"><span>Qualité</span><select id="montage-qualite">${Object.entries(QUALITES).map(([k, q]) => `<option value="${k}">${q.nom}</option>`).join('')}</select></label>
        <div class="segments" role="group" data-segments="mode"><button type="button" data-valeur="auto">Automatique</button><button type="button" data-valeur="manuel">Manuel</button></div>
      </div>
      <div class="segments defile" role="group" data-segments="duree" id="montage-duree"><span class="montage-etiquette">Durée visée</span>${DUREES_CIBLES.map((d) => `<button type="button" data-valeur="${d}">${d} s</button>`).join('')}</div>
    </div>
    <div class="montage-apercu-zone">
      <canvas class="montage-apercu" id="montage-apercu" role="img" aria-label="Aperçu de la vidéo"></canvas>
      <p class="aide montage-etat" id="montage-etat">Préparation…</p>
    </div>
    <div class="montage-lecteur">
      <button class="btn secondaire petit" type="button" data-m="lire" id="montage-lire" aria-label="Lire l'aperçu">▶</button>
      <input type="range" id="montage-curseur" min="0" max="1000" value="0" aria-label="Position dans la vidéo">
      <span class="montage-temps" id="montage-temps">0:00</span>
    </div>
    <div id="montage-scenes"></div>
    <div class="montage-actions">
      <button class="btn principal" type="button" data-m="creer" id="montage-creer">🎬 Créer la vidéo</button>
      <button class="btn secondaire" type="button" data-m="annuler" id="montage-annuler" hidden>Annuler</button>
    </div>
    <div class="montage-progres" id="montage-progres" hidden><div><span id="montage-barre"></span></div><p class="aide" id="montage-progres-texte"></p></div>
    <div id="montage-resultat"></div>
    <p class="bloc-note">La vidéo est fabriquée sur ton téléphone, sans son : ajoute la musique dans Instagram ou YouTube au moment de publier.
      Les cartes viennent d'OpenStreetMap (internet nécessaire pour les fonds de carte).</p>`;

  const $ = (sel) => dlg.querySelector(sel);
  const canvas = $('#montage-apercu');
  const ctxApercu = canvas.getContext('2d', { alpha: false });

  // ---- périodes proposées -------------------------------------------------------------
  const listePeriodes = () => (e.type === 'sortie'
    ? sortiesProposees(toutes).map((s) => ({ cle: s.id, titre: `${fmtDate.format(new Date(s.debut))} · ${s.nom || s.nomSport || 'Sortie'}${s.distanceM > 0 ? ` · ${km(s.distanceM)} km` : ''}`, s }))
    : periodesProposees(toutes, e.type));

  const remplirLaquelle = () => {
    const l = listePeriodes();
    // une sortie ouverte hors des 60 plus récentes est ajoutée en tête (avant le choix : sinon la
    // vidéo partait sur la sortie la plus récente au lieu de celle ouverte)
    if (e.type === 'sortie' && sortie && !l.some((x) => x.cle === sortie.id)) l.unshift({ cle: sortie.id, titre: `${fmtDate.format(new Date(sortie.debut))} · ${sortie.nom || sortie.nomSport || 'Sortie'}`, s: sortie });
    if (e.type === 'sortie') { if (!l.some((x) => x.cle === e.sortieId)) e.sortieId = sortie && l.some((x) => x.cle === sortie.id) ? sortie.id : l[0]?.cle ?? null; }
    else if (!l.some((x) => x.refMs === e.refMs)) e.refMs = l[0]?.refMs ?? null;
    $('#montage-laquelle').innerHTML = l.map((x) => `<option value="${echapper(String(e.type === 'sortie' ? x.cle : x.refMs))}"${(e.type === 'sortie' ? x.cle === e.sortieId : x.refMs === e.refMs) ? ' selected' : ''}>${echapper(x.titre)}</option>`).join('');
  };

  // ---- scénario ------------------------------------------------------------------------
  const construireScenario = () => {
    let borne; let liste; let s = null;
    if (e.type === 'sortie') {
      s = toutes.find((x) => x.id === e.sortieId);
      if (!s) { e.scenes = []; return; }
      borne = bornes('sortie', s.debut); liste = [s];
    } else {
      borne = bornes(e.type, e.refMs ?? Date.now());
      liste = toutes.filter((x) => x.debut >= borne.debutMs && x.debut < borne.finMs);
    }
    e.borne = borne;
    e.scenes = creerScenario({
      type: e.type, borne, liste, sortie: s, recordsSegments, dureeCibleS: e.dureeCibleS,
      traceDetaillee: s && sortie && s.id === sortie.id ? traceDetaillee : null,
      estimee: true,
    });
  };

  // ---- aperçu --------------------------------------------------------------------------
  const arreterLecture = () => { if (e.lecture) { cancelAnimationFrame(e.lecture.raf); e.lecture = null; } $('#montage-lire').textContent = '▶'; };
  const dessinerApercu = () => {
    if (!e.montage) return;
    const total = e.montage.dureeS;
    e.temps = Math.min(e.temps, total);
    e.montage.dessiner(ctxApercu, e.temps);
    $('#montage-curseur').value = total ? String(Math.round((e.temps / total) * 1000)) : '0';
    $('#montage-temps').textContent = `${tempsTexte(e.temps)} / ${tempsTexte(total)}`;
  };
  const preparer = async () => {
    const n = ++e.jeton;
    arreterLecture();
    const t = tailleVideo(e.format, e.qualite);
    canvas.width = t.l; canvas.height = t.h;
    canvas.style.aspectRatio = `${t.l} / ${t.h}`;
    $('#montage-etat').textContent = 'Préparation de l\'aperçu…';
    $('#montage-creer').disabled = true;
    try {
      const m = await preparerMontage(e.scenes, {
        ...t, cache: e.cache, photo: (id) => imagePhoto(id),
        progression: (txt) => { if (n === e.jeton) $('#montage-etat').textContent = txt; },
      });
      if (n !== e.jeton) return;
      e.montage = m;
      $('#montage-etat').textContent = m.scenes.length ? `${m.scenes.length} scène${m.scenes.length > 1 ? 's' : ''} · ${tempsTexte(m.dureeS)} · ${t.l} × ${t.h}` : 'Rien à montrer pour cette période.';
      $('#montage-creer').disabled = !m.scenes.length;
      dessinerApercu();
    } catch (err) {
      console.error(err);
      if (n === e.jeton) $('#montage-etat').textContent = `Aperçu impossible : ${err.message}`;
    }
  };

  // ---- liste des scènes (mode manuel) ------------------------------------------------
  const CHAMPS_TEXTE = {
    intro: [['kicker', 'Surtitre'], ['titre', 'Titre'], ['sousTitre', 'Sous-titre']], carte: [['titre', 'Titre'], ['pied', 'Texte du bas']],
    chiffres: [['titre', 'Titre']], jours: [['titre', 'Titre']], sports: [['titre', 'Titre']], plusLongue: [['titre', 'Titre'], ['texte', 'Texte']],
    records: [['titre', 'Titre'], ['texte', 'Texte']], photo: [['legende', 'Légende']], outro: [['texte', 'Phrase de fin']],
  };
  const majScenes = () => {
    const zone = $('#montage-scenes');
    if (e.mode !== 'manuel') { zone.innerHTML = ''; return; }
    zone.innerHTML = `<h3 class="sous-titre">Scènes</h3><ul class="montage-liste">${e.scenes.map((sc, i) => `
      <li class="montage-scene${sc.actif ? '' : ' inactive'}" data-id="${sc.id}">
        <div class="montage-scene-tete">
          <label class="case"><input type="checkbox" data-s="actif"${sc.actif ? ' checked' : ''}> ${echapper(libelleScene(sc))}</label>
          <span class="montage-scene-outils">
            <button class="btn secondaire petit" type="button" data-s="haut" aria-label="Monter"${i === 0 ? ' disabled' : ''}>▲</button>
            <button class="btn secondaire petit" type="button" data-s="bas" aria-label="Descendre"${i === e.scenes.length - 1 ? ' disabled' : ''}>▼</button>
            <button class="btn secondaire petit" type="button" data-s="moins" aria-label="Plus court"${sc.dureeS <= DUREE_MIN_S ? ' disabled' : ''}>−</button>
            <span class="montage-duree">${sc.dureeS.toLocaleString('fr-FR')} s</span>
            <button class="btn secondaire petit" type="button" data-s="plus" aria-label="Plus long"${sc.dureeS >= DUREE_MAX_S ? ' disabled' : ''}>＋</button>
          </span>
        </div>
        ${(CHAMPS_TEXTE[sc.type] ?? []).some(([k]) => sc[k] != null) ? `<details class="montage-textes"><summary>Textes</summary>${(CHAMPS_TEXTE[sc.type] ?? []).filter(([k]) => sc[k] != null).map(([k, nom]) => `
          <label class="champ-ligne"><span>${nom}</span><input type="text" data-texte="${k}" maxlength="90" value="${echapper(String(sc[k]))}"></label>`).join('')}</details>` : ''}
      </li>`).join('')}</ul>
      <p class="aide">Durée totale : ${tempsTexte(dureeTotale(e.scenes))}. Les scènes décochées ne sont pas dans la vidéo.</p>`;
  };

  const majReglages = () => {
    dlg.querySelectorAll('[data-segments="type"] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.valeur === e.type)));
    dlg.querySelectorAll('[data-segments="format"] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.valeur === e.format)));
    dlg.querySelectorAll('[data-segments="mode"] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.valeur === e.mode)));
    dlg.querySelectorAll('[data-segments="duree"] button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.valeur) === e.dureeCibleS)));
    $('#montage-duree').hidden = e.mode === 'manuel';
    $('#montage-qualite').value = e.qualite;
    const f = FORMATS_VIDEO[e.format];
    $('#montage-usage').textContent = `${f.usage}${encodageRapide() ? '' : ' · fabrication en temps réel (ce navigateur est moins rapide)'}`;
  };
  const sauverReglages = () => ecrireReglage('montage', { format: e.format, qualite: e.qualite, dureeCibleS: e.dureeCibleS }).catch(() => {});

  const toutRefaire = async () => { remplirLaquelle(); construireScenario(); majReglages(); majScenes(); await preparer(); };

  // ---- fabrication ---------------------------------------------------------------------
  const creer = async () => {
    if (!e.montage?.scenes.length || e.enCours) return;
    arreterLecture();
    const t = tailleVideo(e.format, e.qualite);
    const ctrl = new AbortController();
    e.enCours = ctrl;
    $('#montage-creer').hidden = true; $('#montage-annuler').hidden = false;
    $('#montage-progres').hidden = false; $('#montage-resultat').innerHTML = '';
    const barre = $('#montage-barre'); const txt = $('#montage-progres-texte');
    try {
      const debut = performance.now();
      const v = await fabriquerVideo({
        ...t, fps: FPS, dureeS: e.montage.dureeS, dessiner: e.montage.dessiner, signal: ctrl.signal,
        progression: (part) => {
          barre.style.width = `${Math.round(part * 100)}%`;
          txt.textContent = `Fabrication de la vidéo : ${Math.round(part * 100)} %`;
        },
      });
      const nom = `${nomFichierVideo(e.type, e.borne, e.type === 'sortie' ? e.scenes[0]?.titre : '')}-${e.format}.${v.extension}`;
      const fichier = new File([v.blob], nom, { type: v.type });
      const url = URL.createObjectURL(v.blob);
      e.resultat?.liberer();
      e.resultat = { url, fichier, liberer: () => URL.revokeObjectURL(url) };
      const mo = (v.blob.size / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      $('#montage-resultat').innerHTML = `
        <h3 class="sous-titre">Ta vidéo est prête</h3>
        <video class="montage-video" controls playsinline src="${url}"></video>
        <p class="aide">${echapper(nom)} · ${mo} Mo · fabriquée en ${Math.round((performance.now() - debut) / 1000)} s${v.type === 'video/webm' ? ' · format WebM : Instagram préfère le MP4, YouTube l\'accepte' : ''}.</p>
        <div class="synchro-actions">
          <button class="btn principal" type="button" data-m="partager">Partager…</button>
          <button class="btn secondaire" type="button" data-m="enregistrer">Enregistrer la vidéo</button>
        </div>`;
      toast('Vidéo prête.');
    } catch (err) {
      if (err.name === 'AbortError') toast('Fabrication annulée.');
      else { console.error(err); $('#montage-resultat').innerHTML = `<p class="aide erreur">Fabrication impossible : ${echapper(err.message)}</p>`; }
    } finally {
      e.enCours = null;
      $('#montage-creer').hidden = false; $('#montage-annuler').hidden = true; $('#montage-progres').hidden = true;
      barre.style.width = '0';
    }
  };

  // ---- événements ----------------------------------------------------------------------
  const fermer = () => {
    e.enCours?.abort(); arreterLecture(); e.jeton++;
    e.resultat?.liberer();
    for (const v of e.cache.values()) v?.close?.();
    e.cache.clear();
    if (dlg.open) dlg.close();
    dlg.remove();
    if (ouvert?.dlg === dlg) ouvert = null;
  };
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); fermer(); });
  dlg.addEventListener('click', async (ev) => {
    const seg = ev.target.closest('[data-segments] button');
    if (seg) {
      const g = seg.closest('[data-segments]').dataset.segments;
      const v = seg.dataset.valeur;
      if (g === 'type') { e.type = v; e.mode = 'auto'; await toutRefaire(); }
      else if (g === 'format') { e.format = v; sauverReglages(); majReglages(); await preparer(); }
      else if (g === 'duree') { e.dureeCibleS = Number(v); sauverReglages(); construireScenario(); majReglages(); majScenes(); await preparer(); }
      else if (g === 'mode') {
        e.mode = v;
        if (v === 'auto') construireScenario();
        majReglages(); majScenes();
        if (v === 'auto') await preparer();
      }
      return;
    }
    const m = ev.target.closest('[data-m]')?.dataset.m;
    if (m === 'fermer') fermer();
    else if (m === 'lire') {
      if (e.lecture) { arreterLecture(); return; }
      if (!e.montage) return;
      if (e.temps >= e.montage.dureeS - 0.05) e.temps = 0;
      $('#montage-lire').textContent = '⏸';
      const depart = performance.now() - e.temps * 1000;
      const pas = () => {
        e.temps = (performance.now() - depart) / 1000;
        if (e.temps >= e.montage.dureeS) { e.temps = e.montage.dureeS; dessinerApercu(); arreterLecture(); return; }
        dessinerApercu();
        e.lecture = { raf: requestAnimationFrame(pas) };
      };
      e.lecture = { raf: requestAnimationFrame(pas) };
    } else if (m === 'creer') await creer();
    else if (m === 'annuler') e.enCours?.abort();
    else if (m === 'partager' && e.resultat) {
      const f = e.resultat.fichier;
      if (navigator.canShare?.({ files: [f] })) {
        try { await navigator.share({ files: [f], title: f.name }); } catch (err) { if (err.name !== 'AbortError') toast(`Partage impossible : ${err.message}`); }
      } else { telecharger(f, f.name); toast(`${f.name} enregistrée dans Téléchargements.`); }
    } else if (m === 'enregistrer' && e.resultat) {
      telecharger(e.resultat.fichier, e.resultat.fichier.name);
      toast(`${e.resultat.fichier.name} enregistrée dans Téléchargements.`);
    }
    // scènes (mode manuel)
    const b = ev.target.closest('[data-s]');
    const li = ev.target.closest('.montage-scene');
    if (b && li) {
      const sc = e.scenes.find((x) => x.id === li.dataset.id);
      const a = b.dataset.s;
      if (!sc) return;
      if (a === 'haut') deplacer(e.scenes, sc.id, -1);
      else if (a === 'bas') deplacer(e.scenes, sc.id, 1);
      else if (a === 'plus') changerDuree(sc, 0.5);
      else if (a === 'moins') changerDuree(sc, -0.5);
      else return;
      majScenes();
      if (a === 'haut' || a === 'bas') await preparer(); else dessinerApercu();
    }
  });
  dlg.addEventListener('change', async (ev) => {
    if (ev.target.id === 'montage-laquelle') {
      if (e.type === 'sortie') e.sortieId = ev.target.value; else e.refMs = Number(ev.target.value);
      construireScenario(); majScenes(); await preparer();
    } else if (ev.target.id === 'montage-qualite') {
      e.qualite = ev.target.value; e.cache.clear(); sauverReglages(); await preparer();
    } else if (ev.target.dataset.s === 'actif') {
      const sc = e.scenes.find((x) => x.id === ev.target.closest('.montage-scene')?.dataset.id);
      if (sc) { sc.actif = ev.target.checked; majScenes(); await preparer(); }
    }
  });
  dlg.addEventListener('input', (ev) => {
    if (ev.target.id === 'montage-curseur') {
      arreterLecture();
      if (e.montage) { e.temps = (Number(ev.target.value) / 1000) * e.montage.dureeS; dessinerApercu(); }
    } else if (ev.target.dataset.texte) {
      const sc = e.scenes.find((x) => x.id === ev.target.closest('.montage-scene')?.dataset.id);
      if (sc) { sc[ev.target.dataset.texte] = ev.target.value; if (!e.lecture) dessinerApercu(); }
    }
  });

  ouvert = { dlg, fermer };
  dlg.showModal();
  await toutRefaire();
}
