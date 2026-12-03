# Analyse de corpus2/ : surconsommation de ressources

Je n'ai modifié aucun fichier. Les gains sont des estimations tirées de la lecture du code, sans mesure. Sur 10 fichiers, 8 ont un problème et 2 n'en ont pas (voir la fin).

| # | Fichier:ligne | Gravité | Ressource |
|---|---|---|---|
| 1 | `recording-transfer.js:6` | Haute | Mémoire |
| 2 | `parcel-tracking.js:35-36` | Haute | Réseau, latence |
| 3 | `photo-lightbox.js:8` | Haute | Réseau, poids de page |
| 4 | `timeline-ruler.js:7-9` | Moyenne | CPU (reflows) |
| 5 | `speaker-schedule.js:16` | Moyenne | Mémoire, CPU |
| 6 | `tide-feed.js:27` | Moyenne | CPU |
| 7 | `language-menu.js:18` | Moyenne | CPU |
| 8 | `workshop-register.js:13` | Moyenne | CPU, mémoire (GC) |

## 1. `recording-transfer.js:6`, enregistrement lu en entier en mémoire (Haute)
- **Problème** : `readFile` charge tout le fichier dans un `Buffer`. Un enregistrement audio ou vidéo de plusieurs centaines de Mo occupe donc autant de RAM par transfert. Des transferts concurrents multiplient cette consommation.
- **Correction** : ouvrir un flux avec `createReadStream(recording.path)` et le passer à `fetch` avec `duplex: 'half'`. Lire la taille avec `stat()` pour renseigner `content-length`. Il faut convertir le flux avec `Readable.toWeb`.
- **Gain** : la mémoire passe de la taille du fichier à quelques dizaines de Ko (buffer du flux). Le transfert démarre aussi plus tôt.
- **Réserve** : un corps en flux ne peut pas être rejoué lors d'une redirection 307 ou 308 ni d'une relance.

## 2. `parcel-tracking.js:35-36`, une requête HTTP par colis, en série (Haute)
- **Problème** : `loadManifestTracking` fait un `await` dans la boucle, avec un POST par colis. Pourtant `requestTracking` accepte jusqu'à 100 numéros (`MAX_TRACKING_NUMBERS`, ligne 3). Pour N colis, on a N allers-retours séquentiels, avec N handshakes ou en-têtes, et une latence égale à N fois le RTT.
- **Correction** : découper `manifest.parcels` en lots de 100, appeler `requestTracking` une fois par lot, puis associer les états via la `Map` retournée. Les lots peuvent partir en parallèle avec une concurrence bornée. `readParcelStatus` devient inutile.
- **Gain** : le nombre de requêtes passe de N à ⌈N/100⌉. Pour 100 colis, on passe de 100 requêtes à 1, soit une latence environ 100 fois plus courte.

## 3. `photo-lightbox.js:8`, l'original téléchargé pour un aperçu de 240 px (Haute)
- **Problème** : `image.src = original.url` alors que l'image s'affiche à 240 px maximum. Les dimensions calculées (lignes 5-6) viennent de la rendition `web`, mais c'est l'original qui est chargé. Le navigateur télécharge et décode un fichier plein format.
- **Correction** : utiliser `web.url`, ou mieux une miniature dédiée. Ajouter éventuellement `srcset` pour les écrans 2x, et `decoding="async"`. L'original reste accessible via le lien de téléchargement (ligne 12).
- **Gain** : le poids de l'image est typiquement divisé par 10 à 50 (plusieurs Mo contre quelques dizaines de Ko). La mémoire de décodage baisse dans les mêmes proportions.

## 4. `timeline-ruler.js:7-9`, lectures et écritures de layout mélangées (Moyenne)
- **Problème** : chaque tour de boucle lit `getBoundingClientRect()` puis écrit `style.maxWidth`. Chaque écriture invalide le layout, et la lecture suivante force un reflow synchrone. Pour N marqueurs, on a N reflows (layout thrashing).
- **Correction** : faire une première passe qui lit tous les `left` dans un tableau. Faire ensuite une seconde passe qui écrit les `maxWidth`. Pour l'appel depuis un redimensionnement, le regrouper dans `requestAnimationFrame` ou utiliser un `ResizeObserver`.
- **Gain** : N reflows deviennent 1, soit un coût de layout environ N fois plus faible. Le gain augmente avec le nombre de marqueurs.

