# Rapport GreenSkill : corpus2/

Périmètre : 10 fichiers, JavaScript (Node et navigateur). Patterns vérifiés : G2, G4, G5, G8, W1, W2, W4 (et G1, G3, G6, G7, G9, G10, G11, W3, W5 à W7, sans problème trouvé).

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 Appel réseau en boucle (N+1) | corpus2/parcel-tracking.js:36 | Critique | `readParcelStatus` fait 1 requête POST par colis, en séquence, alors que l'API accepte jusqu'à 100 numéros | Appeler `requestTracking` par lots de 100 numéros, puis lire chaque état dans la `Map` | n requêtes → ⌈n/100⌉ |
| 2 | W1 Lectures/écritures de mise en page alternées | corpus2/timeline-ruler.js:7 | Élevée | `getBoundingClientRect()` est lu après l'écriture de `style.maxWidth` du tour précédent, ce qui force un recalcul de mise en page à chaque marqueur | Lire d'abord tous les `left` dans un tableau, puis écrire tous les `maxWidth` | n recalculs de mise en page → 1 |
| 3 | W2 Image trop lourde | corpus2/photo-lightbox.js:8 | Élevée | L'original pleine résolution est chargé pour un aperçu de 240 px de large, alors que la version `web` existe | `image.src = web.url` (l'original reste disponible via le lien de téléchargement) | Poids de l'image réduit, ordre de grandeur de plusieurs Mo vers quelques dizaines de Ko |
| 4 | W4 Écouteur jamais retiré | corpus2/speaker-schedule.js:16 | Élevée | Chaque changement de jour ajoute un écouteur `change` sur `viewport` (cible durable), sans jamais le retirer, y compris dans la fonction de nettoyage | Un seul écouteur posé au montage, qui lit le jour courant, retiré dans la fonction renvoyée | Écouteurs et appels à `setSlotLimit` : croissance sans limite → 1 |
| 5 | G4 Calcul invariant par destinataire | corpus2/tide-feed.js:27 | Élevée | `JSON.stringify(message)` (série d'échantillons) est refait pour chaque session abonnée, alors que le message est identique | Sérialiser une fois avant la boucle (paresseusement au premier destinataire) et envoyer la même chaîne | k sérialisations → 1 |
| 6 | G8 Copie d'une collection qui grandit | corpus2/workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie la liste à chaque inscription : O(n²) par atelier | `roster.push(attendee)`, ou créer la liste si elle est absente | O(n²) → O(n) |
| 7 | G5 Fichier chargé en entier | corpus2/recording-transfer.js:6 | Élevée | `readFile` charge tout l'enregistrement en mémoire avant l'envoi | `createReadStream` comme corps du `fetch`, avec `duplex: 'half'` et `content-length` obtenu par `stat` | Mémoire O(taille du fichier) → O(taille d'un bloc) |
| 8 | G8 Objet créé inutilement | corpus2/language-menu.js:18 | Moyenne | Un `Intl.Collator` est construit à chaque comparaison du tri, soit O(n log n) créations | Créer le collator une fois dans le constructeur (`this.collator`) | O(n log n) créations → 1 |

## Détail
### 1. Requêtes de suivi une par une
- **Pourquoi c'est coûteux** : un aller-retour réseau par colis, en séquence, alors que `requestTracking` gère déjà un lot jusqu'à `MAX_TRACKING_NUMBERS`.
- **Après** :
  ```js
  const numbers = manifest.parcels.map((p) => p.trackingNumber);
  const states = new Map();
  for (let i = 0; i < numbers.length; i += MAX_TRACKING_NUMBERS) {
    const batch = await requestTracking(carrierOrigin, numbers.slice(i, i + MAX_TRACKING_NUMBERS), signal);
    for (const [k, v] of batch) states.set(k, v);
  }
  // entries : states.get(trackingNumber)?.state ?? 'pending'
  ```
- **Comportement** : les sorties et l'ordre sont identiques. Une erreur HTTP interrompt toujours le traitement, mais plus tôt, car l'échec d'un lot remplace celui d'un colis. À vérifier : que l'API renvoie bien les mêmes états pour une requête groupée.

### 2. Mise en page forcée
- **Pourquoi c'est coûteux** : alterner lecture et écriture invalide la mise en page, qui est recalculée à chaque tour.
- **Comportement** : les valeurs lues avant toute écriture sont celles de l'état initial. Si la largeur d'un label influence la position d'un marqueur, le résultat peut différer. À vérifier, sinon cette correction ne change rien.

### 3. Aperçu en pleine résolution
- **Pourquoi c'est coûteux** : on télécharge et décode l'original pour l'afficher en 240 px.
- **Comportement** : le rendu visuel reste le même, et le lien de téléchargement de l'original est conservé.

### 4. Écouteur matchMedia cumulé
- **Pourquoi c'est coûteux** : n changements de jour laissent n écouteurs vivants, et chacun appelle `setSlotLimit` à chaque changement de taille d'écran.
- **Après** :
  ```js
  const updateDensity = () => display.setSlotLimit(viewport.matches ? 3 : 8);
  // dans showDay : display.setDay(day); updateDensity();
  viewport.addEventListener('change', updateDensity); // une fois
  return () => {
    daySelect.removeEventListener('change', showDay);
    viewport.removeEventListener('change', updateDensity);
  };
  ```
- **Comportement** : `updateDensity` ne dépend pas du jour. Un changement de taille d'écran sur un jour invalide, avec `showDay` qui sort tôt, mettrait désormais à jour la densité. C'est un point à vérifier.

### 5. Sérialisation répétée
- **Pourquoi c'est coûteux** : la même série est transformée en JSON pour chaque abonné.
- **Comportement** : le contenu envoyé est identique. Sérialiser paresseusement garde le cas « aucun destinataire » sans coût.

### 6. Copie de liste à chaque inscription
- **Pourquoi c'est coûteux** : chaque ajout recopie toute la liste de l'atelier.
- **Comportement** : le contenu et l'ordre de la `Map` sont inchangés. La `Map` est un accumulateur interne et aucune liste n'est partagée ailleurs dans ce fichier.

### 7. Enregistrement lu en entier
- **Pourquoi c'est coûteux** : un enregistrement fourni par l'utilisateur n'a pas de taille bornée, et il est entièrement chargé en mémoire.
- **Comportement** : l'envoi en flux demande `duplex: 'half'`, et un flux n'est pas rejouable en cas de redirection. À tester avec le serveur de destination avant de l'appliquer.

### 8. Collator recréé
- **Pourquoi c'est coûteux** : la construction d'un `Intl.Collator` est coûteuse et se répète à chaque comparaison du tri.
- **Comportement** : les résultats sont identiques, car la locale et les options sont fixes.

## Candidats non confirmés (hors décompte)
- Aucun.

## Résumé
- Problèmes confirmés : 1 critique, 6 élevés, 1 moyen, 0 faible.
- Candidats non confirmés : 0.
- Non signalé (faux positifs écartés) :
  - `auction-clock.js` : l'intervalle est de 1 s, il s'arrête à la fermeture de l'enchère, et la fonction de nettoyage le retire.
  - `patch-labels.js` : les regex sont des constantes de module.
  - `tide-feed.js` : le message est construit une seule fois et les sockets saturées sont déjà ignorées.

Je n'ai rien corrigé ni mesuré, donc aucun gain chiffré n'est annoncé. Dites-moi si vous voulez que j'applique les corrections et que je mesure avant/après.