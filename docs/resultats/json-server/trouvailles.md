# json-server : trouvailles à juger (liste fusionnée, à l'aveugle)

Cible : json-server v0.17.4, commit `78ea71375666d49145734689c097654c54f90686`, copie locale `cibles/json-server/`.
Code analysé : `src/` et `public/` (hors tests, fixtures, code compilé `lib/`, documentation et verrou npm).

Cette liste regroupe les problèmes signalés par plusieurs analyses, une ligne par problème distinct, triée par fichier. Elle ne dit pas quelle analyse a signalé quoi. La « zone » couvre le code concerné ; ce n'est pas la ligne citée par les analyses.

Pour chaque trouvaille, le verdict attendu (dans `revue-codex.md`) :
- **VP** (vrai positif) : une vraie surconsommation de ressources, sur un chemin où elle compte ;
- **FP** (faux positif) : pas de surconsommation réelle, ou un coût négligeable présenté comme un problème ;
- **Discutable** : réel mais dépendant d'un choix de conception ou d'un usage rare ;
- la **ligne exacte** de l'instruction coûteuse (une seule ligne), et la raison en une phrase.

| # | Fichier | Zone | Problème allégué |
|---|---|---|---|
| J1 | `public/index.html` | l. 3-8 | La feuille de styles Font Awesome complète est chargée depuis un CDN, de façon bloquante et avec ses polices, pour trois icônes. |
| J2 | `public/script.js` | l. 38-44 | La page d'accueil télécharge toute la base (`/db`) pour n'afficher que le nom de chaque ressource et son nombre d'éléments. |
| J3 | `public/script.js` | l. 68-76 | Une requête `__rules` part à chaque visite, même quand il n'y a pas de règles (elle finit en 404). |
| J4 | `src/cli/run.js` | l. 130-145 | `start()`, rappelée à chaque rechargement en mode `--watch`, ajoute à chaque fois un écouteur `process.on('uncaughtException')` qui n'est jamais retiré. |
| J5 | `src/cli/run.js` | l. 195-227 | En mode `--watch`, chaque événement sur le fichier de base (y compris les écritures du serveur lui-même) relit, analyse et compare toute la base. |
| J6 | `src/server/body-parser.js` | l. 1-6 | La limite de taille du corps de requête (10 Mo) permet de garder 10 Mo en mémoire par requête ; l'option `extended` passée à `json()` est sans effet. |
| J7 | `src/server/defaults.js` | l. 30-40 | Les fichiers statiques sont servis sans `maxAge` : le navigateur les revalide à chaque visite. |
| J8 | `src/server/defaults.js`, `src/server/router/index.js` | l. 68-70 ; l. 29 | Le parseur de corps de requête est déclaré deux fois sur la même route. |
| J9 | `src/server/index.js` | l. 1-9 | Toutes les réponses JSON sont indentées (`json spaces: 2`) : réponses plus lourdes et sérialisation plus coûteuse. |
| J10 | `src/server/mixins.js` | l. 12-38 (`getRemovable`) | Une expression régulière au motif constant est recréée pour chaque champ de chaque document. |
| J11 | `src/server/mixins.js` | l. 12-38 (`getRemovable`) | À chaque suppression, une recherche linéaire dans la collection référencée est faite pour chaque clé étrangère de chaque document. |
| J12 | `src/server/mixins.js` | l. 40-52 (`createId`) | Chaque création d'élément parcourt toute la collection pour trouver le plus grand identifiant. |
| J13 | `src/server/mixins.js`, `src/server/router/plural.js` | l. 55-74 ; l. 102-110 | La recherche plein texte (`?q=`) convertit chaque valeur de chaque élément en minuscules, récursivement, à chaque requête, sans cache. |
| J14 | `src/server/router/delay.js` | l. 1-11 | Un minuteur et une fermeture sont créés à chaque requête, même sans délai demandé, et peuvent se cumuler entre routeurs. |
| J15 | `src/server/router/nested.js` | l. 9-22 | La forme au singulier du nom de ressource est recalculée à chaque requête imbriquée. |
| J16 | `src/server/router/plural.js` | l. 15-28 (`embed`) | Pour chaque élément de la liste, toute la collection liée est filtrée ; la forme au singulier du nom est aussi recalculée à chaque élément. |
| J17 | `src/server/router/plural.js` | l. 31-43 (`expand`) | Pour chaque élément de la liste, l'élément lié est cherché linéairement dans sa collection ; le nom au pluriel est aussi recalculé à chaque élément. |
| J18 | `src/server/router/plural.js` | l. 75-95 | Chaque paramètre de requête relit la collection et la parcourt ; une clé absente de tous les éléments force un parcours complet. |
| J19 | `src/server/router/plural.js` | l. 120-155 | Dans le filtre, une expression régulière est compilée pour chaque élément et chaque valeur alors que la valeur ne change pas pendant la requête ; d'autres calculs (chemin, suffixes) sont refaits à chaque tour et un tableau est alloué par élément. |
| J20 | `src/server/router/plural.js` | l. 160-230 | La chaîne lodash paresseuse est évaluée deux fois (taille, puis valeur ou découpage) : le filtre et le tri sont rejoués. |
| J21 | `src/server/router/plural.js` | l. 215-225 | Le résultat est copié en profondeur (`cloneDeep`) même quand ni `_embed` ni `_expand` n'est demandé. |
| J22 | `src/server/router/write.js` | l. 1-6 | Après chaque modification, toute la base est réécrite sur disque de façon synchrone, y compris quand rien n'a changé (mode `_isFake`). |