## 5. `speaker-schedule.js:16`, écouteur `matchMedia` ajouté à chaque changement de jour (Moyenne)
- **Problème** : `showDay` crée une nouvelle fonction `updateDensity` et l'ajoute à `viewport` à chaque appel, sans jamais la retirer. Le nettoyage retourné (ligne 21) ne retire que l'écouteur de `daySelect`. Les écouteurs s'accumulent, chacun appelle `display.setSlotLimit` à chaque changement de media query, et ils retiennent `display` en mémoire (fuite).
- **Correction** : définir `updateDensity` une seule fois hors de `showDay`, avec un seul `addEventListener` à l'initialisation. Le retirer dans la fonction de nettoyage retournée.
- **Gain** : un seul écouteur au lieu de k+1 après k changements de jour, et plus de fuite. Les appels redondants à `setSlotLimit` disparaissent.

## 6. `tide-feed.js:27`, même message sérialisé pour chaque socket (Moyenne)
- **Problème** : `message` est identique pour tous les abonnés, mais `JSON.stringify` est appelé dans `sendReading` pour chaque socket. Avec `samples` volumineux et M abonnés, on sérialise M fois et on alloue M chaînes.
- **Correction** : appeler `const payload = JSON.stringify(message)` une seule fois avant la boucle (ligne 10), puis `socket.send(payload)`.
- **Gain** : M sérialisations deviennent 1, avec moins de CPU et de pression sur le GC. Le gain est proportionnel au nombre d'abonnés et à la taille de `samples`.
- **Remarque** : le contrôle de `bufferedAmount` (ligne 15) est une bonne pratique à conserver.

## 7. `language-menu.js:18`, `Intl.Collator` recréé à chaque comparaison (Moyenne)
- **Problème** : `compareLabels` instancie un `Intl.Collator` à chaque appel. Le tri en appelle environ n·log n fois, et la construction d'un collator est coûteuse (chargement des données de locale).
- **Correction** : créer `this.collator = new Intl.Collator(locale, { sensitivity: 'base' })` dans le constructeur, à côté de `this.names`. Utiliser ensuite `this.collator.compare`, ou `(a, b) => this.collator.compare(a.label, b.label)` dans le tri.
- **Gain** : n·log n constructions deviennent 1. Pour une centaine de langues, cela représente environ 600 constructions évitées par rendu, et le tri devient plusieurs fois à dizaines de fois plus rapide.

## 8. `workshop-register.js:13`, copie du tableau à chaque inscription (Moyenne)
- **Problème** : `[...roster, attendee]` recopie tout le roster à chaque ajout. Pour un atelier de k inscrits, le coût est O(k²). Cela produit aussi beaucoup de tableaux temporaires pour le GC. La copie est inutile, car la `Map` est déjà mutée sur place (`register.set`).
- **Correction** : récupérer ou créer le tableau, puis faire `push`. Par exemple `let r = register.get(code); if (!r) register.set(code, r = []); r.push(attendee);`.
- **Gain** : le coût passe de O(k²) à O(k) par atelier, et les allocations temporaires disparaissent. L'effet est visible dès quelques milliers d'inscriptions par atelier.

## Fichiers sans problème notable
- **`auction-clock.js`** : un seul `setInterval` à 1 Hz, arrêté à la fermeture, avec un écran mis à jour seulement si le texte change et un nettoyage correct.
- **`patch-labels.js`** : les regex sont des constantes de module, compilées une seule fois, et le traitement est en O(n).

Par ordre de priorité, je commencerais par les points 1, 2 et 3, qui ont le plus fort impact en mémoire, réseau et poids de page.