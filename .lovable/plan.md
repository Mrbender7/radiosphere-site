# Spot audio Radio Sphere à 9 minutes, reprise TimeBack Machine et carte Google Play

## Ce que j'ai vérifié avant d'écrire ce plan

- Le ZIP contient 20 spots MP3 (environ 4,4 Mo au total, 12 à 13 secondes chacun).
- Le site propose aujourd'hui 21 langues, pas 13. Tes 20 fichiers les couvrent toutes sauf le portugais du Brésil, qui n'a pas de fichier à part.
- La TimeBack Machine actuelle rejoue un extrait enregistré, puis saute d'un coup au direct quand l'extrait est fini.
- Sur mobile, chaque seconde passée en différé est décomptée du quota de 10 minutes par jour.
- Le lecteur sait déjà ignorer ses propres alarmes (relance, « Délai dépassé ») quand il joue un extrait enregistré : le spot peut passer par le même chemin sans les déclencher.

## Un point important sur la reprise

Avec la TimeBack Machine telle qu'elle est, la reprise « là où ça s'était arrêté » ne tiendrait que 13 secondes : l'extrait se termine, le lecteur saute au direct et les 13 secondes du spot sont perdues quand même, juste un peu plus tard, avec une coupure en plus. La promesse de la carte serait fausse.

Pour qu'elle soit vraie, la lecture doit rester en léger différé (environ 13 secondes de retard) de façon continue après le spot, sans saut. C'est l'étape 3 ci-dessous, et c'est la partie la plus délicate du chantier.

## Règles du spot

- Un seul spot, après 9 minutes d'écoute réelle cumulée pendant la visite (les pauses ne comptent pas, changer de station ne remet pas le compteur à zéro).
- Au maximum une fois par jour et par appareil.
- Uniquement sur le site complet, sur téléphone ou tablette Android (navigateur ou application installée depuis le site). Jamais sur ordinateur, iPhone, la version lite, ni dans les navigateurs intégrés de Facebook, Instagram ou TikTok.
- Jamais pendant une diffusion Chromecast, pendant un retour en arrière TimeBack Machine en cours, ni dans la dernière minute d'une minuterie de sommeil : le spot est alors reporté.
- La station doit jouer depuis au moins 30 secondes, pour que l'enregistrement ait de la matière.
- Bouton « J'ai déjà l'application » sur la carte : plus aucun spot sur cet appareil.
- Langue du spot : celle de l'interface. Le portugais du Brésil utilise le fichier Portuguese.

## Étapes

### 1. Les fichiers audio
- Ranger les 20 spots dans le site, renommés par code de langue, hébergés avec le site lui-même (comme la sphère et le logo, pour rester compatibles avec radiosphere.be).
- Seul le fichier de la langue de l'auditeur est téléchargé, environ une minute avant le spot. S'il ne se télécharge pas, pas de spot ce jour-là et l'écoute continue normalement.

### 2. Diffusion du spot
- Baisse rapide du volume de la station, lecture du spot, puis reprise.
- Pendant le spot, le lecteur et l'écran verrouillé affichent « Un mot de Radio Sphere » au lieu du titre de la station.
- Si l'auditeur met en pause ou change de station pendant le spot, le spot est abandonné.
- Sécurité : si le spot ne démarre pas en 3 secondes ou plante, retour immédiat au direct. Jamais de silence.

### 3. Reprise en différé continu
- À la fin du spot, la lecture repart du moment exact de l'interruption et reste ensuite en différé d'environ 13 secondes, sans saut.
- Ce différé n'est pas décompté du quota de 10 minutes par jour.
- Le bouton « Direct » de la TimeBack Machine permet de revenir au direct à tout moment.
- Si la station ou le navigateur ne le permet pas (enregistrement indisponible, format non géré), reprise directe du flux en direct.

### 4. Carte flottante
- Affichée juste après le spot, au-dessus du lecteur, jusqu'à ce que l'auditeur la ferme.
- Reprise réussie : « Avez-vous remarqué ? Votre programme a repris exactement là où il s'était interrompu, grâce à notre TimeBack Machine. Dans l'application : TimeBack Machine sans limite, Android Auto et Chromecast. »
- Reprise en direct : version sans la phrase sur la reprise, centrée sur l'application.
- Badge « Get it on Google Play » cliquable, bouton « J'ai déjà l'application », croix de fermeture.
- Textes traduits dans les 21 langues du site.

