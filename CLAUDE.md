# CLAUDE.md — GOATout, ex « Mes sorties » (dépôt New-strava)

Contexte pour reprendre le projet. Tout le projet est en français.

## Projet

Appli web installable (PWA) qui remplace Strava pour Cyril : récupérer
ses sorties vélo, les afficher et les analyser, et générer des traces
GPX. Téléphone **Xiaomi 14T (Android, HyperOS)**, ordinateur PC Windows.
Hébergée sur **GitHub Pages** (dépôt public) ; les données de Cyril ne
vont jamais dans le dépôt, elles restent dans le navigateur du
téléphone (IndexedDB).

## Chaîne de récupération (validée le 3 nov. 2026)

1. Compteur **iGPSport BiNavi** → **Gadgetbridge** (appli Android libre,
   installée depuis F-Droid), appairé sans l'appli iGPSport.
2. L'export FIT automatique de Gadgetbridge **ne marche pas pour
   iGPSport** (branché seulement pour Garmin, CMF, Huawei, Bangle.js,
   Huami, Xiaomi — PR Gadgetbridge #6268). Testé : rien n'est exporté.
3. On passe par l'**export zip automatique** de Gadgetbridge (sauvegarde
   complète), qui contient bien les FIT d'origine du compteur. Cyril l'a
   réglé vers un dossier du téléphone.
4. L'appli relie ce dossier (`showDirectoryPicker`), lit le zip le plus
   récent, garde les FIT de type activité (file_id.type = 4) et ignore
   ceux déjà importés (identifiant = n° de série + heure de création ;
   doublon aussi si même départ à 1 min près).
5. Solutions de secours : bouton « Importer un fichier » (zip ou .fit),
   et partage d'un .fit depuis Gadgetbridge (share target du manifeste,
   traité dans `sw.js`).

Testé par Cyril le 3 nov. 2026 sur son Xiaomi : l'accès au dossier ne
tient pas d'une ouverture à l'autre, il faut appuyer sur
« Synchroniser » (une autorisation Android à chaque fois). **Cyril dit
que ça lui convient** : ne pas chercher à le contourner.

Délai à connaître : une sortie n'apparaît dans l'appli qu'après le
prochain export zip de Gadgetbridge (fréquence réglée par Cyril). Pour
l'avoir tout de suite : Gadgetbridge → Paramètres → Automatisations →
lancer l'export maintenant (« Run AutoExport now »), puis Synchroniser.

## En ligne

- Adresse : https://cyrilboisset-glitch.github.io/New-strava/ (GitHub
  Pages, branche `main`, dossier racine). Installée sur le téléphone de
  Cyril comme appli (Chrome → Installer l'application).
- Nom affiché : **« GOATout »** depuis le 11 nov. 2026 (v0.39.0 ; avant : « Mes sorties »). Le dépôt
  s'appelle toujours New-strava ; Cyril peut demander à le renommer (l'adresse GitHub Pages changerait).

## Ce qu'on sait des FIT du BiNavi (sortie du 12 oct. 2026)

- Fichier d'origine du compteur : fabricant `igpsport`, produit 801,
  logiciel 1.58. Gadgetbridge le transmet tel quel.
- Enregistrement **pas à la seconde** : intervalles de 1 à 9 s, le plus
  souvent 8 s (645 points pour ~58 min). Les pics courts (5 s, 1 min)
  seront imprécis. Le manuel ne documente pas de réglage « 1 s » ; seul
  le mode économie de batterie réduit la fréquence.
- NP recalculée depuis les points (remplissage seconde par seconde) :
  165,2 W, contre 165 W dans la session du compteur.
- FTP dans `zones_target` : **236 W**. Une note plus ancienne dit 225 W :
  demander à Cyril laquelle garder (il y a une détection auto de FTP sur
  le compteur). L'étape 2 doit permettre de régler la FTP dans l'appli.
- Pédalage : équilibre G/D et fluidité présents ; phase de puissance et
  efficacité du couple présents mais vides sur cette sortie.
- Champs propres à iGPSport (développeur) : training_load, teAerobic,
  teAnaerobic, stamina.
- La boîte englobante de la session (swc) vaut 0,0 : la recalculer.

## Où est quoi

```
index.html, css/app.css     Interface (thème sombre/clair)
js/fit.js                   Lecteur FIT (sans dépendance), testé
js/sortie.js                Résumé d'une sortie pour la liste
js/import.js                Import zip / FIT / GPX / TCX / dossier, anti-doublons
js/strava.js                Archive Strava : activities.csv, types, saisies à la main
js/trace.js                 Lecture GPX/TCX, résumé calculé depuis les points
js/db.js                    IndexedDB : sorties, fichiers FIT, réglages
js/app.js                   Carte de synchro, liste par mois, navigation (#sortie=…, #reglages)
js/detail.js                Page de détail : carte Leaflet, courbes + curseur, efforts, zones, tours
js/analyse.js               Calculs (sans navigateur) : points, NP, efforts, zones, IF/TSS, FTP estimée
js/profil.js                FTP / FC max (réglages), efforts gardés par sortie, estimation de FTP
js/reglages.js              Onglet Profil : FTP, FC max, sauvegarde, place utilisée
js/progres.js               Onglet Progrès : bilans, forme / fatigue, records, courbe de puissance
js/stats.js                 Calculs de Progrès (sans navigateur) : périodes, CTL/ATL/TSB, records
js/sauvegarde.js            Export zip (index JSON + fichiers d'origine) et restauration
js/icones.js                Icônes de sport
js/sauvegarde-auto.js       Sauvegarde automatique dans un dossier du téléphone (sans navigateur : rotation, rappel)
js/sauvegarde-auto-ui.js    Bloc Profil, bandeau de rappel de l'accueil, « Retrouver ma sauvegarde »
js/saisie.js                Activité saisie à la main (sans navigateur) : résumé, validation
js/saisie-ui.js             Fenêtre « Ajouter une activité » (ajout, modification, suppression)
js/pression-pneus.js        Pression des pneus conseillée (sans navigateur)
js/vue3d.js                 Vue 3D (repris de Parcours-3d) : trace 5 m, altitude nettoyée, ruban, survol
js/velos.js                 Vélos (Profil) : liste, km, attribution en lot, choix dans le détail
js/segments-calc.js         Segments (sans navigateur) : découpe, passages interpolés, montées, sprints
js/segments.js              Segments : stockage (réglages segments / passages), recherche, écrans
js/carte-statique.js        Petites cartes : tuiles OSM (Web Mercator) sous le tracé, sans Leaflet
js/parcours.js              Même parcours (trace simplifiée) : comparaison, groupes, classement
js/puissance-estimee.js     Puissance estimée sans capteur (vitesse, pente, masse ; modèle Parcours 3D)
js/routage.js               Création de parcours (sans navigateur) : BRouter, GPX, D+, temps estimé
js/traces.js                Onglet Tracés : carte d'édition, profil, 3D, vent, enregistrer / exporter / partager
js/lieux.js                 Noms proposés (tracés, segments) avec les lieux OpenStreetMap (Nominatim, Overpass)
js/mannequin.js             Mannequin des muscles (SVG face / dos, états, bloc du détail)
js/image-sortie.js          Image à partager (sans navigateur : formats, chiffres, EXIF, place des photos ; dessin canvas)
js/partage-sortie.js        Panneau « Partager en image » du détail : format, photos, aperçu, partage
js/vent.js                  Vent (repris d'Appli-vent) : Open-Meteo, vent dans l'axe, temps avec le vent, sens, heures
js/photos.js                Photos des sorties (réduction, place sur le parcours, stockage) ; photos-ui.js : bloc, visionneuse
js/recap.js                 Récapitulatif de l'année (sans navigateur) ; recap-ui.js : écrans animés, bandeau, bloc Progrès
js/transmission.js          Vitesses (sans navigateur) : changements du FIT (événements 42 / 43) ou estimés (vitesse ÷ cadence), rapport à chaque point, développement, résumé
js/transmission-usage.js    Résumé des vitesses de chaque sortie vélo (sortie.vitesses, en arrière-plan), usage par vélo
js/transmission-segments.js Vitesses sur un segment : tableau des passages, comparaison de deux passages
js/rognage.js               Raccourcir une activité (sans navigateur) : points gardés, résumé recalculé, résumé d'origine
js/rognage-ui.js            Écran « Raccourcir (ou rallonger) l'activité » : carte avec départ / arrivée déplaçables, curseur à deux poignées, morceaux ajoutés à la main (sorties à pied)
js/transmission-ui.js       Bloc « ⚙️ Transmission » du détail : grille plateaux × pignons, nuage puissance / cadence
js/montage.js               Réalisateur de vidéos (sans navigateur) : formats, périodes, bilan, scénario automatique, durées, édition
js/montage-rendu.js         Dessin des scènes sur canvas (carte animée, chiffres, jours, sports, photos, fin) : `preparerMontage` → `dessiner(ctx, t)`
js/montage-video.js         Fabrication du .mp4 : WebCodecs + vendor/mp4-muxer.mjs (rapide), MediaRecorder en secours (temps réel)
js/montage-ui.js            Fenêtre « Réaliser une vidéo » : période, format, auto / manuel, aperçu, fabrication, partage
js/carres.js                Carrés explorés comme StatHunter (sans navigateur) : tuiles zoom 14, carré max, cluster, départ habituel, « chez moi »
js/annuel.js                Courbes par année (sans navigateur) : cumul par jour (km, h, D+), FTP par jour / par année / par période
js/annuel-ui.js             « Courbes par année » du bloc de bilans de Progrès : années à cocher, courbes superposées, tableau FTP
js/mise-a-jour.js           Bouton « Vérifier les mises à jour » (Profil) : APK (version.json de la Release, téléchargement, installateur) ou service worker
js/trace-main.js            Parcours tracé à la main d'une activité saisie (sans navigateur) : types, profil, GPX à heures réparties ; trace-main-ui.js : écran de tracé
js/apk.js                   Version APK : pont avec Android (dossiers persistants, Téléchargements, partage, fichiers reçus) ; ne fait rien hors APK
android/                    Projet Android (WebView) : MainActivity.java, debug.keystore (clé perso), compilé par .github/workflows/apk.yml
js/poids.js                 Suivi du poids (sans navigateur) : moyenne 7 jours, poids à une date, W/kg, gain en montée ; poids-ui.js : saisie, carte d'accueil, bloc Progrès
js/styles.js                Les 20 styles de l'appli (sans navigateur) : couleurs, polices, clé, mouvement ; niveaux d'animation ; styles-ui.js : bouton 🎨, fenêtre de choix, bloc Apparence
js/apparence.js             Style choisi : réglages, attributs de <html> (data-style, data-theme, data-anim), copie localStorage lue par index.html avant l'affichage
js/scenes.js, scenes-1 à 4  Tableaux animés (canvas, largeur virtuelle 390) : 3 par style (accueil, sortie, progres), ne dépendent que du temps t ; scenes-outils.js : dessin ; scenes-donnees.js : chiffres et courbes
js/scene.js                 Moteur des tableaux : boucle seulement à l'écran, pause, finesse selon la vitesse du téléphone ; scene-pages.js : branchement sur les pages
js/mouvements.js            Arrivée des blocs, compteurs, tracés qui se dessinent, onde au toucher (un mouvement par style)
js/anim-blocs.js            Animations des blocs de données : points devant les titres, choix gardés, boucle ; anim-acteurs.js : une animation par sorte de bloc ; anim-calc.js : calculs sans navigateur
css/styles.css              Habillage des 20 styles, fonds vivants, transitions de page
js/fichier.js               Relecture du fichier d'origine (FIT/GPX/TCX, .gz)
js/format.js                Mise en forme (nombres, durées, dates)
vendor/leaflet/             Leaflet 1.9.4 (BSD-2) ; fond OSM chargé en ligne
sw.js                       Hors ligne + réception des partages
manifest.webmanifest        Installation + share target
vendor/jszip.min.js         JSZip 3.10.1 (MIT)
vendor/mp4-muxer.mjs        mp4-muxer 5.2.2 (MIT, Vanilagy) : écrit le .mp4 des vidéos
fonts/                      Barlow Condensed (OFL)
tests/test-fit.mjs          Comparaison avec fitparse (node tests/test-fit.mjs)
tests/test-navigateur.cjs   Appli complète dans Chromium à 390 px (Playwright) :
                            import zip/fit, doublons, faux dossier, détail,
                            mois, hors ligne, partage Android. Captures dans
                            tests/captures/ (non versionné)
tests/test-strava.mjs       CSV, dates, GPX/TCX, calculs (données fabriquées)
tests/test-analyse.mjs      Efforts, zones, IF/TSS, FTP estimée (valeurs connues)
tests/test-stats.mjs        Bilans, forme / fatigue, records (TZ=Europe/Paris)
tests/test-vue3d.mjs        Trace 3D : longueur, pentes, curseur, boucle
tests/test-segments.mjs     Segments : temps (aussi à 8 s), sens, écart, détour, tours, montées, sprints
tests/test-vent.mjs         Vent : caps, interpolation, temps avec le vent, sens conseillé, meilleure heure
tests/test-lieux.mjs        Noms proposés : « de / du / d' », tracés, segments, Nominatim / Overpass, cache
tests/test-mannequin.mjs    Mannequin : états, nettoyage, zones dessinées, accessibilité
tests/test-montage.mjs       Vidéos : tailles, périodes, bilan, scénario, durées visées, fondus, édition manuelle (TZ=Europe/Paris)
tests/test-carres.mjs        Carrés : numéro de tuile, interpolation, carré max, cluster, départ habituel, premier toucher
tests/test-annuel.mjs        Courbes par année : cumuls, bissextile, virtuel, FTP par année et par période (TZ=Europe/Paris)
tests/test-trace-main.mjs   Parcours tracé à la main : types, distance, D+, heures réparties, GPX relu, résumé
tests/test-styles.mjs       Styles : registre, polices, contrastes, 60 tableaux dessinés sur une fausse toile (TZ=Europe/Paris) ; faux-styles.mjs : données
tests/test-styles-navigateur.cjs  Les 20 styles sur toutes les pages (arguments : premier et dernier style, à lancer en parallèle)
tests/test-anim.mjs         Animations des blocs : choix, tracés SVG, rythme
tests/test-anim-navigateur.cjs  [style] [progres|sortie|profil|traces|segment|choix] : points, mouvement, données intactes (page par page, en parallèle)
tests/test-mise-a-jour.mjs  Mise à jour : comparaison des versions, VERSION de sw.js, APK plus récente
tests/test-apk-navigateur.cjs  Côté web de l'APK avec un FAUX pont Android (dossier, sauvegarde, partage, restauration après effacement)
tests/test-transmission.mjs Vitesses : deux formes de FIT fabriqué (champs 9-12 ou donnée compactée), numéros seuls, croisement de chaîne
tests/faux-fit-vitesses.mjs  Fabrique un FIT avec changements de vitesse (utilisé par le test et le test navigateur)
tests/test-recap.mjs        Récapitulatif de l'année, calculs des photos (TZ=Europe/Paris)
tests/test-image.mjs        Image : formats, chiffres, EXIF (date, décalage, GPS), photo placée (TZ=Europe/Paris)
tests/test-routage.mjs      Tracés : adresse et réponse BRouter, GPX, D+, temps à puissance constante
tests/test-estimation.mjs   Puissance estimée (150 W à plat / 257 W à 1,2 %), même parcours, tuiles
tests/test-strava-navigateur.cjs  Fausse archive Strava importée dans l'appli
tests/fausse-archive.mjs    Fabrique GPX, TCX, FIT et CSV aux valeurs connues
tests/donnees/              Sorties réelles, NON versionnées : sans elles les
                            deux tests ne vérifient rien. Fichiers attendus :
                            sortie-2026-10-12.fit (+ .ref.json pour test-fit)
```

