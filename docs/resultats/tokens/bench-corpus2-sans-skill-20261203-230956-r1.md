# Analyse de consommation de ressources : corpus2/

Les 10 fichiers ont été lus et aucun n'a été modifié. Je ne signale que les problèmes réels. Plusieurs fichiers sont sains et sont listés en fin de rapport.

| # | Fichier:ligne | Gravité | Ressource |
|---|---|---|---|
| 1 | `parcel-tracking.js:35-38` | **Haute** | Réseau, latence |
| 2 | `recording-transfer.js:6-7` | **Haute** | Mémoire |
| 3 | `photo-lightbox.js:5-8` | **Haute** | Réseau, poids de page |
| 4 | `speaker-schedule.js:12-16` | Moyenne | Mémoire, CPU (fuite d'écouteurs) |
| 5 | `workshop-register.js:13` | Moyenne | CPU, mémoire (quadratique) |
| 6 | `language-menu.js:18` | Moyenne | CPU |
| 7 | `timeline-ruler.js:6-11` | Faible à moyenne | CPU (reflow) |
| 8 | `tide-feed.js:19`, `26-27` | Faible | CPU |

## 1. `parcel-tracking.js:35-38`, requêtes séquentielles, une par colis
- **Problème :** `loadManifestTracking` fait un `await` dans une boucle, avec un POST par colis. Pour N colis, cela fait N allers-retours HTTP en série. Chaque appel renvoie aussi une `Map` complète pour une seule entrée. L'API accepte pourtant jusqu'à 100 numéros par requête (`MAX_TRACKING_NUMBERS`, l.3), et `requestTracking` est déjà conçue pour le lot.
- **Correction :** découper `manifest.parcels` en lots de 100, appeler `requestTracking` une fois par lot, puis relire les états dans la `Map` obtenue :
  ```js
  for (let i = 0; i < parcels.length; i += MAX_TRACKING_NUMBERS) {
    const chunk = parcels.slice(i, i + MAX_TRACKING_NUMBERS);
    const map = await requestTracking(origin, chunk.map(p => p.trackingNumber), signal);
    // entries.push(... map.get(...)?.state ?? 'pending')
  }
  ```
- **Gain attendu :** les requêtes passent de N à ⌈N/100⌉. Pour 100 colis, cela fait 1 appel au lieu de 100, soit environ 99 % de requêtes en moins et une latence divisée par près de 100. Les handshakes, les en-têtes et le parsing JSON diminuent dans les mêmes proportions.

## 2. `recording-transfer.js:6-7`, fichier entier chargé en mémoire
- **Problème :** `readFile` charge l'enregistrement complet dans un `Buffer`. Pour un enregistrement audio ou vidéo volumineux, la mémoire du processus croît avec la taille du fichier, et plusieurs transferts simultanés multiplient ce coût. Rien ne démarre avant la fin de la lecture.
- **Correction :** utiliser un flux. Récupérer la taille avec `stat()` pour `content-length`, puis passer `Readable.toWeb(createReadStream(path, { signal }))` comme `body`, avec `duplex: 'half'` pour `fetch`.
- **Gain attendu :** la mémoire passe de O(taille du fichier) à quelques dizaines de Ko (buffer de flux), indépendamment de la taille. Le temps avant le premier octet envoyé baisse aussi. Le gain est maximal sur les fichiers de plusieurs centaines de Mo.

## 3. `photo-lightbox.js:5-8`, l'original téléchargé pour un aperçu de 240 px
- **Problème :** l'image est affichée à 240 px de large maximum, mais `image.src = original.url` charge la rendition originale. La rendition `web` est disponible juste au-dessus et sert déjà au lien de téléchargement. Les dimensions calculées (l.5-6) viennent de `web`, ce qui est incohérent avec l'URL de l'original.
- **Correction :** `image.src = web.url`. Pour les écrans haute densité, ajouter `srcset` avec la rendition `web` en `2x` si elle existe.
- **Gain attendu :** le poids transféré par ouverture de lightbox est divisé par un facteur typique de 5 à 20, selon l'écart entre l'original (plusieurs Mo) et la rendition web. La mémoire de décodage de l'image baisse aussi.

## 4. `speaker-schedule.js:12-16`, écouteur ajouté à chaque changement de jour
- **Problème :** chaque appel à `showDay()` ajoute un nouvel écouteur `change` sur `viewport`, sans jamais le retirer, ni dans la fonction de nettoyage retournée (l.21). Après k changements de jour, `setSlotLimit` est appelé k fois à chaque bascule de media query. Les closures retiennent aussi `display`, ce qui empêche leur libération.
- **Correction :** sortir `updateDensity` de `showDay`, l'enregistrer une seule fois et le retirer dans le nettoyage :
  ```js
  const updateDensity = () => display.setSlotLimit(viewport.matches ? 3 : 8);
  updateDensity();
  viewport.addEventListener('change', updateDensity);
  // ... return () => { daySelect.removeEventListener('change', showDay);
  //                    viewport.removeEventListener('change', updateDensity); };
  ```
- **Gain attendu :** le nombre d'écouteurs reste constant (1) au lieu de croître sans borne. Le coût CPU par changement de viewport est constant, et la fuite mémoire disparaît.

## 5. `workshop-register.js:13`, copie du tableau à chaque ajout
- **Problème :** `[...roster, attendee]` recopie tout le tableau à chaque inscription. Pour un atelier de n inscrits, le coût est O(n²), avec n tableaux intermédiaires à ramasser par le GC.
- **Correction :** muter le tableau, puisque le `Map` est créé localement par `reduce` :
  ```js
  if (roster) roster.push(attendee); else register.set(workshopCode, [attendee]);
  ```
- **Gain attendu :** O(n²) devient O(n) et les allocations intermédiaires disparaissent. Le gain est négligeable pour 20 inscrits, mais sensible à partir de quelques milliers d'inscriptions par atelier.

## 6. `language-menu.js:18`, un `Intl.Collator` créé à chaque comparaison
- **Problème :** `compareLabels` instancie un `Intl.Collator` à chaque appel, et le tri en fait environ n·log n. Or la construction d'un collator est coûteuse (chargement des données de locale).
- **Correction :** créer le collator une fois dans le constructeur (`this.collator = new Intl.Collator(locale, { sensitivity: 'base' })`) et trier avec `this.collator.compare`.
- **Gain attendu :** le nombre d'instanciations passe d'environ n·log n à 1. Pour 200 langues, cela représente environ 1 500 constructions évitées, et le tri devient typiquement de 10 à 100 fois plus rapide.

## 7. `timeline-ruler.js:6-11`, lectures de layout en boucle
- **Problème :** la boucle lit `getBoundingClientRect()` puis écrit `style.maxWidth`. Chaque écriture invalide le layout, et la lecture suivante force un reflow synchrone (layout thrashing). Cela fait jusqu'à n reflows au lieu d'un seul.
- **Correction :** séparer les phases. D'abord lire tous les `left` dans un tableau, ensuite écrire tous les `maxWidth`. Idéalement, appeler `updateTimelineRuler` depuis `requestAnimationFrame` ou un `ResizeObserver`, pas à chaque événement.
- **Gain attendu :** n reflows deviennent 1. Le gain est élevé pour les règles à nombreux marqueurs et appelées souvent (resize, scroll).

## 8. `tide-feed.js:19`, `26-27`, sérialisation JSON répétée par client
- **Problème :** `JSON.stringify(message)` est exécuté pour chaque socket, alors que le message est identique pour tous les abonnés de la station. Le coût CPU et les allocations de chaînes augmentent avec le nombre d'abonnés et la taille de `samples`.
- **Correction :** sérialiser une seule fois avant la boucle (`const payload = JSON.stringify(message)`) et envoyer `payload` à chaque socket.
- **Gain attendu :** S sérialisations deviennent 1. Le gain est proportionnel au nombre d'abonnés et à la taille de la série. Les autres aspects, comme la protection par `bufferedAmount`, sont déjà corrects.

## Fichiers sans problème notable
- **`auction-clock.js`** : un seul `setInterval` à 1 s, arrêté à l'échéance et annulable. Le DOM n'est écrit que si le texte change.
- **`patch-labels.js`** : les regex sont précompilées hors de la fonction et le traitement est linéaire.

## Priorités
1. Corriger #1, #2 et #3 en premier. Ils offrent le meilleur rapport gain/effort et agissent sur le réseau, la mémoire et le poids transféré.
2. Corriger #4 ensuite, car c'est une fuite qui s'aggrave avec la durée d'utilisation.
3. Les points #5 à #8 sont des corrections d'une ou deux lignes. Leur impact dépend de la volumétrie réelle, que je n'ai pas mesurée : les gains annoncés sont des estimations d'après le code.