### 5. Mesure
Événements Umami : spot joué (langue, reprise en différé ou en direct), spot en échec, carte affichée, clic Google Play depuis la carte (emplacement distinct des autres badges), carte fermée, « J'ai déjà l'application ». De quoi comparer le taux de clic avant et après en deux semaines.

### 6. Mode test pour toi
Une adresse spéciale (radiosphere.be/?spot-test=1) déclenche le spot après 20 secondes et ignore la règle « une fois par jour », pour que tu puisses l'essayer sur ton téléphone sans attendre 9 minutes.

### 7. Vérifications
- Tests automatiques des règles : 9 minutes, une fois par jour, Android uniquement, refus définitif, reports, choix du fichier par langue.
- Essai dans un navigateur simulant un téléphone Android : spot, reprise en différé sans saut, carte, clic, repli sur le direct.
- Ce que je ne peux pas vérifier moi-même : l'écran verrouillé et l'écoute en arrière-plan sur un vrai téléphone Android. C'est le test à faire chez toi avec le mode test, sur une station MP3 et une station AAC.

## Points d'attention

- « Zéro pub ajoutée » : le site l'affiche à plusieurs endroits. Je ne touche pas à ces textes ; le spot est annoncé comme un mot de Radio Sphere et peut être coupé définitivement. Dis-moi si tu préfères nuancer la formule.
- Version lite : hors de ce plan, comme convenu.
- Si le différé continu se révèle instable sur un vrai téléphone, le repli est déjà prévu : reprise en direct et carte sans la phrase sur la reprise.

## Détails techniques

- Fichiers : `public/spots/spot-<lang>.mp3` (dans `public/` pour GitHub Pages ; non pré-cachés par Workbox, `media-src 'self'` les autorise déjà).
- `src/utils/promoSpot.ts` : fonctions pures `shouldPlaySpot(...)` et `spotFileForLanguage(lang)`, clés `radiosphere_spot_last_date` et `radiosphere_spot_optout` via `safeStorage` ; tests dans `src/test/promoSpot.test.ts`.
- `src/hooks/usePromoSpot.ts` (monté sous `StreamBufferProvider`) : compteur d'écoute, préchargement du spot en blob (`fetch` puis `URL.createObjectURL`), orchestration sur `globalAudio` (même élément audio, donc même session média en arrière-plan). L'URL `blob:` est déjà ignorée par le heartbeat, `stalled`, `ended` et `error` de `PlayerContext`.
- `StreamBufferContext` : nouveau mode différé continu via Media Source Extensions (`MediaSource` + `SourceBuffer` au type MIME détecté, alimenté par les chunks déjà tamponnés depuis l'instant de l'interruption puis par chaque nouveau chunk du fetch existant ; purge régulière des plages déjà lues). Garde `MediaSource.isTypeSupported(mime)` ; sinon `returnToLiveInternal()`. Drapeau `isPromoDelay` exposé pour que `TimebackMachine.tsx` n'appelle pas `trackUsage` pendant ce différé. Le rembobinage manuel existant reste inchangé.
- `PlayerContext` : exposer de quoi afficher le libellé du spot et restaurer les métadonnées MediaSession ; aucune modification du démarrage des flux (`streamStartup.ts`) ni de la règle « pas de préchargement de flux ».
- `src/components/PromoSpotCard.tsx` : carte, badge Google Play, `umamiTrack("play-store-click", { location: "spot-card" })`.
- `src/i18n/translations.ts` : nouvelles clés dans les 21 langues.
- Ni `public/lite.html`, ni les récepteurs Cast ne sont modifiés.

## Idées optionnelles (non incluses)

- Étendre le spot aux navigateurs intégrés Facebook/Instagram/TikTok sur Android.
- Sur ordinateur, une carte discrète sans spot audio après 9 minutes.
- Fichier séparé pour le portugais du Brésil si tu en enregistres un.