## Prochaines étapes et demandes en attente

Étapes prévues (README) : 2 détail d'une sortie (carte Leaflet/OSM,
courbes, zones, **FTP réglable**), 3 historique et charge (CTL/ATL/TSB),
4 générateur de traces GPX (routage type BRouter) envoyées au BiNavi via
Gadgetbridge, 5 montre Amazfit.

Demandes posées le 3 nov. 2026, **Cyril a dit « ne fais rien pour
l'instant »** — à proposer quand il voudra :

- **Anciennes sorties Strava : FAIT le 3 nov. 2026** (v0.2.0). Import du
  zip d'archive Strava par « Importer un fichier » (`js/strava.js` pour le
  CSV, `js/trace.js` pour GPX/TCX et calculs). Testé seulement sur une
  fausse archive : l'archive réelle de Cyril fait 123 Mo, pas encore
  essayée. À vérifier sur la vraie : en-têtes et format de date du CSV
  (anglais ou français ?), colonnes « Distance » (km puis m supposé).
- **Tri par activité : FAIT le 3 nov. 2026** (v0.3.0, « étape 1 ter »).
  Boutons au-dessus de la liste, familles dans `familleSortie()`
  (`js/sortie.js`) : tous les vélos ensemble (route, gravel, VTT, home
  trainer, virtuel, électrique). Musculation séparée d'Entraînement
  (Weight Training / Workout de Strava). Cyril avait déjà importé son
  archive avec la v0.2 : il doit la **réimporter une fois** pour que ses
  séances de musculation quittent « Entraînement » (pas de doublon).
- **Étape 3 : FAITE le 4 nov. 2026** (v0.5.0), avec sauvegarde et nouveau
  design demandé par Cyril (« plus appli Strava ») : onglets en bas
  (Sorties, Progrès, Profil), cartes de sortie avec libellés et grand
  aperçu du parcours. Ergonomie inspirée des applis de sport, mais nos
  couleurs et notre nom (pas de copie de la marque Strava).
  Progrès : bilans semaines / mois / années (barres touchables), forme
  (CTL 42 j) / fatigue (ATL 7 j) / fraîcheur (TSB = veille), records et
  courbe de puissance (efforts recalculés une fois pour toutes les
  sorties : VERSION_EFFORTS). Sauvegarde : Profil → Exporter (zip dans
  Téléchargements) ; restauration par « Importer un fichier ».
  Attention : la classe CSS `.barre` est la barre du haut (ne pas la
  réutiliser ; les barres du bilan sont `.bilan-barre`).
- **Étape 2 (détail) : FAITE le 4 nov. 2026** (v0.4.0). Toucher une sortie
  ouvre sa page (#sortie=id). Courbes : altitude, vitesse, puissance, FC,
  cadence (moyenne par colonne, 300 colonnes) ; curseur commun + point sur
  la carte. Zones Coggan (7) avec la FTP de l'appli ; zones FC (5) en % de
  FC max (par défaut la plus haute relevée). IF/TSS : ceux du compteur si
  même FTP, sinon TSS = durée × IF² / 36. FTP par défaut 236 W (choisie
  faute de réponse de Cyril ; réglable). Estimation : 95 % du meilleur
  20 min sur 42 jours. Testé sur données fabriquées seulement.
- **4 nov. 2026, v0.6.0** : Forme/fatigue par année civile ; poids (98 kg
  par défaut, réglable) et W/kg ; vélos saisis dans Profil (`js/velos.js`,
  réglage `velos`, champ `veloId` des sorties), km d'avant l'appli, vélo
  par défaut sur les nouvelles sorties vélo (pas sur l'archive Strava),
  attribution en lot du matériel Strava (colonne « Activity Gear »,
  champ `materielStrava` ; réimporter l'archive pour les sorties déjà
  importées) et des sorties vélo sans vélo.
- **Vue 3D : FAITE le 4 nov. 2026** (v0.7.0). Bascule Carte / 3D dans le
  détail ; ruban coloré selon la pente, gestes, ◎, rotation auto, relief
  (auto, ×1 à ×3), survol, plein écran ; curseur relié aux courbes dans les
  deux sens ; altitude des courbes colorée selon la pente. Différence avec
  Parcours-3d : 111 195 m par degré (au lieu de 110 574) pour que les km de
  la 3D collent aux distances de l'appli. Pas de vue de dessus séparée (la
  carte Leaflet la remplace) ni de secteurs (étape suivante).
- **Segments : FAITS le 4 nov. 2026** (v0.8.0), « comme Strava » (demande
  de Cyril, à la place des « secteurs » d'une seule sortie). Création :
  « Suivre » une montée détectée (critères Parcours 3D) ou un sprint
  (points ≥ 150 % FTP pendant ≥ 5 s), ou à la main (Départ ici / Arrivée
  ici au curseur). Passage = trace à ≤ 30 m du départ puis de l'arrivée,
  ≤ 40 m du tracé en chemin, longueur 0,8–1,3 × ; heures interpolées sur
  la trace ; temps écoulé (pauses comprises, comme Strava). Recherche :
  nouveaux segments dans toutes les sorties (pré-tri par la trace
  simplifiée), nouvelles sorties contre tous les segments (champ
  `segmentsVerifies`, segment.analyseFaite) ; reprise si l'appli est fermée.
  Page #segment=id : record, historique par date / par temps, rang.
  Progrès : « Mes segments ». Inclus dans la sauvegarde.
- **Nouvel accueil : FAIT le 4 nov. 2026** (v0.9.0). Deux menus en haut de
  la liste : « Activité » (select natif `#choix-activite`, nombre de
  sorties par famille) et « Synchro » (bouton `#btn-menu-synchro`, panneau
  `#menu-synchro` : état, Synchroniser maintenant, Choisir / Changer de
  dossier, Importer un fichier, Restaurer une sauvegarde). La carte de
  synchro et la rangée de boutons de tri de l'accueil n'existent plus
  (les boutons de tri restent dans Progrès).
- **Transitions : FAITES le 4 nov. 2026** (v0.9.1). `animer(element,
  classe)` dans app.js : entree-droite (page suivante), entree-gauche
  (retour, repéré par un numéro dans history.state), entree-fondu (onglets,
  liste filtrée, Carte/3D) ; menu Synchro en fondu + zoom (classe `ouvert`,
  caché 200 ms après la fermeture) ; barres du bilan qui poussent ; toast
  qui glisse. Tout est coupé avec prefers-reduced-motion.
  v0.9.2 (Cyril : « ça merde un peu », « plus animé ») : pages avec les
  View Transitions de Chrome (`document.startViewTransition`, data-sens
  avant / retour / onglet sur <html>, `data-transition` pendant le
  glissement ; onglets nommés pour rester fixes, la barre du haut glisse
  avec sa page) ; menu et cartes en cascade ; ruban 3D opaque (Cyril :
  la transparence était illisible).
- **v0.10.0 (4 nov. 2026)**, demandes de Cyril : 1) aperçus des sorties et
  segments sur fond OpenStreetMap (`htmlCarteStatique`, tuiles assombries en
  thème sombre, comme la carte Leaflet du détail) ; 2) sorties identiques
  comparées automatiquement (`memeParcours` : départs et arrivées ≤ 200 m,
  distance ±6 %, 90 % des points à ≤ 150 m dans les deux sens, même
  famille), classement au temps en mouvement : bloc « Même parcours » du
  détail, « Mes parcours » dans Progrès ; 3) puissance estimée pour les
  sorties vélo dehors sans capteur (98 kg + 8 kg, CdA 0,32, Crr 0,004,
  rendement 0,97, ρ 1,2, sans vent), champ `puissanceEstimee` {moyW, normW,
  v, poidsKg} calculé en arrière-plan (recalcul si le poids change), utilisé
  pour IF / TSS / forme (source 'estimee'), affiché « ≈ … estimée », jamais
  dans les records. Sanity check : sortie du 12 oct. (15,6 km, 58 min,
  323 m D+, 98 kg) donne ≈ 136 W de moyenne au calcul à la main, comme le
  capteur (136 W) — à confirmer sur le vrai fichier.
- **Suite demandée le 4 nov. 2026 (dans cet ordre)** : 2) vue 3D dans le
  détail, reprise de l'appli de Cyril `cyrilboisset-glitch/Parcours-3d`
  (index.html, ruban sur toile 2D, profil, vue de dessus, curseur, survol ;
  ne pas modifier ce dépôt) ; 3) secteurs auto (montée / plat / descente
  comme `sectorize` de Parcours-3d, + sprints sur pics de puissance,
  seuil ~150 % FTP, réglable) et manuels (début / fin choisis, nommés),
  avec les vraies données (temps, W, NP, FC, VAM, W/kg). Noms des cols :
  accord de Cyril donné le 5 nov. 2026 (OpenStreetMap, voir v0.14.0).
- **Étape 4 (création de parcours GPX) : FAITE le 5 nov. 2026** (v0.11.0).
  Onglet « Tracés » (#traces) : toucher la carte pour placer les points
  (glisser = déplacer, toucher = retirer), itinéraire BRouter en ligne
  (`https://brouter.de/brouter`, profils fastbike / trekking / safety, ou
  « ligne droite » sans réseau ; seuls les points placés sont envoyés),
  boucle, inverser, ma position ; distance, D+, pente max (100 m), temps
  estimé à puissance constante (150 W par défaut, réglage
  `puissanceParcoursW`, même modèle physique, descentes ≤ 60 km/h) ;
  profil coloré + curseur, 3D ; enregistrer (réglages `traces` + `trace:<id>`,
  inclus dans la sauvegarde), exporter GPX, partager (Web Share).
  Envoi au BiNavi NON vérifié : la copie GitHub de Gadgetbridge (déc. 2024)
  n'a pas encore iGPSport ; l'envoi de GPX n'y existe que pour Garmin et
  Zepp OS. Demander à Cyril d'essayer « Partager » vers Gadgetbridge, sinon
  appli iGPSport ou câble USB. BRouter non joignable depuis l'environnement
  de Claude : testé avec une fausse réponse (CORS supposé ouvert).
- **« Voir » un segment détecté : FAIT le 5 nov. 2026** (v0.13.0, demande de
  Cyril). Bouton « Voir » à côté de « Suivre » dans le bloc Segments du détail :
  ouvre sous la ligne la carte Leaflet de toute la sortie (trait orange pâli) avec
  le segment en bleu (#1e88e5, liseré blanc, début vert / fin noire), et « 3D du
  segment » (creerVue3d sur les seuls points du segment). Un seul aperçu ouvert
  (`apercu` dans segments.js, libéré par `fermerApercuSegment()` depuis
  fermerDetail). Pas de « Voir » sur les segments déjà suivis (lien vers la page
  du segment).
- **v0.14.0 (5 nov. 2026)**, demandes de Cyril :
  1) « Voir » aussi sur les segments suivis du détail (clé d'aperçu « s<n> » ;
  « p<n> » pour les détectés) ; 2) segments enregistrés retrouvés sur un tracé
  (`trouverPassages` sur les points du tracé) : en bleu sur la carte, bloc
  « Segments sur ce tracé » (position, record, temps estimé à la puissance du
  tracé, « Voir » = cadrer la carte) ; 3) heure de départ (case « Heure » du bloc
  vent, `ed.heure`) : ajoutée au tableau (même hors 6 h–20 h, marquée ★), choisie
  pour la 3D, gardée avec le tracé (`departMs`, jour repris s'il est dans les
  7 jours) et mise dans le GPX (`<metadata><time>`) ; 4) export GPX d'une sortie
  (bas du détail : Exporter / Partager ; puissance, FC, cadence en extensions
  Garmin ; relu par `lireGpx`) ; 5) noms proposés (`js/lieux.js`) : **Cyril a
  accepté le 5 nov. 2026 l'envoi de quelques points à OpenStreetMap** (Nominatim
  pour la commune, Overpass pour un col / sommet nommé à ≤ 300 m), une demande
  par seconde, cache dans le réglage `lieux` ; sans réseau, noms avec les
  chiffres. Tracé : rempli tant que le nom est vide ou reste la proposition,
  bouton « Proposer un nom ». Segments détectés : noms remplacés au fur et à
  mesure (doublons : « (km X) ») ; création à la main : nom proposé ;
  « Renommer » propose un nom. Testé avec de faux Nominatim / Overpass seulement.
- **v0.15.0 (5 nov. 2026) : segments automatiques et records**, demande de
  Cyril (« une passe sur toutes mes sorties », « une petite coupe en or avec le
  nombre de PR »). `mettreAJourPassages` (segments.js) analyse les sorties de la
  plus ancienne à la plus récente : chaque segment a un `ordre` (compteur
  `segmentsCompteur`, jamais réutilisé), chaque sortie garde `segmentsVus` (dernier
  ordre vérifié) et, pour les sorties vélo, `segmentsAuto` = VERSION_AUTO (1).
  Détection : montées (critères Parcours 3D inchangés) et sprints **≥ 700 W
  pendant ≥ 5 s** (SEUIL_SPRINT_W ; Cyril a dit « supérieur à 700 W »), ≥ 80 m ;
  pas de nouveau segment si un passage de la sortie couvre déjà la moitié du
  morceau (`dejaCouvert`). Segments `auto`, nom provisoire avec les chiffres, puis
  lieux OpenStreetMap en arrière-plan (`nommerSegmentsAuto`, 3 essais sans
  réseau). Analyse en mémoire (`analyse`) : créations / renommages / suppressions
  pendant l'analyse passent par elle ; écriture toutes les 4 s, reprise au
  redémarrage ; avancement dans le bandeau. Records : `recordsParSortie`
  (segments-calc.js) = passages plus rapides que tous ceux d'avant (par date), le
  premier passage ne compte pas ; coupe 🏆 N sur la carte de la liste et à côté
  du nom dans le détail. Plus de seuil 150 % FTP pour les sprints détectés.
