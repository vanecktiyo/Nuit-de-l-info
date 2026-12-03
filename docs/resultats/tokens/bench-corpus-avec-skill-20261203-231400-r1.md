# Rapport GreenSkill : corpus/
Périmètre : 9 fichiers, JavaScript (navigateur et Node). Patterns vérifiés : G1 à G11, W1 à W7. Les patterns sans objet ici (G9, G10, G11, W2, W5 à W7) ne relèvent aucun problème.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | customer-directory.js:18 | Critique | Une requête `regions` par client (N+1) | `LEFT JOIN regions` dans la requête initiale | N+1 requêtes → 1 |
| 2 | G1 | subscriber-list.js:21 | Élevée | `Buffer.byteLength(csv)` relit tout le CSV à chaque tour | Compteur d'octets cumulé, en ajoutant la taille de chaque ligne | O(n²) → O(n) |
| 3 | W3 | venue-directory.js:15 | Élevée | Le même JSON est téléchargé deux fois (comptage, puis liste) | Un seul `readVenues(url)` dans `renderVenueDirectory`, résultat passé aux deux fonctions | 2 requêtes → 1 |
| 4 | W4 | floor-panel.js:28 | Élevée | Écouteur `keydown` sur `window` jamais retiré, et `close` ne le retire pas | `window.removeEventListener('keydown', handleKey)` dans `close` | Fuite sans limite → 0 |
| 5 | G7 | export-jobs.js:37 | Élevée | Attente active : `await setImmediate()` en boucle jusqu'à la fin du job | Stocker la promesse du job et l'attendre dans `result` | CPU à 100 % pendant l'attente → 0 |
| 6 | G5 | access-summary.js:3 | Élevée | Journal de taille non bornée lu en entier, puis découpé | `readline` sur `createReadStream` | Mémoire O(taille du fichier) → O(1 ligne) |
| 7 | G3 | catalog-preview.js:6 | Élevée | Fichier de release relu et re-parsé pour chaque code | Lire et parser une seule fois, avant la boucle | n lectures → 1 |
| 8 | W1 | exhibition-grid.js:20 | Élevée | Une insertion par carte dans `grid`, un nœud déjà affiché reçu en paramètre | Construire dans un `DocumentFragment`, puis `grid.replaceChildren(fragment)` | n insertions dans le DOM affiché → 1 |
| 9 | G4 | delivery-estimates.js:5 | Moyenne | `handlingCents` recalculé par expédition alors qu'il ne dépend que de `service` | Calculer une fois avant la boucle | n × s → s |
| 10 | G6 | subscriber-list.js:11 | Moyenne | `new RegExp` constante recompilée à chaque abonné | Le sortir de la boucle (constante de module) | n compilations → 1 |

## Détail
1. **customer-directory.js** : la requête préparée `regionName` est exécutée une fois par client. Avec un `LEFT JOIN`, `region` reste `null` si la région est absente. Il faut vérifier que `regions.id` est unique, sinon le JOIN dupliquerait des lignes. Il faut aussi garder le même `ORDER BY`.
2. **subscriber-list.js:21** : `Buffer.byteLength` parcourt tout le CSV à chaque abonné, donc le coût est quadratique. Correction : `bytes += Buffer.byteLength(ligne, 'utf8')`, en partant de la taille de l'en-tête. La limite se déclenche au même abonné et l'erreur est identique. Le `+=` seul sur `csv` n'est pas signalé en JS.
3. **venue-directory.js** : `renderVenueCount` et `renderVenueList` appellent chacune `readVenues(url)`. Si la requête échoue, l'erreur doit rester la même. Il faut garder l'ordre des mises à jour du DOM, et ne partager que ce GET, identique pour tous.
4. **floor-panel.js** : chaque `mountFloorPanel` ajoute un écouteur sur `window` qui garde le panneau en mémoire après sa fermeture. Le bouton Close et la touche Échap passent par le même `close`, donc le retrait y suffit. Il doit rester idempotent.
5. **export-jobs.js** : `result` boucle tant que l'état est `running`. Correction : mémoriser `job.done = Promise.resolve().then(generate).then(...)` et faire `await job.done` dans `result`. Il faut conserver la sémantique : le rejet est stocké dans `job.error` puis relancé, et `status` garde les mêmes états.
6. **access-summary.js** : le journal est un export de taille non bornée. Avec `readline`, les lignes vides restent ignorées et `JSON.parse` lève la même erreur sur une ligne invalide. Les séparateurs `\r`, `\n` et `\r\n` sont gérés par `crlfDelay: Infinity`. Le `\r` seul n'est pas un séparateur pour `readline` : à vérifier si ce format existe dans les données.
7. **catalog-preview.js** : le fichier est relu et re-parsé pour chaque code. À vérifier : si `productCodes` est vide, le fichier n'est aujourd'hui jamais lu et une erreur d'accès n'est donc jamais levée. Il faut garder ce comportement avec `if (productCodes.length === 0) return []`.
8. **exhibition-grid.js** : `grid.replaceChildren()` vide la grille, puis chaque carte est insérée dans le nœud affiché. Avec un fragment, le résultat final est identique. Il faut juste vérifier que la liste ne reste pas petite et bornée, auquel cas la gravité baisserait à Moyenne.
9. **delivery-estimates.js** : somme invariante de `service.surcharges`. Les surcharges sont a priori peu nombreuses, donc le gain reste modeste. Les résultats sont inchangés.
10. **subscriber-list.js:11** : le motif est constant et sans flag `g` ni `y`, donc il n'y a pas de risque de `lastIndex` partagé.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- **Critique** : 1
- **Élevée** : 7
- **Moyenne** : 2
- **Faible** : 0
- **Total** : 10 problèmes confirmés.

Écartés comme faux positifs :
- `customer-directory.js` : la transaction `BEGIN`/`COMMIT` est cohérente et ne coûte rien de plus.
- `access-summary.js` : `import()` dynamique d'un module natif, sans coût notable.
- `subscriber-list.js` : le `+=` seul sur le CSV n'est pas signalé en JS ; seul le retraitement l'est (ligne 21).

Je n'ai appliqué aucune correction. Voulez-vous que je les applique et que je mesure le gain avant/après ?