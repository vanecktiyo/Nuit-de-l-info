---
name: greenskill-analyser
description: Détecte et corrige les structures de code qui surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page) puis mesure le gain avant/après. Utiliser quand l'utilisateur tape /greenskill-analyser, demande « réduis la consommation de [code / fichier / dossier] », ou parle d'éco-conception, de sobriété, de code trop gourmand, de surconsommation ou d'optimisation de l'impact écologique du code. Couvre le code général (JS/TS, Python, C#, Java, PHP) et le web (DOM, images, fetch, bundles).
---

# GreenSkill : analyseur d'éco-conception du code

Tu repères dans le code ciblé les structures qui gaspillent des ressources, tu proposes une
correction qui ne change pas le comportement, et un gain n'est chiffré que par une mesure.

**L'analyse aussi consomme** : chaque appel au modèle relit tout le contexte. Le catalogue compact
en bas de ce fichier suffit pour détecter et rédiger le rapport. N'ouvre une fiche détaillée
(`references/patterns/<ID>.md`) que si elle change ta décision ou ta correction, et ouvre toutes
celles dont tu as besoin dans un même tour. Regroupe de même les lectures et les recherches.

## Règles

- **Évaluation à l'aveugle** : ne lis jamais `bench/answer-key*.md` (ni aucun fichier de
  réponses attendues) pendant une analyse.
- **Pas de faux positifs gratuits** : une structure n'est un problème que si le contexte le
  confirme (dans une boucle, sur un chemin fréquent, avec des données de taille non bornée).
  En cas de doute, **ne la compte pas** : mets-la dans « Candidats non confirmés », hors du
  tableau et du décompte, avec ce qu'il faudrait vérifier. La gravité Faible est réservée aux
  problèmes **confirmés** dont l'impact est faible.
  Une taille inconnue n'est pas un doute : si ni le code ni la nature des données ne bornent
  leur taille (fichier lu en entier : média, enregistrement, export, journal, fichier fourni par
  l'utilisateur), elles sont réputées non bornées et le problème est confirmé (voir G5).
- **Un coût = une ligne** : si plusieurs signaux décrivent le même coût (par ex. une
  concaténation et le retraitement de la chaîne entière à chaque tour), signale un seul
  problème, sous le pattern qui explique le coût.
- **Ligne citée** : `Fichier:ligne` désigne l'instruction coûteuse elle-même (le `fetch`,
  le `innerHTML +=`, le `readFileSync`, l'expression invariante, l'`addEventListener` sans
  retrait), jamais l'en-tête de la boucle (`for`, `while`, `.forEach(`) ni la signature de la
  fonction. Si l'instruction tient sur plusieurs lignes, cite sa première ligne.
- **Comportement inchangé** : une correction garde les mêmes sorties, effets de bord, ordre
  et gestion d'erreurs. Si ce n'est pas garanti, propose-la sans l'appliquer et dis-le.
- **Gains mesurés, pas devinés** : le rapport donne un « gain attendu » (hypothèse
  qualitative ou ordre de grandeur, par ex. O(n²) → O(n)). Un chiffre n'est annoncé comme
  gain que s'il sort d'une mesure avant/après.

## Démarche

1. **Cible** : celle de `/greenskill-analyser <chemin>` ou de « réduis la consommation de X ».
   Sans cible précise, demande-la, ou propose le dossier courant. Exclus toujours
   `node_modules/`, `dist/`, `build/`, `vendor/`, `.git/`, les fichiers minifiés et les clés de
   réponses. Note les langages présents et la taille.
