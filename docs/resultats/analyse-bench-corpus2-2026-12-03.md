# Rapport GreenSkill : bench/corpus2/

Périmètre : 10 fichiers, 234 lignes, JavaScript (Node + navigateur). Patterns vérifiés : G1, G2, G3, G4, G5, G6, G7, G8, G9, G10, G11, W1, W2, W3, W4, W7 (W5/W6 sans objet : ni configuration de cache ni build).

Rapport rédigé à l'aveugle, avant toute lecture de `bench/answer-key2.md`.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 Appel réseau en boucle (N+1) | parcel-tracking.js:36 | Critique | 1 requête POST au transporteur par colis, en série, alors que l'API accepte 100 numéros par requête | Découper `manifest.parcels` en lots de 100 et appeler `requestTracking` une fois par lot | n → ⌈n/100⌉ requêtes, latence divisée d'autant |
| 2 | G8 Copies d'objets en boucle | workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie toute la liste de l'atelier à chaque inscription : O(k²) par atelier | `roster.push(attendee)` (le tableau est créé dans cette réduction, personne d'autre ne le référence) | O(k²) → O(k) copies et allocations |
| 3 | G5 Fichier chargé en entier | recording-transfer.js:6 | Élevée | L'enregistrement (audio/vidéo, taille non bornée) est entièrement lu en mémoire avant l'envoi | `stat` pour la taille + `Readable.toWeb(createReadStream(path))` comme corps, `duplex: 'half'` | Pic mémoire = taille du fichier → quelques Ko de tampon |
| 4 | W2 Image trop lourde | photo-lightbox.js:8 | Élevée | L'aperçu affiché en ≤ 240 px charge l'`original` pleine résolution alors qu'une version `web` existe | `image.src = web.url` (le lien de téléchargement de l'original reste inchangé) | Poids de l'aperçu : original → version web |
| 5 | W1 Lectures/écritures de mise en page alternées | timeline-ruler.js:7 | Élevée | Chaque tour lit `getBoundingClientRect()` juste après avoir écrit `style.maxWidth` au tour précédent : un reflow forcé par marqueur | Lire toutes les positions dans une première boucle, écrire tous les `maxWidth` dans une seconde | n reflows synchrones → 1 |
| 6 | W4 Écouteur jamais retiré | speaker-schedule.js:16 | Moyenne | Chaque changement de jour ajoute un écouteur `change` sur `matchMedia` ; ils s'accumulent et ne sont pas retirés par la fonction de nettoyage | Un seul `updateDensity` posé une fois au montage, retiré dans la fonction renvoyée | Écouteurs : 1 par changement de jour → 1 au total |
| 7 | G4 Calcul invariant dans une boucle | tide-feed.js:27 | Moyenne | `JSON.stringify(message)` refait pour chaque abonné, alors que le message est identique | Sérialiser une fois avant la boucle, passer la chaîne à `sendReading` | n sérialisations → 1 par diffusion |
| 8 | G8 Objet recréé à chaque appel | language-menu.js:18 | Moyenne | Un `Intl.Collator` neuf à chaque comparaison du tri (O(n log n) créations) | Créer le collator une fois dans le constructeur | O(n log n) → 1 création |

## Détail

### 1. N+1 vers le service de suivi (parcel-tracking.js:36)
- **Pourquoi c'est coûteux** : `readParcelStatus` appelle `requestTracking` avec un seul numéro, et la boucle `await` chaque appel : n allers-retours réseau séquentiels. `requestTracking` accepte pourtant jusqu'à `MAX_TRACKING_NUMBERS = 100` numéros.
- **Avant** :
  ```js
  for (const { reference, trackingNumber } of manifest.parcels) {
    const state = await readParcelStatus(carrierOrigin, trackingNumber, signal);
    entries.push({ reference, trackingNumber, state });
  }
  ```
- **Après** :
  ```js
  const parcels = manifest.parcels;
  for (let i = 0; i < parcels.length; i += MAX_TRACKING_NUMBERS) {
    const batch = parcels.slice(i, i + MAX_TRACKING_NUMBERS);
    const shipments = await requestTracking(carrierOrigin, batch.map((p) => p.trackingNumber), signal);
    for (const { reference, trackingNumber } of batch) {
      entries.push({ reference, trackingNumber, state: shipments.get(trackingNumber)?.state ?? 'pending' });
    }
  }
  ```
- **Comportement** : même ordre, même valeur par défaut `'pending'`, même erreur levée si le service répond en échec (mais un échec arrête désormais un lot entier : de toute façon l'original abandonnait aussi tout le manifeste). À vérifier : que le service renvoie bien le même état pour un numéro demandé seul ou en lot.

### 2. Copie de la liste à chaque inscription (workshop-register.js:13)
- **Pourquoi c'est coûteux** : la syntaxe de décomposition recopie la liste existante à chaque ajout ; pour k inscrits d'un atelier : k²/2 copies et k tableaux jetés.
- **Avant** : `register.set(workshopCode, roster ? [...roster, attendee] : [attendee]);`
- **Après** : `if (roster) roster.push(attendee); else register.set(workshopCode, [attendee]);`
- **Comportement** : `indexRegistration` n'est pas exportée et la `Map` est créée par `buildWorkshopRegister` : aucun code extérieur ne détient les tableaux intermédiaires, la mutation est invisible. Même contenu et même ordre.

### 3. Enregistrement lu en entier avant l'envoi (recording-transfer.js:6)
- **Pourquoi c'est coûteux** : `readFile` place tout le fichier dans un `Buffer` ; plusieurs transferts simultanés de fichiers de plusieurs centaines de Mo saturent la mémoire.
- **Après** :
  ```js
  const { size } = await stat(recording.path);
  const body = Readable.toWeb(createReadStream(recording.path, { signal }));
  return { headers: { 'content-type': recording.mediaType, 'content-length': String(size) }, body, duplex: 'half' };
  ```
- **Comportement** : proposée, non appliquée. À vérifier : `fetch` de Node exige `duplex: 'half'` pour un corps en flux ; un fichier modifié pendant l'envoi donnerait une taille incohérente (l'original lisait un instantané) ; une erreur de lecture survient pendant l'envoi au lieu d'avant.

