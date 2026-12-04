# json-server : corrections proposées

Cible : json-server v0.17.4, commit `78ea71375666d49145734689c097654c54f90686`. Les patchs s'appliquent sur ce commit (`git apply`), chacun seul ou les deux ensemble. Ils n'ont été poussés nulle part : ce sont des propositions.

Corrections et tests faits dans des copies séparées (`cibles/json-server-avant`, clone local du commit épinglé, et un worktree par patch), jamais dans `cibles/json-server`.

| Patch | Trouvailles | Changement | Vérification |
|---|---|---|---|
| [relations-index.patch](relations-index.patch) | J16 : `_embed` filtre toute la collection liée pour chaque élément de la liste (O(N×M)). J17 : `_expand` cherche linéairement l'élément lié pour chaque élément (O(N×M)) | À partir du 4ᵉ élément de la liste, les documents liés sont lus dans des index construits une fois par requête (regroupement par valeur de clé étrangère, et `id.toString()` → premier document) | [acceptée](relations-index.patch.verification.json) |
| [suppression-cascade.patch](suppression-cascade.patch) | J10 et J11 : à chaque `DELETE`, une expression régulière constante est recréée pour chaque champ de chaque document, et chaque clé étrangère est cherchée linéairement dans la table référencée | Expression régulière compilée une fois ; identifiants de chaque table référencée mis dans un `Set`, une fois par suppression | [acceptée](suppression-cascade.patch.verification.json) |

Seconde version après la revue adverse de Codex (voir plus bas). Première version : `embed-index.patch`, `expand-index.patch` et `suppression-cascade.patch` du commit `76e7aef`, [verdict gardé](suppression-cascade.patch.verification-v1.json) pour la suppression.

## Gains mesurés (première version)

**État (passation, 4 décembre vers 3 h)** : la seconde version des deux patchs est vérifiée (129 tests avant et après, caractérisation identique avec les trois cas de Codex) mais **pas encore remesurée**. Second et dernier tour de revue de Codex à faire. Pour remesurer : `node docs/resultats/json-server/mesures/lancer.mjs` (arbres `cibles/json-server-apres-relations-index` et `cibles/json-server-apres-suppression-cascade`) ; le script mesure aussi les petites pages et compare le contenu des réponses par empreinte.

Chiffres de la première version (`embed-index`, `expand-index`, `suppression-cascade`, commit `1534894`, [mesures/resultats.md](../mesures/resultats.md)) :

| Correction | Requête | Base petite (100 articles, 1 000 commentaires) | Base moyenne (1 000 / 10 000) | Base grande (3 000 / 30 000) |
|---|---|---|---|---|
| embed | `GET /posts?_embed=comments` | 27,6 → 25,5 ms (×1,1) | 211,8 → 52,8 ms (×4,0) | 1 650 → 125 ms (×13,2) |
| expand | `GET /comments?_expand=post` | 49,5 → 31,0 ms (×1,6) | 1 110 → 120 ms (×9,3) | 8 870 → 338 ms (×26,3) |
| suppression-cascade | `DELETE /posts/1` | 91,4 → 48,3 ms (×1,9) | 1 438 → 147 ms (×9,8) | 9 257 → 245 ms (×37,8) |

Médiane de 3 mesures (5 pour `DELETE`), harnais de Codex, adaptateur mémoire ; pic RSS de 65 à 115 Mo, presque inchangé. La seconde version ajoute un seuil (index à partir du 4ᵉ élément) et des vérifications en O(M) par requête : aucun chiffre n'est annoncé pour elle avant la nouvelle mesure.

## Comportement conservé
- **Mêmes règles d'égalité** : `embed` garde l'égalité stricte de `filter({ clé: id })` (un id `1` ne trouve pas une clé `"1"`) ; `expand` et la suppression gardent la comparaison de `getById` (`id.toString()`, donc `1` et `"1"` se trouvent). Même ordre des documents, premier document gagnant en cas d'id en double, un nouveau tableau par élément.
- **Accesseurs et objets particuliers** (API en mémoire, qui accepte un objet JavaScript) : un index n'est construit que si la collection est un tableau ordinaire (pas un `Proxy`), lu sur une racine ordinaire, et si chacun de ses documents est un objet ordinaire (prototype `Object.prototype` ou `null`, pas un `Proxy`) dont la clé lue est absente ou une propriété de données. Sinon, le code d'origine est utilisé : aucun accesseur n'est lu plus souvent, dans un autre ordre, ni s'il ne l'était pas avant. Les vérifications (`Object.getOwnPropertyDescriptor`, `util.types.isProxy`) n'exécutent aucun code de l'utilisateur.
- **Autres replis sur le code d'origine** : identifiant cherché non primitif, `null` ou absent ; table qui contient un identifiant `null` ou non primitif ; nom de collection ou propriété d'identifiant contenant `.` ou `[` (chemins lodash). `getById` lève alors les mêmes erreurs qu'avant.
- **Mêmes erreurs** : l'expression régulière de la suppression est compilée au premier champ rencontré, comme avant ; un suffixe invalide lève la même erreur au même moment.
- **Index propres à la requête** : créés pendant le traitement d'une requête de liste, abandonnés ensuite ; rien n'est gardé d'une requête à l'autre. `GET /name/:id` et les trois premiers éléments d'une liste gardent le code d'origine.

