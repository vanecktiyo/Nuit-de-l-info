# Analyse GreenSkill du corpus de test (bench/corpus/)

Date : 3 décembre 2026. Skill : `greenskill-analyser` v1 (commit `256dd22`).
Méthode : analyse à l'aveugle (sans lire `bench/answer-key.md`), puis comparaison avec le corrigé.

## Score

| Trouvés | Ratés | Fausses alertes |
|---|---|---|
| 10 / 10 | 0 | 1 (gravité Faible) |

---

# Rapport GreenSkill : bench/corpus/

Périmètre : 9 fichiers, JavaScript (Node.js et navigateur), 300 lignes.
Patterns vérifiés : G1 à G11, W1, W3, W4, W7. W2, W5 et W6 ne s'appliquent pas :
le corpus n'a ni images, ni configuration serveur, ni build.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G1/G4 Recalcul sur toute la chaîne | subscriber-list.js:21 | Critique | `Buffer.byteLength(csv)` recompte tout le CSV après chaque ligne | Garder un compteur d'octets : `taille += Buffer.byteLength(ligne)` | O(n²) → O(n) |
| 2 | G2 Requêtes BDD en boucle (N+1) | customer-directory.js:18 | Critique | Une requête `regions` par client | Une seule requête avec `LEFT JOIN regions` | n+1 → 1 requête |
| 3 | G7 Polling actif | export-jobs.js:36 | Élevée | `while (running) await setImmediate()` fait tourner le processeur sans arrêt jusqu'à la fin de l'export | Garder la promesse de fin du traitement dans `job` et l'attendre dans `result()` | Plus de CPU consommé pendant l'attente |
| 4 | G3 Lecture de fichier répétée | catalog-preview.js:6 | Élevée | Lit et décode le même JSON pour chaque code produit | Le lire une fois, au premier code | n lectures → 1 |
| 5 | W3 `fetch` répétés | venue-directory.js:15 | Élevée | Le compteur et la liste téléchargent chacun la même URL | Un seul `readVenues`, données passées aux deux fonctions | 2 requêtes → 1 |
| 6 | G5 Fichier chargé en entier | access-summary.js:3 | Élevée | Tout le journal est mis en mémoire, puis `split` en fait un tableau de lignes | `createReadStream` + `readline` | Mémoire bornée au lieu de 2× la taille du fichier |
| 7 | G4 Calcul invariant | delivery-estimates.js:5 | Moyenne | La somme des suppléments est recalculée pour chaque colis | La calculer une fois | n×s → s opérations |
| 8 | G6 Regex recompilée | subscriber-list.js:11 | Moyenne | `new RegExp` avec un motif constant, recréé pour chaque abonné | Constante hors de la boucle | n compilations → 1 |
| 9 | W4 Écouteur jamais retiré | floor-panel.js:28 | Moyenne | L'écouteur `keydown` sur `window` survit à `close()` et garde le panneau en mémoire | `removeEventListener` (ou `AbortController`) dans `close()` | Plus de fuite par ouverture |
| 10 | W1 DOM en boucle | exhibition-grid.js:20 | Faible | `grid.append` est appelé pour chaque carte, dans un nœud déjà affiché | `DocumentFragment` + un seul `replaceChildren` | Faible : aucune lecture de mise en page n'est intercalée |
| 11 | G1 Concaténation en boucle | subscriber-list.js:19 | Faible | `csv +=` dans une boucle | Tableau + `join`, à faire avec #1 | Faible en JS : les moteurs optimisent déjà `+=` |

## Résumé
- Problèmes : 2 critiques, 4 élevés, 3 moyens, 2 faibles.
- Mesure : `/greenskill-analyser` seul ne produit que le rapport. Aucune correction n'a été
  appliquée, donc aucun gain n'a encore été mesuré. Le coût en tokens de l'analyse est à relever avec `/cost`.

---

# Comparaison avec bench/answer-key.md

## Trouvés : 10 / 10

| Corrigé | Rapport | Remarque |
|---|---|---|
| access-summary.js:3 | #6 | ✓ |
| catalog-preview.js:6 | #4 | ✓ |
| customer-directory.js:18 | #2 | ✓ |
| delivery-estimates.js:5 | #7 | ✓ |
| exhibition-grid.js:20 | #10 | ✓, mais classé Faible : le corrigé le compte comme un vrai problème |
| export-jobs.js:37 | #3 (ligne 36) | ✓, décalé d'une ligne : le rapport donne le `while`, le corrigé donne le `setImmediate` |
| floor-panel.js:28 | #9 | ✓ |
| subscriber-list.js:11 | #8 | ✓ |
| subscriber-list.js:21 | #1 | ✓ |
| venue-directory.js:15 | #5 | ✓ |

## Ratés : 0

## Fausses alertes : 1
- #11 `subscriber-list.js:19` (`csv +=`), gravité Faible. Le corrigé ne la compte pas à part :
  sa correction de la ligne 21 accumule déjà les lignes dans un tableau.

## Ce que le skill devrait corriger
- **Gravité de W1** : préciser le critère dans `patterns.md`. Le corpus considère des insertions
  répétées dans un nœud déjà affiché comme un vrai problème.
- **Concaténation + recalcul de taille** : G1 devrait traiter ensemble la concaténation et le
  recalcul sur toute la chaîne, pour ne pas signaler deux problèmes au lieu d'un.
- **Ligne à citer** : fixer une règle, par exemple citer l'instruction coûteuse plutôt que
  l'en-tête de la boucle.