2. **Détecter** :
   - Petite cible (jusqu'à ~40 fichiers de code et ~3 000 lignes) : liste les fichiers, puis
     lis-les tous **dans un même tour** et compare-les au catalogue compact.
   - Grande cible : lis [references/signaux.md](references/signaux.md), lance ses recherches
     (plusieurs dans un même tour), puis lis seulement les zones trouvées (±15 lignes) et les
     fichiers courts qui contiennent des boucles, des gestionnaires ou des appels réseau.
   - Applique « Signaler si » / « Ne pas signaler si » du catalogue. Une fiche ne sert qu'en cas
     de doute réel sur un cas précis.
3. **Gravité** : celle du catalogue, ajustée ainsi :

   | Gravité | Critère |
   |---|---|
   | **Critique** | Coût qui croît plus vite que les données (O(n²), N+1 réseau/BDD) sur un chemin fréquent, ou fuite mémoire qui grossit sans limite |
   | **Élevée** | Entrée/sortie ou réseau inutile à chaque appel/rendu, ressource lourde chargée pour rien (image de plusieurs Mo, gros bundle) |
   | **Moyenne** | Gaspillage constant par tour de boucle ou par appel (recalcul, objet recréé, regex recompilée) |
   | **Faible** | Problème confirmé mais à gain marginal ou sur un chemin peu fréquent |

   Monte d'un cran si le code est dans une boucle de rendu, un gestionnaire de requête ou un
   traitement par lot ; descends d'un cran si les données sont petites et bornées.
4. **Rapport** : toujours ce modèle, même sans problème. Trie le tableau de Critique à Faible ;
   numéros de ligne du fichier avant toute correction. Reste concis : une ligne de tableau par
   problème, et dans « Détail » 2 à 4 lignes par problème.

   ```markdown
   # Rapport GreenSkill : <cible>

   Périmètre : <n> fichiers, <langages>. Patterns vérifiés : <liste des ID>.

   | # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
   |---|---|---|---|---|---|---|
   | 1 | G2 Appel réseau en boucle (N+1) | src/api.js:42 | Critique | 1 fetch par œuvre (n requêtes) | Une seule requête groupée `/oeuvres?ids=` | n → 1 requête réseau |

   ## Détail
   ### 1. <titre>
   - **Pourquoi c'est coûteux** : <1 phrase>
   - **Après** : <extrait de code court, seulement si la correction ne tient pas en une phrase>
   - **Comportement** : <pourquoi il est inchangé, ou ce qui reste à vérifier>

   ## Candidats non confirmés (hors décompte)
   - <fichier:ligne> : <signal vu> ; <ce qu'il faudrait vérifier pour le confirmer>.

   ## Résumé
   - Problèmes confirmés : <x> critiques, <y> élevés, <z> moyens, <w> faibles.
   - Candidats non confirmés : <n> (non comptés ci-dessus).
   - Non signalé (faux positifs écartés) : <liste courte, avec la raison>.
   ```
5. **Corriger et mesurer**, seulement si c'est demandé : lis d'abord
   [references/corriger-mesurer.md](references/corriger-mesurer.md).

## Catalogue compact

Fiche détaillée de chaque pattern : `references/patterns/<ID>.md`. ⚠ = précaution de correction :
lis la fiche avant d'appliquer cette correction.

| ID | Pattern | Signaler si | Ne pas signaler si | Gravité | Correction |
|---|---|---|---|---|---|
| G1 | Concaténation de chaînes en boucle | `+=` ou `s = s + …` (PHP `.=`) sur une chaîne, boucle longue (> ~100 tours) en C#, Java, Python, PHP, Go. En JS, seulement si la chaîne entière est retraitée à chaque tour (`split`, `includes`, `match`, `replace`, regex, `JSON.parse`, `innerHTML`) : un seul problème G1, à la ligne du retraitement | `+=` seul en JS (optimisé par les moteurs) ; peu de tours, nombre fixe ; `StringBuilder` déjà utilisé | Moyenne ; Élevée en C#/Java ; retraitement O(n²) : Critique sur chemin fréquent, sinon Élevée | `StringBuilder`, tableau + `join` ; tenir à jour à part l'information recalculée |
| G2 | Appel réseau / BDD en boucle (N+1) | `fetch`, `axios`, requête SQL / ORM, appel HTTP dans une boucle, un `map` / `forEach`, ou relation ORM chargée en différé, sur une collection de taille variable | 2-3 éléments fixes ; aucune requête groupée possible (alors Faible + cache) | Critique ; `Promise.all(map(fetch))` : Élevée | Requête groupée (`IN`, `?ids=`, lots de la taille maximale acceptée), `JOIN` / préchargement ORM, ou chargement unique + `Map` |
| G3 | Lecture de fichier répétée | Lecture (`readFile`, `open`, `json.load`, `File.Read*`) dans une boucle ou à chaque requête / rendu, d'un fichier qui ne change pas (configuration, référence) | Lu une fois au démarrage ; fichier qui change vraiment (alors invalidation sur date de modification) | Élevée | Lire une fois et garder en mémoire (constante, cache paresseux, `lru_cache`) |
| G4 | Calcul invariant dans une boucle | Calcul coûteux (parcours, `JSON.stringify` / `parse`, `querySelector`, tri, copie, `new Date()`) refait à chaque tour, y compris dans une fonction appelée depuis la boucle, sans dépendre de la variable de boucle ni de ce que la boucle modifie | `length`, constante, simple lecture ; effet de bord voulu | Moyenne ; Élevée si le calcul est proportionnel aux données et refait par élément, destinataire ou requête | Calculer une fois avant la boucle (ou au premier usage : `x ??= …`) |
| G5 | Fichier chargé en entier au lieu d'un flux | Fichier lu en entier (`readFile`, `ReadAllText`, `read()`, `file_get_contents`) puis découpé, traité par morceaux ou transmis tel quel (envoi, copie, réponse HTTP, hachage), de taille bornée ni par le code ni par sa nature (média, enregistrement, export, journal, fichier fourni par l'utilisateur, chemin reçu en paramètre) : **confirmé**, pas candidat | Configuration ou référence bornée par nature ; taille plafonnée avant lecture ; besoin réel de tout le contenu (tri global, JSON non découpable) | Élevée | Lecture ou envoi en flux (`createReadStream` + `readline` / `pipeline`, `File.ReadLines`, `BufferedReader`, `fgets`) |
| G6 | Regex recompilée | `new RegExp(`, `new Regex(`, `Pattern.compile(` ou `matches` / `replaceAll` / `split` en Java, motif constant, dans une boucle ou une fonction appelée souvent | Littéral JS `/…/` (déjà mis en cache) ; motif dynamique ; code exécuté une fois ; Python `re.*` (cache interne : Faible au plus) | Moyenne (Java : jusqu'à Élevée) | Compiler une fois (constante de module, `static final`, `RegexOptions.Compiled`). ⚠ JS avec `g` / `y` : `lastIndex` partagé |
| G7 | Polling actif | `setInterval`, `setTimeout` récursif ou `while (true)` + `sleep` qui vérifie un état ou interroge un serveur à intervalle court (< 5 s) alors qu'un événement existe, ou qui continue onglet caché ; attente active sans `sleep` | Intervalle long et justifié ; `requestAnimationFrame` ; pas d'alternative événementielle et intervalle raisonnable | Élevée | Événement, WebSocket / SSE, `fs.watch` ; sinon intervalle plus long, backoff, arrêt si `document.hidden`. ⚠ une seule chaîne de planification |
| G8 | Objet créé inutilement en boucle | Objet coûteux recréé à chaque tour ou appel alors qu'il pourrait être partagé (`Intl.*`, `RegExp`, client HTTP, `SimpleDateFormat`, `ObjectMapper`, `TextEncoder`, `toLocaleString(…, {options})`) ; copie d'une collection qui grandit (`[...acc, x]`, `{ ...acc }`, `list + [x]`) | Objet qui doit être neuf (accumulateur, valeur renvoyée) ; objet non sûr entre threads (`SimpleDateFormat` : `ThreadLocal`) | Moyenne ; copie d'une collection qui grandit = O(n²) : Élevée (Critique sur chemin fréquent) ; Faible si la collection parcourue est petite et bornée par nature | Créer une fois (constante, champ, singleton) ; modifier sur place (`push`) au lieu de copier |
| G9 | Recherche linéaire répétée | `includes`, `indexOf`, `find`, `some`, `filter`, `in` sur une liste, `Contains` sur une `List`, ou boucles imbriquées qui comparent des identifiants, dans une boucle sur une autre collection, les deux non bornées | Collection déjà en `Set` / `Map` / `dict` / `HashSet` ; ≤ ~10 éléments fixes | Élevée | Construire une fois un `Set` / `Map`, puis chercher en O(1) |
| G10 | E/S synchrone bloquante sur chemin chaud | `readFileSync`, `writeFileSync`, `existsSync`, `statSync`, `execSync` dans un gestionnaire de requête, d'événement ou de rendu ; `requests` ou `time.sleep` dans `async def` ; `.Result` / `.Wait()` ; XHR synchrone | Script CLI, build, démarrage | Élevée | Version asynchrone, ou lecture unique au démarrage (G3) |
| G11 | Données chargées en trop | Table, collection ou liste chargée en entier (`SELECT *`, `findAll()`, `.objects.all()`, `ToList()`, `fetch` de toute la liste) puis filtrée, comptée, paginée ou projetée dans le code | Petite table bornée par nature ; tout est utilisé | Élevée | Filtrer, compter, projeter et paginer à la source (requête, paramètres d'API) |
| W1 | DOM modifié dans une boucle | Chaque tour modifie un nœud déjà affiché (`innerHTML +=`, `append`, `insertAdjacentHTML`, `.style.x =`) ou alterne lecture de mise en page (`getBoundingClientRect`, `offset*`, `getComputedStyle`) et écriture | Nœud détaché (créé puis inséré après la boucle), `DocumentFragment` | `innerHTML +=` non borné : Critique ; insertions ou styles répétés, lectures/écritures alternées : Élevée ; boucle courte et bornée : Moyenne | Fragment ou chaîne unique puis une seule insertion du même type ; tout lire puis tout écrire. ⚠ ne pas effacer le contenu existant |
| W2 | Image trop lourde ou non dimensionnée | Image bien plus lourde que sa taille d'affichage (original pleine résolution affiché en petit, fichier > 200 Ko), sans `width` / `height`, ou sous le premier écran sans `loading="lazy"` | SVG ; WebP / AVIF déjà à la bonne taille ; image principale du premier écran (pas de `lazy`) | Élevée | Version redimensionnée (×2 au plus), WebP / AVIF, `srcset` + `sizes`, `width` / `height`, `loading="lazy"` |
| W3 | `fetch` répété pour les mêmes données | Même URL chargée à plusieurs endroits, ou à chaque rendu, clic ou vue, pour des données qui ne changent pas dans la session | Cache déjà présent (variable, SWR / React Query, service worker) ; données qui changent (alors cache à durée de vie) | Élevée | Mémoïser la promesse par URL. ⚠ retirer du cache une promesse rejetée ; ne partager que des `GET` identiques pour tous |
| W4 | Écouteur, timer ou observer jamais retiré | `addEventListener` sans retrait (ni `signal`), `setInterval` sans `clearInterval`, observer sans `disconnect`, `useEffect` sans nettoyage, dans du code exécuté plusieurs fois | Posé une seule fois au chargement sur un élément qui vit toute la page | Moyenne ; Élevée si un écouteur s'ajoute à chaque interaction sur une cible durable (`window`, `document`, `matchMedia`) ; Critique si chacun fait un travail lourd | `AbortController`, retrait dans la fonction de nettoyage, `clearInterval`, `disconnect`, délégation |
| W5 | Données rechargées à chaque page | Mêmes données (JSON, configuration) chargées par chaque page ; ressources statiques sans `Cache-Control` ou en `no-store` ; fichiers sans empreinte dans le nom | Données qui changent à chaque visite ; cache HTTP déjà configuré | Moyenne | `Cache-Control: max-age, immutable` + empreinte ; `ETag` ; sinon `sessionStorage` versionné |
| W6 | Bundle JS inutilement gros | `import * as`, bibliothèque lourde importée entière (`lodash`, `moment`, `jquery`), dépendance inutilisée, pas d'`import()` pour les parties rares, minification désactivée en production | Bibliothèque largement utilisée ; import déjà ciblé | Élevée | Imports ciblés, API natives (`Intl`, `fetch`), `import()` dynamique, retrait de l'inutilisé, minification |
| W7 | Événement haute fréquence non limité | Gestionnaire de `scroll`, `resize`, `mousemove`, `pointermove`, `touchmove`, `wheel`, `input`, `keyup` qui calcule, touche le DOM ou fait un `fetch`, sans `debounce` / `throttle` / `requestAnimationFrame` | Déjà limité ; travail trivial | Moyenne | `IntersectionObserver`, `ResizeObserver` / `matchMedia`, `debounce`, `requestAnimationFrame`, `{ passive: true }` |
