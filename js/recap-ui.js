// Récapitulatif animé d'une année, en plein écran, écran par écran (comme une « story ») :
// toucher à droite = suivant, à gauche = précédent, appui long = pause, ✕ ou retour = fermer.
// Proposé d'office une fois du 1er janvier à la fin de février pour l'année qui vient de finir
// (réglage `recapVus`), revu à tout moment depuis Progrès.
import { bilanAnnee, ecransRecap, evolution, anneesDisponibles, recapAProposer, EVEREST_M, MOIS_PROPOSE } from './recap.js';
import { toutesLesSorties, lireReglage, ecrireReglage } from './db.js';
import { recordsDesSorties } from './segments.js';
import { urlPhoto } from './photos.js';
import { iconeFamille } from './icones.js';
import { htmlCarteStatique } from './carte-statique.js';
import { nombre, km, duree, echapper, fmtDate } from './format.js';

const DUREE_ECRAN_MS = 6500;
const MOIS_COURTS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MOIS_LONGS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const mouvementReduit = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// nombre qui défile jusqu'à sa valeur (data-cible, data-dec)
const compte = (v, dec = 0, suffixe = '') => `<b class="r-compte" data-cible="${v}" data-dec="${dec}" data-suffixe="${echapper(suffixe)}">${nombre(v, dec)}${suffixe}</b>`;
const anim = (html, d, classe = '') => `<div class="r-anim ${classe}" style="--d:${d}ms">${html}</div>`;
const heures = (s) => (s >= 3600 ? `${nombre(Math.floor(s / 3600))} h${Math.round((s % 3600) / 60) ? ` ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}` : ''}` : duree(s));

function phraseEvolution(p, unite) {
  if (p == null) return '';
  if (p === 0) return `<p class="r-evol">Autant qu'${unite}</p>`;
  return `<p class="r-evol ${p > 0 ? 'hausse' : 'baisse'}">${p > 0 ? '▲ +' : '▼ '}${nombre(p)} % par rapport à ${unite}</p>`;
}

function nomSortie(s) { return echapper(s.nom || s.nomSport || 'Sortie'); }

