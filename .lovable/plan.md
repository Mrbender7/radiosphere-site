# Stations en timeout sur radiosphere.be (PC avec Bitdefender)

## Ce que j'ai vérifié

- Les quatre stations citées (Radio of Magic, DMagicWorld!, Disneyland 360, Gritty Rock Radio) répondent correctement : flux audio valide, certificat valide, démarrage en 0,2 à 4 secondes.
- Lues depuis radiosphere.be dans un navigateur sans antivirus, elles démarrent toutes, même avec plusieurs connexions en parallèle.
- La panne n'apparaît que sur ton PC avec Bitdefender, pas sur téléphone ni dans l'app Android.

Conclusion : les stations et le site ne sont pas en panne. Je n'ai pas pu reproduire le timeout, donc la cause exacte reste à confirmer sur ton PC. La piste la plus probable est le filtrage web de Bitdefender, qui supporte mal la façon dont le site ouvre les flux.

## Ce que j'ai trouvé dans le site et qui fragilise la lecture

1. Jusqu'à trois connexions vers la même station au démarrage : le préchargement au survol de la carte, la lecture elle-même, puis l'enregistrement pour le TimeBack Machine. Le préchargement n'est jamais réutilisé ni fermé au clic : il reste ouvert 15 secondes pour rien.
2. Après 15 secondes sans son, le site abandonne et affiche « timeout » sans nouvel essai.
3. La page d'accueil en ligne se recharge toute seule quelques secondes après l'ouverture (erreur d'affichage au démarrage). Un clic sur une station juste avant ce rechargement est perdu.
4. Le petit son silencieux qui maintient la lecture active est bloqué par les règles de sécurité de la page.

## Étape 1 — Vérification sur ton PC (2 minutes, avant toute modification)

- Dans Bitdefender, désactiver 1 minute « Prévention des menaces en ligne », recharger radiosphere.be et lancer Radio of Magic.
- Si la station démarre : Bitdefender est confirmé, et les corrections ci-dessous visent à ce que le site fonctionne sans y toucher.
- Si elle ne démarre toujours pas : me le dire, je chercherai ailleurs (extension du navigateur, version du site gardée en mémoire) avant de modifier quoi que ce soit.

## Étape 2 — Corrections

1. Une seule connexion au démarrage
   - Fermer le préchargement dès qu'on clique sur une station, et le fermer aussi quand la souris quitte la carte.
   - Ne lancer l'enregistrement TimeBack Machine qu'une fois le son réellement démarré.
2. Nouvel essai automatique
   - Si rien n'arrive après 8 secondes, relancer une fois la connexion avant d'afficher l'erreur ; le message « timeout » n'apparaît qu'après deux échecs.
3. Rechargement au démarrage
   - Trouver l'élément de la page d'accueil qui diffère entre la version pré-générée et la version affichée, et le corriger pour supprimer le rechargement automatique.
4. Son silencieux
   - Autoriser ce son dans les règles de sécurité de la page.

## Étape 3 — Contrôles après correction

- Test automatique : les quatre stations démarrent, une seule connexion ouverte avant le son, nouvel essai déclenché quand le premier échoue.
- Vérification que la page d'accueil ne se recharge plus toute seule.
- TimeBack Machine toujours fonctionnel sur une station qui l'autorise.
- Test final de ta part sur le PC avec Bitdefender actif, seul moyen de confirmer la résolution.

## Détails techniques

- `src/hooks/useStreamPrefetch.ts` : `cancelPrefetch` existe mais n'est appelé nulle part ; l'appeler dans `playInternal` et dans `onLeave`.
- `src/contexts/StreamBufferContext.tsx` : `startFetch` part dès que `currentStation` change ; le conditionner à `isPlaying`.
- `src/contexts/PlayerContext.tsx` (lecture locale) : délai unique de 15 s sans relance ; ajouter une relance à 8 s avec remise à zéro de `src`, délai total inchangé. Ajouter un test pour cette règle.
- `src/main.tsx` : erreurs React #418/#423 constatées en ligne sur `/`, suivies de `setForceCsr()` + `location.reload()`.
- `index.html` : `media-src 'self' blob: https: http:` à compléter par `data:` pour `SILENCE_DATA_URI`.
- Aucun changement sur le récepteur Chromecast ni sur l'app Android.
