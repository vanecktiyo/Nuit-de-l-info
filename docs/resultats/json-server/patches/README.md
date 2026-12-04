# json-server : corrections proposées

Cible : json-server v0.17.4, commit `78ea71375666d49145734689c097654c54f90686`. Les patchs s'appliquent sur ce commit (`git apply`). Ils n'ont été poussés nulle part : ce sont des propositions.

Corrections et tests faits dans des copies séparées (`cibles/json-server-avant`, clone local du commit épinglé, et un worktree par patch), jamais dans `cibles/json-server`.

| Patch | Trouvaille | Changement | Vérification |
|---|---|---|---|
| [embed-index.patch](embed-index.patch) | J16 : `_embed` filtre toute la collection liée pour chaque élément de la liste (O(N×M)) | Les documents liés sont regroupés une fois par requête par valeur de clé étrangère, puis lus dans l'index | [acceptée](embed-index.patch.verification.json) |
| [expand-index.patch](expand-index.patch) | J17 : `_expand` cherche linéairement l'élément lié pour chaque élément de la liste (O(N×M)) | Un index `id.toString()` → premier document, construit une fois par requête | [acceptée](expand-index.patch.verification.json) |
| [suppression-cascade.patch](suppression-cascade.patch) | J10 et J11 : à chaque `DELETE`, une expression régulière constante est recréée pour chaque champ de chaque document, et chaque clé étrangère est cherchée linéairement dans la table référencée | Expression régulière compilée une fois ; identifiants de chaque table référencée mis dans un `Set`, une fois par suppression | [acceptée](suppression-cascade.patch.verification.json) |

## Gains mesurés

| Correction | Requête | Base petite (100 articles, 1 000 commentaires) | Base moyenne (1 000 / 10 000) | Base grande (3 000 / 30 000) |
|---|---|---|---|---|
| embed-index | `GET /posts?_embed=comments` | 27,6 → 25,5 ms (×1,1) | 211,8 → 52,8 ms (×4,0) | 1 650 → 125 ms (×13,2) |
| expand-index | `GET /comments?_expand=post` | 49,5 → 31,0 ms (×1,6) | 1 110 → 120 ms (×9,3) | 8 870 → 338 ms (×26,3) |
| suppression-cascade | `DELETE /posts/1` | 91,4 → 48,3 ms (×1,9) | 1 438 → 147 ms (×9,8) | 9 257 → 245 ms (×37,8) |

- Temps par requête vu du client, médiane de 3 mesures (5 pour `DELETE`, une seule requête par mesure, sans chauffe). Les réponses sont identiques octet pour octet avant et après.
- Le gain croît avec la taille de la base, comme prévu pour un passage de O(n×m) à O(n+m). Sur une petite base, le coût fixe de la requête (sérialisation, middlewares) domine.
- Mémoire : le pic RSS du serveur ne change qu'à quelques Mo près (de 65 à 115 Mo selon la base et la requête). Les index ne vivent que le temps d'une requête.
- Méthode : harnais de Codex ([tools/bench/mesure.mjs](../../../../tools/bench/mesure.mjs)) piloté par [mesures/lancer.mjs](../mesures/lancer.mjs). Chaque version tourne dans son propre processus Node, sur la même base générée par [mesures/donnees.mjs](../mesures/donnees.mjs) (pseudo-aléatoire à graine fixe, adaptateur mémoire). Machine : AMD Ryzen 7 7730U, 16 Go, Windows 11, Node 24.12.0. Détail : [mesures/resultats.md](../mesures/resultats.md) et [mesures/resultats.json](../mesures/resultats.json).

## Comportement conservé
- **Mêmes règles d'égalité** : `embed` garde l'égalité stricte de `filter({ clé: id })` (un id `1` ne trouve pas une clé `"1"`) ; `expand` et la suppression gardent la comparaison de `getById` (`id.toString()`, donc `1` et `"1"` se trouvent). Même ordre des documents, premier document gagnant en cas d'id en double, un nouveau tableau par élément.
- **Repli sur le code d'origine** dans les cas où l'index pourrait différer : identifiant non primitif, `null` ou absent, collection qui n'est pas un tableau, table qui contient un identifiant `null` ou non primitif. Dans ces cas, `getById` lève les mêmes erreurs qu'avant (réponse 500 identique).
- **Mêmes erreurs** : l'expression régulière de la suppression est compilée au premier champ rencontré, comme avant ; un suffixe invalide lève la même erreur au même moment.
- **Index propres à la requête** : ils sont créés au début du traitement d'une requête de liste et abandonnés ensuite ; aucune donnée n'est gardée d'une requête à l'autre. `GET /name/:id` garde le code d'origine.

## Vérification
`node tools/verifier-correction.mjs --projet cibles/json-server-avant --patch <patch> --tests "npm test" --caracterisation docs/resultats/json-server/patches/caracterisation.mjs`

- Tests du projet (`npm test` : compilation Babel puis 129 tests Jest) avant et après : même résultat exigé.
- [caracterisation.mjs](caracterisation.mjs) : 6 bases en mémoire (cas limites : ids en double, ids chaîne, clés étrangères chaîne, absentes, orphelines ou `null`, table avec un id `null`, suffixe `_id`, propriété d'identifiant `uid` ; grande base pseudo-aléatoire de 400 articles et 4 000 commentaires), 7 serveurs, 44 requêtes `GET` et `DELETE` (`_embed`, `_expand`, pagination, tri, filtres, suppressions en cascade), statut et corps de chaque réponse et état final de la base : sortie identique exigée avant et après.