function htmlEcran(cle, b) {
  const a = b.annee;
  const avant = b.precedente;
  const enCours = b.finMs > Date.now();
  switch (cle) {
    case 'intro': return `
      ${anim('<p class="r-petit">Ton année</p>', 0)}
      ${anim(`<p class="r-annee">${a}</p>`, 150, 'zoom')}
      ${anim('<p class="r-marque"><span>GOAT</span><span>out</span></p>', 650)}
      ${anim(`<p class="r-accroche">Go out. Be the GOAT.</p>${enCours ? '<p class="r-note">Année en cours : chiffres au jour d\'aujourd\'hui.</p>' : ''}`, 1000)}
      ${anim('<p class="r-astuce">Touche l\'écran pour avancer ›</p>', 1700)}`;
    case 'total': return `
      ${anim('<p class="r-petit">Cette année, tu as fait</p>', 0)}
      ${anim(`<p class="r-geant">${compte(b.n)}</p><p class="r-unite">activité${b.n > 1 ? 's' : ''}</p>`, 200, 'zoom')}
      ${anim(`<div class="r-grille">
        <div><b>${compte(b.joursActifs)}</b><span>jour${b.joursActifs > 1 ? 's' : ''} actif${b.joursActifs > 1 ? 's' : ''}</span></div>
        <div><b>${heures(b.dureeS)}</b><span>de sport</span></div>
      </div>`, 700)}
      ${b.serieJours >= 2 ? anim(`<p class="r-ligne">🔥 Plus longue série : <b>${b.serieJours} jours</b> d'affilée</p>`, 1100) : ''}
      ${b.momentFavori ? anim(`<p class="r-ligne">Ton moment préféré : <b>le ${b.momentFavori.moment === 'nuit' ? 'soir tard' : b.momentFavori.moment}</b>${b.jourFavori ? `, surtout le <b>${b.jourFavori.jour}</b>` : ''}</p>`, 1400) : ''}
      ${anim(phraseEvolution(evolution(b.n, avant?.n), a - 1), 1700)}`;
    case 'distance': {
      const tours = b.tourTerre;
      return `
      ${anim('<p class="r-petit">Distance parcourue</p>', 0)}
      ${anim(`<p class="r-geant">${compte(Math.round(b.distanceM / 1000))}</p><p class="r-unite">kilomètres</p>`, 200, 'zoom')}
      ${anim(`<div class="r-globe" style="--part:${Math.min(1, tours).toFixed(3)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="r-globe-fond"/><circle cx="60" cy="60" r="50" class="r-globe-arc" pathLength="1"/><text x="60" y="58" text-anchor="middle">🌍</text></svg></div>`, 600)}
      ${anim(`<p class="r-ligne">${tours >= 1 ? `Soit <b>${nombre(tours, 1)} fois</b> le tour de la Terre` : `Soit <b>${nombre(tours * 100, tours < 0.1 ? 1 : 0)} %</b> du tour de la Terre`}</p>`, 1000)}
      ${anim(phraseEvolution(evolution(b.distanceM, avant?.distanceM), a - 1), 1400)}`;
    }
    case 'denivele': return `
      ${anim('<p class="r-petit">Dénivelé positif</p>', 0)}
      ${anim(`<p class="r-geant">${compte(Math.round(b.deniveleM))}</p><p class="r-unite">mètres grimpés</p>`, 200, 'zoom')}
      ${anim(`<svg class="r-montagne" viewBox="0 0 200 110" aria-hidden="true" style="--h:${Math.min(1, b.everest).toFixed(3)}">
        <defs><clipPath id="r-mont"><path d="M0 110L62 34L82 52L112 8L200 110Z"/></clipPath></defs>
        <path d="M0 110L62 34L82 52L112 8L200 110Z" class="r-mont-fond"/>
        <rect x="0" y="0" width="200" height="110" class="r-mont-plein" clip-path="url(#r-mont)"/>
        <path d="M100 22L112 8L124 22L117 19L112 24L106 19Z" class="r-mont-neige"/></svg>`, 600)}
      ${anim(`<p class="r-ligne">${b.everest >= 1 ? `Soit <b>${nombre(b.everest, 1)} fois</b> l'Everest` : `Soit <b>${nombre(b.everest * 100)} %</b> de l'Everest`} (${nombre(EVEREST_M)} m)</p>`, 1000)}
      ${anim(phraseEvolution(evolution(b.deniveleM, avant?.deniveleM), a - 1), 1400)}`;
    case 'sports': {
      const top = b.familles.slice(0, 5);
      const maxi = top[0]?.dureeS || 1;
      return `
      ${anim('<p class="r-petit">Tes sports</p>', 0)}
      ${anim(`<p class="r-titre">${echapper(top[0].nom)}<small>en tête</small></p>`, 200)}
      <div class="r-barres-sports">${top.map((f, k) => anim(`
        <span class="r-sport-icone">${iconeFamille(f.cle, 26)}</span>
        <span class="r-sport-nom">${echapper(f.nom)}<small>${f.n} · ${heures(f.dureeS)}${f.distanceM ? ` · ${km(f.distanceM)} km` : ''}</small></span>
        <span class="r-sport-barre"><i style="--l:${Math.max(0.04, f.dureeS / maxi).toFixed(3)}"></i></span>`, 500 + k * 180, 'r-sport')).join('')}</div>`;
    }
    case 'mois': {
      const maxi = Math.max(1, ...b.mois.map((m) => m.dureeS));
      return `
      ${anim('<p class="r-petit">Ton plus gros mois</p>', 0)}
      ${anim(`<p class="r-titre">${MOIS_LONGS[b.moisMax]}<small>${heures(b.mois[b.moisMax].dureeS)} · ${b.mois[b.moisMax].n} activité${b.mois[b.moisMax].n > 1 ? 's' : ''}</small></p>`, 200)}
      ${anim(`<div class="r-mois">${b.mois.map((m, i) => `<div class="r-mois-col${i === b.moisMax ? ' max' : ''}"><i style="--h:${(m.dureeS / maxi).toFixed(3)};--i:${i}"></i><span>${MOIS_COURTS[i]}</span></div>`).join('')}</div>`, 500)}`;
    }
    case 'exploits': {
      const carte = (s) => (s.trace?.length > 1 ? `<div class="r-carte">${htmlCarteStatique(s.trace, { largeur: 320, hauteur: 150 })}</div>` : '');
      const bloc = (titre, s, chiffre) => `<div class="r-exploit">
        <p class="r-petit">${titre}</p>${carte(s)}
        <p class="r-exploit-nom">${nomSortie(s)}</p>
        <p class="r-exploit-info"><b>${chiffre}</b> · ${fmtDate.format(s.debut)}${s.dureeChronoS ? ` · ${duree(s.dureeChronoS)}` : ''}</p></div>`;
      const memeSortie = b.plusLongue && b.plusHaute && b.plusLongue.sortie.id === b.plusHaute.sortie.id;
      return `
      ${b.plusLongue ? anim(bloc(memeSortie ? 'Ta plus longue et plus haute sortie' : 'Ta plus longue sortie', b.plusLongue.sortie, `${km(b.plusLongue.distanceM)} km${memeSortie ? ` · ${nombre(b.plusHaute.deniveleM)} m D+` : ''}`), 0) : ''}
      ${b.plusHaute && !memeSortie ? anim(bloc('Ta plus grosse grimpée', b.plusHaute.sortie, `${nombre(b.plusHaute.deniveleM)} m D+`), 600) : ''}`;
    }
    case 'puissance': {
      const p = b.puissance;
      const ecart = p.ftpDebutW && p.ftpFinW ? p.ftpFinW - p.ftpDebutW : null;
      return `
      ${anim('<p class="r-petit">Puissance</p>', 0)}
      ${p.p20min ? anim(`<p class="r-geant">${compte(p.p20min.w)}<small> W</small></p><p class="r-unite">meilleur effort de 20 min</p>`, 200, 'zoom') : ''}
      ${anim(`<div class="r-grille">
        ${p.p5s ? `<div><b>${compte(p.p5s.w, 0, ' W')}</b><span>sprint (5 s)</span></div>` : ''}
        ${p.p1min ? `<div><b>${compte(p.p1min.w, 0, ' W')}</b><span>sur 1 min</span></div>` : ''}
      </div>`, 700)}
      ${p.ftpFinW ? anim(`<p class="r-ligne">FTP estimée : ${p.ftpDebutW && p.ftpDebutW !== p.ftpFinW ? `${p.ftpDebutW} W → ` : ''}<b>${p.ftpFinW} W</b>${ecart ? ` <span class="r-evol-inline ${ecart > 0 ? 'hausse' : 'baisse'}">(${ecart > 0 ? '+' : ''}${ecart} W)</span>` : ''}</p>`, 1100) : ''}
      ${p.ftpMaxW && p.ftpMaxW > (p.ftpFinW ?? 0) ? anim(`<p class="r-ligne">Au plus haut : <b>${p.ftpMaxW} W</b></p>`, 1400) : ''}`;
    }
    case 'poids': {
      const p = b.poids;
      const signe = p.ecartKg > 0 ? '+' : p.ecartKg < 0 ? '−' : '';
      return `
      ${anim('<p class="r-petit">Ton poids</p>', 0)}
      ${anim(`<p class="r-geant">${compte(p.finKg, 1)}<small> kg</small></p><p class="r-unite">${enCours ? 'à ta dernière pesée' : 'en fin d\'année'}</p>`, 200, 'zoom')}
      ${anim(`<div class="r-grille">
        <div><b>${nombre(p.debutKg, 1)} kg</b><span>au début</span></div>
        <div><b>${signe}${nombre(Math.abs(p.ecartKg), 1)} kg</b><span>sur l'année</span></div>
      </div>`, 700)}
      ${anim(`<p class="r-ligne">Au plus bas : <b>${nombre(p.miniKg, 1)} kg</b> · ${p.n} pesée${p.n > 1 ? 's' : ''}</p>`, 1100)}`;
    }
    case 'records': return `
      ${anim('<p class="r-coupe">🏆</p>', 0, 'zoom')}
      ${anim(`<p class="r-geant">${compte(b.records)}</p><p class="r-unite">record${b.records > 1 ? 's' : ''} perso sur tes segments</p>`, 400)}
      ${anim('<p class="r-ligne">Plus vite que toutes tes fois d\'avant.</p>', 900)}`;
    case 'photos': {
      const choix = b.photos.length > 9 ? b.photos.filter((_, i) => i % Math.ceil(b.photos.length / 9) === 0).slice(0, 9) : b.photos;
      return `
      ${anim(`<p class="r-petit">${b.photos.length} photo${b.photos.length > 1 ? 's' : ''} de tes sorties</p>`, 0)}
      <div class="r-photos n${Math.min(choix.length, 9)}">${choix.map((p, k) => `<div class="r-photo" style="--d:${300 + k * 140}ms;--r:${((k * 37) % 9) - 4}deg"><img alt="" data-photo="${echapper(p.id)}"></div>`).join('')}</div>`;
    }
    case 'fin': return `
      ${anim(`<p class="r-annee petite">${a}</p>`, 0)}
      ${anim('<p class="r-petit">en bref</p>', 200)}
      ${anim(`<div class="r-grille quatre">
        <div><b>${nombre(b.n)}</b><span>activités</span></div>
        <div><b>${heures(b.dureeS)}</b><span>de sport</span></div>
        ${b.distanceM ? `<div><b>${km(b.distanceM)}</b><span>km</span></div>` : ''}
        ${b.deniveleM ? `<div><b>${nombre(Math.round(b.deniveleM))}</b><span>m D+</span></div>` : ''}
      </div>`, 400)}
      ${anim(`<p class="r-titre">${enCours ? 'Et ce n\'est pas fini !' : `À toi ${a + 1} !`}</p>`, 900)}
      ${anim('<p class="r-accroche">Go out. Be the GOAT.</p>', 1200)}
      ${anim('<div class="r-actions"><button type="button" class="btn secondaire" data-r="revoir">↺ Revoir</button><button type="button" class="btn principal" data-r="fermer">Fermer</button></div>', 1400)}`;
    default: return '';
  }
}

function animerComptes(ecran) {
  for (const el of ecran.querySelectorAll('.r-compte')) {
    const cible = Number(el.dataset.cible); const dec = Number(el.dataset.dec); const suffixe = el.dataset.suffixe ?? '';
    if (mouvementReduit() || !(cible > 0)) continue;
    const retard = parseFloat(getComputedStyle(el.closest('.r-anim') ?? el).getPropertyValue('--d')) || 0;
    const t0 = performance.now() + retard; const dureeMs = 1400;
    el.textContent = `${nombre(0, dec)}${suffixe}`;
    const pas = (t) => {
      if (!el.isConnected) return;
      const x = Math.min(1, Math.max(0, (t - t0) / dureeMs));
      const v = cible * (1 - (1 - x) ** 3);
      el.textContent = `${nombre(dec ? v : Math.round(v), dec)}${suffixe}`;
      if (x < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  }
}

let ouvert = null;

/** Ouvre le récapitulatif de l'année `annee`. */
export async function ouvrirRecap(annee, { toast = () => {} } = {}) {
  ouvert?.fermer(true);
  const toutes = await toutesLesSorties();
  const recordsSegments = await recordsDesSorties().catch(() => new Map());
  const b = bilanAnnee(toutes, annee, { recordsSegments, pesees: (await lireReglage('pesees')) ?? [] });
  if (!b.n) { toast(`Aucune activité en ${annee}.`); return; }
  try {
    const vus = (await lireReglage('recapVus')) ?? [];
    if (!vus.includes(annee)) await ecrireReglage('recapVus', [...vus, annee]);
  } catch { /* sans importance */ }
  const ecrans = ecransRecap(b);
  let i = 0;
  let pause = false;
  const div = document.createElement('div');
  div.className = 'recap';
  div.setAttribute('role', 'dialog');
  div.setAttribute('aria-modal', 'true');
  div.setAttribute('aria-label', `Ton année ${annee}`);
  div.innerHTML = `
    <div class="recap-fond" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="recap-barres">${ecrans.map(() => '<span><i></i></span>').join('')}</div>
    <button type="button" class="recap-fermer" data-r="fermer" aria-label="Fermer le récapitulatif">✕</button>
    <div class="recap-scene" aria-live="polite"></div>
    <button type="button" class="recap-zone gauche" data-r="precedent" aria-label="Écran précédent"></button>
    <button type="button" class="recap-zone droite" data-r="suivant" aria-label="Écran suivant"></button>`;
  document.body.append(div);
  document.documentElement.classList.add('recap-ouvert');
  const scene = div.querySelector('.recap-scene');
  const barres = [...div.querySelectorAll('.recap-barres span')];

  const montrer = (sens = 1) => {
    i = Math.max(0, Math.min(ecrans.length - 1, i));
    const cle = ecrans[i];
    div.dataset.ecran = cle;
    const ecran = document.createElement('section');
    ecran.className = `recap-ecran ecran-${cle}${sens < 0 ? ' retour' : ''}`;
    ecran.innerHTML = htmlEcran(cle, b);
    scene.replaceChildren(ecran);
    barres.forEach((s, k) => {
      s.className = k < i ? 'fait' : k === i ? 'actif' : '';
      const barre = s.firstElementChild;
      barre.style.animationDuration = `${cle === 'photos' ? DUREE_ECRAN_MS + 1500 : DUREE_ECRAN_MS}ms`;
    });
    // relancer l'animation de la barre en cours
    const actif = barres[i].firstElementChild;
    actif.style.animation = 'none'; void actif.offsetWidth; actif.style.animation = '';
    animerComptes(ecran);
    for (const img of ecran.querySelectorAll('img[data-photo]')) urlPhoto(img.dataset.photo).then((u) => { if (u) img.src = u; }).catch(() => {});
  };
  const suivant = () => { if (i < ecrans.length - 1) { i++; montrer(1); } };
  const precedent = () => { if (i > 0) { i--; montrer(-1); } else montrer(-1); };

  // fin de la barre en cours = écran suivant (pas d'avance seule si le mouvement est réduit, ni au dernier)
  div.addEventListener('animationend', (e) => {
    if (!e.target.matches('.recap-barres .actif i') || mouvementReduit()) return;
    suivant();
  });
  // appui long = pause ; appui court = suivant / précédent (boutons)
  let appui = null;
  div.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.recap-zone')) return;
    appui = performance.now();
    pause = true; div.classList.add('pause');
  });
  const relache = () => { pause = false; div.classList.remove('pause'); };
  div.addEventListener('pointerup', relache);
  div.addEventListener('pointercancel', relache);
  div.addEventListener('click', (e) => {
    const a = e.target.closest('[data-r]')?.dataset.r;
    if (!a) return;
    if ((a === 'suivant' || a === 'precedent') && appui && performance.now() - appui > 350) { appui = null; return; } // c'était une pause
    appui = null;
    if (a === 'fermer') fermer();
    else if (a === 'suivant') suivant();
    else if (a === 'precedent') precedent();
    else if (a === 'revoir') { i = 0; montrer(1); }
  });
  const auClavier = (e) => {
    if (e.key === 'Escape') fermer();
    else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); suivant(); } else if (e.key === 'ArrowLeft') precedent();
  };
  const auRetour = () => fermer(true);
  const fermer = (silencieux = false) => {
    if (ouvert?.div !== div) return;
    ouvert = null;
    window.removeEventListener('popstate', auRetour);
    document.removeEventListener('keydown', auClavier);
    document.documentElement.classList.remove('recap-ouvert');
    div.classList.add('fermeture');
    setTimeout(() => div.remove(), mouvementReduit() ? 0 : 250);
    if (!silencieux && history.state?.recap) history.back();
  };
  window.addEventListener('popstate', auRetour);
  document.addEventListener('keydown', auClavier);
  history.pushState({ ...(history.state ?? {}), recap: true }, ''); // le bouton retour d'Android ferme le récapitulatif
  ouvert = { div, fermer, get pause() { return pause; } };
  montrer(1);
  div.querySelector('.recap-fermer').focus({ preventScroll: true });
}

/** Bandeau de l'accueil en janvier et février : « Ton année 2026 ». */
export function htmlBandeauRecap(toutes, maintenantMs = Date.now()) {
  const d = new Date(maintenantMs);
  if (d.getMonth() >= MOIS_PROPOSE) return '';
  const annee = d.getFullYear() - 1;
  if (!toutes.some((s) => new Date(s.debut).getFullYear() === annee)) return '';
  return `<button type="button" class="bandeau-recap" data-recap="${annee}"><span class="bandeau-recap-annee">${annee}</span><span>Ton année en GOATout<small>Le récapitulatif animé</small></span><b aria-hidden="true">▶</b></button>`;
}

/** Ouvre d'office le récapitulatif de l'année finie (une seule fois par année). */
export async function proposerRecap(toast, maintenantMs = Date.now()) {
  const toutes = await toutesLesSorties();
  const annee = recapAProposer(maintenantMs, toutes, (await lireReglage('recapVus')) ?? []);
  if (annee != null) await ouvrirRecap(annee, { toast });
}

/** Bloc de Progrès : revoir le récapitulatif de chaque année. */
export function htmlBlocRecap(toutes, maintenantMs = Date.now()) {
  const annees = anneesDisponibles(toutes);
  if (!annees.length) return '';
  const enCours = new Date(maintenantMs).getFullYear();
  return `<section class="carte bloc" id="bloc-recap">
    <h2 class="bloc-titre">🎬 Récapitulatif de l'année</h2>
    <div class="recap-annees">${annees.map((a) => `<button type="button" class="btn ${a === enCours - 1 ? 'principal' : 'secondaire'}" data-recap="${a}">${a === enCours ? `${a} (en cours)` : a}</button>`).join('')}</div>
    <p class="bloc-note">Ton année en animation : activités, distance, dénivelé, sports, plus belles sorties, puissance, records et photos. Proposé d'office le 1er janvier pour l'année qui vient de finir.</p>
  </section>`;
}
