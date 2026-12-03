# Rapport GreenSkill : corpus/

Périmètre : 9 fichiers, JavaScript (navigateur et Node), environ 250 lignes. Patterns vérifiés : G1 à G11, W1, W3, W4, W7. W2, W5 et W6 ne s'appliquent pas, car il n'y a ni image, ni HTML, ni bundle.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 Requête BDD en boucle (N+1) | customer-directory.js:18 | Critique | Un `SELECT name FROM regions` par client | `LEFT JOIN regions` dans la requête initiale | n+1 → 1 requête |
| 2 | G3 Lecture de fichier répétée | catalog-preview.js:6 | Élevée | `readFile` + `JSON.parse` du même fichier pour chaque code produit | Lire et parser une fois avant la boucle | n lectures → 1 |
| 3 | W3 `fetch` répété, même URL | venue-directory.js:28 | Élevée | `readVenues(url)` est appelée deux fois (compteur et liste), soit deux téléchargements et deux parsings du même JSON | Charger une fois dans `renderVenueDirectory` et passer le tableau aux deux rendus | 2 → 1 requête |
| 4 | W4 Écouteur jamais retiré | floor-panel.js:28 | Élevée | Le `keydown` sur `window` n'est jamais retiré dans `close()`. Chaque panneau ouvert laisse un écouteur, et sa fermeture ne libère ni le gestionnaire ni le panneau. | `window.removeEventListener('keydown', handleKey)` dans `close` (ou `AbortController`) | Fuite mémoire supprimée, écouteurs bornés à 1 |
| 5 | G5 Fichier chargé en entier | access-summary.js:3 | Élevée | Un journal d'accès, de taille non bornée, est lu en entier puis découpé en lignes | `createReadStream` + `readline`, avec un compteur par statut | Mémoire O(taille) → O(1) |
| 6 | G7 Attente active | export-jobs.js:37 | Élevée | `while (running) await setImmediate()` occupe la boucle d'événements à 100 % pendant l'attente | Garder la promesse du job dans la structure et l'attendre (`await job.promise`) | CPU d'attente ≈ 0 |
| 7 | G4 Calcul invariant dans une boucle | delivery-estimates.js:5 | Élevée | `service.surcharges.reduce(...)` est identique pour chaque colis. Il est refait par élément, donc coût en O(colis × surcharges). | Calculer `handlingCents` une fois avant la boucle | O(n·s) → O(n+s) |
| 8 | G1 Retraitement d'une chaîne qui grandit | subscriber-list.js:21 | Élevée | `Buffer.byteLength(csv)` reparcourt tout le CSV à chaque abonné, soit O(n²) | Tenir un compteur d'octets cumulé (`bytes += Buffer.byteLength(ligne)`) et construire les lignes dans un tableau avec `join` | O(n²) → O(n) |
| 9 | G6 Regex recompilée | subscriber-list.js:11 | Moyenne | `new RegExp` avec un motif constant est recréée à chaque abonné | Constante de module `const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u` (sans `g`, donc pas de `lastIndex` partagé) | n compilations → 1 |

## Détail
### 1. N+1 dans customer-directory.js
- **Pourquoi c'est coûteux** : une requête par client actif, donc un nombre de requêtes qui croît avec la table.
- **Après** :
  ```sql
  SELECT c.id, c.company_name AS company, r.name AS region
  FROM customers c LEFT JOIN regions r ON r.id = c.region_id
  WHERE c.active = 1 ORDER BY c.company_name, c.id
  ```
- **Comportement** : `LEFT JOIN` donne `null` quand la région est absente, comme `?.name ?? null`. L'ordre est conservé. Le `region` obtenu est `null` si `regions.id` n'est pas unique, donc à vérifier : il faut que `regions.id` soit une clé primaire, sinon des lignes seraient dupliquées.

### 2. Relecture du fichier dans catalog-preview.js
- **Pourquoi c'est coûteux** : le fichier de release est relu et parsé une fois par code demandé.
- **Après** : déplacer `const release = JSON.parse(await readFile(...))` avant la boucle.
- **Comportement** : inchangé, sauf si le fichier est modifié pendant l'exécution. Avec zéro code, le fichier serait désormais lu quand même, et une erreur de lecture serait levée alors qu'elle ne l'était pas avant. Pour garder le comportement strict, on peut sortir tôt si `productCodes` est vide.

