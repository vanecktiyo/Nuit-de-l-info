# Analyse de consommation de ressources : `http-server/`

Aucun fichier n'a été modifié. Je n'ai rien exécuté ni mesuré : les gains sont des estimations tirées de la lecture du code, pas des benchmarks. Je n'ai pas mesuré non plus la taille de `icons.json` (65 entrées) ni celle de `turtle.png`.

## Gravité élevée

### 1. Lecture synchrone du fichier entier pour les fichiers texte
- **Fichier / ligne** : `lib/core/index.js:239-246`
- **Problème** :
  - Pour chaque fichier `text/*`, `application/json` ou `application/javascript`, le code appelle `fs.readFileSync(file)`.
  - Le but est seulement de détecter l'encodage avec `htmlEncodingSniffer`.
  - Cela bloque l'event loop pendant toute la lecture et charge le fichier complet en RAM, une fois par requête.
  - Le seuil `buffer.constants.MAX_LENGTH` vaut environ 2 à 4 Go, donc il ne protège pas vraiment.
  - La lecture a lieu même quand le résultat est inutile : requêtes `Range` (le flux `stream` est ignoré, ligne 288), `HEAD` et réponses `304` (le test se fait ligne 314, après la lecture).
- **Correction** :
  - Ne lire de façon asynchrone que les 1024 premiers octets (`fs.createReadStream(file, {start: 0, end: 1023})` ou `fh.read`). Le *prescan* HTML du sniffer ne regarde que cette zone.
  - Ne faire ce sniff qu'après le test 304, et seulement pour `text/html`.
  - Pour les autres types, utiliser `charset=UTF-8` directement.
  - Servir ensuite avec `fs.createReadStream`.
- **Gain attendu** : très élevé. La mémoire par requête passe de la taille du fichier à environ 1 Ko. L'event loop n'est plus bloquée, donc la latence reste stable sous charge concurrente.

### 2. Fuite de descripteurs de fichiers à l'abandon du client
- **Fichier / ligne** : `lib/core/index.js:337-343`
- **Problème** :
  - `stream.pipe(res)` ne détruit pas la source quand `res` se ferme prématurément.
  - Le handler ne s'attache qu'à `stream.on('close')`, qui n'arrive jamais si le flux reste en pause.
  - Chaque téléchargement interrompu peut donc laisser un fd ouvert et des buffers en mémoire.
  - La branche `Range` gère déjà ce cas (lignes 292-294), pas la branche normale.
- **Correction** : remplacer par `stream.pipeline(stream, res, err => { if (err) … })`, ou ajouter `res.on('close', () => stream.destroy())` comme dans la branche Range.
- **Gain attendu** : plus de fuite de fd ni de mémoire sur les gros fichiers et les clients lents ou coupés. Cela évite une saturation `EMFILE` à terme.

### 3. CSS avec 65 icônes base64 réinjecté dans chaque listing de dossier
- **Fichier / ligne** : `lib/core/show-dir/styles.js:13-17`, utilisé par `lib/core/show-dir/index.js:87`
- **Problème** :
  - Toutes les icônes sont encodées en `data:image/png;base64` dans une balise `<style>` inline.
  - Ce bloc est renvoyé intégralement à chaque affichage de dossier.
  - Il n'est pas cachable séparément et n'est pas compressé (voir 7).
  - Il représente probablement l'essentiel du poids de la page, même pour un dossier de 3 fichiers.
- **Correction** :
  - Ne générer que les règles `icon-*` réellement utilisées par les entrées listées.
  - Ou servir le CSS via une URL dédiée (par exemple `/__hs/icons.css`) avec `Cache-Control: immutable`.
  - Ou utiliser un sprite.
- **Gain attendu** : très élevé en poids de page. Le listing tombe probablement de plusieurs dizaines de Ko à quelques Ko, et le CSS est mis en cache côté navigateur.

## Gravité moyenne

