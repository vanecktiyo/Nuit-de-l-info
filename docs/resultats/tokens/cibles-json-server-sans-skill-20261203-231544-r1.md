# Analyse des surconsommations de ressources de `json-server/`

Je n'ai modifié aucun fichier. Les gains sont des estimations d'après la lecture du code. Je n'ai rien mesuré ni exécuté. Je n'ai pas non plus ouvert `public/style.css`, `favicon.ico`, `validate-data.js`, `get-full-url.js` ni `cli/utils/*`.

## Gravité haute

**1. Écriture disque synchrone et complète à chaque mutation**
- Fichier : `src/server/router/write.js:3` (utilisé par `plural.js:331-338` et `singular.js:53`)
- Problème : `db.write()` avec l'adaptateur lowdb `FileSync` sérialise toute la base (`JSON.stringify` indenté) et fait un `writeFileSync` à chaque POST, PUT, PATCH ou DELETE. Cela bloque la boucle d'événements et coûte O(taille de la base) en CPU et en E/S, même pour modifier un champ.
- Même en mode `_isFake` (`plural.js:258`, `281`, `310`), où rien n'est modifié, `w` réécrit quand même le fichier.
- Correction :
  - Ne pas enregistrer le middleware d'écriture quand `opts._isFake` est vrai.
  - Passer à un adaptateur asynchrone (`FileAsync`) ou regrouper les écritures avec un debounce de quelques centaines de ms.
  - Sérialiser sans indentation.
- Gain : E/S et CPU d'écriture divisés par le nombre de mutations regroupées. Plus aucune écriture pour `_isFake`. La boucle d'événements n'est plus bloquée.

**2. Suppression en cascade quadratique**
- Fichier : `src/server/mixins.js:12-38`, appelé depuis `plural.js:316`
- Problème : chaque `DELETE` parcourt tous les documents de toutes les collections, tous leurs champs, et reconstruit deux `new RegExp(...)` par champ (lignes 18 et 22). Pour chaque clé étrangère, `_.getById` fait une recherche linéaire (ligne 27). Le coût est environ O(documents × champs × taille de la collection référencée). Ensuite, `removeById` est appelé un par un (`plural.js:317-319`).
- Correction :
  - Compiler la regex une seule fois, hors des boucles.
  - Construire un `Set` d'identifiants par collection.
  - Ne tester que les collections qui référencent la ressource supprimée.
- Gain : de quadratique à linéaire. Plusieurs ordres de grandeur sur de grosses bases, et beaucoup moins d'allocations de regex.

**3. `_embed` en O(N×M)**
- Fichier : `src/server/router/plural.js:15-28`
- Problème : pour chaque élément retourné, la collection externe entière est filtrée (`.filter(query)`). `pluralize.singular(name)` est aussi recalculé à chaque élément (ligne 20), alors qu'il ne dépend pas de l'élément.
- Correction : sortir `singular` de la boucle, et faire un seul `_.groupBy(externe, clé)` par requête, puis des lectures dans la table.
- Gain : de O(N×M) à O(N+M).

**4. Double évaluation de la chaîne lodash (filtre et tri rejoués)**
- Fichier : `src/server/router/plural.js:165`, `176`, `213-217`, `226`
- Problème : la chaîne lodash est paresseuse. `chain.size()` (ligne 165) exécute tout le filtre et le tri, puis `chain.value()` (ligne 176) ou `slice(...).value()` (ligne 226) les rejoue. Le tri porte sur tout le jeu filtré avant le découpage.
- Correction : matérialiser une seule fois (`const filtered = chain.value()`), puis lire `filtered.length` et découper ce tableau.
- Gain : environ ÷2 du CPU sur les requêtes paginées.

**5. `GET /db` et page d'accueil : base entière téléchargée pour afficher des compteurs**
- Fichiers : `public/script.js:38-44`, `src/server/router/index.js:48-50`
- Problème : la page d'accueil télécharge et parse toute la base pour n'afficher que des noms et des longueurs. Le serveur la sérialise en entier, indentée (voir point 9).
- Correction : exposer un endpoint léger renvoyant `{nom: longueur}`, ou ne pas récupérer la base côté page.
- Gain : transfert réduit de la taille de la base à quelques octets, et moins de CPU côté serveur et client.

**6. Mode `--watch` : relecture et comparaison complète à chaque événement fichier**
- Fichier : `src/cli/run.js:195-227`
- Problème : `fs.watch` se déclenche aussi sur les écritures de lowdb elles-mêmes (écriture atomique, plusieurs événements par sauvegarde). Chaque événement fait `readFileSync`, `jph.parse` et `_.isEqual` sur toute la base. Chaque mutation API déclenche donc une relecture complète.
- Correction : debounce, comparer d'abord `mtime` et taille, et ignorer les écritures du processus lui-même.
- Gain : suppression de la plupart des lectures, parsings et comparaisons profondes en mode watch.

**7. Poids de page : Font Awesome complet pour 3 icônes**
- Fichier : `public/index.html:3-8` (icônes utilisées aux lignes 23, 28 et 33)
- Problème : la feuille `all.css` est chargée depuis un CDN tiers, en bloquant le rendu, avec ses polices web. Cela ajoute une requête DNS/TLS externe et probablement plus de 100 Ko pour trois pictogrammes.
- Correction : remplacer par 3 SVG inline ou supprimer les icônes.
- Gain : environ 1 à 3 requêtes et plusieurs dizaines à centaines de Ko en moins, plus un rendu non bloqué. Le poids exact des fichiers reste à mesurer.

## Gravité moyenne

