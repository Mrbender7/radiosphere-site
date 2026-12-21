# Stations en timeout sur radiosphere.be (PC uniquement)

## Ce qui est établi

- Les quatre stations citées (Radio of Magic, DMagicWorld!, Disneyland 360, Gritty Rock Radio) répondent correctement : flux audio valide, certificat valide.
- En reproduisant ton parcours sur radiosphere.be (Rechercher, survol, clic) dans un navigateur neuf, les quatre démarrent sans erreur.
- Ton test écarte Bitdefender : la panne persiste protection désactivée.
- Je n'ai donc toujours pas reproduit le timeout. La cause exacte n'est pas confirmée ; elle est propre à ton PC ou à ton navigateur (Edge), en combinaison avec les fragilités du site listées ci-dessous.

## Défauts confirmés sur le site en ligne

1. À l'ouverture, la page se recharge toute seule plusieurs fois de suite et affiche brièvement « Something went wrong » avant de se stabiliser (erreur d'affichage au démarrage, constatée sur l'accueil et sur Rechercher).
2. Jusqu'à trois connexions vers la même station au démarrage : préchargement au survol, lecture, puis enregistrement pour le TimeBack Machine. Le préchargement n'est ni réutilisé ni fermé au clic ; il reste ouvert 15 secondes.
3. Après 15 secondes sans son, le site abandonne avec « Délai dépassé », sans nouvel essai et sans indiquer pourquoi.
4. Le son silencieux qui maintient la lecture active est bloqué par les règles de sécurité de la page.

## Étape 1 — Corrections

1. Démarrage de la page
   - Corriger l'écart entre la page pré-générée et la page affichée, pour supprimer les rechargements en boucle et l'écran d'erreur à l'ouverture.
2. Une seule connexion par station
   - Fermer le préchargement au clic et quand la souris quitte la carte.
   - Ne lancer l'enregistrement TimeBack Machine qu'une fois le son démarré.
3. Nouvel essai automatique
   - Sans son après 8 secondes, relancer une fois la connexion ; « Délai dépassé » n'apparaît qu'après deux échecs.
4. Son silencieux
   - L'autoriser dans les règles de sécurité de la page.

## Étape 2 — Diagnostic intégré

- Dans Réglages, un bouton « Tester la lecture » : il lance une station de référence, puis affiche un court rapport à copier (navigateur, version du site, état de la connexion audio, code d'erreur, nombre de connexions ouvertes).
- Le message « Délai dépassé » reprend la même information en une ligne.
- Si la panne survit aux corrections, ce rapport désignera la cause au lieu de la deviner.

## Étape 3 — Contrôles

- Test automatique : les quatre stations démarrent, une seule connexion avant le son, relance déclenchée quand le premier essai échoue.
- La page ne se recharge plus toute seule à l'ouverture, sur l'accueil et sur Rechercher.
- TimeBack Machine toujours fonctionnel sur une station qui l'autorise.
- Test final de ta part sur le PC, seul moyen de confirmer la résolution.

## Trois vérifications utiles de ton côté (facultatives, 1 minute chacune)

- Ouvrir cette adresse seule dans un nouvel onglet Edge : `https://listen.radioking.com/radio/418372/stream/471466`. Si le son ne part pas non plus, le blocage vient du PC ou du réseau, pas du site.
- Ouvrir radiosphere.be dans une fenêtre InPrivate (sans extensions ni version gardée en mémoire).
- Essayer dans un autre navigateur (Chrome ou Firefox) sur le même PC.

## Détails techniques

- `src/main.tsx` / `src/routes.tsx` : erreurs React #418/#423 en production, puis `setForceCsr()` + `location.reload()` répétés et rendu de l'ErrorBoundary ; identifier le composant fautif avec un build non minifié.
- `src/hooks/useStreamPrefetch.ts` : `cancelPrefetch` n'est appelé nulle part ; l'appeler dans `playInternal` et `onLeave`.
- `src/contexts/StreamBufferContext.tsx` : `startFetch` part dès que `currentStation` change ; le conditionner à `isPlaying`.
- `src/contexts/PlayerContext.tsx` : relance à 8 s avec remise à zéro de `src`, délai total inchangé ; capturer `networkState`, `readyState`, `error.code` et le dernier événement média pour le rapport. Test unitaire sur la règle de relance.
- `index.html` : ajouter `data:` à `media-src` pour `SILENCE_DATA_URI`.
- Aucun changement sur le récepteur Chromecast ni sur l'app Android.