### 4. `fs.stat` lancés sans limite de concurrence
- **Fichier / ligne** : `lib/core/show-dir/sort-files.js:20-35`
- **Problème** :
  - `paths.forEach` lance un `fs.stat` par entrée, tous en même temps.
  - Sur un dossier de plusieurs milliers de fichiers, cela sature le thread pool libuv (4 threads par défaut) et gonfle la mémoire des callbacks en attente.
  - Les requêtes des autres clients sont ralenties pendant ce temps.
- **Correction** :
  - Utiliser `fs.readdir(dir, {withFileTypes: true})` pour séparer dossiers et fichiers sans stat.
  - Ne faire `stat` que pour obtenir taille, date et permissions, avec une concurrence bornée (par exemple 32).
  - Ou utiliser `fs.promises` avec un pool.
- **Gain attendu** : moins de pics mémoire et de contention I/O sur les gros dossiers. Gain surtout sur la latence des autres requêtes.

### 5. Doublons de `stat`/`readdir` et fallbacks en cascade pour les dossiers et les 404
- **Fichier / ligne** : `lib/core/index.js:347-421` et `lib/core/show-dir/index.js:44-55, 154`
- **Problème** :
  - Un dossier est stat dans `statFile`, puis re-stat dans `showDir` (ligne 44).
  - Avec `autoIndex`, le middleware est rappelé pour `index.html`. En cas d'absence, il peut enchaîner sur la recherche de `404.html` avant de revenir au listing. Il y a ensuite un `stat` de `..` (ligne 154).
  - Chaque 404 coûte aussi 2 à 3 `stat` et une lecture complète de `404.html` via le problème 1.
- **Correction** :
  - Passer le `stat` déjà obtenu à `showDir`.
  - Court-circuiter la recherche de `404.html` pendant la sonde `index.html`.
  - Mettre en cache le contenu de `404.html` (invalidé par mtime).
- **Gain attendu** : environ 2 à 3 appels système de moins par listing ou par 404, et une lecture disque de moins par 404.

### 6. Le listing est reconstruit et renvoyé en entier même si le client a déjà la version
- **Fichier / ligne** : `lib/core/show-dir/index.js:72-75, 138-139`
- **Problème** :
  - L'`etag` et le `last-modified` sont posés, mais `If-None-Match` et `If-Modified-Since` ne sont jamais examinés.
  - Tout le travail (stat des entrées, tri, HTML) est refait, et la page complète est renvoyée.
- **Correction** : tester le 304 avant `readdir` et `sortFiles`.
- **Précaution** : le `stat` d'un dossier ne change pas quand le contenu d'un fichier est modifié. Il faut soit accepter cette fraîcheur (déjà tolérée par `max-age=3600`), soit faire dériver l'etag du listing.
- **Gain attendu** : sur les requêtes répétées, zéro transfert du corps et zéro I/O de stat.

