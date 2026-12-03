# json-server : corrections proposées

Cible : json-server v0.17.4, commit `78ea71375666d49145734689c097654c54f90686`. Les patchs s'appliquent sur ce commit (`git apply`). Ils n'ont été poussés nulle part : ce sont des propositions.

Corrections et tests faits dans des copies séparées (`cibles/json-server-avant`, clone local du commit épinglé, et un worktree par patch), jamais dans `cibles/json-server`.

| Patch | Trouvaille | Changement | Vérification |
|---|---|---|---|
| [embed-index.patch](embed-index.patch) | J16 : `_embed` filtre toute la collection liée pour chaque élément de la liste (O(N×M)) | Les documents liés sont regroupés une fois par requête par valeur de clé étrangère, puis lus dans l'index | [acceptée](embed-index.patch.verification.json) |
| [expand-index.patch](expand-index.patch) | J17 : `_expand` cherche linéairement l'élément lié pour chaque élément de la liste (O(N×M)) | Un index `id.toString()` → premier document, construit une fois par requête | [acceptée](expand-index.patch.verification.json) |
| [suppression-cascade.patch](suppression-cascade.patch) | J10 et J11 : à chaque `DELETE`, une expression régulière constante est recréée pour chaque champ de chaque document, et chaque clé étrangère est cherchée linéairement dans la table référencée | Expression régulière compilée une fois ; identifiants de chaque table référencée mis dans un `Set`, une fois par suppression | voir [le verdict](suppression-cascade.patch.verification.json) |

## Comportement conservé
- **Mêmes règles d'égalité** : `embed` garde l'égalité stricte de `filter({ clé: id })` (un id `1` ne trouve pas une clé `"1"`) ; `expand` et la suppression gardent la comparaison de `getById` (`id.toString()`, donc `1` et `"1"` se trouvent). Même ordre des documents, premier document gagnant en cas d'id en double, un nouveau tableau par élément.
- **Repli sur le code d'origine** dans les cas où l'index pourrait différer : identifiant non primitif, `null` ou absent, collection qui n'est pas un tableau, table qui contient un identifiant `null` ou non primitif. Dans ces cas, `getById` lève les mêmes erreurs qu'avant (réponse 500 identique).
- **Mêmes erreurs** : l'expression régulière de la suppression est compilée au premier champ rencontré, comme avant ; un suffixe invalide lève la même erreur au même moment.
- **Index propres à la requête** : ils sont créés au début du traitement d'une requête de liste et abandonnés ensuite ; aucune donnée n'est gardée d'une requête à l'autre. `GET /name/:id` garde le code d'origine.

## Vérification
`node tools/verifier-correction.mjs --projet cibles/json-server-avant --patch <patch> --tests "npm test" --caracterisation docs/resultats/json-server/patches/caracterisation.mjs`

- Tests du projet (`npm test` : compilation Babel puis 129 tests Jest) avant et après : même résultat exigé.
- [caracterisation.mjs](caracterisation.mjs) : 6 bases en mémoire (cas limites : ids en double, ids chaîne, clés étrangères chaîne, absentes, orphelines ou `null`, table avec un id `null`, suffixe `_id`, propriété d'identifiant `uid` ; grande base pseudo-aléatoire de 400 articles et 4 000 commentaires), 7 serveurs, 44 requêtes `GET` et `DELETE` (`_embed`, `_expand`, pagination, tri, filtres, suppressions en cascade), statut et corps de chaque réponse et état final de la base : sortie identique exigée avant et après.