**8. Regex recréée par élément, allocations inutiles dans le filtre**
- Fichier : `src/server/router/plural.js:125-152`
- Problème : `new RegExp(value, 'i')` est compilée pour chaque élément et chaque valeur (ligne 146). `_.get(element, path)` (ligne 130) et les tests `/_gte$/` (ligne 138) sont réévalués à chaque tour. `.map().reduce()` alloue un tableau par élément (lignes 126-151).
- Correction : pré-compiler les regex et calculer les drapeaux hors de la boucle, puis utiliser `some` ou `every` avec sortie anticipée.
- Gain : moins de CPU et de pression sur le ramasse-miettes sur les filtres `_like` et multi-valeurs.

**9. `json spaces: 2` sur toutes les réponses**
- Fichier : `src/server/index.js:4`
- Problème : toutes les réponses JSON sont indentées, ce qui alourdit la taille, la sérialisation et le temps de compression.
- Correction : désactiver par défaut ou conditionner à `NODE_ENV !== 'production'`.
- Gain : environ 10 à 30 % de poids brut en moins, un peu moins après gzip.

**10. `cloneDeep` systématique**
- Fichier : `src/server/router/plural.js:221`
- Problème : le résultat est cloné en profondeur même sans `_embed` ni `_expand`. Sans pagination, c'est toute la collection filtrée qui est copiée.
- Correction : ne cloner que si `_embed` ou `_expand` est présent, et alors uniquement la page.
- Gain : mémoire et CPU en O(résultat) économisés sur les listes simples.

**11. Recherche plein texte coûteuse**
- Fichier : `src/server/router/plural.js:102-110`, `src/server/mixins.js:55-74`
- Problème : chaque valeur subit `toString().toLowerCase()` à chaque requête, avec récursion via `_.deepQuery` (appel par mixin). Rien n'est mis en cache.
- Correction : passer à `deepQuery` itératif, ou précalculer un texte indexé par document.
- Gain : CPU réduit sur les requêtes `?q=`.

**12. `expand` : recherche linéaire par élément, et `pluralize` dans la boucle**
- Fichier : `src/server/router/plural.js:31-43`
- Problème : `getById` est linéaire, et `pluralize(innerResource)` (ligne 34) est recalculé pour chaque élément.
- Correction : sortir `pluralize` de la boucle et construire une `Map` id→objet par requête.
- Gain : O(N×M) devient O(N+M).

**13. Écouteur `uncaughtException` empilé à chaque rechargement**
- Fichier : `src/cli/run.js:140`
- Problème : `start()` ajoute un écouteur à chaque rechargement en mode watch. Cela provoque une fuite mémoire lente et un avertissement `MaxListeners`.
- Correction : enregistrer l'écouteur une seule fois, hors de `start()`.
- Gain : mémoire stable lors des rechargements répétés.

**14. Limite du body à 10 Mo**
- Fichier : `src/server/body-parser.js:4`
- Problème : chaque requête peut bufferiser 10 Mo en mémoire. Le paramètre `extended: false` passé à `json()` n'a aucun effet.
- Correction : abaisser la limite (par exemple 1 Mo, configurable) et retirer l'option inutile.
- Gain : pic mémoire par requête borné.

## Gravité basse

**15. Timer et closure à chaque requête (`delay`)**
- Fichier : `src/server/router/delay.js:6-10`, monté dans `plural.js:12`, `singular.js:8` et `nested.js:7`
- Problème : un délai par défaut de 1 ms impose un `setTimeout` et une closure `pause(...)` à chaque requête. Le routeur imbriqué plus le routeur pluriel peuvent cumuler 2 timers.
- Correction : appeler `next()` directement si `_delay` est absent.
- Gain : moins de latence et de timers, surtout sous forte charge.

**16. `pluralize` à chaque requête imbriquée**
- Fichier : `src/server/router/nested.js:11` et `19`
- Problème : `pluralize.singular` est recalculé à chaque requête.
- Correction : mettre en cache dans une `Map`.
- Gain : léger.

**17. Génération d'identifiant en O(N)**
- Fichier : `src/server/mixins.js:48`
- Problème : `maxBy` parcourt toute la collection à chaque POST.
- Correction : garder un compteur par collection.
- Gain : insertions en O(1).

**18. Scan complet pour une clé de requête inconnue**
- Fichier : `src/server/router/plural.js:77-92`
- Problème : une clé absente de la base force un parcours de toute la collection, et la collection est relue à chaque clé.
- Correction : tester la présence de la clé une seule fois, sur un échantillon ou un index de clés.
- Gain : léger pour les requêtes avec paramètres inconnus.

**19. Double `body-parser` sur la route CLI**
- Fichiers : `src/server/defaults.js:68-70` et `src/server/router/index.js:29`
- Problème : le parseur est déclaré deux fois. Le second passage est court-circuité par `req._body`, donc le surcoût est minime.
- Correction : n'en garder qu'un.

**20. Requête `__rules` systématique**
- Fichier : `public/script.js:68-76`
- Problème : une seconde requête part toujours, même sans règles. Elle traverse le routeur et finit en 404 JSON.
- Correction : fusionner avec le premier appel ou ignorer l'absence de règles.
- Gain : une requête en moins par visite.

**21. Cache statique**
- Fichier : `src/server/defaults.js:35`
- Problème : `express.static` est servi sans `maxAge`.
- Correction : définir un `maxAge` pour les fichiers statiques.
- Gain : moins de requêtes de revalidation. Impact faible, car la page est légère.

## Priorités

Les gains les plus nets viennent des points 1, 2, 3, 4 et 7. Pour des bases de petite taille (quelques centaines d'éléments), l'impact réel de la plupart de ces points reste faible. Les points 1, 2 et 6 sont ceux qui comptent dès que la base grossit.