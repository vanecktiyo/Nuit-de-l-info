# Revue à l’aveugle de json-server 0.17.4

Les chemins sont relatifs à `cibles/json-server/`, au commit `78ea71375666d49145734689c097654c54f90686`.

| # | Verdict | Ligne exacte | Raison |
|---|---|---|---|
| J1 | VP | `public/index.html:5` | Au premier chargement, la page d’accueil bloque son rendu sur une feuille de styles externe et charge des polices d’icônes pour trois pictogrammes. |
| J2 | VP | `public/script.js:39` | La page d’accueil transfère et analyse la base entière pour afficher les noms et les tailles des collections. |
| J3 | FP | `public/script.js:69` | Sans réécriture configurée, la requête superflue ne produit qu’une petite réponse 404 par visite de l’accueil. |
| J4 | VP | `src/cli/run.js:140` | En mode `--watch`, chaque redémarrage ajoute un écouteur d’exception qui reste enregistré jusqu’à l’arrêt du processus. |
| J5 | VP | `src/cli/run.js:204` | En mode `--watch`, une écriture du serveur peut déclencher une lecture synchrone et une analyse de toute la base, suivies d’une comparaison avec l’état en mémoire. |
| J6 | Discutable | `src/server/body-parser.js:4` | Seuls les gros corps effectivement reçus mobilisent cette mémoire, le plafond de 10 Mo relève de la taille des données acceptées et `extended` est sans effet ici. |
| J7 | Discutable | `src/server/defaults.js:35` | Une durée de cache positive réduirait les revalidations HTTP mais retarderait la prise en compte des modifications de fichiers pendant le prototypage. |
| J8 | FP | `src/server/router/index.js:29` | Dans la CLI, le second montage ajoute un passage dans les middlewares dont les parseurs ignorent le corps déjà consommé. |
| J9 | Discutable | `src/server/index.js:4` | L’indentation augmente la taille du JSON sérialisé mais facilite l’inspection manuelle des réponses de cette API de prototypage. |
| J10 | VP | `src/server/mixins.js:18` | À chaque suppression, le balayage recrée une expression régulière identique pour chaque champ de la base, puis une seconde pour les champs qui correspondent. |
| J11 | VP | `src/server/mixins.js:27` | À chaque suppression, le contrôle des références refait une recherche linéaire dans la collection cible pour chaque clé étrangère. |
| J12 | Discutable | `src/server/mixins.js:48` | La génération automatique reparcourt la collection pour respecter la règle du maximum courant, avec un coût surtout visible lors de créations nombreuses. |
| J13 | Discutable | `src/server/mixins.js:70` | Les recherches `q` reconvertissent les valeurs visitées à chaque requête, tandis qu’un cache profiterait surtout aux recherches répétées et devrait suivre les mutations. |
| J14 | VP | `src/server/router/delay.js:10` | Le middleware arme un minuteur même sans `_delay` et cumule les attentes quand la requête traverse plusieurs routeurs. |
| J15 | FP | `src/server/router/nested.js:11` | Mettre au singulier un seul nom de ressource par requête imbriquée représente un coût négligeable dans son traitement. |
| J16 | VP | `src/server/router/plural.js:24` | Le parcours complet de la collection liée pour chaque élément à enrichir domine le coût du recalcul du singulier. |
| J17 | VP | `src/server/router/plural.js:39` | La recherche linéaire de la relation pour chaque élément à enrichir domine le coût du recalcul du pluriel. |
| J18 | VP | `src/server/router/plural.js:79` | Pour chaque clé absente, la validation parcourt toute la collection en mémoire, y compris pour `_page` lorsque les documents n’ont pas ce champ. |
| J19 | VP | `src/server/router/plural.js:146` | Pour `_like`, la même expression est recréée pour chaque élément et chaque valeur du filtre, tandis que le chemin et la plupart des tests de suffixe sont déjà préparés en amont. |
| J20 | VP | `src/server/router/plural.js:165` | Pour une liste paginée ou limitée, la conversion du total en valeur d’en-tête réexécute les filtres et le tri que la construction de la réponse évalue aussi. |
| J21 | VP | `src/server/router/plural.js:221` | Une lecture de liste recopie en profondeur tous les éléments renvoyés même sans relation à ajouter. |
| J22 | VP | `src/server/router/write.js:3` | Une base sur fichier est sérialisée et réécrite en entier, même inchangée en mode `_isFake`, avec des écritures asynchrones dans la CLI et synchrones via `FileSync`. |

