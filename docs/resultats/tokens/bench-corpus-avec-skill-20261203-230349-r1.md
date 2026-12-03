# Rapport GreenSkill : corpus/
Périmètre : 9 fichiers, JavaScript (navigateur et Node). Patterns vérifiés : G1 à G11, W1 à W7 (les patterns hors JS, images et bundle sont sans objet ici).

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | customer-directory.js:18 | Critique | Une requête `regionName.get` par client (N+1) | Un seul `LEFT JOIN regions` dans la requête initiale | N+1 requêtes → 1 |
| 2 | G1 | subscriber-list.js:21 | Élevée | `Buffer.byteLength(csv)` reparcourt tout le CSV à chaque tour | Compteur d'octets cumulé, ou tableau de lignes joint à la fin | O(n²) → O(n) |
| 3 | G3 | catalog-preview.js:6 | Élevée | `readFile` et `JSON.parse` du même fichier pour chaque code | Lire et parser une seule fois | n lectures → 1 |
| 4 | G5 | access-summary.js:3 | Élevée | Journal de taille non bornée lu en entier en mémoire | `readline` sur `createReadStream` | Mémoire O(fichier) → O(ligne) |
| 5 | G7 | export-jobs.js:37 | Élevée | Attente active par boucle `setImmediate` | Garder la promesse du job et l'attendre | CPU 100 % pendant l'attente → 0 |
| 6 | W3 | venue-directory.js:15 | Élevée | Même URL récupérée deux fois par `renderVenueDirectory` | Un seul `readVenues`, résultat passé aux deux fonctions | 2 requêtes → 1 |
| 7 | W4 | floor-panel.js:28 | Élevée | Écouteur `keydown` sur `window` jamais retiré | Le retirer dans `close()` | Fuite par ouverture → 0 |
| 8 | W1 | exhibition-grid.js:20 | Élevée | `grid.append` sur un nœud déjà affiché, à chaque carte | `DocumentFragment`, puis un seul `replaceChildren(fragment)` | n insertions → 1 |
| 9 | G6 | subscriber-list.js:11 | Moyenne | `new RegExp` constant recréé à chaque abonné | Constante de module (sans drapeau `g`, donc pas de `lastIndex`) | n compilations → 1 |
| 10 | G4 | delivery-estimates.js:5 | Moyenne | `reduce` des surcharges refait par envoi, alors qu'il ne dépend que de `service` | Calculer `handlingCents` avant la boucle | n × s → s |

## Détail
- **1 (customer-directory)** : une requête par client dans `map`. Remplacer par `SELECT c.id, c.company_name AS company, r.name AS region FROM customers c LEFT JOIN regions r ON r.id = c.region_id WHERE c.active = 1 ORDER BY c.company_name, c.id`. À vérifier : `regions.id` est unique (sinon les lignes se dupliquent) et `region` reste `null` quand la région est absente.
- **2 (subscriber-list)** : le `+=` seul n'est pas le problème en JS. Le coût vient du `byteLength` qui reparcourt toute la chaîne à chaque tour. Garder un total `bytes += Buffer.byteLength(ligne)` et lever la même `RangeError` au même moment. L'en-tête doit entrer dans le total initial.
- **3 (catalog-preview)** : si `productCodes` est vide, le fichier n'est jamais lu aujourd'hui, donc un fichier absent ne provoque aucune erreur. À conserver : lire seulement si la liste n'est pas vide, ou accepter ce changement explicitement.
- **4 (access-summary)** : le chemin est un paramètre et le journal n'est pas borné. Le flux ligne à ligne donne les mêmes totaux. Une ligne JSON invalide lève toujours la même erreur, mais plus tôt.
- **5 (export-jobs)** : dans `start`, stocker `job.done = Promise.resolve().then(generate)…`. `result` l'attend ensuite, avec les mêmes états `ready` et `failed` et la même erreur relancée. À vérifier : `status()` doit rester cohérent.
- **6 (venue-directory)** : le tableau de venues est identique pour les deux rendus, donc un seul `fetch` suffit. Si un des deux éléments est absent, l'erreur sur `element.textContent` ou `list.replaceChildren` doit rester la même.
- **7 (floor-panel)** : chaque `mountFloorPanel` ajoute un écouteur sur `window`. Il reste actif après la fermeture par le bouton, et il retient le panneau en mémoire. Ajouter `window.removeEventListener('keydown', handleKey)` dans `close()`. `close` doit rester idempotente.
- **8 (exhibition-grid)** : `grid` est reçu en paramètre, donc déjà affiché, et la liste n'est pas bornée. Construire les cartes dans un fragment, puis appeler `grid.replaceChildren(fragment)` une seule fois. Le contenu final est identique.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1. Élevée : 7. Moyenne : 2. Faible : 0.
- Faux positif écarté : `customer-directory.js` ouvre une transaction avec `BEGIN`. Elle garantit la cohérence de la lecture, ce n'est pas un gaspillage. Elle reste utile après le passage à une seule requête.
- Dans `venue-directory.js`, l'usage du `DocumentFragment` est correct et n'est pas signalé.

Je n'ai rien modifié. Dites-moi si vous voulez que j'applique les corrections et que je mesure le gain.