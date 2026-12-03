# Rapport GreenSkill : http-server/
Périmètre : 15 fichiers JS lus (`lib/`, `bin/` non lu, JSON et HTML de `public/` non analysés). Langage : JavaScript (Node.js). Patterns vérifiés : G1 à G11. Les patterns W1 à W7 ne s'appliquent pas, car le code est côté serveur et il n'y a pas de JS navigateur.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G10 (aussi G5) | `lib/core/index.js:241` | Élevée | `fs.readFileSync(file)` dans le gestionnaire de requête, pour chaque fichier texte, HTML, JS, JSON ou CSS. Le fichier est lu en entier en mémoire et la boucle d'événements est bloquée pendant la lecture. | Ne lire que le début du fichier de façon asynchrone (1024 octets suffisent à `html-encoding-sniffer`) avec `fs.createReadStream(file, {start:0,end:1023})`. Servir ensuite le contenu avec `fs.createReadStream(file)`. | Mémoire par requête : O(taille du fichier) → O(1). Plus de blocage de la boucle d'événements. |
| 2 | G8 | `lib/core/show-dir/index.js:124` | Moyenne | `localeCompare` sans collateur partagé dans le comparateur de `sort`, soit O(n log n) appels sur un dossier de taille non bornée, à chaque affichage de dossier. Les lignes 125 et 126 sont identiques. | Créer un `const collator = new Intl.Collator()` au niveau du module et utiliser `collator.compare(a, b)`. | Constante par comparaison ; l'ordre de tri reste le même. |

## Détail
**1. `readFileSync` sur le chemin chaud** (`lib/core/index.js:241`). Chaque requête sur un fichier texte bloque tout le serveur pendant la lecture disque. Le contenu est aussi copié en mémoire, puis re-streamé via `Readable.from(bytes)`. La garde `stat.size < MAX_LENGTH` (environ 2 Go ou plus) ne borne rien en pratique.
- **À vérifier avant correction :** `Content-Length` vient déjà de `stat.size`, donc il ne change pas. Il faut conserver le charset détecté, en lisant au moins les 1024 premiers octets. Les erreurs doivent toujours passer par `status[500]`. Le cas `.gz` et `.br` doit rester tel quel : ces fichiers ne sont pas des types texte, mais `contentType` est évalué avant la réaffectation.
- **Autre point :** quand `stream` est pré-assigné, le flux n'est créé qu'après les en-têtes ; le déplacer ne change pas l'ordre des effets.

**2. Tri avec `localeCompare`** (`lib/core/show-dir/index.js:124`, aussi 125 et 126). Le gain réel est modeste.
- **À vérifier :** `renderFiles.sort(a => a.toString())` s'applique à des tuples `[nom, stat]`, donc la clé est `"nom,[object Object]"`. C'est un défaut de comportement, pas de performance. Une correction ne doit pas le changer sans accord.

## Candidats non confirmés (hors décompte)
- `lib/core/index.js:434-450` (gzip et brotli) : jusqu'à 3 `fs.stat` et 1 lecture de 2 octets par requête quand `gzip` ou `brotli` est activé. Ces appels sont nécessaires pour détecter les variantes précompressées. Un cache de `stat` serait possible mais change la fraîcheur des fichiers : à valider.
- `public/img/turtle.png` (W2) : poids et dimensions d'affichage non vérifiés. À examiner si `public/index.html` l'affiche en petit avec un original supérieur à 200 Ko.
- `lib/core/show-dir/sort-files.js:21` : un `stat` par entrée, en parallèle et sans limite. C'est nécessaire pour afficher taille, date et permissions, mais sur de très gros dossiers il faudrait limiter la concurrence (par ex. 64). Non confirmé sans mesure.

## Résumé
- **Critique :** 0. **Élevée :** 1. **Moyenne :** 1. **Faible :** 0.
- **Faux positifs écartés :**
  - `nonUrlSafeCharsRgx` (`index.js:37`) et les autres regex sont des littéraux JS, donc pas de recompilation (G6).
  - `lstatSync` (`http-server.js:38`) ne s'exécute qu'au démarrage (G10).
  - Le `Object.keys(headers).forEach` par requête porte sur très peu d'éléments (G4).
  - `opts.js` ne s'exécute qu'à l'initialisation.
- **Bug sans rapport avec la consommation :** `ensureUriEncoded` (`index.js:39`) contient un `return text` mort avant l'encodage réel, donc l'encodage n'est jamais appliqué. Je ne l'ai pas compté.

Je n'ai rien modifié. Je peux appliquer les corrections 1 et 2 et mesurer le gain si vous le souhaitez.