## Surconsommation hors liste

- `src/server/router/plural.js:318` — Après la détection des orphelins, chaque suppression relance une recherche et retire un élément de son tableau, y compris plusieurs recherches du même document si plusieurs de ses références sont absentes.

## Revue adverse des corrections

Les écarts de comportement ci-dessous ont été reproduits sur les copies avant et après, sous Node 24.12.0. Ils concernent l’API en mémoire, qui accepte un objet JavaScript (`cibles/json-server/README.md:471`).

### `embed-index.patch`

- **Bloquant** `patches/embed-index.patch:27` et `patches/embed-index.patch:46`. L’index fige la valeur de la clé étrangère lors du premier parcours. Avec deux articles et un commentaire dont l’accesseur `postId` renvoie successivement les identifiants 1 et 2, `GET /posts?_embed=comments` passe de [1, 1] à [1, 0] commentaires inclus. Le statut reste 200.
- **Important** `patches/embed-index.patch:62` et `patches/expand-index.patch:63`. Les deux diffs se chevauchent dans la boucle qui enrichit la liste. La vérification `git apply --check` du second patch échoue dans les deux ordres. Les tests et les mesures publiés portent sur les patchs isolés.
- **Mineur** `mesures/resultats.json:25` et `mesures/lancer.mjs:22`. Le ×1,1 sur la petite base correspond à une amélioration dans une seule des trois paires. Le banc publié utilise des listes complètes. Sur une page d’un seul article, l’index parcourt encore tous les commentaires pour éviter un seul filtrage. Cette charge reste hors du tableau des gains.

### `expand-index.patch`

- **Bloquant** `patches/expand-index.patch:23` et `patches/expand-index.patch:40`. Un commentaire référence le premier article, et l’accesseur `id` d’un article suivant lève une exception à la lecture. `GET /comments?_expand=post` passe de 200 à 500. `getById` s’arrêtait à la première correspondance. La construction de l’index lit aussi les identifiants qui suivent.
- **Important** `patches/expand-index.patch:39` et `mesures/lancer.mjs:23`. Le ×26,3 est mesuré sur la grande liste complète. Pour une page d’un seul commentaire dont le parent est en tête, l’ancien code trouve le parent immédiatement et le patch parcourt toute la collection liée. Cette charge reste hors du tableau des gains.

### `suppression-cascade.patch`

- **Bloquant** `patches/suppression-cascade.patch:31` et `patches/suppression-cascade.patch:55`. Le `Set` lit les identifiants après une correspondance valide. Avec un commentaire lié au premier utilisateur et un utilisateur suivant dont l’accesseur `id` non énumérable lève à la lecture, `DELETE /posts/1` passe de 200 à 500. L’article est déjà retiré de la base en mémoire quand l’erreur survient (`cibles/json-server/src/server/router/plural.js:313`).
- **Important** `patches/README.md:22` et `cibles/json-server/src/server/router/plural.js:316`. Le gain de complexité concerne la recherche des références. La suppression appelle toujours `removeById` par orphelin, avec recherche et retrait dans un tableau. Cette phase peut rester quadratique pour une forte cascade. Le scénario chronométré supprime un article avec 7 à 12 commentaires directs selon la base (`mesures/lancer.mjs:24`, `mesures/donnees.mjs:29`).
- **Mineur** `tools/bench/mesure.mjs:75` et `cibles/json-server/src/server/router/write.js:3`. Le facteur ×37,8 porte sur l’adaptateur mémoire. La latence avec réécriture de la base sur fichier reste à mesurer.

### Vérification commune des réponses

- **Mineur** `patches/README.md:21`, `mesures/lancer.mjs:49` et `tools/bench/mesure.mjs:119`. Pour les requêtes chronométrées, « identiques » signifie que les deux totaux d’octets du premier passage sont égaux. La comparaison de contenu se fait sur le jeu de caractérisation, après normalisation du JSON et avec les seules valeurs de statut pour les HTTP 500 (`patches/caracterisation.mjs:52`).
