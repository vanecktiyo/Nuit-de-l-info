# Analyse de `corpus2/` : surconsommation de ressources

J'ai lu les 10 fichiers et je n'ai rien modifié. Sept présentent un problème. `auction-clock.js` et `patch-labels.js` n'en présentent aucun.

| # | Fichier:ligne | Gravité | Ressource |
|---|---|---|---|
| 1 | `recording-transfer.js:6` | Haute | Mémoire |
| 2 | `parcel-tracking.js:35-36` | Haute | Réseau, latence |
| 3 | `photo-lightbox.js:8` | Haute | Poids de page, réseau |
| 4 | `timeline-ruler.js:6-10` | Moyenne | CPU (reflows) |
| 5 | `speaker-schedule.js:16` | Moyenne | Mémoire, CPU |
| 6 | `tide-feed.js:27` | Moyenne | CPU |
| 7 | `language-menu.js:18` | Moyenne | CPU |
| 8 | `workshop-register.js:13` | Moyenne | CPU, mémoire (GC) |

## 1. `recording-transfer.js:6` : fichier lu entièrement en mémoire
- **Problème :** `readFile(recording.path)` charge tout l'enregistrement dans un `Buffer` avant l'envoi. La consommation mémoire est proportionnelle à la taille du fichier, et plusieurs transferts en parallèle se cumulent.
- **Correction :** utiliser `stat()` pour obtenir `content-length`, puis envoyer un flux : `Readable.toWeb(createReadStream(path, { signal }))` comme `body`, avec `duplex: 'half'` dans les options de `fetch`.
- **Gain attendu :** mémoire quasi constante (quelques dizaines de Ko de tampon au lieu de la taille du fichier), et l'envoi démarre plus tôt. Pour un fichier de 500 Mo, on économise environ 500 Mo de RAM par transfert.

## 2. `parcel-tracking.js:35-36` : une requête HTTP par colis, en séquence
- **Problème :** `loadManifestTracking` appelle `readParcelStatus` dans un `for … await`, donc N allers-retours réseau sérialisés. Pourtant `requestTracking` accepte jusqu'à 100 numéros par appel (ligne 3).
- **Correction :** découper `manifest.parcels` en lots de 100 numéros, appeler `requestTracking` une fois par lot, éventuellement avec `Promise.all` limité en concurrence. Fusionner ensuite les `Map` et utiliser `?.state ?? 'pending'`.
- **Gain attendu :** pour 100 colis, on passe de 100 requêtes à 1, soit environ 99 % de requêtes en moins. La latence passe de N × RTT à environ 1 × RTT. La charge sur l'API du transporteur, les en-têtes et les handshakes diminuent aussi.

## 3. `photo-lightbox.js:8` : l'original est chargé pour un aperçu de 240 px
- **Problème :** `image.src = original.url` alors que l'aperçu est affiché à 240 px maximum (ligne 5). Les dimensions calculées viennent de la rendition `web`, ce qui est incohérent avec l'URL chargée. Le navigateur télécharge et décode l'image pleine résolution.
- **Correction :** utiliser `image.src = web.url`. L'original reste accessible uniquement via le lien de téléchargement (ligne 12). Ajouter `image.decoding = 'async'`. On peut aussi fournir un `srcset` pour les écrans à forte densité.
- **Gain attendu :** poids transféré réduit typiquement de 80 à 95 % (quelques Mo contre quelques dizaines de Ko), avec moins de mémoire de décodage et un affichage plus rapide.

## 4. `timeline-ruler.js:6-10` : alternance lecture/écriture du layout
- **Problème :** à chaque itération, `getBoundingClientRect()` (lecture) suit un `style.maxWidth = …` (écriture) de l'itération précédente. Le navigateur doit donc recalculer le layout à chaque tour, soit N reflows synchrones.
- **Correction :** séparer en deux phases. D'abord lire tous les `left` dans un tableau, puis calculer et écrire tous les `maxWidth`. Appeler la fonction depuis `requestAnimationFrame` ou un `ResizeObserver` si elle est déclenchée au redimensionnement.
- **Gain attendu :** N reflows ramenés à 1. Le gain croît avec le nombre de marqueurs : de l'ordre de ×N sur le temps de layout pour une règle de 50 marqueurs ou plus.

