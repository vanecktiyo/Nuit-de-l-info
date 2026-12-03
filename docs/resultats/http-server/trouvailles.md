# http-server : trouvailles à juger (liste fusionnée, à l'aveugle)

Cible : http-server v14.1.1, commit `af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f`, copie locale `cibles/http-server/`.
Code analysé : `bin/`, `lib/` et `public/` (hors tests, documentation, captures d'écran et verrou npm).

Cette liste regroupe les problèmes signalés par plusieurs analyses, une ligne par problème distinct, triée par fichier. Elle ne dit pas quelle analyse a signalé quoi. La « zone » couvre le code concerné ; ce n'est pas la ligne citée par les analyses.

Pour chaque trouvaille, le verdict attendu (dans `revue-codex.md`) :
- **VP** (vrai positif) : une vraie surconsommation de ressources, sur un chemin où elle compte ;
- **FP** (faux positif) : pas de surconsommation réelle, ou un coût négligeable présenté comme un problème ;
- **Discutable** : réel mais dépendant d'un choix de conception ou d'un usage rare ;
- la **ligne exacte** de l'instruction coûteuse (une seule ligne), et la raison en une phrase.

| # | Fichier | Zone | Problème allégué |
|---|---|---|---|
| H1 | `lib/core/index.js` | l. 40-90 ; l. 430-470 | Quand `gzip` ou `brotli` est activé, chaque requête teste l'existence des variantes `.br` / `.gz` et ouvre le `.gz` pour lire ses 2 premiers octets, sans aucun cache. |
| H2 | `lib/core/index.js`, `lib/core/show-dir/index.js` | l. 180-195 ; l. 30-35 | L'URL de la requête est analysée deux fois (`url.parse`) pour un affichage de dossier, et décodée deux fois. |
| H3 | `lib/core/index.js` | l. 200-212 | Les en-têtes configurés sont recopiés un par un (`Object.keys(...).forEach`) à chaque requête alors qu'ils ne changent pas. |
| H4 | `lib/core/index.js` | l. 235-250 | Pour chaque requête sur un fichier texte (HTML, JS, JSON, CSS…), tout le fichier est lu de façon synchrone dans le gestionnaire de requête pour détecter son encodage, y compris pour les requêtes `Range`, `HEAD` et les réponses 304. |
| H5 | `lib/core/index.js` | l. 330-345 | Dans le cas général, `stream.pipe(res)` ne détruit pas le flux de lecture si le client se déconnecte : descripteur de fichier et tampons restent retenus. |
| H6 | `lib/core/index.js`, `lib/core/show-dir/index.js` | l. 345-425 ; l. 40-60 et 150-160 | Un dossier est examiné deux fois (`stat` dans le cœur puis dans l'affichage de dossier), les solutions de repli s'enchaînent (`index.html`, `404.html`), et chaque réponse 404 relit `404.html` en entier. |
| H7 | `lib/core/show-dir/index.js` | l. 70-80 ; l. 135-140 | L'affichage d'un dossier pose `etag` et `last-modified` mais ne teste jamais `If-None-Match` / `If-Modified-Since` : la page est reconstruite et renvoyée en entier même si le client l'a déjà. |
| H8 | `lib/core/show-dir/index.js` | l. 80-140 | La page d'un dossier est construite en une seule chaîne en mémoire et envoyée sans compression. |
| H9 | `lib/core/show-dir/index.js` | l. 120-127 | Les comparateurs de tri appellent `localeCompare` sans collateur partagé : O(n log n) appels à chaque affichage de dossier. |
| H10 | `lib/core/show-dir/perms-to-string.js` | l. 10-20 | Un tableau de 8 chaînes est recréé pour chaque chiffre octal des permissions, soit 3 fois par ligne de l'affichage de dossier. |
| H11 | `lib/core/show-dir/sort-files.js` | l. 18-35 | Un `fs.stat` par entrée du dossier, tous lancés en même temps sans limite de concurrence. |
| H12 | `lib/core/show-dir/styles.js`, `lib/core/show-dir/index.js` | l. 10-20 ; l. 85-90 | Une feuille de styles contenant toutes les icônes en base64 est intégrée dans chaque page d'affichage de dossier, au lieu d'un fichier séparé que le navigateur pourrait garder en cache. |
| H13 | `public/index.html` | l. 9 | L'image de la page de démonstration n'a ni dimensions ni chargement différé, et son poids n'est pas vérifié. |