- **v0.16.0 (5 nov. 2026) : objectifs**, demande de Cyril. Liste « Mes
  segments » retirée de Progrès (les segments restent dans le détail des sorties
  et leurs pages). Bloc « Mes objectifs » en tête de Progrès (réglage
  `objectifs`, dans la sauvegarde) : distance, dénivelé ou FTP, sur la semaine
  (du lundi), le mois ou l'année en cours ; un seul par grandeur et période.
  `avancementObjectif` (stats.js) : sorties vélo seulement ; jauge + trait du
  rythme régulier, avance / retard, reste par semaine (par jour pour la semaine) ;
  FTP = 95 % du meilleur 20 min de la période, avec la FTP réglée à côté.
- **v0.17.0 (5 nov. 2026)**, demandes de Cyril : 1) objectifs en anneaux (arc
  extérieur rouge #e5484d = fait, arc intérieur bleu #2f7ff0 = prévu à ce jour,
  légende dessous), deux par ligne sur le téléphone ; 2) FTP « calculée après
  chaque sortie » : `ftpApresSortie` (stats.js) = 95 % du meilleur 20 min des
  6 semaines qui finissent avec la sortie ; efforts des nouvelles sorties calculés
  en arrière-plan après chaque import (`calculerEffortsManquants` dans
  chercherSegments). Objectif FTP : fait = FTP estimée aujourd'hui, prévu =
  progression régulière depuis la FTP estimée au début de la période (sinon la
  FTP réglée). La FTP réglée (zones, TSS) ne change PAS toute seule ; 3) détail :
  bloc « Puissances » (remplace « Meilleurs efforts ») comme Progrès : 5 s à 1 h,
  cette sortie / record (🏆 si record), courbe de puissance (`htmlCourbePuissance`
  exportée de progres.js), FTP estimée après la sortie avec l'écart.
- **v0.18.0 (5 nov. 2026) : réglage auto de la FTP**, demande de Cyril.
  `reglerFtpAuto` (profil.js), appelé après le calcul des efforts à chaque
  import et au démarrage (chercherSegments, app.js) : si 95 % du meilleur 20 min
  des 6 dernières semaines dépasse la FTP réglée, elle monte à cette valeur
  (toast). **Jamais de baisse automatique.** Case « Régler la FTP
  automatiquement » dans Profil (réglage `ftpAuto`, oui par défaut ; cochée =
  vérification tout de suite) ; hausses gardées dans `ftpHausses` (dernière
  affichée). Les deux réglages sont dans la sauvegarde.
- **v0.19.0 (6 nov. 2026) : températures selon l'altitude** (Tracés, bloc
  vent), demande de Cyril (« l'altitude est très importante pour les
  températures »). Open-Meteo reçoit déjà l'altitude des ~30 points
  (`elevation`) ; en plus, chaque point du tracé (tous les 100 m) prend la
  température du point de prévision le plus proche corrigée de l'écart
  d'altitude : −6,5 °C / 1 000 m (`tempAltitude`, atmosphère type OACI).
  Ressenti = refroidissement éolien (Environnement Canada, ≤ 10 °C, ≥ 4,8 km/h)
  avec vitesse + vent de face (`ressenti`). Affichage pour l'heure choisie :
  départ, point haut (si ≥ 50 m au-dessus du départ), arrivée (heure de passage,
  altitude) et ressenti le plus froid (`resumeTemperatures`). Tenue conseillée
  d'Appli-vent toujours pas reprise.
- **v0.20.0 (6 nov. 2026) : départ de jour et risque de pluie** (Tracés),
  demande de Cyril (« partir et rentrer avant la nuit, aussi les risques de
  pluie »). `soleil(lat, lon, jour)` (vent.js) : lever / coucher par l'équation
  du lever du soleil (NOAA simplifiée, −0,833°), sans réseau, au départ du
  tracé ; vérifié à la minute sur Paris (21 juin 5 h 47 / 21 h 58, 21 déc.
  8 h 41 / 16 h 56). `planifier` : chaque heure a `avantLever`, `apresCoucher`,
  `nuit` ; si un seul sens rentre de jour, c'est lui ; meilleure heure = de jour
  d'abord, puis pluie < 50 %, puis la moins pluvieuse, puis la plus courte ;
  `aucuneDeJour` -> avertissement. Pluie : Open-Meteo `precipitation` (mm) en
  plus de la probabilité ; `pluieQuand` (heure, km), `mmMax`, `risquePluie`
  (faible < 20 %, possible, probable ≥ 50 %). Tableau : 🌙 et ligne pâlie pour
  la nuit, pluie colorée.
- **v0.21.0 (6 nov. 2026) : aperçu des tracés**, demande de Cyril (« comme
  pour mes sorties »). « Mes tracés » : une carte par tracé avec
  `htmlCarteStatique` (fond OSM) ; l'aperçu (≤ 160 points, `apercuTrace`) est
  gardé dans l'index `traces` (champ `apercu`), rattrapé au premier affichage
  pour les tracés plus anciens ; toucher l'aperçu = Ouvrir.
- **v0.22.0 (6 nov. 2026)**, demandes de Cyril : 1) **import de GPX** dans
  Tracés (« Importer un GPX », plusieurs fichiers) : `lireGpxParcours` (routage.js,
  trkpt sinon rtept, altitude facultative, nom de la trace / des métadonnées /
  du fichier) ; enregistré tel quel (`importe: true`, points = départ et
  arrivée) ; toucher aux points recalcule l'itinéraire BRouter (message).
  2) **image de la sortie à partager** (pas de réseau social dans l'appli) :
  bouton « 📷 Partager en image » sous l'en-tête du détail. Formats : portrait
  1080×1350 (Instagram / Facebook), story 1080×1920 (marges hautes et basses pour
  les boutons d'Instagram), carré 1080×1080, paysage 1200×630. Contenu : titre,
  date, carte OSM assombrie (tuiles chargées en `crossOrigin` : OSM sert le CORS ;
  sans tuiles, fond uni) avec le tracé, chiffres (6 au plus), records 🏆, photos
  (4 au plus, la 1re en grand avec la carte en médaillon, vignettes en portrait /
  story), pastilles numérotées sur la carte selon l'heure EXIF (ou la position),
  marque « Mes sorties » + adresse. Partage par le menu d'Android (Web Share),
  sinon téléchargement JPEG. Les photos ne sont pas gardées.
- **v0.23.0 (6 nov. 2026) : menus repliables**, demande de Cyril (« ça prendrait
  moins de place »). `htmlRepli` / `suivreReplis` (format.js) : <details> avec
  titre + résumé, état ouvert gardé pendant la session. Segments du détail
  (résumé : nombre, 🏆 records, « à suivre » ; ouvert d'office si un aperçu
  « Voir », une création à la main ou une analyse est en cours), Même parcours
  (« 2e sur 3 · record 59:59 » ou « 🏆 meilleur temps sur 3 »), Segments sur
  ce tracé (« 3 segments · 1 pas encore fait »). « Mes parcours » retiré de
  Progrès (Cyril : pas utile) ; `regrouperParcours` reste dans parcours.js.
- **v0.24.0 (6 nov. 2026) : cartes toujours claires**, demande de Cyril
  (« même en mode sombre les cartes restent en mode clair »). Plus aucun filtre
  sur les tuiles OSM : aperçus (`.carte-fond .tuiles`), cartes Leaflet (détail,
  segments, tracés) et carte de l'image à partager. Ce qui est écrit plus haut
  sur les « tuiles assombries » ne vaut plus.
- **v0.25.0 (6 nov. 2026) : boutons ronds de l'accueil**, choix de Cyril
  (maquettes proposées) : les grands menus « Activité » et « Synchro » sont
  remplacés par deux boutons ronds à côté du titre. Activité : icône de la
  famille choisie (`iconeFamille`, icones.js ; « Tout » = 4 carrés), petite
  flèche, `<select id="choix-activite">` invisible par-dessus (choix natif
  d'Android, aria-label « Type d'activité : Vélo (617) »). Synchro : flèches
  qui tournent (tournent pendant la synchro), pastille d'état en haut à droite,
  ouvre le menu Synchro (`#menu-synchro`, inchangé). Le bouton ⟳ de synchro
  directe (`#btn-synchro-haut`) n'existe plus : « Synchroniser maintenant » est
  dans le menu. `.outils` supprimé.
- **Compte GitHub de Cyril suspendu le 6 nov. 2026** (« violation of our Terms
  of Service », motif inconnu) ; ticket de rétablissement n° 4964961 envoyé par
  Cyril. Copies du code envoyées à Cyril (Mes sorties, Vélo Coach, Suivi-direct,
  Appli vent, Parcours 3D) ; Zwift, Musculation, Menu, Couteau suisse, Basse non
  récupérés (dépôts cachés). Ne pas lui conseiller de créer un autre compte.
- **v0.25.1 (10 nov. 2026) : fichier unique**, demande de Cyril (« l'installer
  sans passer par un hébergeur »). `node outils/fichier-unique.mjs` (esbuild en
  devDependency) -> `dist/mes-sorties.html` (~580 Ko, non versionné) : code,
  styles, polices, Leaflet, JSZip dans un seul HTML. Pas de service worker hors
  http(s) (app.js) : pas de mise à jour auto, pas de partage Android, pas
  d'installation PWA. Test : `tests/test-fichier-unique.cjs` (file:// dans
  Chromium). NON vérifié sur Android (Chrome y ouvre les fichiers en content://,
  où le stockage peut ne pas tenir).
- **v0.26.0 (10 nov. 2026) : mannequin des muscles** (tâche n° 1 de la liste),
  demande de Cyril après avoir vu l'appli Zepp (FIT et TCX d'une séance de
  musculation lus : **seulement durée, FC et calories**, ni exercices ni muscles ni
  notes de mouvement ; ces infos restent chez Zepp). `js/mannequin.js` : SVG dessiné à
  la main, face et dos, 14 zones (trapèzes, épaules, pectoraux, biceps, triceps,
  avant-bras, abdos, obliques, dos, bas du dos, fessiers, quadriceps, ischios,
  mollets) ; un toucher : principal (rouge #d9453d) -> secondaire (orange #f2b035)
  -> rien. Gardé dans `sortie.muscles` ({ pecs: 'p', triceps: 's' }, dans la
  sauvegarde). Détail : menu « Muscles travaillés » (musculation, entraînement,
  autres ; pas vélo / course / marche / rando / natation), ouvert d'office pour une
  musculation sans muscles ; liste : petit mannequin sur la carte d'une séance sans
  trace. Le mannequin de Musculation-appli (11 zones en ellipses) n'est pas repris tel
  quel : dessin plus fin, style Zepp (choix de Cyril).
- **v0.27.0 (10 nov. 2026)**, demandes de Cyril : 1) mannequin redessiné proche de
  la capture Zepp (panneau sombre, contour blanc, abdos en 8 blocs, cuisses en
  deux parties, trapèzes / dorsaux plus anatomiques) ; 2) **position de la page
  gardée au retour** pour toute l'appli (`defilements` par numéro d'entrée de
  l'historique, `remettreDefilement` dans app.js, `history.scrollRestoration =
  'manual'`) : retour d'un segment = la sortie reste au bloc Segments ; 3) charte
  **« Anthracite adouci »** choisie par Cyril (sombre plus clair : fond #2a2f38,
  cartes #363c47, accent cuivre #ff8a3d) + volume (dégradés, ombres, relief des
  boutons) ; le thème clair garde ses couleurs avec les mêmes ombres ; 4) Tracés
  **plein écran** : carte sur toute la hauteur, outils flottants en haut, état en
  bas, bouton « ⬇ Créer le GPX » rond en relief toujours visible (`.bouton-creer`).
- **v0.28.0 (10 nov. 2026) : menu Activité en icônes**, demande de Cyril : le
  select natif est remplacé par un panneau (`#menu-activite`, bouton `#btn-activite`)
  qui ne montre que des icônes en colonne (ni nombre ni rond de sélection ; actif =
  cadre cuivre). Nom et nombre restent dans `aria-label` pour le lecteur d'écran.
  Se ferme en touchant ailleurs ou Échap ; ferme / est fermé par le menu Synchro.
- **v0.29.0 / v0.29.1 (10 nov. 2026) : grande carte et tracé coloré**, maquette
  validée par Cyril (il a retiré Cadence, Vent et Progression). Liste : grande carte
  OSM (360 × 250) avec titre / date / coupe posés dessus (`.sortie-voile`), tracé d'une
  seule couleur. **Les couleurs ne sont que dans le détail** (Cyril : « trop lourd » sur
  toutes les sorties ; v0.29.0 les avait aussi dans la liste avec `traceValeurs` stocké
  et un calcul en arrière-plan : RETIRÉ en 0.29.1, ne pas remettre). Détail : puces
  Uni · Puissance · Vitesse · FC · Pente · Altitude sous la carte Leaflet (tracé en
  morceaux sur contour blanc) + légende (zones ou dégradé) ; choix gardé (réglage
  `modeTrace`, Puissance par défaut ; donnée absente = puce pâle, tracé orange).
  `js/couleurs-trace.js` (sans navigateur, test-couleurs-trace.mjs) : `valeursPoints`
  (vitesse km/h, puissance W, FC, pente %, altitude m, moyennes sur la fenêtre),
  puissance = zones Coggan avec la FTP réglée, FC = zones en % de la FC max, pente =
  −8…+10 % fixe, vitesse et altitude = du 5e au 95e centile de la sortie. `valeursTrace`
  / `indicesEchantillon` existent encore mais ne servent plus.
- **v0.29.2 (10 nov. 2026)** : icône du bouton Activité recentrée dans le rond (l'icône en ligne était 3 px trop haute : `#icone-activite` en grille, `line-height: 0`).
- **v0.30.0 (10 nov. 2026) : liste plus rapide**, demande de Cyril (« l'appli rame »).
  Mesure (1 000 fausses sorties, CPU 4× plus lent) : avant 43 000 éléments, 6 000 images
  de tuiles, 8 images/s au défilement, liste prête en 1,6 s ; après 1 400 éléments,
  56 images/s, 0,1 s. Ce qui a changé dans `js/app.js` : 1) la liste ne dessine que
  30 sorties, la suite arrive en descendant (`IntersectionObserver` sur `#liste-suite`,
  `dessinerMorceau`) ; les totaux des mois restent calculés sur toutes les sorties ;
  2) la liste reste dans la page : `listeAJour()` compare `versionBase()` (compteur
  d'écritures dans db.js : sorties et réglages) à la version de la dernière lecture ; si
  rien n'a changé, revenir sur l'accueil ne refait rien (position gardée) ; sinon
  `afficherListe()` refait la liste en gardant le nombre de sorties déjà affichées ;
  3) les calculs en arrière-plan (segments, estimations, FTP) appellent
  `rafraichirListe()` (exportée) qui ne refait que les cartes dont le HTML a changé
  (toutes les cartes ont `data-id`) ; si l'ordre ou le nombre change, reconstruction.
  Ne pas remettre `afficherListe()` après un calcul en arrière-plan.