## 5. `speaker-schedule.js:16` : écouteur ajouté à chaque changement de jour
- **Problème :** `showDay` crée un nouvel `updateDensity` et ajoute un écouteur `change` sur `viewport` à chaque appel, sans jamais le retirer. Chaque changement de jour en ajoute un, et ils s'accumulent avec leurs fermetures (qui retiennent chacune `day`). Au passage en mobile, tous s'exécutent. La fonction de nettoyage retournée (ligne 21) ne retire pas ces écouteurs.
- **Correction :** définir `updateDensity` une seule fois hors de `showDay` et l'enregistrer une seule fois. Dans la fonction de nettoyage retournée, retirer aussi `viewport.removeEventListener('change', updateDensity)`.
- **Gain attendu :** nombre d'écouteurs constant (1 au lieu de k après k changements de jour). Cela supprime la fuite mémoire et les appels redondants à `setSlotLimit`.

## 6. `tide-feed.js:27` : sérialisation JSON répétée par destinataire
- **Problème :** le message est identique pour tous les abonnés, mais `sendReading` fait `JSON.stringify(message)` pour chaque socket. Les `samples` peuvent être volumineux, donc le coût CPU et les allocations sont multipliés par le nombre d'abonnés.
- **Correction :** faire `const payload = JSON.stringify(message)` une seule fois dans `publishTideReading`, avant la boucle, et passer la chaîne à `socket.send(payload)`.
- **Gain attendu :** M sérialisations ramenées à 1 pour M abonnés. Pour 1 000 clients, cela représente environ 99,9 % de CPU de sérialisation et d'allocations en moins.

## 7. `language-menu.js:18` : `Intl.Collator` recréé à chaque comparaison
- **Problème :** `compareLabels` instancie un `Intl.Collator` à chaque appel. Le tri en appelle environ n·log n, et la construction d'un collator est coûteuse (chargement des données de locale).
- **Correction :** créer `this.collator = new Intl.Collator(locale, { sensitivity: 'base' })` dans le constructeur et l'utiliser dans `compareLabels`. Ou bien `options.sort((a, b) => this.collator.compare(a.label, b.label))`.
- **Gain attendu :** environ n·log n constructions ramenées à 1. Sur une liste de 200 langues (≈1 500 comparaisons), le tri est typiquement 10 à 50 fois plus rapide, avec moins de pression sur le GC.

## 8. `workshop-register.js:13` : copie du tableau à chaque inscription
- **Problème :** `[...roster, attendee]` recopie toute la liste existante pour chaque inscription confirmée, ce qui donne une complexité quadratique O(k²) par atelier. Cela produit aussi beaucoup de tableaux intermédiaires pour le GC.
- **Correction :** `if (roster) roster.push(attendee); else register.set(workshopCode, [attendee]);`. L'accumulateur `Map` est déjà muté, donc la mutation est sûre ici.
- **Gain attendu :** O(k²) ramené à O(k), sans allocation intermédiaire. Pour un atelier de 5 000 inscrits, cela représente environ 12 millions de copies d'éléments évitées.

## Sans problème notable
- **`auction-clock.js` :** un seul intervalle d'une seconde, arrêté à la fin, avec nettoyage exposé et écriture DOM conditionnelle.
- **`patch-labels.js` :** les regex sont hoistées en constantes, et le traitement est linéaire.

## Priorités de correction
1. Les points 1, 2 et 3 : gains les plus importants, correctifs de quelques lignes.
2. Les points 6 et 8, très simples, avec un bon rapport gain/effort.
3. Les points 4, 5 et 7 ensuite.