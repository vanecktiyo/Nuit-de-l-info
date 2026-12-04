# Signaux Grep des patterns GreenSkill

À lire seulement pour une grande cible (plus de ~40 fichiers ou ~3 000 lignes de code) :
lance ces recherches (plusieurs dans un même tour), puis lis seulement les zones trouvées.
Syntaxe ripgrep. Un signal ne fait que repérer un candidat : le contexte décide (la plupart
des patterns ne posent problème que dans une boucle ou du code appelé souvent).

## G1 : Concaténation de chaînes en boucle

- `\w+\s*\+=\s*["'$@\`]` ; `\w+\s*\+=\s*\w+(\.ToString\(\)|\.toString\(\))?\s*;`
- `\w+\s*=\s*\w+\s*\+\s*["']` (forme `s = s + "…"`)
- PHP : `\$\w+\s*\.=`

## G2 : Appels réseau / BDD en boucle (N+1)

- JS/TS : `await\s+(fetch|axios|\w+\.(get|post|query|find\w*|findOne|findById|execute))\(` ;
  `\.(forEach|map)\(\s*async` ; `Promise\.all\(\s*\w+\.map\(`
- Python : `requests\.(get|post)\(` ; `cursor\.execute\(` ; `\.objects\.(get|filter)\(` ;
  accès à une relation ORM dans une boucle (`for .* in .*:` puis `\w+\.\w+_set\.` ou `\.\w+\.all\(\)`)
- C# : `await\s+(_?\w*[cC]ontext|_?http\w*|client)\.\w+` ; `\.Include\(` absent
- Java : `repository\.\w+\(` ; `restTemplate\.` ; `HttpClient` ; JPA `@OneToMany` en `LAZY` parcouru
- PHP : `\$\w+->query\(` ; `mysqli_query\(` ; `file_get_contents\(['"]https?:`

## G3 : Lectures de fichier répétées

- `readFileSync\(|readFile\(|fs\.promises\.readFile` ; `open\(` ; `json\.load\(` ;
  `File\.(ReadAllText|ReadAllLines|ReadAllBytes|OpenRead)\(` ; `Files\.(readString|readAllLines|readAllBytes)\(` ;
  `file_get_contents\(|fopen\(` ; `ConfigurationManager|IConfiguration\[` relu à chaque appel.

## G4 : Calcul invariant dans une boucle

- - **Signaux** (peu fiables par motif : lire les corps de boucle) :
  - appel coûteux dans la condition : `(for|while)\s*\(.*\.(filter|map|split|querySelectorAll|getElementsBy\w+|keys|values|count|Count\(\)|size\(\))\(`
  - Python : `for .* in range\(len\((.*)\.\w+\(` ; `for .* in sorted\(`
  - dans le corps : `document\.(querySelector|getElementById)\(` ; `JSON\.parse\(` ;
    `Object\.(keys|values|entries)\(` ; `new Date\(\)` ; `\.toLowerCase\(\)|\.toUpperCase\(\)` sur une valeur fixe

## G5 : Fichier chargé en entier au lieu d'être lu en flux

- `readFileSync\(.*\)\.toString\(\)\.split|readFile.*\.split\(['"]\\n` ;
  `\.read\(\)\.split|\.readlines\(\)` ; `File\.ReadAllLines\(|File\.ReadAllText\(` ;
  `Files\.readAllLines\(|Files\.readString\(` ; `file\(\$|file_get_contents\(` ;
  `(readFile|readFileSync)\(` dont le résultat est envoyé, copié ou écrit (`fetch\(`, `body:`,
  `res\.(send|end)\(`, `writeFile`, `upload`)

## G6 : Regex recompilées

- `new RegExp\(` ; `new Regex\(` ; `Pattern\.compile\(` ;
  `\.(matches|replaceAll|replaceFirst)\(\s*"` ; `re\.(match|search|sub|findall|split|fullmatch)\(`

## G7 : Polling actif

- `setInterval\(` ; `setTimeout\(.*,\s*\d{1,4}\)` en récursion ;
  `while\s*\(\s*(true|!\w+)\s*\)` ; `while True:` ; `Thread\.sleep\(|Thread\.Sleep\(|time\.sleep\(|Task\.Delay\(` dans une boucle.

## G8 : Objets créés inutilement en boucle

- `new (Intl\.\w+|RegExp|HttpClient|SimpleDateFormat|DecimalFormat|ObjectMapper|Gson|JsonSerializerOptions|Random|XMLHttpRequest|TextEncoder|TextDecoder)\(` ;
  `\.toLocaleString\(.*\{` et `\.toLocaleDateString\(.*\{` (créent un formateur à chaque appel) ;
  Python `requests\.(get|post)\(` dans une boucle (pas de `Session`) ; `datetime\.now\(\)` répété ;
  `\[\.\.\.\w+\]|\{\s*\.\.\.\w+\s*\}` (copies) dans une boucle ;
  `cloneDeep\(|structuredClone\(|JSON\.parse\(\s*JSON\.stringify\(` (copies profondes) sur un chemin fréquent.

## G9 : Recherche linéaire répétée dans une collection

