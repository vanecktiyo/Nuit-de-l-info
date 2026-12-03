# Catalogue des patterns GreenSkill

Chaque pattern donne : la ressource gaspillée, la gravité par défaut (à ajuster avec les
règles de SKILL.md), les langages concernés, les **signaux** à chercher avec Grep
(syntaxe ripgrep), quand **confirmer** ou **écarter**, la **correction** et la **mesure** du gain.

Les signaux ne font que repérer des candidats. Le contexte décide : la plupart des patterns
ne posent problème que **dans une boucle** (`for`, `while`, `forEach`, `map`, `reduce`,
compréhension Python, LINQ) ou dans du code appelé souvent (rendu, gestionnaire de requête,
gestionnaire d'événement).

| ID | Pattern | Ressource | Gravité par défaut |
|---|---|---|---|
| G1 | Concaténation de chaînes en boucle | CPU, mémoire | Moyenne (Élevée en C#/Java) |
| G2 | Appels réseau / BDD en boucle (N+1) | Réseau, E/S | Critique |
| G3 | Lectures de fichier répétées | E/S | Élevée |
| G4 | Calcul invariant dans une boucle | CPU | Moyenne |
| G5 | Fichier chargé en entier au lieu d'être lu en flux | Mémoire | Élevée |
| G6 | Regex recompilées | CPU | Moyenne |
| G7 | Polling actif | CPU, réseau, batterie | Élevée |
| G8 | Objets créés inutilement en boucle | Mémoire, CPU (ramasse-miettes) | Moyenne |
| G9 | Recherche linéaire répétée dans une collection | CPU | Élevée |
| G10 | E/S synchrones bloquantes sur un chemin chaud | CPU, latence | Élevée |
| G11 | Données chargées en trop (pas de filtre ni de pagination côté source) | Réseau, mémoire, BDD | Élevée |
| W1 | Manipulations du DOM dans une boucle | CPU (reflow), batterie | Élevée |
| W2 | Images trop lourdes ou non dimensionnées | Réseau, rendu | Élevée |
| W3 | `fetch` répétés pour les mêmes données | Réseau | Élevée |
| W4 | Écouteurs d'événements (et timers, observers) jamais retirés | Mémoire, CPU | Moyenne |
| W5 | Données rechargées à chaque page | Réseau | Moyenne |
| W6 | Bundles JS inutilement gros | Réseau, CPU (analyse JS) | Élevée |
| W7 | Événements haute fréquence non limités | CPU, batterie | Moyenne |

---

## G1 : Concaténation de chaînes en boucle

- **Ressource** : CPU, mémoire. Chaque `+=` sur une chaîne immuable recopie toute la chaîne : O(n²).
- **Langages** : C#, Java (critique), Python, PHP, Go. **JavaScript** : les moteurs optimisent
  `+=` (cordes / ropes) ; un `+=` seul n'est **pas** un problème (à lister dans « faux positifs
  écartés »). Il le devient si la chaîne est retraitée en entier à chaque tour (voir ci-dessous)
  ou si elle finit dans `innerHTML` à chaque tour (voir W1).
- **Concaténation + retraitement de la chaîne entière = un seul problème** : quand, dans la
  même boucle, la chaîne accumulée est aussi relue en entier (`.split(`, `.includes(`,
  `.indexOf(`, `.match(`, `.replace(`, `.length` des lignes, `JSON.parse`, regex appliquée à
  toute la chaîne, affectation à `innerHTML` / `textContent`), le coût total est O(n²) dans tous
  les langages, JavaScript compris. Signale **une seule** ligne G1 (pas de G4 en plus), à la ligne
  du retraitement (l'instruction qui coûte), en citant la concaténation dans le détail.
  Gravité : celle d'un O(n²) (Critique sur un chemin fréquent, sinon Élevée).
  Correction : accumuler dans un tableau / `StringBuilder` et tenir à jour en parallèle
  l'information recalculée (compteur, `Set`), ou faire le retraitement une seule fois après la boucle.
- **Signaux** :
  - `\w+\s*\+=\s*["'$@\`]` ; `\w+\s*\+=\s*\w+(\.ToString\(\)|\.toString\(\))?\s*;`
  - `\w+\s*=\s*\w+\s*\+\s*["']` (forme `s = s + "…"`)
  - PHP : `\$\w+\s*\.=`
- **Confirmer si** : la variable est une chaîne, la ligne est dans une boucle et le nombre de
  tours n'est pas borné ou est grand (> ~100) ; en JavaScript, seulement avec retraitement de
  la chaîne entière à chaque tour.
- **Ne pas signaler si** : nombre de tours petit et fixe ; variable numérique ; `StringBuilder`
  déjà utilisé ; JavaScript sans retraitement de la chaîne dans la boucle.
- **Correction** :
  - C# : `var sb = new StringBuilder(); … sb.Append(x); … sb.ToString();` ou `string.Join`.
  - Java : `StringBuilder` ou `String.join` / `Collectors.joining`.
  - Python : accumuler dans une liste puis `"".join(parts)`.
  - JS : `parts.push(x)` puis `parts.join("")`, ou `array.map(...).join("")`.
- **Mesure** : temps et allocations pour n = 10³, 10⁴, 10⁵ (courbe quadratique contre linéaire).

```csharp
// Avant
string csv = "";
foreach (var l in lignes) csv += l.Nom + ";" + l.Prix + "\n";
// Après
var sb = new StringBuilder();
foreach (var l in lignes) sb.Append(l.Nom).Append(';').Append(l.Prix).Append('\n');
string csv = sb.ToString();
```

## G2 : Appels réseau / BDD en boucle (N+1)

- **Ressource** : réseau, E/S, latence (n allers-retours au lieu d'un).
- **Langages** : tous.
- **Signaux** :
  - JS/TS : `await\s+(fetch|axios|\w+\.(get|post|query|find\w*|findOne|findById|execute))\(` ;
    `\.(forEach|map)\(\s*async` ; `Promise\.all\(\s*\w+\.map\(`
  - Python : `requests\.(get|post)\(` ; `cursor\.execute\(` ; `\.objects\.(get|filter)\(` ;
    accès à une relation ORM dans une boucle (`for .* in .*:` puis `\w+\.\w+_set\.` ou `\.\w+\.all\(\)`)
  - C# : `await\s+(_?\w*[cC]ontext|_?http\w*|client)\.\w+` ; `\.Include\(` absent
  - Java : `repository\.\w+\(` ; `restTemplate\.` ; `HttpClient` ; JPA `@OneToMany` en `LAZY` parcouru
  - PHP : `\$\w+->query\(` ; `mysqli_query\(` ; `file_get_contents\(['"]https?:`
- **Confirmer si** : l'appel est dans une boucle (ou dans un `map` / `forEach`) sur une
  collection dont la taille dépend des données ; ou la boucle parcourt une relation ORM
  chargée en différé.
- **Ne pas signaler si** : la boucle est bornée et très petite (2-3 éléments fixes) ; l'API
  ne propose aucune requête groupée (alors signaler en Faible avec une mise en cache).
  `Promise.all(map(fetch))` parallélise mais envoie toujours n requêtes : Élevée au lieu de Critique.
- **Correction** : une requête groupée (`WHERE id IN (...)`, endpoint `?ids=1,2,3`, `JOIN`),
  chargement anticipé ORM (`select_related` / `prefetch_related`, `.Include()`, `JOIN FETCH`),
  ou chargement unique puis index en mémoire (`Map` par id).
- **Mesure** : nombre de requêtes (log SQL, onglet Network, compteur) et temps total.

```js
// Avant : 1 requête par œuvre
for (const id of ids) oeuvres.push(await fetch(`/api/oeuvres/${id}`).then(r => r.json()));
// Après : 1 requête
const oeuvres = await fetch(`/api/oeuvres?ids=${ids.join(",")}`).then(r => r.json());
```

## G3 : Lectures de fichier répétées

- **Ressource** : E/S disque, CPU (analyse JSON / XML répétée).
- **Langages** : tous.
- **Signaux** : `readFileSync\(|readFile\(|fs\.promises\.readFile` ; `open\(` ; `json\.load\(` ;
  `File\.(ReadAllText|ReadAllLines|ReadAllBytes|OpenRead)\(` ; `Files\.(readString|readAllLines|readAllBytes)\(` ;
  `file_get_contents\(|fopen\(` ; `ConfigurationManager|IConfiguration\[` relu à chaque appel.
- **Confirmer si** : la lecture est dans une boucle, ou dans une fonction appelée à chaque
  requête / rendu, et le fichier ne change pas entre deux appels (configuration, données de référence).
- **Ne pas signaler si** : le fichier est lu une seule fois au démarrage ; le fichier change
  réellement et il faut sa dernière version (alors proposer une invalidation sur date de modification).
- **Correction** : lire une fois et garder en mémoire (constante de module, cache paresseux,
  `functools.lru_cache`, `Lazy<T>`, champ `static final`).
- **Mesure** : nombre de lectures (strace / compteur) et temps par appel.

```python
# Avant
def prix(code):
    with open("tarifs.json") as f:
        return json.load(f)[code]
# Après
@functools.lru_cache(maxsize=1)
def _tarifs():
    with open("tarifs.json") as f:
        return json.load(f)
def prix(code):
    return _tarifs()[code]
```

## G4 : Calcul invariant dans une boucle

- **Ressource** : CPU.
- **Langages** : tous.
- **Signaux** (peu fiables par motif : lire les corps de boucle) :
  - appel coûteux dans la condition : `(for|while)\s*\(.*\.(filter|map|split|querySelectorAll|getElementsBy\w+|keys|values|count|Count\(\)|size\(\))\(`
  - Python : `for .* in range\(len\((.*)\.\w+\(` ; `for .* in sorted\(`
  - dans le corps : `document\.(querySelector|getElementById)\(` ; `JSON\.parse\(` ;
    `Object\.(keys|values|entries)\(` ; `new Date\(\)` ; `\.toLowerCase\(\)|\.toUpperCase\(\)` sur une valeur fixe
- **Confirmer si** : l'expression ne dépend ni de la variable de boucle ni de rien que la
  boucle modifie, et coûte plus qu'une lecture de variable (appel de fonction, parcours, analyse).
- **Ne pas signaler si** : simple `arr.length` / `len(x)` (coût constant) ; l'expression a un
  effet de bord voulu ; le compilateur la sort déjà de la boucle (constante littérale).
- **Gravité** : Moyenne pour un petit calcul fixe. **Élevée** si le coût du calcul répété est
  proportionnel à la taille des données (sérialisation `JSON.stringify` / `json.dumps`, parcours,
  tri, copie) et qu'il est refait pour chaque destinataire, élément ou requête : le total vaut
  alors O(n × taille), par ex. le même message sérialisé pour chaque socket abonné.
  Le calcul peut se trouver dans une fonction utilitaire appelée depuis la boucle : il compte quand même.
- **Correction** : calculer une fois avant la boucle et stocker dans une variable locale.
- **Mesure** : temps de la boucle avant/après.

```js
// Avant
for (const o of oeuvres) {
  if (o.annee > Math.max(...oeuvres.map(x => x.annee)) - 5) recentes.push(o);
}
// Après
const anneeMax = Math.max(...oeuvres.map(x => x.annee));
for (const o of oeuvres) if (o.annee > anneeMax - 5) recentes.push(o);
```

## G5 : Fichier chargé en entier au lieu d'être lu en flux

- **Ressource** : mémoire (pic égal à la taille du fichier, voire ×2 avec `split`).
- **Langages** : tous.
- **Signaux** : `readFileSync\(.*\)\.toString\(\)\.split|readFile.*\.split\(['"]\\n` ;
  `\.read\(\)\.split|\.readlines\(\)` ; `File\.ReadAllLines\(|File\.ReadAllText\(` ;
  `Files\.readAllLines\(|Files\.readString\(` ; `file\(\$|file_get_contents\(` ;
  `(readFile|readFileSync)\(` dont le résultat est envoyé, copié ou écrit (`fetch\(`, `body:`,
  `res\.(send|end)\(`, `writeFile`, `upload`)
- **Confirmer si** : le fichier est lu en entier alors qu'il pourrait être traité en flux : ligne
  par ligne, par morceaux, ou **transmis tel quel** (envoi réseau, copie, réponse HTTP, hachage).
- **Taille non bornée = signaler** : si ni le code ni la nature du fichier ne bornent sa taille
  (média : audio, vidéo, image originale ; enregistrement ; export ; journal ; fichier fourni par
  l'utilisateur ; chemin reçu en paramètre), le fichier est réputé de taille non bornée :
  **signale-le** (Élevée). Ne le mets pas en « Candidats non confirmés » faute de connaître sa
  taille réelle : une taille inconnue n'est pas un doute.
- **Ne pas signaler si** : petit fichier de configuration ou de données de référence, borné par
  nature ; taille plafonnée par le code avant la lecture ; traitement qui a vraiment besoin de tout
  le contenu (tri global, JSON non découpable).
- **Correction** : Node `fs.createReadStream` + `readline` ou `stream.pipeline` ;
  Python `for ligne in f:` ; C# `File.ReadLines` (paresseux) ou `StreamReader` ;
  Java `Files.lines` (avec try-with-resources) ou `BufferedReader` ; PHP `fgets` / `SplFileObject`.
- **Mesure** : pic mémoire (`/usr/bin/time -v`, `tracemalloc`, `process.memoryUsage().rss`)
  sur un fichier de 100 Mo.

```js
// Avant
const lignes = fs.readFileSync("visites.log", "utf8").split("\n");
let n = 0; for (const l of lignes) if (l.includes("404")) n++;
// Après
const rl = readline.createInterface({ input: fs.createReadStream("visites.log") });
let n = 0; for await (const l of rl) if (l.includes("404")) n++;
```

## G6 : Regex recompilées

- **Ressource** : CPU (compilation de l'automate à chaque appel).
- **Langages et gravité réelle** :
  - **Java** (Moyenne à Élevée) : `String.matches`, `replaceAll`, `split` (motif de plus d'un
    caractère) et `Pattern.compile` dans une boucle ou une méthode recompilent à chaque appel.
  - **C#** (Moyenne) : `new Regex(...)` dans une boucle ou une méthode ; les méthodes
    statiques `Regex.IsMatch` n'ont qu'un petit cache (15 motifs).
  - **JS** (Moyenne) : `new RegExp(...)` avec un motif constant dans une boucle ou une fonction
    appelée souvent. Les littéraux `/…/` sont mis en cache par le moteur : ne pas les signaler.
  - **Python** (Faible) : `re.match` / `re.search` ont un cache interne ; signaler seulement
    si beaucoup de motifs différents tournent, ou pour la lisibilité.
- **Signaux** : `new RegExp\(` ; `new Regex\(` ; `Pattern\.compile\(` ;
  `\.(matches|replaceAll|replaceFirst)\(\s*"` ; `re\.(match|search|sub|findall|split|fullmatch)\(`
- **Confirmer si** : motif constant et appel dans une boucle ou une fonction appelée souvent.
- **Ne pas signaler si** : motif construit dynamiquement et différent à chaque appel ; code exécuté une seule fois.
- **Attention, JavaScript `g` / `y`** : une `RegExp` avec le drapeau `g` ou `y` garde un état
  (`lastIndex`) entre deux `test` / `exec`. La partager entre les tours change le résultat :
  avec `new RegExp("a", "g")` neuve à chaque tour, deux `test("a")` successifs renvoient `true` ;
  avec une instance partagée, le second renvoie `false`. Ne propose pas de la sortir de la
  boucle, sauf si chaque usage remet explicitement `lastIndex = 0` juste avant l'appel
  (et le dire dans « Comportement »). Sans `g` ni `y`, la mise en commun est sûre.
- **Correction** : compiler une fois (`static final Pattern`, `static readonly Regex` avec
  `RegexOptions.Compiled` ou `[GeneratedRegex]`, constante de module JS, `re.compile` au niveau du module).
- **Mesure** : temps sur 10⁵ appels.

```java
// Avant
for (String e : emails) if (e.matches("[^@]+@[^@]+\\.[a-z]+")) ok++;
// Après
private static final Pattern EMAIL = Pattern.compile("[^@]+@[^@]+\\.[a-z]+");
for (String e : emails) if (EMAIL.matcher(e).matches()) ok++;
```

## G7 : Polling actif

- **Ressource** : CPU, réseau, batterie (réveils inutiles, requêtes qui ne renvoient rien de neuf).
- **Langages** : tous.
- **Signaux** : `setInterval\(` ; `setTimeout\(.*,\s*\d{1,4}\)` en récursion ;
  `while\s*\(\s*(true|!\w+)\s*\)` ; `while True:` ; `Thread\.sleep\(|Thread\.Sleep\(|time\.sleep\(|Task\.Delay\(` dans une boucle.
- **Confirmer si** : la boucle ou le timer vérifie un état ou interroge un serveur à
  intervalle fixe court (< 5 s) alors qu'un événement existe, ou continue quand l'onglet est caché.
  Pire cas : boucle d'attente sans `sleep` (busy-wait).
- **Ne pas signaler si** : intervalle long et justifié (rafraîchissement toutes les 5 min) ;
  animation qui utilise déjà `requestAnimationFrame` ; pas d'alternative événementielle et
  intervalle raisonnable.
- **Correction** : événement / callback / `Promise`, WebSocket ou Server-Sent Events,
  `fs.watch`, files de messages ; à défaut, intervalle plus long avec backoff exponentiel
  et arrêt quand la page est cachée (`document.visibilityState`).
- **Mesure** : nombre de requêtes ou de réveils par minute, CPU au repos.

```js
// Avant
setInterval(() => fetch("/api/expo").then(r => r.json()).then(maj), 1000);
// Après : rafraîchit seulement si l'onglet est visible, et plus rarement
let t = null, enCours = false;
async function rafraichir() {
  t = null; enCours = true;
  try { maj(await (await fetch("/api/expo")).json()); }
  catch { /* panne transitoire : on retente au prochain tour */ }
  finally { enCours = false; }
  if (!document.hidden) planifier();              // état de l'onglet vérifié après le chargement
}
function planifier() {                              // une seule chaîne : pas de timer en double
  if (t === null && !enCours) t = setTimeout(rafraichir, 60_000);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearTimeout(t); t = null; } else planifier();
});
planifier();
```

Points à vérifier dans toute correction de polling : **une seule** chaîne de planification
(un réaffichage pendant une requête en cours ne doit pas lancer un second timer) ; l'état de
l'onglet est relu **après** chaque chargement ; une erreur réseau ne doit **pas** arrêter le
rafraîchissement (le code d'origine avec `setInterval` continuait après une erreur).
Allonger l'intervalle change le comportement visible : le signaler dans « Comportement ».

## G8 : Objets créés inutilement en boucle

- **Ressource** : mémoire, CPU (allocations et ramasse-miettes), parfois sockets.
- **Langages** : tous.
- **Signaux** : `new (Intl\.\w+|RegExp|HttpClient|SimpleDateFormat|DecimalFormat|ObjectMapper|Gson|JsonSerializerOptions|Random|XMLHttpRequest|TextEncoder|TextDecoder)\(` ;
  `\.toLocaleString\(.*\{` et `\.toLocaleDateString\(.*\{` (créent un formateur à chaque appel) ;
  Python `requests\.(get|post)\(` dans une boucle (pas de `Session`) ; `datetime\.now\(\)` répété ;
  `\[\.\.\.\w+\]|\{\s*\.\.\.\w+\s*\}` (copies) dans une boucle.
- **Confirmer si** : l'objet est créé à chaque tour ou à chaque appel alors qu'il pourrait
  être partagé (sans état, ou configuré de la même façon à chaque fois).
- **Ne pas signaler si** : l'objet doit être neuf (accumulateur, objet renvoyé) ; objet
  non sûr entre threads partagé en contexte concurrent (`SimpleDateFormat`) : proposer alors
  `ThreadLocal` ou `DateTimeFormatter`.
- **Gravité** :
  - Copie d'une collection qui grandit à chaque tour (`[...acc, x]`, `{ ...acc, [k]: v }` dans un
    `reduce`, `list + [x]`) : O(n²), à classer comme un O(n²) (Élevée, Critique sur un chemin fréquent).
  - Objet coûteux recréé (formateur `Intl`, `RegExp`, client HTTP) : Moyenne par défaut, mais
    **descends à Faible** si la collection parcourue est petite et bornée par nature (liste de
    langues, menu, jours de la semaine, quelques dizaines d'éléments). Un tri appelle le
    comparateur O(n log n) fois : avec n petit, le gain reste marginal.
- **Correction** : sortir la création de la boucle, constante de module, singleton
  (`HttpClient` statique / `IHttpClientFactory`, `requests.Session()`), mutation locale au lieu
  de copies successives.
- **Mesure** : allocations (DevTools Memory, `tracemalloc`, `dotnet-counters`) et temps.

```js
// Avant
oeuvres.forEach(o => li(o.titre + " – " + o.date.toLocaleDateString("fr-FR", { year: "numeric", month: "long" })));
// Après
const fmt = new Intl.DateTimeFormat("fr-FR", { year: "numeric", month: "long" });
oeuvres.forEach(o => li(o.titre + " – " + fmt.format(o.date)));
```

## G9 : Recherche linéaire répétée dans une collection

- **Ressource** : CPU (O(n × m)).
- **Langages** : tous.
- **Signaux** : `\.(includes|indexOf|find|findIndex|some|filter)\(` dans une boucle ;
  Python `if .* (not )?in \w+:` où `\w+` est une liste ; C# / Java `\.(Contains|contains|IndexOf|indexOf|Any|FirstOrDefault)\(`
  sur une `List` dans une boucle ; boucles imbriquées qui comparent des identifiants.
- **Confirmer si** : recherche dans une liste ou un tableau, à l'intérieur d'une boucle sur
  une autre collection, les deux de taille non bornée.
- **Ne pas signaler si** : la collection recherchée est déjà un `Set` / `Map` / `dict` /
  `HashSet` ; collection minuscule et fixe (≤ ~10 éléments).
- **Correction** : construire une fois un `Set` / `Map` (JS), `set` / `dict` (Python),
  `HashSet` / `Dictionary` (C#), `HashSet` / `HashMap` (Java), puis rechercher en O(1).
- **Mesure** : temps pour n = m = 10⁴.

```js
// Avant
const visibles = oeuvres.filter(o => salles.find(s => s.id === o.salleId).ouverte);
// Après
const salleParId = new Map(salles.map(s => [s.id, s]));
const visibles = oeuvres.filter(o => salleParId.get(o.salleId).ouverte);
```

## G10 : E/S synchrones bloquantes sur un chemin chaud

- **Ressource** : latence, CPU (le fil d'exécution est bloqué, les autres requêtes attendent).
- **Langages** : Node.js, Python asynchrone, C#, navigateur.
- **Signaux** : `(readFileSync|writeFileSync|appendFileSync|existsSync|readdirSync|statSync|execSync)\(`
  dans un gestionnaire (`app\.(get|post|use)\(`, `createServer\(`, `export (default )?async function`) ;
  Python `requests\.` ou `time\.sleep\(` dans `async def` ; C# `\.Result\b|\.Wait\(\)|GetAwaiter\(\)\.GetResult\(\)` ;
  navigateur : `XMLHttpRequest` avec `open\(.*,\s*false\)`.
- **Confirmer si** : l'appel bloquant est exécuté à chaque requête, événement ou rendu.
- **Ne pas signaler si** : scripts CLI, code de build ou démarrage (lecture de config une fois).
- **Correction** : version asynchrone (`fs.promises`, `aiohttp` / `httpx.AsyncClient`,
  `asyncio.sleep`, `await` au lieu de `.Result`), ou déplacer la lecture au démarrage (voir G3).
- **Mesure** : débit (requêtes/s avec `autocannon` / `wrk`) et latence p95 sous charge.

## G11 : Données chargées en trop (pas de filtre ni de pagination côté source)

- **Ressource** : réseau, mémoire, charge BDD.
- **Langages** : tous (SQL, ORM, API).
- **Signaux** : `SELECT\s+\*` ; `\.(findAll|find)\(\s*(\{\s*\})?\s*\)` ;
  `\.objects\.all\(\)` suivi d'un filtre Python ; C# `\.ToList\(\)\s*\.(Where|Select|First|Count)` ;
  `fetch\(.*\)` d'une liste complète puis `\.filter\(|\.slice\(0,` côté client ; `LIMIT` / `take` absents
  sur une liste affichée.
- **Confirmer si** : on charge toute une table / collection / liste puis on filtre, compte,
  pagine ou ne garde que quelques champs dans le code.
- **Ne pas signaler si** : la table est petite et bornée par nature (liste de 4 salles) ;
  toutes les colonnes et lignes sont réellement utilisées.
- **Correction** : filtrer, compter (`COUNT`), projeter (colonnes nommées, `.Select`, `.only()`,
  `.values()`) et paginer (`LIMIT/OFFSET`, curseur) côté source ; côté API, paramètres de filtre / pagination.
- **Mesure** : octets transférés, lignes lues (plan d'exécution), mémoire du processus.

```csharp
// Avant : charge toutes les commandes puis compte en mémoire
int n = _db.Commandes.ToList().Where(c => c.Annee == 2026).Count();
// Après : COUNT en base
int n = _db.Commandes.Count(c => c.Annee == 2026);
```

---

## W1 : Manipulations du DOM dans une boucle

- **Ressource** : CPU (recalcul de style, reflow, repaint), batterie.
- **Langages** : JS / TS dans le navigateur.
- **Signaux** : `innerHTML\s*\+=` ; `\.(appendChild|append|prepend|insertBefore|insertAdjacentHTML|insertAdjacentElement)\(`
  dans une boucle ; `\.style\.\w+\s*=` dans une boucle ;
  lectures de mise en page mêlées aux écritures : `(offset|client|scroll)(Width|Height|Top|Left)|getBoundingClientRect\(|getComputedStyle\(`.
- **Confirmer si** : chaque tour insère ou modifie un nœud déjà attaché au document
  (`innerHTML +=` est le pire : il réanalyse et recrée tout le contenu à chaque tour), ou alterne
  lecture de mise en page et écriture de style (layout thrashing).
- **Gravité** (insertions répétées dans un nœud **déjà affiché** = vrai problème, jamais Faible) :
  - `innerHTML +=` (ou `insertAdjacentHTML` qui relit le contenu) dans une boucle de taille non
    bornée : **Critique** (O(n²) : tout le contenu est réanalysé à chaque tour).
  - `appendChild` / `append` / `insertBefore` / `.style.x =` répétés sur un nœud attaché, ou
    lectures / écritures de mise en page alternées : **Élevée**.
  - Nœud attaché mais boucle courte et bornée (≤ ~10 éléments fixes) : **Moyenne**.
  - Pour savoir si le nœud est attaché : il vient de `document.querySelector` /
    `getElementById` / `document.body`, ou d'un conteneur déjà inséré plus haut. Un élément
    créé par `createElement` et inséré **après** la boucle est détaché : ne pas signaler.
- **Ne pas signaler si** : les insertions vont dans un nœud détaché ou un `DocumentFragment`
  ajouté une seule fois ; quelques éléments seulement dans un nœud détaché.
- **Correction** : construire dans un `DocumentFragment` ou une chaîne unique puis **une seule
  insertion du même type que l'original** : si la boucle ajoutait au contenu existant, ajouter
  (`append(frag)`, `insertAdjacentHTML("beforeend", …)`) ; réserver `replaceChildren` /
  `innerHTML =` aux rendus qui remplaçaient déjà toute la liste. Vérifier le cas d'une liste
  préremplie avec un tableau vide : la correction ne doit rien effacer. Regrouper toutes les
  lectures puis toutes les écritures ; changer une classe CSS plutôt que plusieurs styles.
- **Mesure** : DevTools Performance (temps de Layout / Recalculate Style), `performance.now()` autour du rendu.

```js
// Avant : ajoute à la liste existante, en réanalysant tout son contenu à chaque tour
for (const o of oeuvres) liste.innerHTML += `<li>${o.titre}</li>`;
// Après : un seul ajout, même HTML produit, contenu existant conservé (rien si oeuvres est vide)
liste.insertAdjacentHTML("beforeend", oeuvres.map(o => `<li>${o.titre}</li>`).join(""));
```

Si `o.titre` vient de données non sûres, construire les `<li>` avec `textContent` dans un
`DocumentFragment` puis `liste.append(frag)` : c'est plus sûr (pas d'injection HTML) mais le
rendu change si un titre contient du HTML : le signaler dans « Comportement ».

## W2 : Images trop lourdes ou non dimensionnées

- **Ressource** : réseau (poids de page), rendu (décalages de mise en page, CLS).
- **Langages** : HTML, JSX / templates, CSS (`background-image`).
- **Signaux** :
  - `<img` sans `width=` / `height=` (ou sans `aspect-ratio` CSS), sans `loading=` hors du premier écran,
    sans `srcset` pour les grandes images ;
  - `\.(png|jpe?g|gif|bmp|tiff?)["')]` (formats non optimisés pour des photos ou illustrations) ;
  - poids des fichiers : lister les images de plus de 200 Ko
    (`find <cible> -type f \( -iname '*.png' -o -iname '*.jp*g' -o -iname '*.gif' -o -iname '*.webp' \) -size +200k`).
- **Confirmer si** : l'image pèse nettement plus que nécessaire pour sa taille d'affichage
  (par ex. 3000 px de large affichée en 400 px), ou n'a pas de dimensions fixées, ou est sous
  le premier écran sans chargement différé.
- **Ne pas signaler si** : icône SVG ou image déjà en WebP / AVIF à la bonne taille ; image
  principale du premier écran (LCP) : elle ne doit **pas** avoir `loading="lazy"`.
- **Correction** : convertir en WebP / AVIF, redimensionner à la taille d'affichage (×2 au plus pour
  les écrans haute densité), `srcset` + `sizes`, `width` / `height` explicites, `loading="lazy"` et
  `decoding="async"` sous le premier écran ; `alt` toujours présent (accessibilité).
- **Mesure** : poids total des images (onglet Network ou `du`), Lighthouse (LCP, CLS, poids de page).

```html
<!-- Avant : PNG de 2,4 Mo -->
<img src="img/fusee.png">
<!-- Après -->
<img src="img/fusee-800.webp" srcset="img/fusee-400.webp 400w, img/fusee-800.webp 800w"
     sizes="(max-width: 600px) 400px, 800px" width="800" height="533"
     loading="lazy" decoding="async" alt="Fusée réutilisable au décollage">
```

## W3 : `fetch` répétés pour les mêmes données

- **Ressource** : réseau, latence.
- **Langages** : JS / TS (navigateur ou Node).
- **Signaux** : `fetch\(|axios\.(get|post)\(|\$\.(get|getJSON|ajax)\(|new XMLHttpRequest`
  -> regrouper par URL : la même URL (ou le même fichier, par ex. `collections.json`)
  appelée à plusieurs endroits, ou dans une fonction appelée à chaque rendu, clic ou changement de vue.
- **Confirmer si** : les données ne changent pas entre deux appels dans la même session
  et sont rechargées plusieurs fois.
- **Ne pas signaler si** : un cache existe déjà (variable de module, SWR / React Query,
  service worker) ; les données changent vraiment (alors cache avec durée de vie).
- **Correction** : charger une fois et partager la promesse (mémoïsation par URL), ou
  passer les données en paramètre au lieu de les recharger. Deux garde-fous obligatoires :
  - **retirer l'entrée du cache si la promesse est rejetée** (échec de `fetch` ou de `r.json()`),
    sinon une panne passagère devient un échec permanent sans nouvelle requête ;
  - **ne partager que des lectures équivalentes** : même URL, même méthode (`GET`), réponse
    identique pour tous les utilisateurs. Dans un module Node partagé entre requêtes (serveur),
    ne jamais mettre en cache par URL seule une réponse personnalisée (cookies, en-tête
    `Authorization`, données de session) : clé par session / utilisateur, ou pas de cache.
- **Mesure** : nombre de requêtes vers cette URL pendant un parcours type (onglet Network).

```js
// Avant : chaque vue recharge le JSON
async function afficherSalle(id) { const d = await (await fetch("/data/collections.json")).json(); … }
// Après
let collections = null;
function chargerCollections() {
  collections ??= fetch("/data/collections.json")
    .then(r => r.json())
    .catch(e => { collections = null; throw e; });   // échec : on retentera au prochain appel
  return collections;
}
async function afficherSalle(id) { const d = await chargerCollections(); … }
```

## W4 : Écouteurs d'événements (et timers, observers) jamais retirés

- **Ressource** : mémoire (fuites : les nœuds et closures restent référencés), CPU (gestionnaires en double).
- **Langages** : JS / TS, frameworks (React, Vue, Svelte…).
- **Signaux** : comparer les nombres de `addEventListener\(` et de `removeEventListener\(` (ou
  `signal:`) ; `setInterval\(` sans `clearInterval\(` ; `new (IntersectionObserver|MutationObserver|ResizeObserver)\(`
  sans `disconnect\(` ; React `useEffect\(` qui ajoute un écouteur sans fonction de nettoyage
  (`return\s*\(\)\s*=>`) ; `window\.addEventListener|document\.addEventListener` dans une fonction de rendu.
- **Confirmer si** : l'ajout est fait dans du code exécuté plusieurs fois (rendu d'une vue,
  changement de page dans une SPA, ouverture d'une modale) sans retrait correspondant.
- **Ne pas signaler si** : écouteur posé une seule fois au chargement sur un élément qui vit
  toute la durée de la page.
- **Gravité** : Moyenne si l'écouteur non retiré n'est posé qu'une fois par montage.
  **Élevée** si un nouvel écouteur est ajouté à chaque interaction (changement de valeur d'un
  `<select>`, clic, changement de vue) sur une cible qui vit plus longtemps que lui (`window`,
  `document`, `matchMedia`, élément parent) : ils s'accumulent sans limite et s'exécutent tous
  à chaque événement. **Critique** si chaque écouteur accumulé fait un travail lourd (réseau, rendu complet).
- **Correction** : `AbortController` (`{ signal }` puis `abort()` au démontage), fonction de
  nettoyage de `useEffect` / `onUnmounted`, `clearInterval`, `disconnect()`, ou délégation
  d'événements (un seul écouteur sur le parent).
- **Mesure** : DevTools Memory (snapshots avant/après 20 changements de vue : « Detached
  elements », taille du tas), nombre d'écouteurs (`getEventListeners(window)` dans la console Chrome).

```js
// Avant : à chaque ouverture de la visite guidée, un écouteur de plus
function ouvrirVisite() { document.addEventListener("keydown", navigationClavier); … }
// Après
let ctrl;
function ouvrirVisite() { ctrl = new AbortController(); document.addEventListener("keydown", navigationClavier, { signal: ctrl.signal }); … }
function fermerVisite() { ctrl?.abort(); … }
```

## W5 : Données rechargées à chaque page

- **Ressource** : réseau (même contenu téléchargé à chaque navigation).
- **Langages** : sites multi-pages, configuration serveur / build.
- **Signaux** : même `fetch` de données (JSON, configuration) dans le script de chaque page ;
  en-têtes de cache absents ou `Cache-Control: no-store|no-cache` sur des ressources statiques
  (`Cache-Control`, `headers`, `.htaccess`, `netlify.toml`, `vercel.json`, `nginx.conf`) ; fichiers
  statiques sans empreinte dans le nom (`app.js` au lieu de `app.3f2a.js`) ; `fetch\(.*\{\s*cache:\s*['"]no-store`.
- **Confirmer si** : un parcours de plusieurs pages télécharge plusieurs fois la même ressource
  inchangée (onglet Network : statut 200 au lieu de « (disk cache) » ou 304).
- **Ne pas signaler si** : les données changent à chaque visite ; le cache HTTP est déjà configuré.
- **Correction** : `Cache-Control: max-age=…, immutable` sur les fichiers avec empreinte,
  `ETag` / `Last-Modified` sur les autres ; ne charger que le sous-ensemble utile à la page ;
  à défaut, `sessionStorage` avec un numéro de version.
- **Mesure** : octets transférés sur un parcours de 5 pages, avant/après.

## W6 : Bundles JS inutilement gros

- **Ressource** : réseau, CPU (analyse et compilation du JS, surtout sur mobile).
- **Langages** : JS / TS, `package.json`, configuration de build.
- **Signaux** : `import \* as \w+ from` ; `import \w+ from ['"](lodash|moment|jquery|rxjs)['"]` ;
  `require\(['"](lodash|moment)['"]\)` ; dépendances lourdes dans `package.json` pour un petit usage ;
  dépendances inutilisées (déclarées mais jamais importées) ; pas d'`import\(` dynamique pour des
  parties rarement utilisées ; `sourcemap: true` ou `minify: false` en production.
- **Confirmer si** : le build produit des fichiers JS nettement plus gros que ce que la page
  utilise (taille de `dist/assets/*.js`, `npx vite-bundle-visualizer`, `source-map-explorer`).
- **Ne pas signaler si** : la bibliothèque est réellement utilisée en grande partie ; import
  déjà ciblé (`lodash-es/debounce`).
- **Correction** : imports nommés et ciblés, alternatives natives (`Intl` au lieu de `moment`,
  `fetch` au lieu d'`axios`, méthodes de tableau au lieu de `lodash`), `import()` dynamique pour
  les parties rares, retirer les dépendances inutilisées, minification activée.
- **Mesure** : taille du JS minifié et compressé (gzip / brotli) avant/après, temps d'exécution
  du script (Lighthouse « Total Blocking Time »).

## W7 : Événements haute fréquence non limités

- **Ressource** : CPU, batterie (des dizaines d'appels par seconde).
- **Langages** : JS / TS dans le navigateur.
- **Signaux** : `addEventListener\(\s*['"](scroll|resize|mousemove|pointermove|touchmove|wheel|input|keyup)['"]`
  ou `on(scroll|resize|mousemove)\s*=` dont le gestionnaire fait un calcul, un accès au DOM ou un `fetch`.
- **Confirmer si** : le gestionnaire n'est ni limité (`debounce` / `throttle` / `requestAnimationFrame`)
  ni passif, et fait plus qu'un travail trivial.
- **Ne pas signaler si** : gestionnaire déjà limité ; travail trivial (mettre un booléen).
- **Correction** : `IntersectionObserver` au lieu de calculs de position au scroll (apparition,
  chargement différé, « suivant ») ; `ResizeObserver` ou `matchMedia` au lieu de `resize` ;
  `debounce` pour une recherche (`input`) ; `requestAnimationFrame` pour l'affichage ;
  `{ passive: true }` pour `scroll` / `touchmove` / `wheel`.
- **Mesure** : nombre d'appels du gestionnaire et temps de script dans DevTools Performance
  pendant un défilement de 5 s.

```js
// Avant
window.addEventListener("scroll", () => { for (const img of imgs) if (img.getBoundingClientRect().top < innerHeight) charger(img); });
// Après
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { charger(e.target); io.unobserve(e.target); } }));
imgs.forEach(img => io.observe(img));
```