### 7. Listing non compressé et construit entièrement en mémoire
- **Fichier / ligne** : `lib/core/show-dir/index.js:80-140`
- **Problème** :
  - Le HTML est accumulé dans une seule chaîne (`html +=`), puis envoyé avec `res.end(html)` sans `Content-Encoding`.
  - La mémoire est en O(nombre d'entrées).
  - Le HTML est très répétitif et le CSS base64 est volumineux, donc ils se compressent très bien.
- **Correction** :
  - Compresser en gzip ou brotli via `zlib` quand `Accept-Encoding` le permet.
  - Écrire les lignes au fil de l'eau avec `res.write`.
- **Gain attendu** : réduction du transfert réseau typiquement de 70 à 90 % sur ce type de HTML, et mémoire plus stable.

### 8. Tri avec `localeCompare` appelé dans le comparateur
- **Fichier / ligne** : `lib/core/show-dir/index.js:124-126`
- **Problème** :
  - `localeCompare` est coûteux et recrée un contexte de comparaison à chaque appel, soit O(n log n) appels.
  - Ligne 125, `renderFiles` contient des tuples `[nom, stat]`. `a.toString()` produit donc `"nom,[object Object]"`, ce qui est inutile en CPU et incorrect fonctionnellement : le tri dépend aussi du texte du stat.
- **Correction** :
  - Créer une fois `const collator = new Intl.Collator()`.
  - Trier avec `collator.compare(a[0], b[0])`, y compris pour `renderFiles`.
- **Gain attendu** : tri typiquement plusieurs fois plus rapide sur les gros dossiers.

### 9. Sonde gzip/brotli non mise en cache
- **Fichier / ligne** : `lib/core/index.js:64-90, 432-469`
- **Problème** :
  - Quand `gzip` ou `brotli` est activé, chaque requête fait un `stat` sur `.br` et/ou `.gz`.
  - Pour le gzip, elle ouvre en plus le fichier pour lire 2 octets (`hasGzipId12`). Cela fait 2 à 3 appels système supplémentaires par requête, même pour les fichiers sans variante compressée.
  - Par ailleurs, `shouldCompressGzip` (lignes 44-52) accepte `*`, `compress` et `deflate`, alors que le serveur répond en gzip.
- **Correction** :
  - Mettre en cache (Map avec clé = chemin, valeur = mtime/ino) l'existence et la validité des variantes.
  - Éventuellement supprimer la vérification de la signature magique.
  - Aligner la négociation sur `gzip` uniquement.
- **Gain attendu** : 1 à 3 opérations I/O de moins par requête sur les fichiers déjà vus.

## Gravité faible

### 10. Allocations répétées par ligne de listing
- **Fichier / ligne** : `lib/core/show-dir/perms-to-string.js:11-20`
- **Problème** : un tableau de 8 chaînes est recréé à chaque chiffre d'octal, donc 3 fois par ligne.
- **Correction** : sortir le tableau en constante de module.
- **Gain attendu** : petit mais gratuit sur les gros listings.

### 11. Parsing d'URL redondant et API dépréciée
- **Fichier / ligne** : `lib/core/index.js:183, 190-191` et `lib/core/show-dir/index.js:32-33`
- **Problème** :
  - `url.parse` est appelé deux fois par requête pour un listing.
  - `req.url` est décodé une fois pour validation (ligne 190), puis à nouveau dans `decodePathname`.
- **Correction** :
  - Parser une fois, par exemple avec `new URL`.
  - Transmettre le résultat au module `show-dir`.
- **Gain attendu** : négligeable par requête, mais lisible et supprime des API dépréciées.

### 12. Boucle de recopie des en-têtes à chaque requête
- **Fichier / ligne** : `lib/core/index.js:207-209`
- **Problème** : `Object.keys(headers).forEach(...)` est recalculé à chaque requête alors que les en-têtes sont statiques.
- **Correction** : précalculer le tableau de paires à la création du middleware.
- **Gain attendu** : micro-gain.

### 13. Page de démonstration
- **Fichier / ligne** : `public/index.html:9`
- **Problème** : l'image `turtle.png` n'a ni `width`/`height` ni `loading="lazy"`, et sa taille n'a pas été vérifiée.
- **Correction** : ajouter les dimensions et envisager un format WebP ou AVIF si l'image est lourde.
- **Gain attendu** : faible. Cette page n'est qu'un exemple.

## Défauts hors périmètre repérés en lisant le code
Ils ne sont pas des surconsommations, mais ils ont des effets visibles :
- `lib/core/index.js:39-40` : le `return text` placé avant la ligne de `replace` rend `ensureUriEncoded` inopérante, car la ligne suivante est du code mort.
- `lib/http-server.js:66-67` : la précédence de `||` et `?:` fait que `options.contentType` est ignoré dès que `ext` n'est pas `'html'`.

## Priorités
Je commencerais par les points 1, 2 et 3. Ils couvrent les plus gros risques : blocage de l'event loop, fuite de fd et poids des pages. Viennent ensuite les points 4, 6, 7 et 8 pour les gros dossiers.