- `\.(includes|indexOf|find|findIndex|some|filter)\(` dans une boucle ;
  Python `if .* (not )?in \w+:` où `\w+` est une liste ; C# / Java `\.(Contains|contains|IndexOf|indexOf|Any|FirstOrDefault)\(`
  sur une `List` dans une boucle ; boucles imbriquées qui comparent des identifiants.

## G10 : E/S synchrones bloquantes sur un chemin chaud

- `(readFileSync|writeFileSync|appendFileSync|existsSync|readdirSync|statSync|execSync)\(`
  dans un gestionnaire (`app\.(get|post|use)\(`, `createServer\(`, `export (default )?async function`) ;
  Python `requests\.` ou `time\.sleep\(` dans `async def` ; C# `\.Result\b|\.Wait\(\)|GetAwaiter\(\)\.GetResult\(\)` ;
  navigateur : `XMLHttpRequest` avec `open\(.*,\s*false\)`.

## G11 : Données chargées en trop (pas de filtre ni de pagination côté source)

- `SELECT\s+\*` ; `\.(findAll|find)\(\s*(\{\s*\})?\s*\)` ;
  `\.objects\.all\(\)` suivi d'un filtre Python ; C# `\.ToList\(\)\s*\.(Where|Select|First|Count)` ;
  `fetch\(.*\)` d'une liste complète puis `\.filter\(|\.slice\(0,` côté client ; `LIMIT` / `take` absents
  sur une liste affichée.

## W1 : Manipulations du DOM dans une boucle

- `innerHTML\s*\+=` ; `\.(appendChild|append|prepend|insertBefore|insertAdjacentHTML|insertAdjacentElement)\(`
  dans une boucle ; `\.style\.\w+\s*=` dans une boucle ;
  lectures de mise en page mêlées aux écritures : `(offset|client|scroll)(Width|Height|Top|Left)|getBoundingClientRect\(|getComputedStyle\(`.

## W2 : Images trop lourdes ou non dimensionnées

- `<img` sans `width=` / `height=` (ou sans `aspect-ratio` CSS), sans `loading=` hors du premier écran,
  sans `srcset` pour les grandes images ;
- `\.(png|jpe?g|gif|bmp|tiff?)["')]` (formats non optimisés pour des photos ou illustrations) ;
- poids des fichiers : lister les images de plus de 200 Ko
  (`find <cible> -type f \( -iname '*.png' -o -iname '*.jp*g' -o -iname '*.gif' -o -iname '*.webp' \) -size +200k`).

## W3 : `fetch` répétés pour les mêmes données

- `fetch\(|axios\.(get|post)\(|\$\.(get|getJSON|ajax)\(|new XMLHttpRequest`
  -> regrouper par URL : la même URL (ou le même fichier, par ex. `collections.json`)
  appelée à plusieurs endroits, ou dans une fonction appelée à chaque rendu, clic ou changement de vue.

## W4 : Écouteurs d'événements (et timers, observers) jamais retirés

- comparer les nombres de `addEventListener\(` et de `removeEventListener\(` (ou
  `signal:`) ; `setInterval\(` sans `clearInterval\(` ; `new (IntersectionObserver|MutationObserver|ResizeObserver)\(`
  sans `disconnect\(` ; React `useEffect\(` qui ajoute un écouteur sans fonction de nettoyage
  (`return\s*\(\)\s*=>`) ; `window\.addEventListener|document\.addEventListener` dans une fonction de rendu.

## G12 : Ressource non libérée

- Node : `\.pipe\(` sans `pipeline\(` ni `on\(['"]close` à côté ; `createReadStream\(|createWriteStream\(` ;
  Python : `=\s*open\(` hors `with` ; Java : `new (FileInputStream|FileReader|BufferedReader|Socket)\(`
  hors `try \(` ; C# : `new (FileStream|StreamReader|SqlConnection)\(` sans `using`.

## W5 : Données rechargées à chaque page

- même `fetch` de données (JSON, configuration) dans le script de chaque page ;
  en-têtes de cache absents ou `Cache-Control: no-store|no-cache` sur des ressources statiques
  (`Cache-Control`, `headers`, `.htaccess`, `netlify.toml`, `vercel.json`, `nginx.conf`) ; fichiers
  statiques sans empreinte dans le nom (`app.js` au lieu de `app.3f2a.js`) ; `fetch\(.*\{\s*cache:\s*['"]no-store`.

## W6 : Bundles JS inutilement gros

- `import \* as \w+ from` ; `import \w+ from ['"](lodash|moment|jquery|rxjs)['"]` ;
  `require\(['"](lodash|moment)['"]\)` ; dépendances lourdes dans `package.json` pour un petit usage ;
  dépendances inutilisées (déclarées mais jamais importées) ; pas d'`import\(` dynamique pour des
  parties rarement utilisées ; `sourcemap: true` ou `minify: false` en production.

## W7 : Événements haute fréquence non limités

- `addEventListener\(\s*['"](scroll|resize|mousemove|pointermove|touchmove|wheel|input|keyup)['"]`
  ou `on(scroll|resize|mousemove)\s*=` dont le gestionnaire fait un calcul, un accès au DOM ou un `fetch`.