- **v0.31.0 (10 nov. 2026) : objectifs sur l'accueil + musculation**, demande de Cyril.
  Bandeau d'anneaux sous la barre du haut de l'accueil (`#objectifs-accueil` /
  `#objectifs-rail`, `.objectif-mini`, 132 px, défilement horizontal avec accroche) : un
  toucher ouvre Progrès (la gestion — ajout, modification, suppression — reste dans
  Progrès) ; sans objectif : carte « Créer un objectif ». Refait seulement si son HTML
  change (position du glissement gardée), à chaque `appliquerDonnees` de la liste. Les
  arcs se remplissent à l'apparition (animation CSS `anneau-remplit` sur
  `stroke-dasharray` avec `--c`, coupée si mouvement réduit), aussi dans Progrès.
  Nouveau `js/objectifs.js` (anneau, valeurs, bandeau, `sortiesObjectif`). Nouveaux types
  d'objectif : `seances` (nombre de séances de musculation) et `tempsmuscu` (cible saisie
  en heures, ex. 2,5 = 2 h 30) dans `TYPES_OBJECTIF` / `avancementObjectif` (stats.js) ;
  ils comptent les sorties de la famille `musculation` (le reste : vélo). Rythme des
  séances : « à faire d'ici le … » au lieu de « par jour ».
- **v0.32.0 (10 nov. 2026) : Téléchargements**, demande de Cyril (« accéder au répertoire
  download pour la synchro »). Chrome met le dossier Téléchargements sur sa liste de dossiers
  protégés : `showDirectoryPicker` ne peut pas le relier (sources : code de
  chrome_file_system_access_permission_context, version bureau ; NON vérifié sur le Xiaomi de
  Cyril). Ce qui est possible : choisir des FICHIERS dedans. Menu Synchro → « Importer depuis
  Téléchargements » (`#btn-telechargements`, `choisirDansTelechargements` dans import.js) =
  `showOpenFilePicker({ startIn: 'downloads', multiple: true })`, le sélecteur s'ouvre dans
  Téléchargements ; le zip choisi est importé comme une synchro (anti-doublons). Caché si le
  navigateur n'a pas `showOpenFilePicker` (« Importer un fichier » reste). Si la liaison d'un
  dossier est refusée (SecurityError), le message conseille ce bouton ou de faire déposer le zip
  de Gadgetbridge dans Documents. Pas de synchro automatique possible depuis Téléchargements.
- **v0.33.0 (10 nov. 2026) : renommer une sortie**, demande de Cyril (icône crayon). Détail :
  crayon à droite du titre (`.bouton-renommer`, `data-renommer`) -> champ avec ✓ / ✕ (Entrée
  valide, Échap annule) ; enregistré dans `sortie.nom` (`completerSortie`, dans la sauvegarde) ;
  nom vide = retour au nom du sport. Espaces multiples nettoyés, 80 caractères. L'import de
  l'archive Strava ne remplace jamais un nom déjà présent. La liste se met à jour au retour
  (version des données). Fonctions `htmlTitre`, `installerRenommer` dans detail.js.
- **v0.34.0 (10 nov. 2026) : noms des activités qui se déroulent**, demande de Cyril. Menu
  Activité : l'icône sous le doigt (ou la souris, ou le focus clavier) se déroule vers la gauche
  et montre le nom (`.menu-icone-nom`, classe `survol`, sans le nombre). On peut faire glisser le
  doigt d'une icône à l'autre et relâcher sur celle voulue (pointerdown / move / up dans app.js,
  `choisirActivite`) ; un simple toucher marche comme avant. Panneau aligné à droite
  (`touch-action: none`). Le nom reste aussi dans `aria-label` avec le nombre.
- **v0.35.0 (10 nov. 2026) : menu Activité en un seul geste**, demande de Cyril. On appuie
  sur le bouton rond (le menu s'ouvre dès l'appui), on glisse le doigt sans le lever sur une
  icône, on relâche pour la choisir (pointerdown / move / up sur `#btn-activite`, capture du
  pointeur, `gesteBouton` dans app.js). Seule la ligne sous le doigt s'élargit vers la gauche
  (panneau de largeur fixe 60 px, la ligne déborde ; `.survol`). Simple toucher : le menu
  s'ouvre et reste ouvert (le clic qui suit est ignoré : `ignorerClicBouton`, avec un jeton
  pour qu'une minuterie ancienne ne touche pas au geste suivant). Glissé puis relâché dans le
  vide : menu refermé. Clavier (Entrée) : bascule comme avant.
- **v0.36.0 (10 nov. 2026)**, demandes de Cyril : 1) menu Activité : lignes plus grandes (56 px,
  panneau 68 px, icônes 30) et le nom se déroule plus loin du doigt (texte 18 px, marge de 30 px
  entre le texte et l'icône, où est le pouce) ; 2) **carte en plein écran** dans le détail :
  bouton (coins) en haut à droite de la carte Leaflet (`.controle-plein`, contrôle Leaflet) ->
  `#carte-parcours.plein-ecran` (fixe, `!important` car Leaflet pose `position: relative` en
  ligne) + calque `.plein-couches` : croix, puces de couleur du tracé (Uni · Puissance · Vitesse ·
  FC · Pente · Altitude, même réglage `modeTrace` que sous la carte) et légende en haut ;
  en bas, valeurs en incrustation : de toute la sortie (distance, temps, vitesse / puissance /
  FC moyennes, D+) ou, en touchant le tracé (à ≤ 44 px), au point touché (km, vitesse, puissance,
  FC, pente, altitude ; la tuile de la couleur choisie est encadrée). Pincer pour zoomer (zoom
  +/- caché) ; l'attribution OSM reste visible sous la carte des valeurs. Fermer : croix, Échap
  ou bouton retour d'Android (`history.pushState({plein: true})` + `popstate`). Code :
  `installerPleinEcran` dans detail.js.
- **v0.37.0 / v0.38.0 (11 nov. 2026) : chiffres et courbes repliables**, demande de Cyril
  (pour atteindre plus vite les segments). v0.37.0 avait un œil ouvert / fermé ; **v0.38.0 le
  remplace par la flèche des menus repliables** (`htmlRepli`, comme Segments, Même parcours,
  Muscles) et ajoute les courbes. Détail : « Chiffres de la sortie » (`#bloc-chiffres`, résumé
  « 21,2 km/h · 164 W · 138 bpm ») et « Courbes » (`.courbes`, résumé « 4 courbes ») ; ouverts par
  défaut ; le choix est gardé pour toutes les sorties (réglages `chiffresCaches` et
  `courbesCachees`, écrits au « toggle » du <details>). Code : `replisOuverts`,
  `installerReplisMemorises`, `blocChiffres`, `blocCourbesRepliable` dans detail.js.
- **v0.39.0 (11 nov. 2026) : GOATout, nouvelle charte**, demande de Cyril (nom, charte raccord avec
  l'icône, phrases d'accroche ; il a envoyé l'icône et une maquette). **Nom : GOATout** (« GOAT »
  crème + « out » or, police Space Grotesk 700, OFL, `fonts/`). Accueil : titre = nom en deux
  couleurs (`.logo-mot`) ; page Profil : bloc de marque (icône, nom, accroches). **Accroches** :
  « Go out. Be the GOAT. » (cuivre, Space Grotesk 500) et « Tes sorties t'appartiennent » (vrai :
  tout reste sur le téléphone) dans le pied de page, l'écran vide, le Profil, la description du
  manifeste ; la maquette parlait aussi de sorties partagées / défis entre amis : **pas dans
  l'appli, ne pas le promettre**. **Palette** (couleurs mesurées sur la maquette) : fond #0f0e0d,
  cartes #1c1a17 / #27241f, lignes #3a342c, texte #f4efe6, or #f0cf73 (accent), cuivre #e9a178
  (accroches), or foncé #c99a34 ; thème clair : fond crème #f6f1e7, accent #e8c15a, traits #8a6410.
  Remplace « Anthracite adouci » (v0.27.0). Les anneaux d'objectifs gardent rouge / bleu (demande
  de Cyril v0.17.0) et la trace sur les cartes OSM reste orange (contraste). **Icône** : fichier fourni
  par Cyril (PNG 1024, d'abord redessinée en SVG d'après une capture, puis remplacée en v0.39.1) ->
  `icons/icone-192.png`, `icone-512.png` (coins arrondis) et `icone-maskable-512.png` (plein cadre) ;
  plus de SVG. Image à partager : nom GOATout et icône. Sauvegarde
  téléchargée : `goatout-sauvegarde-<date>.zip` (le format interne reste `mes-sorties` et
  `sauvegarde-mes-sorties.json` : les anciennes sauvegardes se restaurent). **Identifiants internes
  inchangés exprès** : base IndexedDB `mes-sorties` (la renommer ferait perdre les données),
  nom du cache du service worker. Fichier unique : `dist/goatout.html`. Le téléphone ne change de
  nom et d'icône qu'après la mise à jour de l'appli installée par Chrome (peut prendre quelques
  jours) ou après une réinstallation.