### 4. Original pleine résolution dans l'aperçu (photo-lightbox.js:8)
- **Pourquoi c'est coûteux** : la largeur affichée est plafonnée à 240 px (ligne 5, calculée sur la rendition `web`), mais la source est l'original, souvent plusieurs Mo.
- **Avant** : `image.src = original.url;` — **Après** : `image.src = web.url;`
- **Comportement** : mêmes dimensions affichées (déjà calculées sur `web`) ; le bouton « télécharger l'original » garde `original.url`. À vérifier : que `web.width` ≥ 240 px (sinon l'aperçu serait légèrement moins net sur écran haute densité ; ajouter alors un `srcset`).

### 5. Layout thrashing sur la règle de la frise (timeline-ruler.js:7)
- **Pourquoi c'est coûteux** : l'écriture `labels[index].style.maxWidth` (l. 9) invalide la mise en page ; la lecture `getBoundingClientRect()` du tour suivant (l. 7) force un recalcul synchrone. Un reflow par marqueur.
- **Après** :
  ```js
  const lefts = Array.from(markers, (m) => m.getBoundingClientRect().left);
  let nextLeft = ruler.getBoundingClientRect().right;
  for (let index = markers.length - 1; index >= 0; index -= 1) {
    labels[index].style.maxWidth = `${Math.max(0, Math.floor(nextLeft - lefts[index] - 8))}px`;
    nextLeft = lefts[index];
  }
  ```
- **Comportement** : identique si la position des marqueurs ne dépend pas de la largeur des libellés (marqueurs positionnés en absolu, ce que suggère le calcul). Si les libellés sont dans le flux et poussent les marqueurs, les résultats diffèrent : à vérifier dans le CSS avant d'appliquer.

### 6. Écouteurs `matchMedia` accumulés (speaker-schedule.js:16)
- **Pourquoi c'est coûteux** : `showDay` s'exécute à chaque changement du `<select>` et ajoute à chaque fois une nouvelle closure `updateDensity` ; au changement de largeur d'écran, toutes s'exécutent (n appels identiques) et aucune n'est retirée au démontage.
- **Après** :
  ```js
  const updateDensity = () => display.setSlotLimit(viewport.matches ? 3 : 8);
  function showDay() { const day = days.get(daySelect.value); if (!day) return; display.setDay(day); updateDensity(); }
  showDay();
  viewport.addEventListener('change', updateDensity);
  daySelect.addEventListener('change', showDay);
  return () => { daySelect.removeEventListener('change', showDay); viewport.removeEventListener('change', updateDensity); };
  ```
- **Comportement** : une nuance : à l'origine, aucun écouteur `viewport` n'est posé tant qu'aucun jour valide n'a été affiché ; ici il l'est dès le montage. `setSlotLimit` serait alors appelé avant tout `setDay`. Si c'est gênant, poser l'écouteur au premier jour valide avec un booléen.

### 7. Sérialisation répétée par abonné (tide-feed.js:27)
- **Pourquoi c'est coûteux** : `message` (avec toute la série `samples`) est le même pour tous les sockets, mais `JSON.stringify` est refait pour chacun : O(abonnés × taille de la série).
- **Après** : `const payload = JSON.stringify(message);` avant la boucle, `socket.send(payload)` dans la boucle. Pour garder la paresse (aucune sérialisation si aucun abonné), sérialiser au premier envoi : `payload ??= JSON.stringify(message)`.
- **Comportement** : même chaîne envoyée ; `message` n'est pas modifié dans la boucle.

### 8. `Intl.Collator` recréé à chaque comparaison (language-menu.js:18)
- **Pourquoi c'est coûteux** : créer un `Intl.Collator` charge les données de la locale ; le tri appelle `compareLabels` O(n log n) fois.
- **Après** : `this.collator = new Intl.Collator(locale, { sensitivity: 'base' });` dans le constructeur, puis `return this.collator.compare(left, right);`.
- **Comportement** : même locale, mêmes options, objet sans état : résultat identique. (Si `this.locale` peut être réaffecté après construction, recréer le collator à ce moment-là.)

## Candidats non confirmés (hors décompte)
- Aucun.

## Résumé
- Problèmes confirmés : 1 critique, 4 élevés, 3 moyens, 0 faible.
- Candidats non confirmés : 0.
- Non signalé (faux positifs écartés) :
  - auction-clock.js:15 `setInterval` 1 s : compte à rebours affiché à la seconde, sans réseau, écriture DOM seulement si le texte change, arrêté à la clôture et par la fonction de nettoyage.
  - patch-labels.js:1-2 : regex littérales au niveau du module, sans drapeau `g`/`y`, compilées une fois.
  - parcel-tracking.js:23 `new Map(...)` : une seule création par requête, nécessaire.
  - tide-feed.js:4 objet `message` : créé une fois hors de la boucle.
  - workshop-register.js:6 objet `attendee` : doit être neuf (stocké dans la liste).

## Coût de l'analyse vs gain mesuré
Aucune correction appliquée (`/greenskill-analyser` seul produit le rapport) : pas de mesure avant/après à ce stade.
Coût de l'analyse : non relevé automatiquement ; à compléter avec le relevé `/cost` de la session.
