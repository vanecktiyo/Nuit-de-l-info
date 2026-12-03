# Rapport GreenSkill : json-server/
Périmètre : 29 fichiers (27 de code ou de configuration lus), JS et HTML/CSS. Patterns vérifiés : G1–G11, W1–W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G9 | `src/server/router/plural.js:22` | Critique | `_embed` : pour chaque élément de la liste, `filter` parcourt toute la collection liée | Indexer la collection liée une seule fois par requête (`_.groupBy(collection, clé)`), puis lire `index[resource.id] \|\| []` | O(n·m) → O(n+m) |
| 2 | G9 | `src/server/router/plural.js:37` | Critique | `_expand` : `getById` (recherche linéaire) pour chaque élément | Construire un `Map` id → document une seule fois par requête | O(n·m) → O(n+m) |
| 3 | G9 | `src/server/mixins.js:27` | Élevée | `getRemovable` (appelé à chaque `DELETE`, `plural.js:316`) : `getById` linéaire pour chaque clé étrangère de chaque document | Pré-indexer les ids de chaque collection dans un `Set`, ou un `Map` si le document est nécessaire | O(total·m) → O(total) par suppression |
| 4 | G6 | `src/server/mixins.js:18` | Moyenne | `new RegExp(`${suffix}$`)` recréée pour chaque champ de chaque document (et refaite ligne 22). Le motif est constant pendant l'appel | Créer la regex une fois au début de `getRemovable` ; elle n'a pas de drapeau `g`, donc pas de risque de `lastIndex` | N compilations → 1 |
| 5 | G11 | `public/script.js:38` | Élevée | La page d'accueil télécharge tout `/db` pour n'afficher que les noms de ressources et leur nombre d'éléments | Ajouter une route légère (noms + longueurs) ou un `HEAD`/`X-Total-Count`, sans changer le rendu | Charge utile proportionnelle aux données → quelques octets |
| 6 | W4 | `src/cli/run.js:140` | Moyenne | `start()` est rappelée à chaque rechargement (`--watch`) et ajoute à chaque fois un écouteur `process.on('uncaughtException')` | Sortir l'enregistrement de `start()` pour le faire une seule fois, ou garder un drapeau | Écouteurs : n → 1 |

## Détail
- **#1 et #2** : ces deux boucles tournent à chaque `GET /name?_embed=` ou `?_expand=`. Le coût est quadratique, mais seulement quand ces paramètres sont utilisés. Avant de corriger, vérifier que l'ordre des éléments embarqués reste l'ordre d'origine. `groupBy` le conserve. Vérifier aussi que `getById` compare bien un id numérique et un id chaîne de la même façon : `lodash-id` utilise `String(id)`, donc la clé du `Map` doit être normalisée pareil.
- **#3** : à vérifier, la suppression en cascade doit garder la même sémantique, y compris les `undefined`. Les cascades successives ne sont pas calculées à nouveau.
- **#5** : à vérifier, l'affichage « Nx » doit rester identique pour les objets et les tableaux.
- **#6** : à vérifier, le comportement est identique puisque le handler appelle `process.exit(1)` au premier déclenchement.

## Candidats non confirmés (hors décompte)
- **G4, `plural.js:165` et `plural.js:176`** : la chaîne lodash (filtres et tri) est probablement évaluée deux fois, une fois pour `chain.size()` et une fois pour `chain.value()` ou la suite. À vérifier : mesurer sur une grande collection avec `_limit`/`_page`. Si c'est confirmé, matérialiser `chain.value()` une fois.
- **G10, `src/server/router/write.js:3`** : `db.write()` à chaque écriture. Avec `FileSync` de lowdb, c'est une réécriture synchrone complète du fichier dans le handler. À vérifier : le type d'adaptateur utilisé. Avec `FileAsync` ou `Memory`, ce n'est pas un problème. Une correction possible est un `write` différé et regroupé, mais cela change la durabilité.
- **G4, `plural.js:77-92`** : `db.get(name).value()` est relu et parcouru pour chaque paramètre de requête. Le coût est faible, car la boucle s'arrête au premier élément qui correspond. Seul le cas d'un paramètre absent de toutes les lignes parcourt toute la collection.

## Résumé
Critique : 2. Élevée : 2. Moyenne : 2. Faible : 0. Candidats : 3.

Faux positifs écartés :
- `plural.js:146` : `new RegExp(value, 'i')` a un motif dynamique issu de la requête (G6 ne s'applique pas).
- `load.js:38` : `+=` sur une chaîne en JS, sans retraitement à chaque tour (G1).
- `run.js:114`, `run.js:175` et `run.js:204` : E/S synchrone dans le CLI, au démarrage ou sur action manuelle (G10).
- `defaults.js` : `Cache-Control: no-cache` est posé après `express.static`, donc les fichiers statiques gardent leur cache (W5).
- Regex littérales de `plural.js` : elles ne sont pas recompilées.

Je n'ai rien corrigé ni mesuré. Dis-moi si tu veux que j'applique des corrections, par exemple #1 à #4.