- **v0.39.2 (11 nov. 2026)** : les deux accroches (« Go out. Be the GOAT. » en cuivre,
  « Tes sorties t'appartiennent. ») sont aussi en haut de l'accueil, sous le nom
  (`#accueil-accroche`), sans « elles restent sur ton téléphone » (demande de Cyril ; cette
  phrase reste dans le Profil et l'écran vide). Caché quand il n'y a aucune sortie.
- **v0.39.3 (11 nov. 2026)** : couleurs des anneaux d'objectifs, demande de Cyril : **cuivre =
  là où j'en suis** (arc extérieur, `--cuivre`), **or = l'objectif / prévu à ce jour** (arc
  intérieur, `--or`) ; légende et note de Progrès mises à jour. Remplace rouge / bleu (v0.17.0 ;
  les textes plus haut qui disent « rouge » et « bleu » ne valent plus).
- **v0.39.4 (11 nov. 2026)** : anneaux d'objectifs, nouvelle demande de Cyril (remplace cuivre / or
  de v0.39.3) : **bleu = l'objectif** (arc intérieur, prévu à ce jour, `--objectif`), arc extérieur
  = où j'en suis, **vert en avance** (`--avance`) ou **rouge en retard** (`--retard`) ;
  `etatAvancement(a)` (objectifs.js) : atteint ou écart ≥ −0,5 % de la cible = en avance. Légende
  et note de Progrès mises à jour.
- **v0.39.5 (12 nov. 2026)** : anneau d'objectif **doré** (`--or`, état `atteint` de `etatAvancement`) quand l'objectif est atteint ou dépassé (fait ≥ cible) ; sinon vert en avance, rouge en retard (demande de Cyril).
- **v0.39.6 (13 nov. 2026) : courbe de la FTP dans le temps**, demande de Cyril. Progrès, bloc « FTP estimée dans le temps » (`blocFtpHistorique`, `installerCurseurFtp` dans progres.js ; `historiqueFtp` dans stats.js) : un point par sortie avec capteur et un meilleur 20 min (`effortsW[1200]`), valeur = `estimerFtp` à la fin de la sortie (95 % du meilleur 20 min des 42 jours qui finissent avec elle) donc les anciennes sorties comptent à leur vraie date ; plages 6 mois / 1 an / Tout (`etat.plageFtp`, défaut Tout) ; trait pointillé = FTP réglée, traits verts fins = hausses auto (`ftpHausses`) ; toucher = date, FTP, meilleur 20 min et lien vers la sortie. Puissance estimée sans capteur jamais utilisée. Pas de point sans 20 min : trous si l'archive Strava n'a pas la puissance (à voir sur sa vraie archive).
- **v0.39.7 (15 nov. 2026) : vélo virtuel**, demande de Cyril. Nouvelle famille « Vélo virtuel (home trainer) » (`velo-virtuel`, sport 2 + sous-sport 6 ou 58 ; icône écran + parcours) à part du Vélo (le filtre Vélo ne les contient plus ; vélo électrique inchangé). Deux modes par sortie (`modeVirtuel`, choix « Workout / Parcours réel (GPX) » dans le détail, `htmlModeVirtuel`) : **workout (par défaut)** = seul le temps compte : ni segments (passages et segments auto nés d'un workout supprimés au prochain passage de `mettreAJourPassages`), ni distance ni dénivelé (`distanceCompteeM` / `denivelePosCompteM` dans sortie.js : bilans Progrès, totaux des mois de la liste, objectifs, km des vélos ; cartes de la liste sans distance), ni « même parcours », ni mannequin ; **parcours** = les segments existants sont retrouvés et leur temps porte une ★ (`passage.virtuel`, `etoileVirtuelle` dans segments.js ; pas de détection de montées / sprints auto) ; sa distance compte dans les bilans (pas dans les objectifs, qui ne prennent que le vélo dehors). Le temps compte toujours ; TSS, forme, FTP et records de puissance gardent la puissance du home trainer. Choix du défaut « workout » : un FIT de home trainer / Zwift a souvent un faux GPS, impossible de les distinguer seul. Tests : test-sortie dans test-strava.mjs, test-stats.mjs, test-strava-navigateur.cjs. ★ sur un passage non testé dans le navigateur (affichage seulement).
- **v0.39.8 (16 nov. 2026)**, demandes de Cyril : 1) **stockage protégé** : `protegerStockage()` (db.js, `navigator.storage.persist()`) appelé au démarrage et avant chaque import ; Chrome décide seul, sans fenêtre (il accepte surtout l'appli installée) ; Profil dit « protégé » ou « non protégé » avec le conseil de sauvegarder ; 2) **tous les types d'activité** : `TYPES` (strava.js, anglais + français, ordre = précis avant général) couvre les types Strava (vélo : route, VTT, gravel, électrique, handbike, vélomobile, virtuel ; course : trail, virtuelle ; marche, rando, fauteuil ; natation ; musculation, HIIT, crossfit, yoga, pilates, elliptique, stepper, entraînement ; ski alpin / de fond / de rando / à roulettes, snowboard, raquettes ; kayak, canoë, paddle, kitesurf, planche à voile, surf, voile, aviron ; escalade ; patinage, roller, skateboard ; golf, tennis, tennis de table, badminton, squash, racquetball, pickleball, football) avec les numéros de sport FIT (sortie.js `SPORTS`, noms des sports FIT et sous-sports yoga / pilates / elliptique / stepper / rameur). Nouvelles familles du menu Activité (`GROUPES` dans sortie.js) : **Ski et neige** (`neige`), **Sports d'eau** (`eau`), **Balle et raquette** (`balle`), **Escalade**, **Patins et glisse** ; le fitness (elliptique…) va avec Entraînement ; chaque sortie garde son nom exact (Ski alpin, Kayak…). Un type vraiment inconnu garde sa propre famille. Pas de mannequin des muscles pour neige et eau. Icônes : `iconeSport` passe par la famille. Numéros FIT hors des sports courants (64 raquette, 65 fauteuil) pris de mémoire, non vérifiés sur un vrai fichier ; les sous-sports 14 / 15 / 16 (rameur, elliptique, stepper) aussi.
- **v0.39.9 (19 nov. 2026) : pression des pneus**, demande de Cyril (dans le bloc météo de Tracés, désormais « Météo et pneus »). `js/pression-pneus.js` (sans navigateur, tests/test-pression.mjs) : charge = pilote + vélo + 2 kg d'équipement ; pression (bar) = 71,3 × charge sur la roue / largeur² (mm), calée sur ~4 bar à l'arrière pour 80 kg en 28 mm (valeurs courantes ; NON comparée aux calculateurs Silca / SRAM, pas d'accès réseau) ; répartition 45 % avant / 55 % arrière, jusqu'à 50 % avant si ≥ 20 % du trajet est en descente raide (≤ −6 %, `statsDescente`, pente lissée ±50 m, dans le sens conseillé de l'heure) ; tubeless ×0,92 ; revêtement (route lisse 1, abîmée 0,92, route et chemins 0,88, chemin 0,78, choisi à la main : le tracé ne donne pas le revêtement) ; pluie de l'heure choisie (≥ 2 mm ×0,92, ≥ 0,3 mm ×0,95, probabilité ≥ 50 % ×0,97) ; température moyenne du trajet -> valeur « à gonfler chez toi à 20 °C » (gaz parfait, P absolue ∝ T). Arrondi 0,05 bar, psi affichés. Écran : `afficherPression` / `installerPression` dans traces.js (affichée même sans « Prévoir », alors sans météo) ; réglage `pression` {veloId, poidsPiloteKg (défaut = poids du Profil), poidsVeloKg (8), largeurMm (28), tubeless, revetement} dans la sauvegarde ; vélos du Profil : champs poids, largeur des pneus, tubeless (`poidsKg`, `largeurMm`, `tubeless` sur le vélo, modifiés aussi depuis Tracés quand un vélo est choisi). Le poids du pilote et du vélo servent aussi au temps estimé avec le vent (`planifier`). Estimation à ajuster au ressenti ; ne jamais dépasser la pression maxi du pneu et de la jante.
- **v0.39.10 (19 nov. 2026)** : pneus, demande de Cyril : deux largeurs, **marquée sur le pneu** (`largeurMm`) et **réelle mesurée** (`largeurReelleMm`, facultative, pneu monté et gonflé, souvent plus grande) sur les vélos du Profil et dans le bloc pneus de Tracés (réglage `pression.largeurReelleMm`) ; le calcul prend la réelle si elle est donnée, sinon la marquée ; le texte dit laquelle est utilisée.
- **v0.39.11 (22 nov. 2026) : activité saisie à la main**, demande de Cyril (« rajouter n'importe quelle activité manuellement sans fichier »). Menu Synchro → « Ajouter une activité » (`#btn-ajout-manuel`, fenêtre `<dialog id="dialogue-saisie">`, `ouvrirSaisie` dans saisie-ui.js) : type (tous les types de `typesProposes()`, groupés par famille, + « Autre activité » avec son nom : famille à part), titre, date, heure, durée (h / min / s), distance, D+, FC moyenne, puissance moyenne, calories, vélo (sorties vélo). Obligatoires : type, date, durée ≥ 1 min (`validerSaisie`). Résumé `resumerSaisie` : `source: 'manuel'`, `sansTrace: true`, id `manuel-…`, sans fichier ; la puissance normalisée est prise égale à la moyenne (pour le TSS / la forme). Détail d'une activité manuelle : bouton « ✎ Modifier cette activité » (même fenêtre, préremplie) avec « Supprimer » (`supprimerSortie` dans db.js, nouveau : l'appli ne pouvait pas supprimer de sortie avant, seulement ces activités saisies à la main). Une activité manuelle ne compte pas comme doublon à l'import (`sortiesConnues`) : le fichier de la même sortie est quand même importé. Un vélo virtuel saisi à la main est un workout (voir v0.39.7). Dans la sauvegarde comme les autres sorties sans fichier.
- **v0.39.12 (26 nov. 2026) : courbe des objectifs**, demande de Cyril (graphique comme sur Strava, avec une flèche pour le déployer). Progrès, chaque objectif a une flèche « Voir la progression » (`htmlRepli` `obj-<id>`, résumé « 94,9 km d'avance » / « de retard » / « objectif atteint ») qui ouvre, sur toute la largeur de la carte (`.objectif:has(.repli[open])`), un graphique : **ligne grise = progression régulière à tenir** (droite de 0 à l'objectif sur la période, pour la FTP de la FTP du début de période à l'objectif) et **ligne colorée = progression réelle** (verte en avance, rouge en retard, dorée si atteint, comme l'anneau) avec le point d'aujourd'hui ; cumul avec un palier le jour de chaque sortie (`courbeObjectif`, stats.js : mêmes sorties et mêmes règles que l'anneau, workouts virtuels sans km) ; pour la FTP, la FTP estimée après chaque sortie (`historiqueFtp`). Repères du temps (`reperesPeriode`) : année = traits par mois + janv. / avr. / juil. / oct. ; mois = jours 1, 8, 15, 22, 29 ; semaine = L M M J V S D. Toucher le graphique : date, valeur à avoir et valeur réelle (`valeurCourbe`). Ligne de totaux (sorties, temps, km, D+ ; séances et temps pour la musculation). Pas de graphique sur l'accueil (anneaux seulement). Attention : le test `test-strava-navigateur` dépend de la date du jour pour l'heure du coucher (minutes facultatives).
- **v0.39.13 (29 nov. 2026) : fichier de course du simulateur VCT**, demande de Cyril (« que VCT communique avec mon faux Strava par un fichier en plus du .fit »). Le simulateur (dépôt Zwift, `cmpVctBuild`) écrit `…-course.json` (`format: 'vct-course'`, `version: 1`, `debut` = heure de départ en ms, même départ que le .fit) : classement, temps passé en tête, sprints et montagnes (10 premiers, points, bonifications), points, bonifications, et pour une course par étapes le classement général. `js/course-vct.js` (sans navigateur : `lireCourse` nettoie et borne, `sortieCorrespondante` rattache à la sortie au même départ à 5 min près, jamais une saisie manuelle) ; `js/course-ui.js` (bloc repliable « 🏆 Course VCT » du détail) ; import : « Importer un fichier » accepte `.json` (aussi share target) ; si le .fit n'est pas encore là, la course attend dans le réglage `coursesEnAttente` (10 au plus) et se rattache à l'import du .fit ; stockée dans `sortie.course` (donc dans la sauvegarde). Test : `node tests/test-course.mjs` ; import vérifié dans Chromium (attente, rattachement, fichier invalide). Non vérifié : partage réel depuis la tablette, appli installée sur le téléphone.
- **v0.39.14 (6 déc. 2026) : sauvegarde automatique**, après une **perte totale des données de Cyril** (cause inconnue : effacement des données du navigateur, désinstallation de l'appli, ou autre ; le code ne supprime rien : aucun `deleteDatabase`, la seule suppression de sortie est celle des activités saisies à la main). Les données ne sont que dans IndexedDB du navigateur : tout effacement de « données du site » les emporte, `persist()` ne protège que du nettoyage automatique. Parade : zip complet (le même que « Exporter une sauvegarde ») copié dans un **vrai dossier du téléphone** choisi par Cyril (`showDirectoryPicker` en lecture-écriture, poignée gardée dans le réglage `dossierSauvegarde`), `sauvegarderDansDossier` (écrit, **vérifie la taille**, garde les 3 dernières `goatout-sauvegarde-AAAA-MM-JJ.zip` et ne touche à aucun autre fichier) : une fois par jour à l'ouverture (8 s après le démarrage), 1 min après un import ou une saisie (au plus toutes les 2 h), ou à la demande. Android redemande l'autorisation d'écrire de temps en temps : **bandeau de rappel** sur l'accueil (`#bandeau-protection`) tant qu'il n'y a pas de sauvegarde de moins de 7 jours (auto ou export à la main), bouton « Protéger mes données » / « Sauvegarder » (un toucher = autorisation + sauvegarde). Profil : bloc « Sauvegarde automatique » (choisir / changer de dossier, sauvegarder maintenant, **retrouver ma sauvegarde**). Écran vide : « Retrouver ma sauvegarde » (choisit le dossier, prend le zip le plus récent, l'envoie à l'import). Tests : test-sauvegarde-auto.mjs, et dans test-strava-navigateur.cjs un faux dossier en mémoire (écriture, zip valide, rotation, restauration). NON essayé sur le Xiaomi : `showDirectoryPicker` en écriture sur Android, dossiers refusés (Téléchargements, racine) et fréquence des demandes d'autorisation à vérifier par Cyril.
- **v0.39.15 (6 déc. 2026) : mannequin réaliste**, demande de Cyril (« pousse au maximum le réalisme, les proportions et la beauté »). `js/mannequin.js` redessiné en planche d'anatomie (écorché) : canon de 8 têtes (une tête = 51 dans le viewBox 200 × 430 : menton 57, épaules 76, mamelons 108, nombril 159, entrejambe 212, genoux 302, chevilles 393), épaules ≈ 2,3 têtes, taille fine, bras légèrement écartés ; mêmes 14 zones choisissables (ids et `data-m` inchangés, tests inchangés) mais en vraies formes de muscles (deltoïde, grand pectoral en éventail, biceps + brachial, triceps deux chefs, avant-bras deux masses, grand droit en 4 rangées, grand oblique, trapèze en cerf-volant, grand dorsal + sous-épineux + grand rond, érecteurs, grand et moyen fessier, quadriceps en 3 chefs, ischios en 2, jumeaux) ; muscles de fond non choisissables plus sombres (`FOND` : cou, dentelé, couturier, adducteurs, tenseur du fascia lata, rotule, jambier antérieur, soléaire, bandelette ilio-tibiale…), traits (`TRAITS` : clavicule, ligne blanche, nombril, colonne, omoplate, doigts…), fibres dans le sens des muscles (`FIBRES`), relief par dégradé (`#mq-relief`), cheveux de dos, ombre au sol. CSS : `.forme`, `.fibre`, `.relief`, `.fond`, `.trait` (ne plus colorer tous les `path` d'une zone). Moitié droite = miroir décalé de 0,4 (`SYM`) pour qu'aucune fente n'apparaisse au milieu.
- **v0.39.16 (8 déc. 2026) : photos des activités et récapitulatif de l'année**, demandes de Cyril.
  **Photos** (`js/photos.js` sans navigateur pour les calculs, `js/photos-ui.js`) : bloc repliable « 📷 Photos » du détail
  (toutes les sorties) : « ＋ Ajouter des photos » (galerie ou appareil photo, plusieurs, 30 au plus par sortie), réduites
  à 1 600 px de côté (JPEG 0,85, `createImageBitmap` applique l'orientation) et gardées dans le magasin `fichiers`
  (id `photo:<sortie>:<n>`, **pas de changement de version de la base**) ; liste dans `sortie.photos`
  [{id, n, largeur, hauteur, ajouteeMs, priseMs, latExif, lonExif, dansSortie, lat, lon, distanceM}] (place calculée à
  l'ajout avec `placerPhoto` : GPS à ≤ 300 m, sinon l'heure). Vignettes, visionneuse plein écran (glisser, flèches, ✕,
  Échap, retour d'Android ; 🗑 avec confirmation), pastilles rondes numérotées sur la carte Leaflet (toucher = visionneuse),
  📷 N sur la carte de la liste ; proposées d'office dans « Partager en image » (4 au plus). `supprimerSortie` efface
  aussi les photos. **Sauvegarde** : `photos/<id>.jpg` (sans compression) + `photos` dans l'index ; restaurées avec la
  sortie (donc aussi dans la sauvegarde automatique). L'original reste dans la galerie.
  **Récapitulatif** (`js/recap.js` sans navigateur : `bilanAnnee`, `recapAProposer`, `ecransRecap` ; `js/recap-ui.js`) :
  plein écran façon « story », toujours sombre, écrans intro, total (activités, jours actifs, temps, série, moment et jour
  préférés, écart avec l'année d'avant), distance (% ou nombre de tours de la Terre, 40 075 km), dénivelé (× Everest,
  8 849 m), sports (barres par famille, au temps), mois (12 barres), plus longue / plus haute sortie (aperçu OSM),
  puissance (5 s, 1 min, 20 min, FTP estimée début -> fin), records de segments, photos de l'année (9 au plus), fin.
  Écrans vides sautés ; workouts virtuels sans km ni D+. Toucher à droite = suivant, à gauche = précédent, appui long =
  pause, 6,5 s par écran (pas d'avance seule si mouvement réduit). **Proposé d'office une fois** au démarrage du 1er janvier
  à la fin de février pour l'année finie (réglage `recapVus`, années vues) + bandeau `#bandeau-recap` sur l'accueil pendant
  ces deux mois ; bloc « 🎬 Récapitulatif de l'année » dans Progrès (toutes les années, l'année en cours marquée « en cours »).
  Tests : `TZ=Europe/Paris node tests/test-recap.mjs` ; dans test-strava-navigateur.cjs : photo avec faux EXIF GPS, carte,
  visionneuse, suppression, partage, sauvegarde / restauration, récap complet et ouverture d'office. NON vérifié sur le Xiaomi :
  appareil photo par le champ de fichier, taille réelle des photos.
- **v0.39.17 (11 déc. 2026) : vitesses et développement (groupe Wheeltop EDS)**, demande de Cyril (« que ces infos soient visibles sur les sorties… sur quel pignon, quel développement, en fonction de la puissance »). **FORMAT NON VÉRIFIÉ sur un vrai fichier** (Cyril n'a pas encore envoyé de .fit avec vitesses) : on suit la norme FIT, événement `event` (message 21) type 42 = changement de plateau, 43 = changement de pignon, avec soit les champs 9 / 10 / 11 / 12 (n° et dents avant / arrière), soit la `donnée` (champ 3) compactée (octet 0 = n° arrière, 1 = dents arrière, 2 = n° avant, 3 = dents avant). Les dents du fichier ont priorité ; sinon on les déduit des numéros et de la cassette du vélo (n° 1 = plus petit pignon par défaut, réglable `numerotation: 'grand'` ; plateau 1 = le plus petit). `js/transmission.js` : `changementsVitesse`, `configTransmission(velo, sortie)`, `appliquerRapports` (met `rapport`, `developpementM` sur chaque point), `resumeTransmission` (temps / puissance / cadence / vitesse par rapport, croisement de chaîne = grand plateau avec les 2 plus grands pignons ou petit plateau avec les 2 plus petits). Développement = plateau ÷ pignon × tour de roue ; tour de roue = π × (622 + 2 × largeur réelle du pneu) / 1000 (ou `tourRoueMm` du vélo) ; pas de développement en home trainer. Vélos (Profil) : champs `plateaux`, `cassetteRoute`, `cassetteHT` (home trainer, sinon celle de route), `numerotation`, `tourRoueMm` ; **les préréglages de cassette (11-30, 11-32, 11-34, 11-36 en 12 vitesses) sont des suppositions à corriger en comptant les dents**. Détail : courbe « Rapport » (en escalier, texte du curseur « 50×17 · 6,3 m »), bloc repliable « ⚙️ Transmission » (grille, détail au toucher, nuage puissance / cadence par pignon). Valeurs de Cyril à saisir dans Profil : plateaux 50 / 34 ; « Og evkin » cassette route 11-34, home trainer 11-32, pneus 28 marqué / 30 réel ; « TFSA » cassette 11-32 (route seulement), pneus 32 / 34. **v0.39.18 (11 déc. 2026), « fini le tout »** : 1) cassettes **Shimano** relevées sur les fiches (11 vitesses : 11-30 et 11-32 = 105 CS-R7000, 11-34 = CS-HG700 ; 12 vitesses : 11-30 et 11-34 = R7100 / R8100) ; on ne sait pas si les cassettes de Cyril ont 11 ou 12 vitesses (le Wheeltop EDS n'a pas été vérifié) : à corriger dans Profil ; plateaux affichés grand en premier (50, 34) mais gardés triés ; 2) couleur de carte « Rapport » (`rapport` = plateau ÷ pignon dans `valeursPoints`, rampe bleu → rouge, tuile « Rapport » au toucher en plein écran) ; 3) page d'un segment : menu « ⚙️ Vitesses sur ce segment » (bouton « Analyser les vitesses » : relit les fichiers des sorties, `analyserVitessesPassages`) = tableau des passages (rapport principal, changements, cadence, développement moyen, W) + comparaison de deux passages A / B (tableau des écarts et 4 courbes superposées sur la longueur du segment : pignon, développement, puissance, cadence ; `resumePassage`, `profilPassage` dans transmission.js ; rien gardé dans les passages) ; 4) Profil, par vélo : « ⚙️ Usage des vitesses » (temps, % et km par pignon et par plateau, pignons jamais utilisés) à partir de `sortie.vitesses` {v, sig, r: [[avant, arriere, tempsS, pedaleS, distanceM]], nb}, calculé une fois par sortie vélo ayant un vélo en arrière-plan (`calculerVitessesManquantes`, après les efforts ; refait si la transmission du vélo change : `signatureTransmission`). **v0.39.19 (11 déc. 2026) : rapports estimés sans transmission électronique** (demande de Cyril « fais quand même l'estimation »). `estimerChangements` (transmission.js) : R = vitesse ÷ (cadence × tour de roue), médiane de 5 points, paire (plateau, pignon) la plus proche (écart ≤ 5 %, léger malus à la chaîne croisée, léger avantage au grand plateau), filtre de mode sur 5 points, la roue libre garde le dernier rapport ; produit des changements au même format que `changementsVitesse` (marqués `estime: true`) : tout le reste (courbe, bloc Transmission, segments, usage) fonctionne tel quel via `changementsDeLaSortie(evenements, pts, config, t0Ms)`. Conditions : capteur de cadence, vitesse, plateaux + cassette + largeur de pneu / tour de roue du vélo, pas en virtuel. Affichage « ≈ estimé » (bloc, tableau des segments, usage « dont N estimées ») + note. `VERSION_VITESSES` = 2 (résumés refaits) ; la signature du vélo contient aussi tour de roue / largeur. Approximatif (vitesse GPS, pas de valeur au point mort, deux paires proches) : testé sur des données fabriquées seulement. **Pas fait** : vitesses dans le bloc Segments du détail d'une sortie, usure en km de la chaîne. Format FIT du BiNavi toujours non vérifié sur un vrai fichier.
`tests/test-fit.mjs` échoue sans `tests/donnees/` (dossier absent ici, comme avant).
- **v0.39.20 / v0.39.21 (12 déc. 2026) : courbes par année + FTP dans les bilans, et APK**, demandes de Cyril.
  **Courbes par année et FTP dans les bilans** (Progrès, bloc de bilans `#bloc-bilans` déjà existant ; Cyril a demandé de ne PAS
  faire un bloc à part, un premier « Comparatif annuel » séparé a été retiré) : la ligne de mesures devient **Distance · Temps ·
  Dénivelé · FTP** et une ligne **Barres | Courbes par année** (`etat.vue`) est ajoutée. *Barres* = comme avant (semaines / mois /
  années) ; FTP = moyenne des FTP estimées de chaque jour de la période (`ftpDePeriode`, dernière estimation gardée jusqu'à la
  suivante), échelle des barres qui ne part pas de zéro. *Courbes par année* (`js/annuel-ui.js`, calculs `js/annuel.js`) : sélecteur
  de période caché, années à cocher (pastilles colorées, « Toutes », « 3 dernières », les 4 dernières cochées d'office, choix non
  gardé) ; Distance / Temps / Dénivelé = cumul depuis le 1er janvier (`courbeAnnee`, année en cours arrêtée à aujourd'hui, workout
  virtuel sans km ni D+ mais avec son temps) ; FTP = FTP estimée de chaque jour + tableau par année (moyenne, max, début → fin,
  évolution = fin d'année − fin de l'année d'avant, `ftpParAnnee`). Toucher la courbe = valeur de chaque année au même jour.
  Test : `TZ=Europe/Paris node tests/test-annuel.mjs`, + contrôles dans test-strava-navigateur.cjs.
  **APK** (`android/`, workflow `.github/workflows/apk.yml`) : cause probable de la perte de données à chaque lancement =
  le stockage d'un fichier HTML ouvert depuis Android (content:// / file://) ou du navigateur ne tient pas, et la poignée du
  dossier de sauvegarde est elle-même rangée dans ce stockage (perdue avec lui). L'APK est une WebView (minSdk 29, targetSdk 34)
  qui sert `assets/www` sur `https://appassets.androidplatform.net/assets/www/` (origine https : IndexedDB, géolocalisation) ;
  stockage de l'appli (reste tant qu'on ne vide pas les données / ne désinstalle pas). Pont `GoatoutNatif` (MainActivity.java,
  côté web `js/apk.js`, chargé EN PREMIER par app.js) : `showDirectoryPicker` remplacé par le sélecteur de dossier Android (SAF) avec
  **autorisation persistante** (plus de demande à chaque lancement), dossier retenu aussi côté Android (SharedPreferences : survit
  à une perte des données de la page) ; lecture des fichiers via `/saf/<jeton>`, écriture par morceaux en base64 (fichier `.part`
  renommé à la fin) ; `telecharger()` enregistre dans Téléchargements (MediaStore) ; `navigator.share` / `canShare` remplacés (menu
  d'Android, FileProvider) ; fichiers reçus par Partager / Ouvrir avec (zip, fit, gpx, json) copiés dans le cache puis lus sur
  `/partage/<jeton>` -> `importerDepuis` ; **au démarrage, si l'appli est vide et qu'un dossier de sauvegarde est connu, elle
  propose de restaurer la sauvegarde la plus récente** (`proposerRestaurationMemorisee`) ; pas de service worker dans l'APK
  (une nouvelle version = un nouvel APK). Compilation **uniquement dans GitHub Actions** (pas de SDK Android dans l'environnement
  de Claude) : APK signé avec `android/debug.keystore` (clé publique perso, voulu par Cyril : usage personnel, ainsi chaque
  version s'installe par-dessus la précédente), publié dans la Release `apk-derniere` (main) ou `apk-essai` (branche claude/**).
  Test web : `node tests/test-apk-navigateur.cjs` (faux pont) ; **le code Java et l'APK n'ont jamais tourné sur un téléphone par
  ce travail** : à vérifier par Cyril (appli lancée, import, sélecteur de dossier, Téléchargements, partage, géolocalisation, bouton
  retour). Non géré : appareil photo direct depuis le champ de fichier (galerie seulement), partage depuis l'APK du lien OSM, etc.
  Les données du Chrome / de la PWA ne passent pas dans l'APK : sauvegarder dans l'ancienne appli puis restaurer dans l'APK.
- **v0.39.22 (12 déc. 2026) : carrés explorés comme StatHunter**, demande de Cyril (« créer les carrés comme dans StatHunter » et « si je clique sur une route qui se trouve sur un carré que je n'ai pas vu, l'itinéraire se crée depuis chez moi »). `js/carres.js` (sans navigateur, `tests/test-carres.mjs`) : tuiles de la carte au **zoom 14** (≈ 1,5 km) ; une tuile est vue dès qu'une sortie y passe (traces simplifiées de 160 points reliées par des segments droits tous les ¼ de tuile, saut > 60 km ignoré, workouts de home trainer et saisies sans trace exclus) ; chiffres : nombre de tuiles, **carré maximum** (plus grand bloc N × N entièrement vu) et **cluster** (plus grand groupe de tuiles voisines par un côté ; StatHunter compte peut-être aussi les diagonales : NON vérifié). Approximation : un bord peut varier d'une tuile (calcul exact = relire les fichiers d'origine, pas fait). Dans **Tracés** : bouton « ▦ Carrés » (réglage `carresActifs`) ; tuiles vues en cuivre sur la carte (canvas Leaflet, seulement celles de l'écran), carré max entouré en pointillé or, panneau compact avec les chiffres. **Chez moi** (réglage `domicile` {lat, lon}, dans la sauvegarde) : « Placer chez moi » (toucher la carte), « Départ habituel » (endroit d'où partent le plus de sorties, départs à ≈ 300 m regroupés ; si le tracé est vide, il devient aussitôt le point 1 : il ne reste qu'à toucher la destination), ✕ pour retirer ; repère 🏠. **Premier point d'un tracé** dans une tuile jamais vue, carrés affichés et chez moi placé : le tracé part de chez moi (point 1 = chez moi, point 2 = le point touché, BRouter calcule). Si la tuile est déjà vue, si le tracé a déjà des points, si les carrés sont éteints ou chez moi non placé : comportement d'avant. Pas de page de statistiques séparée ni de carte des carrés dans Progrès. Test navigateur : carrés, chez moi, départ depuis chez moi (position simulée à Toulouse). Non vérifié : aspect avec de vraies tuiles OSM, nombre de tuiles de la vraie archive de Cyril (performance du dessin).
- **v0.39.23 (12 déc. 2026) : réalisateur de vidéos (reels, stories, YouTube)**, demande de Cyril (« un réalisateur de réels ou story YouTube insta, montage autonome ou manuel, pour une sortie, un résumé hebdo, mensuel ou annuel »). Détail d'une sortie : bouton « 🎬 Réaliser une vidéo » ; Progrès : bloc « 🎬 Vidéos » (Ma semaine / Mon mois / Mon année) ; même fenêtre (`ouvrirMontage`, `<dialog class="montage">` créée à la volée) : période (Une sortie / Semaine du lundi / Mois / Année, liste des périodes qui ont des sorties), format (Reel / Story 9:16 1080×1920, YouTube 16:9, Carré 1:1), qualité (Standard 720 par défaut, Haute 1080 ; réglages `montage` {format, qualite, dureeCibleS}), **Automatique** (scénario construit seul, durée visée 15 / 30 / 45 / 60 s répartie entre les scènes, 2 à 12 s chacune ; si trop court, les scènes les moins importantes sont désactivées) ou **Manuel** (cocher / décocher, ▲▼, durée ± 0,5 s, textes modifiables par scène ; une photo = une scène). Scènes (`montage.js`, `creerScenario`) : titre, carte animée (tracé détaillé 1 500 points depuis le détail, sinon trace de 160 points ; période = tous les parcours qui se tracent l'un après l'autre), chiffres qui montent, jour par jour / mois par mois, sports, plus longue sortie, records de segments (étoile), photos (zoom lent, 6 au plus, 2 par sortie en période), fin GOATout ; fondus de 0,4 s. Aperçu en direct (▶, curseur) sur le canvas ; `preparerMontage` garde cartes et photos dans un cache (changer durée ou texte ne recharge rien). **Fabrication** : WebCodecs (`VideoEncoder`, H.264 de préférence, VP9 sinon) + `vendor/mp4-muxer.mjs` → .mp4, image après image (plus vite que la durée) ; sans WebCodecs, MediaRecorder en temps réel (mp4 ou webm). **Pas de son** (musique à ajouter dans Instagram / YouTube). Partage par le menu d'Android (fichier) ou enregistrement dans Téléchargements (`telecharger`). Fonds de carte OSM (chargés comme l'image à partager ; hors connexion, fond uni). Tests : `TZ=Europe/Paris node tests/test-montage.mjs` ; navigateur : fabrication réelle d'un .mp4 (ftyp, moov, avc1) sur une sortie avec photo en mode manuel, bloc Progrès. **Non vérifié sur le Xiaomi** : encodeur H.264 matériel, durée de fabrication d'un reel 1080 de 30 s, taille du fichier, acceptation par Instagram (le MP4 H.264 devrait passer ; VP9 non garanti), lecture du .mp4 dans le navigateur de test (Chromium sans H.264). Pas fait : courbe d'altitude / puissance animée d'une sortie, musique, texte parlé, transitions autres que le fondu.
- **v0.39.24 (12 déc. 2026)** : correction du réalisateur de vidéos (trouvée en filmant la vidéo de présentation) : ouvert depuis une sortie qui n'est pas parmi les 60 plus récentes, il partait sur la sortie la plus récente ; la sortie ouverte est maintenant ajoutée en tête de la liste avant le choix (`remplirLaquelle`, montage-ui.js). Vidéo de présentation de 4 min (données fictives autour de Grenoble, voix de synthèse Kokoro) fabriquée hors du dépôt.
- **v0.39.25 (16 déc. 2026) : balade du chien**, demande de Cyril. Nouveau type « Balade du chien » (`TYPES` de strava.js, avant « walk|marche » : Strava « Dog Walk » ou un type contenant « chien » ; proposé dans « Ajouter une activité ») = sport FIT 11 (marche) avec `nomSport` « Balade du chien » ; **famille à part** `chien` (`familleSortie`, reconnue par le nom) : son filtre dans le menu Activité, icône de chien de profil (`chien` dans icones.js), pas de mannequin. Une marche importée d'un fichier reste « Marche » (l'appli ne sait pas encore changer le type d'une sortie importée : tâche 3 de la liste).
- **v0.39.26 (16 déc. 2026) : changer le type d'une sortie importée** (tâche 3 de la liste), demande de Cyril. Détail d'une sortie importée (pas les saisies à la main, qui ont « Modifier ») : ligne « Course à pied · ✎ Changer le type » sous la date (`htmlTypeSortie` / `installerTypeSortie` dans detail.js) ; même menu groupé par famille que « Ajouter une activité » (`indexDuType`, `htmlOptionsType`, `typeDuChoix` exportés de saisie-ui.js ; un nom de FIT inconnu de la liste est retrouvé par sport + sous-sport), + « Autre activité » avec son nom. `champsChangementType(s, type, veloParDefautId)` (sortie.js, sans navigateur) : écrit sport / sousSport / nomSport, garde le **type d'origine** (`typeOrigine`, le tout premier, pour « Revenir à « … » ») et `typeChoisi: true` (un nouvel import de l'archive Strava ne l'écrase plus : `doublon` dans import.js) ; efface ce qui dépend du type pour le recalcul en arrière-plan : `puissanceEstimee`, `vitesses`, `segmentsVus: -1`, `segmentsAuto` ; vélo retiré si ce n'est plus du vélo, vélo par défaut mis si ça devient du vélo dehors sans vélo. `reanalyserSortie(id)` (segments.js) : retire les passages de la sortie et les segments auto nés d'elle sans autre passage, puis relance `mettreAJourPassages`. Tri, totaux, objectifs, bilans, mannequin suivent tout seuls (calculés depuis la famille). Le fichier d'origine n'est pas modifié. Tests : test-strava.mjs, test-strava-navigateur.cjs (Footing -> Balade du chien -> retour).
- **v0.39.27 (16 déc. 2026) : sauvegarde automatique, un fichier par année**, demande de Cyril (« limiter le volume du fichier de sauvegarde »). Remplace les 3 zips complets datés de v0.39.14 : le dossier contient `goatout-sauvegarde-AAAA.zip` par année (année locale du départ, `anneeDe`), chacun au format habituel (`creerSauvegarde(progression, { annee })` : sorties de l'année + **tous les réglages**, `index.annee`), donc restaurable seul par « Importer un fichier ». **Première sauvegarde : toutes les années ; ensuite seulement l'année en cours** (elle porte les réglages les plus récents), sauf une année passée dont une sortie a vraiment changé (`signatureAnnee` : id, nom, type, vélo, chiffres saisis, muscles, photos, course ; les calculs en arrière-plan n'y entrent pas) ou dont le fichier a disparu (`anneesAEcrire`) ; signatures gardées dans le réglage `sauvegardeAnnees` (pas dans la sauvegarde : après une restauration, tout est réécrit une fois). Chaque fichier vérifié (taille) ; une fois toutes les années écrites, les anciennes sauvegardes datées `goatout-sauvegarde-AAAA-MM-JJ.zip` du dossier sont effacées (`fichiersAEffacer`, jamais un autre fichier). « Retrouver ma sauvegarde » / restauration proposée par l'APK : tous les fichiers par année, le plus récent d'abord (`sauvegardesARestaurer`), plus la dernière datée s'il en reste une (les doublons sont sautés). « Exporter une sauvegarde » (Profil) reste un zip complet daté. Tests : test-sauvegarde-auto.mjs, test-strava-navigateur.cjs (un zip par année, seule l'année en cours réécrite, année passée réécrite après un renommage). Non vérifié sur le Xiaomi.
- **v0.39.28 (17 déc. 2026) : raccourcir une activité**, demande de Cyril (« comme sur Strava, un slide en bas, la trace au-dessus, un point de départ et d'arrivée déplaçables »). Détail d'une sortie importée avec fichier (pas les saisies à la main) : bouton « ✂ Raccourcir l'activité » sous le type -> écran plein (`ouvrirRognage`, js/rognage-ui.js) : carte Leaflet (tracé complet en pointillé gris, partie gardée en orange, repère vert = départ, damier = arrivée, **déplaçables sur la carte**, accrochés au point le plus proche, le départ reste avant l'arrivée), en bas profil d'altitude (vitesse sans altitude) avec deux poignées (`input range` superposés sur les numéros de points), chiffres en direct (km, durée, D+, « − X coupées », heures de départ / d'arrivée). **Le fichier d'origine n'est jamais modifié** : `sortie.rognage` {debutMs, finMs, avant} est appliqué à chaque lecture (`decoderFichier(fichier, s.rognage)`, js/fichier.js ; `decoderComplet` = sans rognage ; tous les appels passent `s.rognage`) : points, tours commencés dans la partie gardée, événements jusqu'à l'arrivée (ceux d'avant gardent la vitesse en place), distance du fichier remise à zéro. Le résumé est recalculé (`champsRognage`, js/rognage.js sans navigateur : `resumerTrace` sur les points gardés, `debut` = nouveau départ, calories au prorata, TSS / IF recalculés ensuite) ; le résumé d'origine est gardé dans `rognage.avant` (le tout premier, même après plusieurs rognages) -> « Revenir à l'activité complète » ; tout garder = activité complète. Efforts, puissance estimée, vitesses, segments (`reanalyserSortie`) refaits en arrière-plan. Anti-doublon : le départ d'origine compte encore (`sortiesConnues`). Sauvegarde : `rognage` voyage avec la sortie, la signature de l'année en tient compte. Fermer : ✕, Échap, retour d'Android. Tests : `node tests/test-rognage.mjs`, test-strava-navigateur.cjs (poignées, enregistrement, relecture, Échap, retour à l'activité complète). Non vérifié sur le Xiaomi : glisser les repères au doigt sur la carte, vraies tuiles OSM. Pas d'export d'un GPX raccourci séparé : l'export GPX du détail donne déjà la partie gardée.
- **v0.39.29 (18 déc. 2026) : « Avec le chien »**, demande de Cyril (« une coche pour tout ce qui est mouvement pédestre en extérieur… et des objectifs avec le chien comme le reste »). Détail : coche « 🐕 Avec le chien » (`htmlCocheChien` / `installerCocheChien`, detail.js) sur les sorties à pied dehors (`peutAvoirChien`, sortie.js : marche, randonnée, course et trail ; pas le tapis ni la course virtuelle, sous-sport 1 ; aussi les saisies à la main) ; champ `sortie.avecChien` (dans la sauvegarde ; un nouvel import ne l'efface pas ; la modification d'une saisie le garde). Une « Balade du chien » compte toujours (pas de coche). `avecLeChien(s)` = balade du chien ou coche sur une sortie encore à pied (si le type change pour du vélo, la coche reste gardée mais ne compte plus). Liste : 🐕 sur la carte. **Objectifs** : trois types de plus, `chiendistance`, `chiendenivele`, `chientemps` (« Distance / Dénivelé / Temps avec le chien », semaine, mois ou année) ; `grandeurObjectif` (stats.js) les calcule comme distance, dénivelé et temps en heures (cible saisie en heures comme le temps de muscu) ; `sortiesObjectif` (objectifs.js) prend les sorties `avecLeChien` ; choix groupé en `<optgroup>` Vélo / Musculation / Avec le chien (`GROUPES_OBJECTIF`) ; bandeau de l'accueil « 🐕 chien · année ». Sauvegarde par année : `avecChien` entre dans `signatureAnnee` seulement quand la coche est mise (les signatures déjà écrites ne changent pas). Tests : test-stats.mjs, test-strava-navigateur.cjs (coche, objectif de l'année).
- **v0.39.30 (18 déc. 2026) : bouton de mise à jour**, demande de Cyril (son téléphone restait sur une ancienne version après les fusions). Profil, bloc « Mise à jour » (`js/mise-a-jour.js`) : version installée + « Vérifier les mises à jour ». **APK** : le workflow publie `version.json` ({versionCode = n° de build, versionName, date}) avec `GOATout.apk` dans la Release ; l'appli Android le lit (`verifierMiseAJour`, MainActivity.java, toujours la release `apk-derniere`, celle de `main`), compare le n° de build (`apkPlusRecente`), puis « Installer la mise à jour » télécharge l'APK dans le cache (`cache/maj/`, FileProvider), vérifie que c'est GOATout et plus récent (`getPackageArchiveInfo`) et ouvre l'installateur d'Android (même clé : données gardées). La 1re fois Android demande d'autoriser GOATout à installer des applis (permission `REQUEST_INSTALL_PACKAGES`, réglage ouvert par l'appli, puis retoucher le bouton). Au démarrage de l'APK, au plus une fois par jour (réglage `majVerifieeLe`), toast si une nouvelle version est publiée. Une APK d'essai (branche claude/…) a un n° de build plus grand : elle se dit à jour. **Appli Chrome** : relit `sw.js` sur le serveur (`cache: 'no-store'`), compare `VERSION` à la version de la page, force `reg.update()` ; la page se recharge quand la nouvelle version prend la main (bouton « Recharger maintenant » en secours). Fichier unique : pas de mise à jour, expliqué. Tests : `node tests/test-mise-a-jour.mjs`, faux pont dans test-apk-navigateur.cjs (autorisation puis installation), test-strava-navigateur.cjs (« dernière version »). **Le code Java n'a pas tourné sur un téléphone** : la toute première APK qui a ce bouton s'installe encore à la main.
- **v0.39.31 (20 déc. 2026) : parcours tracé à la main pour une activité saisie**, demande de Cyril (« ajouter une activité de marche ou de vélo… tracer nous-mêmes le tracé pour avoir le kilométrage exact et rajouter le temps »). Fenêtre « Ajouter une activité » : bloc « 🗺 Tracer le parcours sur la carte » (caché pour musculation, entraînement, home trainer, balle, escalade, tapis : `peutTracer`). Écran plein (`ouvrirTraceMain`, js/trace-main-ui.js ; la fenêtre `<dialog>` est fermée le temps du tracé puis rouverte) : toucher = point, glisser = déplacer, toucher un point = le retirer, « Dernier point », « Retour au départ », « Ma position », « Effacer » ; itinéraire BRouter (`PROFILS_ACTIVITE` : `hiking-mountain` à pied — vérifié sur brouter.de le 20 déc. —, `fastbike`, `trekking`, ou ligne droite ; profil d'office selon le type, `profilParDefaut`) ; sans réseau, lignes droites avec un message ; carte centrée sur « chez moi » sinon le départ de la dernière sortie. Validé : distance (et D+ si le tracé a l'altitude) remplis et non modifiables tant que le parcours est là. Enregistrement (`champsParcours`, js/trace-main.js sans navigateur) : `traceDessinee: true`, `sansTrace: false`, `parcoursMain` {points placés, profil} (pour modifier le tracé), `trace` (≤ 160 points) et un **fichier GPX** gardé avec la sortie (`gpxActivite` : heures réparties selon la distance sur la durée saisie, refait à chaque modification) : carte, courbes, carrés, export GPX comme une sortie importée. Les heures n'étant pas mesurées : **pas de segments ni de puissance estimée** (`traceDessinee` exclu dans segments.js et puissance-estimee.js), note dans le détail. « Retirer le parcours » (modification) efface le fichier. Sauvegarde : le GPX part avec la sortie ; `parcoursMain` entre dans `signatureAnnee`. Tests : `node tests/test-trace-main.mjs`, test-strava-navigateur.cjs (randonnée tracée en 3 points avec un faux BRouter, enregistrement, détail, durée modifiée, parcours retiré). Non vérifié sur le Xiaomi : toucher la carte au doigt, vraies tuiles.
- **v0.39.32 (21 déc. 2026) : rallonger une sortie à pied**, demande de Cyril (« modifier une sortie chien en la raccourcissant et en la rallongeant… rajouter des points avant le point de départ pour arriver au vrai départ… prendre la vitesse moyenne mesurée pour en déduire le temps »). Même écran que « Raccourcir » (bouton « ✂ Raccourcir ou rallonger » sur les sorties à pied dehors : `peutRallonger` = `peutAvoirChien` et pas une saisie à la main, avec GPS) : boutons « ＋ Avant le départ » / « ＋ Après l'arrivée » ; toucher la carte ajoute un point en s'éloignant de la trace (avant : en remontant depuis le départ enregistré jusqu'au vrai départ ; le dernier point placé = vrai départ, vert ; le départ enregistré devient une petite jonction blanche) ; glisser = déplacer, toucher = retirer, « Dernier point », « Effacer l'ajout » ; itinéraire BRouter (`hiking-mountain` par défaut, autres profils ou ligne droite ; sans réseau, lignes droites avec message), altitudes recalées sur l'altitude enregistrée à la jonction (`recalerAltitudes`). Stocké dans `sortie.rognage.ajoutDebut` / `ajoutFin` {points (sens de la marche, sans la jonction), coords, profil, distanceM, vitesseMs, dureeS} ; **vitesse = vitesse moyenne mesurée de la partie enregistrée gardée** (`vitesseMesuree` : distance ÷ temps en mouvement, comme la vitesse affichée), temps ajouté = distance ÷ vitesse. Le fichier d'origine n'est pas modifié : `recordsRognes` (appelé par `appliquerRognage`, donc par `decoderFichier`) ajoute les points avec des heures réparties sur ce temps (`ajoute: true`, `vitesseMs` constante, distance du fichier décalée) ; résumé recalculé (`champsRognage(…, { ajoutDebut, ajoutFin })`, départ avancé, calories au prorata sans plafond). Raccourcir et rallonger se combinent (le morceau se raccorde au départ / à l'arrivée choisis). Note du détail « Rallongée à la main de X km (durée à V km/h) ». « Revenir à l'activité complète » retire tout. Sauvegarde : les points ajoutés entrent dans `signatureAnnee`. Tests : test-rognage.mjs, test-strava-navigateur.cjs (une sortie passée en marche le temps du test, point ajouté au faux BRouter, enregistrement, relecture, retour). Non vérifié sur le Xiaomi : toucher la carte au doigt, vraies tuiles. Les segments peuvent être retrouvés sur la partie ajoutée (heures estimées).
- **v0.39.33 (21 déc. 2026) : aperçu faux des sorties rallongées** (signalé par Cyril : le détail était juste, l'aperçu de l'accueil n'importe quoi). Cause : `traceSimplifiee` (sortie.js) gardait un point sur N ; les points ajoutés (itinéraire, espacés) étaient noyés parmi les points enregistrés à la seconde, la partie ajoutée coupait tout droit (3 points sur 39 gardés, 300 m d'écart dans l'essai). Avec des points `ajoute`, le choix se fait selon la distance (`selonDistance`). Les sorties déjà rallongées sont refaites au démarrage (`refaireApercusRallonges`, `rognage.versionApercu` = `VERSION_APERCU` 2). Les parcours tracés à la main (saisie) utilisent toujours « un sur N » sur l'itinéraire seul (points réguliers, pas de problème vu).
- **v0.41.0 (30 déc. 2026) : suivi du poids** (0.40.0 sauté : numéro de la branche commerciale), demande de Cyril (« fais tous les points » sur 8 idées proposées). Pesées datées, une par jour, réglage `pesees` [{j: 'AAAA-MM-JJ', kg}] (`js/poids.js` sans navigateur, `js/poids-ui.js`), dans la sauvegarde avec `rappelPoids` {actif, reporteLe}. Partout : **moyenne des 7 jours** qui finissent à la pesée ; `poidsA` = ligne droite entre deux pesées, la première avant, la dernière après. `poidsKg` (Profil) suit la dernière pesée (et le poids du pilote des pneus s'il était égal) ; le changer dans Profil ajoute une pesée du jour. **Accueil** : carte « Poids » en fin de bandeau d'objectifs (toucher = fenêtre « Me peser », − / + 100 g, date) et rappel hebdomadaire facultatif (à l'ouverture de l'appli seulement, pas de notification Android). **Progrès**, bloc « Poids » : vues Poids / W/kg / Entraînement (poids au-dessus, temps, D+ ou km avec le chien en barres dessous, mêmes dates), 3 mois / 1 an / Tout, « Gain en montée » (`gainMontee` : puissance retrouvée depuis le record des 3 plus longues montées, puis temps avec −1 / 2 / 5 / 10 kg ; ≈ 0,9 % par kg à 7 %), liste des pesées avec suppression. W/kg avant la première pesée : pointillé (poids supposé). **Objectif « Poids »** (groupe Santé) : `avancementPoids` (stats.js), part = chemin fait depuis le poids du début de période, à perdre ou à prendre ; `avancementObjectif` renvoie maintenant `atteint`, `partAttendue`, `tolerance`. **Poids de l'époque** : W/kg des records, puissances et segments (`poidsDe`), puissance estimée au demi-kilo (`poidsEstimation`, recalcul en arrière-plan ; une pesée pendant un calcul relance une passe). **Récapitulatif** : écran poids (≥ 2 pesées à comparer). Événement `goatout:poids` après chaque pesée (app.js). Tests : `TZ=Europe/Paris node tests/test-poids.mjs`, `node tests/test-poids-navigateur.cjs`. Balance connectée : pas fait (modèle inconnu).
- **v0.42.0 (30 déc. 2026) : 20 styles animés au choix**, demande de Cyril (« toutes les coder dans l'appli pour que je change quand cela me dit », « le maximum d'animation »), d'après les 20 planches proposées (Cockpit, Verre, Mosaïque, Néon, Carbone et or, Compteur, Relief, Paddock, Titane, Plan technique, Radar, Hologramme, Liquide, Orbite, Tableau des départs, La route, Particules, Cinétique, Pulsation, Circuit imprimé). **Style d'origine par défaut et inchangé** (aucun attribut, aucun tableau). Choix : bouton 🎨 en haut de l'appli ou Profil → Apparence ; vignettes dessinées avec ses données ; appliqué tout de suite (ouverture en cercle depuis le doigt). Réglages `styleAppli`, `animations` (maximum / douces / aucune), `scenesVisibles`, `styleVu`, `sceneProfil` (relief et puissance de la dernière sortie, relus une fois) ; les deux premiers sont dans la sauvegarde. Chaque style : couleurs, 2 polices (47 fichiers woff2 dans `fonts/`, licences `LICENSE-OFL-styles.txt`), fond vivant, forme des blocs, **tableau animé** en haut de l'accueil, de Progrès et sous la carte d'une sortie (relié au curseur des courbes et à la 3D dans les deux sens ; le doigt parcourt la sortie), arrivée des blocs, compteurs, transition de page, onde au toucher. Règles gardées : cartes toujours claires, anneaux vert / rouge / or et bleu, liste légère. Batterie : pas de dessin hors écran, pause après 1 min sans toucher, 60 images/s au plus, finesse réduite après deux mesures lentes puis fond arrêté (`data-lent`) ; ombres et textures fixes gardées en mémoire (`couche`, `fondFlou` : ne pas remettre de `shadowBlur` à chaque image). « Supprimer les animations » d'Android coupe tout. Nouveau style : une ligne dans styles.js, trois tableaux, un bloc dans styles.css. Mesuré dans Chromium : 52 à 62 images/s (sans carte graphique ; 18 à 61 avec un processeur 4 fois plus lent). **Non vérifié sur le Xiaomi** : fluidité réelle, batterie.
- **v0.43.0 (31 déc. 2026) : chaque bloc de données animé, avec un point pour l'allumer**, demande de Cyril (« des annim sur l'intégralité des pages de données. Avec des coches en point devant chacunes »). Point rond (`.point-anim`, role checkbox, zone de 44 px) devant le titre de chaque bloc qui a des données (Progrès, détail d'une sortie, segment, Profil, Tracés) : creux = éteint, vert qui bat = allumé ; ligne « Animer toute la page » en haut ; « Animer tous les blocs / Aucun » dans 🎨. **Éteint au départ**, dans tous les styles (celui d'origine compris). Réglage `animBlocs` ({ 'page:progres': true, 'progres/bilan': false }, dans la sauvegarde). Les points sont posés tout seuls : un bloc nouveau dont le graphique est dans `EFFETS` (anim-blocs.js) a son point sans rien écrire d'autre. Effets : comète sur les courbes avec la vraie valeur affichée (faux `pointermove` marqué `lecture`), balle qui saute de barre en barre, anneaux, zones, lignes de tableau, chiffres qui remontent, grille des vitesses rejouée, nuage, muscles, parcours refait sur la carte. **Règle : aucune donnée modifiée** (toile `.anim-toile` posée dessus ; textes et curseurs remis à la fin, gardés par zone et non par graphique). Le doigt a la priorité (pause 10 s, 30 s sur les courbes d'une sortie). Niveaux : Maximum = en boucle, Douces = une fois toutes les ~15 s de repos, Aucune = rien. Seuls les blocs à l'écran tournent ; repos après 1 min sans toucher ; une image sur deux si le téléphone peine. Liste d'accueil sans points, exprès (rester légère). Non vérifié sur le Xiaomi : fluidité, batterie.
- **v0.40.0 mise de côté (12 nov. 2026)**, demande de Cyril : « revenir à la version précédente, je la commercialiserai après une période de test ». La base commerciale (licence hors ligne, fond IGN, informations légales, relais météo, COMMERCIALISATION.md) n'est PAS dans `main` : elle est gardée sur la branche `claude/commercialisation-v0.40.0` (commit bb037c7). L'appli reste en v0.39.4. Reprise : fusionner / reprendre cette branche. Avancée du 11 nov. : nom GOATout sans marque en France (INPI) ; « GOAT Outdoor » n'existe qu'aux États-Unis (classes 12, 18, 20, 21) ; goatout.com pris mais sans site ; goatout.fr et goatout.app libres ; Cyril est salarié (STMicroelectronics) : vérifier la clause d'exclusivité avant la micro-entreprise.
- **Commercialisation (discutée le 11 nov. 2026, rien de codé)** : décision de Cyril : **garder
  Open-Meteo** (pas MET Norway). Comparaison faite le 11 nov. sur 4 lieux (Grenoble, Villard-de-Lans,
  Col de Porte, Valence) : MET Norway cohérent (température à 0,7–2,3 °C près sur 48 h, pluie d'accord
  83–100 % des heures, vent proche en plaine, écarts en montagne) mais **pas de probabilité de pluie
  en France** et horaire seulement ~65 h (puis par 6 h). Open-Meteo commercial : 29 $ / mois pour
  1 million d'appels, 99 $ / mois pour 5 millions (annonce de leur blog, page des tarifs non lue) ;
  l'appli envoie ~30 points par prévision. **L'API gratuite est interdite dès le premier usage
  commercial** : prendre l'abonnement à la première vente, pas après 3 000. Autres pistes gratuites
  évoquées : Cloudflare Pages (hébergement commercial gratuit, GitHub Pages l'interdit),
  OpenFreeMap (fonds de carte vectoriels, gros chantier), OpenRouteService (2 000 itinéraires / jour,
  usage commercial à confirmer). Environnement de Claude « New-strava » créé le 11 nov. 2026 : autorise
  api.open-meteo.com et api.met.no.
- **Vélo Coach et Suivi-direct (lus le 6 nov. 2026, sans rien modifier)** :
  Vélo Coach = appli Android Flutter en direct (BLE capteur de puissance /
  cardio / cadence, GPS, météo ; alertes manger / boire / puissance en montée
  en notification ≤ 40 caractères relayée sur le BiNavi et à la voix). Étape 1
  (moteur Dart, 88 tests) faite, étapes 2 à 6 à faire. Suivi-direct (Flutter +
  Firebase + page web) prévoit d'être fusionné dans Vélo Coach. Conseil donné à
  Cyril : Vélo Coach + Suivi-direct ensemble pour pendant la sortie (une appli
  web ne garde ni le Bluetooth ni le GPS écran éteint) ; « Mes sorties » reste
  l'appli d'avant / après, reliée par des fichiers (FTP, poids, GPX du tracé ->
  coach ; journal de sortie -> Mes sorties). En attente de sa réponse.
- **Liste des tâches à faire (demandée par Cyril le 4 nov. 2026), dans
  l'ordre, après l'étape 4 (création de parcours GPX)** — ne rien
  commencer sans son accord :
  (Synchro Zepp pour la musculation : RETIRÉE le 4 nov. 2026 à la demande
  de Cyril, il ramènera ses séances de musculation à la main, **en
  important un fichier exporté depuis Zepp**. Format à vérifier sur un
  exemple fourni par Cyril avant de coder : export d'une séance (partage
  depuis l'appli Zepp) ou export du compte Zepp (zip de CSV) ; ne pas
  supposer le format.)
  1. **Choix des muscles avec un mannequin**, identique à l'appli de Cyril
     `cyrilboisset-glitch/Musculation-appli` (reprendre, ne pas modifier
     ce dépôt).
  2. **Synchro des activités de l'appli « faux Zwift »**
     (`cyrilboisset-glitch/Zwift`) : voir comment elle enregistre ses
     séances (FIT, GPX…). Ne jamais modifier le dépôt Zwift.
  3. **Changer la nature d'une activité : FAIT le 16 déc. 2026** (v0.39.26).
  4. **Conseil de sens et d'heure selon le vent : FAIT le 5 nov. 2026**
     (v0.12.0, demandé par Cyril : « merge l'appli sens du vent ») dans
     l'onglet Tracés. Moteur d'Appli-vent traduit dans `js/vent.js`
     (Open-Meteo sans clé, ~30 points du tracé envoyés ; 70 % du vent à
     10 m ; sens = vent dans le dos sur le dernier tiers, égalité < 1,5 km/h
     -> ensemble ; puissance +30 % en montée, roue libre à -6 %, 50 km/h
     maxi, densité de l'air) ; jour (7 jours), départs de 6 h à 20 h,
     meilleure heure = plus courte avec le vent parmi celles sans pluie
     probable (< 50 %) ; « mettre le tracé dans ce sens » (inverse la
     géométrie sans recalcul) ; case « Couleurs du vent » sur la 3D
     (`vue3d.colorer`, rouge face -> gris travers -> bleu dos). Open-Meteo
     injoignable depuis l'environnement de Claude : testé avec une fausse
     réponse. Reste à faire de la tâche : la bibliothèque de traces GPX
     (import de GPX existants), températures / tenue d'Appli-vent non reprises.
  5. **Fusion de Cycling Coach** (`cyrilboisset-glitch/Velo-coach`) et
     **envoi du suivi GPS en direct** pendant la sortie (pas un rapport).
     Lien probable avec le projet Suivi-direct (appli Flutter + page web
     pour la femme de Cyril). Limite : une appli web n'envoie plus la
     position écran éteint sur Android ; l'envoi fiable reste dans
     l'appli Flutter. À préciser avec Cyril : qui suit, d'où part la
     position.
  6. **Segments en 3D** : afficher les segments sur la vue 3D (début et
     fin marqués sur le ruban, segment choisi mis en valeur, cadrage et
     survol du segment, comme l'examen détaillé de Parcours 3D).
- **Lire les sorties directement sur le BiNavi** (sans Gadgetbridge ni
  zip) : possible via Web Bluetooth (Chrome Android), en transposant le
  protocole iGPSport décodé par Gadgetbridge (code libre, AGPL ; dépôt
  sur codeberg.org, inaccessible depuis l'environnement de Claude).
  Limites : une seule appli connectée au compteur à la fois, choix du
  compteur dans une liste à chaque synchro (reconnexion auto seulement
  via `chrome://flags`), tests uniquement avec le compteur de Cyril.
  Conseillé comme « étape 6 », après les étapes 2 à 4.
- **FTP** : 236 W par défaut dans l'appli (valeur du compteur) ; Cyril
  peut la changer ou l'estimer dans Réglages.

Montre **Amazfit Active 3 Premium** (étape 5) : « Highly supported » par
Gadgetbridge, mais l'appairage demande une clé d'authentification
récupérée via l'appli Zepp (procédure « Huami/Xiaomi server pairing »).

Projet voisin : **Suivi-direct** (suivi en direct pour la femme de
Cyril, appli Flutter + page web), dépôt séparé.

## Méthode de travail (demandée par Cyril)

Mise en ligne : Cyril a demandé le 21 déc. 2026 de **fusionner moi-même** dans `main` une fois les tests passés (« je n'ai qu'à appuyer sur mettre à jour »).
Avancer **étape par étape** et montrer chaque étape avant la suivante.
Réponses directes et pratiques. **Vérifier les chiffres** (watts,
temps, distances) et les termes techniques avant de les affirmer : Cyril
a déjà relevé des erreurs de ce type.

## Mise en ligne : en cas de souci

Si le téléphone ne se met pas à jour après une fusion, vérifier la mise en
ligne : `https://api.github.com/repos/cyrilboisset-glitch/New-strava/actions/runs?per_page=3`
(« pages build and deployment »). Le 4 nov. 2026, l'étape « Deploy to
GitHub Pages » a échoué côté GitHub (« Failed to get ID Token », Request
timeout) et la relance est restée bloquée en file d'attente : une nouvelle
fusion dans `main` relance une mise en ligne complète.

## Règles du code

- Identifiants et commentaires en français, sans accents dans les
  identifiants ; textes affichés en français correct.
- Unités dans les noms : `puissanceW`, `dureeS`, `distanceM`.
- Aucune requête réseau pour les données : tout est local. Les
  bibliothèques sont copiées dans `vendor/`.
- À chaque mise en ligne : changer `VERSION` dans `sw.js` (sinon le
  téléphone garde l'ancienne version) et `VERSION_APPLI` dans `js/app.js`.
- Avant de dire que c'est fait : `node tests/test-fit.mjs` et
  `node tests/test-navigateur.cjs`, puis regarder les captures.
- Depuis l'environnement de Claude, seuls npm, pip et GitHub sont
  joignables : pas de tuiles OSM, pas de github.io, pas de codeberg. L'API
  GitHub publique répond (sans connexion, 60 requêtes/heure).