### 3. Double fetch dans venue-directory.js
- **Pourquoi c'est coûteux** : deux téléchargements et deux parsings du même JSON à chaque rendu.
- **Après** : `const venues = await readVenues(url);`, puis `renderVenueCount(el, venues)` et `renderVenueList(list, venues)`.
- **Comportement** : inchangé. Une erreur réseau est toujours levée avant tout rendu, et le compteur n'est plus mis à jour avant l'échec éventuel d'un second fetch.

### 4. Écouteur `window` dans floor-panel.js
- **Pourquoi c'est coûteux** : `window` vit toute la page, et chaque appel à `mountFloorPanel` ajoute un écouteur permanent qui retient le panneau.
- **Après** : `window.removeEventListener('keydown', handleKey);` dans `close()`.
- **Comportement** : inchangé. `close` reste idempotent, car `panel.remove()` et `removeEventListener` peuvent être rappelés sans effet.

### 5. Journal chargé en entier dans access-summary.js
- **Pourquoi c'est coûteux** : un journal d'accès peut peser des centaines de Mo, tous en mémoire.
- **Après** : `for await (const line of readline.createInterface({ input: createReadStream(filePath), crlfDelay: Infinity }))`, en gardant le test sur les lignes vides.
- **Comportement** : mêmes totaux. Le découpage par `\r` seul diffère de `readline` : à vérifier si ce format existe. Les erreurs de lecture sont toujours propagées.

### 6. Attente active dans export-jobs.js
- **Pourquoi c'est coûteux** : la boucle `setImmediate` tourne sans pause tant que l'export est en cours.
- **Après** : stocker `job.done = Promise.resolve().then(generate).then(...)` et faire `await job.done` dans `result`.
- **Comportement** : mêmes états et mêmes erreurs. `done` ne doit jamais rejeter, car les deux branches du `then` capturent déjà l'erreur.

### 7. Surcharges recalculées dans delivery-estimates.js
- **Pourquoi c'est coûteux** : `handlingCents` ne dépend que de `service`, et il est pourtant recalculé pour chaque colis.
- **Après** : `const handlingCents = service.surcharges.reduce(...)` avant le `for`.
- **Comportement** : inchangé. Avec une liste de colis vide, `service.surcharges` est désormais lu quand même, donc une valeur invalide lèverait une erreur plus tôt.

### 8. Octets recomptés dans subscriber-list.js
- **Pourquoi c'est coûteux** : mesurer la taille du CSV entier à chaque tour rend l'export quadratique.
- **Après** : `bytes = Buffer.byteLength(csv)` initial, puis `bytes += Buffer.byteLength(row)` pour chaque ligne ajoutée. Le test du plafond reste après chaque ajout.
- **Comportement** : même taille cumulée, donc même `RangeError` au même abonné.

### 9. Regex dans subscriber-list.js
- **Pourquoi c'est coûteux** : la même expression est recompilée à chaque abonné.
- **Après** : littéral constant au niveau du module, sans drapeau `g` ni `y`.
- **Comportement** : inchangé.

## Candidats non confirmés (hors décompte)
- exhibition-grid.js:20 : `grid.append(card)` à chaque tour sur un nœud affiché (W1). Il n'y a aucune lecture de mise en page entre les ajouts, et le navigateur regroupe le rendu. Il faudrait mesurer pour un grand nombre d'expositions. Si le gain existe, il faut passer par un `DocumentFragment` puis `replaceChildren(fragment)`.

## Résumé
- Problèmes confirmés : 1 critique, 7 élevés, 1 moyen, 0 faible.
- Candidats non confirmés : 1 (non compté ci-dessus).
- Non signalé (faux positifs écartés) :
  - customer-directory.js:6 : la transaction unique est voulue, car elle donne une lecture cohérente.
  - venue-directory.js:16 : le `DocumentFragment` est déjà utilisé.
  - subscriber-list.js:19 : la concaténation `+=` seule en JS est optimisée par le moteur. Seul le retraitement du #8 est compté.
  - access-summary.js:6 : la regex de découpage est un littéral JS, déjà mis en cache.
- Aucune correction n'a été appliquée ni mesurée : aucun gain chiffré n'est annoncé.