## Limites
- La suppression en cascade appelle toujours `removeById` pour chaque orphelin (une recherche et un retrait dans un tableau par orphelin). Le patch accélère la recherche des références, pas cette phase, qui reste quadratique pour une très forte cascade (candidat C1 du catalogue). Le scénario mesuré supprime un article qui a 7 à 12 commentaires directs.
- Mesures faites avec l'adaptateur mémoire. Avec une base sur fichier, chaque écriture réécrit tout le fichier : ce coût fixe s'ajoute avant et après et n'a pas été mesuré.

## Vérification
`node tools/verifier-correction.mjs --projet cibles/json-server-avant --patch <patch> --tests "npm test" --caracterisation docs/resultats/json-server/patches/caracterisation.mjs --apres cibles/json-server-apres-<patch>`

- Tests du projet (`npm test` : compilation Babel puis 129 tests Jest) avant et après : même résultat exigé.
- [caracterisation.mjs](caracterisation.mjs) : 9 bases en mémoire, statut et corps de chaque réponse et état final de la base, sortie identique exigée avant et après :
  - cas limites : ids en double, ids chaîne, clés étrangères chaîne, absentes, orphelines ou `null`, table avec un id `null`, suffixe `_id`, propriété d'identifiant `uid` ; grande base pseudo-aléatoire de 400 articles et 4 000 commentaires ; `_embed`, `_expand`, pagination, tri, filtres, suppressions en cascade ;
  - les trois cas de la revue adverse de Codex : clé étrangère lue par un accesseur qui change de valeur à chaque lecture (`_embed`), accesseur d'`id` qui lève après le document cherché (`_expand`), accesseur d'`id` non énumérable qui lève dans la table référencée (suppression). Avec la première version des patchs, ces trois cas changeaient de sortie (commentaire perdu, puis 500 au lieu de 200 deux fois) ; avec la seconde, sortie identique.

## Revue adverse de Codex : réponses
Remarques de [revue-codex.md](../revue-codex.md), section « Revue adverse des corrections ».

| Remarque | Décision |
|---|---|
| Bloquant, embed : un accesseur de clé étrangère qui change de valeur est lu une fois au lieu d'une fois par article | Acceptée : index seulement sur des documents dont la clé est une propriété de données, sinon code d'origine ; cas ajouté à la caractérisation |
| Important, embed et expand ne s'appliquent pas ensemble | Acceptée : un seul patch, `relations-index.patch`, vérifié et mesuré pour les deux |
| Mineur, embed : ×1,1 sur la petite base, surcoût possible sur une page d'un article | Acceptée : index seulement à partir du 4ᵉ élément ; pages de 1 et 10 éléments mesurées |
| Bloquant, expand : l'index lit des `id` que `getById` ne lisait pas (accesseur qui lève : 500) | Acceptée : même garde ; cas ajouté à la caractérisation |
| Important, expand : une page d'un commentaire dont le parent est en tête parcourt toute la collection | Acceptée : même seuil ; page d'un élément et commentaires d'un article dont le parent est en tête mesurés |
| Bloquant, suppression : le `Set` lit des `id` que `getById` ne lisait pas (500 après le retrait de l'article) | Acceptée : même garde ; cas ajouté à la caractérisation |
| Important, suppression : `removeById` par orphelin reste quadratique | Acceptée comme limite, écrite ci-dessus ; hors du périmètre du patch (candidat C1) |
| Mineur, suppression : mesure avec l'adaptateur mémoire seulement | Acceptée : précisé ci-dessus, aucun gain annoncé avec une base sur fichier |
| Mineur, « identiques » ne compare que les totaux d'octets | Acceptée : chaque requête mesurée est rejouée une fois par version et comparée par empreinte SHA-256 du corps et de la base après la requête ([mesures/contenu.mjs](../mesures/contenu.mjs)) |
