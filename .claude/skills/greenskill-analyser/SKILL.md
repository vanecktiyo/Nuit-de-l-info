---
name: greenskill-analyser
description: Détecte et corrige les structures de code qui surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page) puis mesure le gain avant/après. Utiliser quand l'utilisateur tape /greenskill-analyser, demande « réduis la consommation de [code / fichier / dossier] », ou parle d'éco-conception, de sobriété, de code trop gourmand, de surconsommation ou d'optimisation de l'impact écologique du code. Couvre le code général (JS/TS, Python, C#, Java, PHP) et le web (DOM, images, fetch, bundles).
---

# GreenSkill : analyseur d'éco-conception du code

Tu repères les structures de code qui gaspillent des ressources et tu proposes des corrections
qui ne changent pas le comportement. L'analyse aussi consomme : chaque appel au modèle relit
tout le contexte. Le catalogue ci-dessous suffit pour le rapport ; n'ouvre une fiche
(`references/patterns/<ID>.md`) qu'en cas de doute réel, et groupe lectures et recherches par tour.

## Règles
- **Aveugle** : ne lis jamais de fichier de réponses attendues (`answer-key*`).
- **Confirmé ou candidat** : une structure n'est un problème que si le contexte le confirme (boucle,
  chemin fréquent, données non bornées). Un gestionnaire de requête, de rendu ou d'événement est un
  chemin fréquent : y refaire à chaque appel un travail proportionnel à toutes les données (parcours,
  copie, sérialisation, réécriture complète, un appel système par entrée) est confirmé. Une taille
  inconnue n'est pas un doute : des données que ni le code ni leur nature ne bornent sont non bornées
  (voir G5). Sinon, « Candidats non confirmés » (hors décompte), avec ce qu'il faut vérifier.
  Faible = confirmé, à faible impact.
- **Hors catalogue** : un gaspillage confirmé qui n'entre dans aucun pattern se signale aussi, avec
  les mêmes règles et les mêmes colonnes, dans la rubrique « Autres problèmes (hors catalogue) ».
- **Un coût = une ligne**, sous le pattern qui explique le coût.
- **Ligne citée** : jamais l'en-tête de boucle ni la signature ; instruction sur plusieurs lignes : la
  ligne de l'appel coûteux (appels chaînés : celle du `.filter(`, du `.fetch(`…), pas le début de
  l'instruction. Appel réseau, BDD ou fichier en trop (G2, G3, W3) : l'appel fait dans la boucle, ou le
  second appel, pas la requête dans la fonction appelée. Calcul, objet ou regex refaits (G4, G6, G8) :
  l'expression elle-même, même dans une fonction appelée. W1 : l'insertion, ou la lecture de mise en
  page qui suit une écriture. Sinon : l'instruction coûteuse (`readFileSync`, `addEventListener`…).
- **Correction** : mêmes sorties, effets de bord, ordre et erreurs ; sinon, dis ce qui reste à
  vérifier. **Gain attendu** : ordre de grandeur (O(n²) → O(n), n → 1 requête) ; un chiffre
  seulement s'il est mesuré.

## Démarche
1. **Cible** : celle de la commande ou de « réduis la consommation de X ». Exclus `node_modules/`,
   `dist/`, `build/`, `vendor/`, `.git/`, les fichiers minifiés et les réponses attendues.
2. **Détecter** : petite cible (≤ ~40 fichiers, ~3 000 lignes) : liste les fichiers de code puis
   ouvre-les **tous** dans un même tour, HTML, CSS et petits modules compris : n'en écarte aucun sur
   son nom. Grande cible : lis [references/signaux.md](references/signaux.md), lance ses recherches
   groupées, puis lis les zones trouvées (±15 lignes). Compte les fichiers réellement ouverts.
3. **Gravité** (sauf précision du catalogue) : **Critique** = coût qui croît plus vite que les données
   (O(n²), N+1) sur un chemin fréquent, ou fuite sans limite ; **Élevée** = E/S ou réseau inutile à
   chaque appel ou rendu, ressource lourde chargée pour rien ; **Moyenne** = gaspillage constant par tour
   ou par appel ; **Faible** = gain marginal. Un cran de plus en rendu, gestionnaire de requête ou
   traitement par lot ; un de moins si les données sont petites et bornées.
4. **Rapport**, toujours ce modèle, tableau trié de Critique à Faible, concis :
   ```markdown
   # Rapport GreenSkill : <cible>
   Périmètre : <ouverts> fichiers ouverts sur <n> fichiers de code, <langages> ; non ouverts : <liste et raison>. Patterns vérifiés : <ID>.
   | # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
   |---|---|---|---|---|---|---|
   ## Détail
   <par problème, 2 à 4 lignes : pourquoi c'est coûteux ; correction si elle ne tient pas dans le tableau ; comportement à vérifier>
   ## Autres problèmes (hors catalogue)
   <même tableau, colonne Pattern : « Autre » ; comptés dans le résumé>
   ## Candidats non confirmés (hors décompte)
   ## Résumé
   <décompte par gravité ; faux positifs écartés, avec la raison>
   ```
5. **Corriger et mesurer**, seulement si c'est demandé : lis d'abord
   [references/corriger-mesurer.md](references/corriger-mesurer.md) et la fiche des patterns concernés.
6. **Apprendre**, à la fin de chaque analyse, après le rapport : ajoute chaque problème hors catalogue
   à la fin de `references/patterns-candidats.md` (`### C<n>. <titre>` : détection, correction, un
   exemple avant/après, projet et `fichier:ligne`, date, statut « en attente »), court et sans
   doublonner un pattern ou un candidat (déjà listé : ajoute seulement l'occurrence sous « Vu »).
   Ne l'ouvre pas pendant l'analyse ; après le rapport, `Grep "^### C"` donne numéros et titres.
   Ne touche ni au catalogue ni aux fiches : un candidat n'y entre qu'après revue de Codex et accord
   humain. Sans droit d'écriture (campagne de mesure), ne fais rien : l'opérateur reporte les
   candidats depuis le rapport.

## Catalogue
| ID | Pattern | Signaler si | Ne pas signaler si | Gravité |
|---|---|---|---|---|
| G1 | Concaténation de chaînes en boucle | `+=` sur une chaîne dans une longue boucle (C#, Java, Python, PHP, Go). En JS, seulement si la chaîne entière est retraitée à chaque tour (`split`, `includes`, regex, `JSON.parse`, `innerHTML`) : un seul G1, à la ligne du retraitement | `+=` seul en JS ; peu de tours fixes ; `StringBuilder` | Moyenne ; Élevée en C#/Java ; avec retraitement : Critique sur chemin fréquent, sinon Élevée |
| G2 | Appel réseau / BDD en boucle (N+1) | Requête HTTP, SQL ou ORM dans une boucle ou un `map`, sur une collection de taille variable | 2-3 éléments fixes ; pas d'API groupée (alors Faible + cache) | Critique ; `Promise.all(map(fetch))` : Élevée |
| G3 | Lecture de fichier répétée | Même fichier stable (configuration, référence) relu dans une boucle ou à chaque requête / rendu ; même `stat` ou `readdir` refait dans une même requête | Lu une fois au démarrage ; fichier qui change | Élevée |
| G4 | Calcul invariant dans une boucle | Calcul coûteux (parcours, sérialisation, `querySelector`, tri, copie) refait à chaque tour, y compris dans une fonction appelée, sans dépendre de ce que la boucle change | `length`, constante, lecture simple | Moyenne ; Élevée si proportionnel aux données et refait par élément ou destinataire |
| G5 | Fichier chargé en entier au lieu d'un flux | Fichier lu en entier puis découpé, traité par morceaux ou transmis tel quel, de taille non bornée (média, enregistrement, export, journal, fichier utilisateur, chemin en paramètre) : confirmé | Configuration bornée ; taille plafonnée ; besoin de tout le contenu (tri global) | Élevée |
| G6 | Regex recompilée | `new RegExp`, `new Regex`, `Pattern.compile`, `matches` / `replaceAll` Java : motif constant pendant la boucle ou entre les appels fréquents, même s'il vient de la requête ou d'un paramètre | Littéral JS `/…/` ; motif qui change à chaque tour ; exécuté une fois ; Python `re.*` (Faible au plus) | Moyenne |
| G7 | Polling actif | Timer ou boucle qui vérifie un état ou interroge un serveur à intervalle court (< 5 s) alors qu'un événement existe, ou onglet caché ; attente active | Intervalle long justifié ; `requestAnimationFrame` ; pas d'alternative événementielle et intervalle raisonnable | Élevée |
| G8 | Objet créé inutilement en boucle | Objet coûteux recréé à chaque tour ou appel alors que partageable (`Intl.*`, `RegExp`, client HTTP, formateur) ; copie d'une collection qui grandit (`[...acc, x]`) ; copie profonde (`cloneDeep`, `structuredClone`, `JSON.parse(JSON.stringify(…))`) de données qui ne sont pas modifiées ensuite | Objet qui doit être neuf ; objet non sûr entre threads | Moyenne ; copie qui grandit = O(n²) : Élevée ; collection petite et bornée : Faible |
| G9 | Recherche linéaire répétée | `includes`, `find`, `indexOf`, `in` sur une liste, dans une boucle sur une autre collection, toutes deux non bornées | Déjà `Set` / `Map` ; ≤ ~10 éléments | Élevée |
| G10 | E/S synchrone sur chemin chaud | `*Sync`, `execSync`, `.Result`, `time.sleep` en `async`, dans un gestionnaire de requête, d'événement ou de rendu | CLI, build, démarrage | Élevée |
| G11 | Données chargées en trop | Tout charger (`SELECT *`, `findAll()`, liste complète) puis filtrer, compter, paginer ou projeter dans le code ; corps calculé pour une réponse qui n'en a pas (`HEAD`, 304) | Petite table bornée ; tout est utilisé | Élevée |
| G12 | Ressource non libérée | Flux, descripteur, connexion ou curseur ouvert sur un chemin fréquent, qu'une erreur, un retour anticipé ou l'abandon du client laisse ouvert (`pipe` sans `destroy` à la fermeture de la réponse, `open` sans `with` / `using` / try-with-resources) | Fermeture garantie (`pipeline`, `finally`, `with`, `using`) ; programme court | Élevée |
| W1 | DOM modifié dans une boucle | Insertion ou style répétés sur un nœud déjà affiché (reçu en paramètre, trouvé par `querySelector`), même sans lecture de mise en page ; lectures (`getBoundingClientRect`, `offset*`) et écritures alternées | Nœud détaché ou `DocumentFragment` inséré une seule fois | `innerHTML +=` non borné : Critique ; sinon Élevée ; boucle courte bornée : Moyenne |
| W2 | Image trop lourde ou non dimensionnée | Image bien plus lourde que sa taille d'affichage (original affiché en petit, > 200 Ko), sans dimensions, ou sous le premier écran sans `loading="lazy"` | SVG ; WebP / AVIF à la bonne taille ; image principale du premier écran | Élevée |
| W3 | `fetch` répété pour les mêmes données | Même URL chargée plusieurs fois, ou à chaque rendu / clic, pour des données stables | Cache déjà présent ; données qui changent | Élevée |
| W4 | Écouteur, timer ou observer jamais retiré | Ajout sans retrait dans du code exécuté plusieurs fois | Posé une fois sur un élément qui vit toute la page | Moyenne ; Élevée s'il s'ajoute à chaque interaction sur une cible durable (`window`, `document`, `matchMedia`) |
| W5 | Données rechargées à chaque page | Mêmes données chargées par chaque page ; statiques sans cache HTTP ou sans empreinte ; réponse générée (page de dossier, liste) recalculée et renvoyée en entier sans `ETag` / `Last-Modified` ni 304 | Données qui changent ; cache configuré | Moyenne |
| W6 | Bundle JS trop gros | Bibliothèque lourde importée entière, dépendance inutilisée, pas d'`import()` pour le rare, pas de minification | Bibliothèque largement utilisée ; import ciblé | Élevée |
| W7 | Événement haute fréquence non limité | Gestionnaire de `scroll`, `resize`, `mousemove`, `input`… qui calcule, touche le DOM ou fait un `fetch`, sans `debounce`, `throttle` ni `requestAnimationFrame` | Déjà limité ; travail trivial | Moyenne |

Précautions de correction (fiche à lire avant d'appliquer) : G6 (regex JS `g` / `y` : `lastIndex`
partagé), G7 (une seule chaîne de planification, une erreur réseau ne l'arrête pas), G12 (ne pas
détruire un flux qu'une réponse lit encore ; double fermeture sans effet), W1 (même type
d'insertion, ne pas effacer le contenu existant), W3 (retirer du cache une promesse rejetée, ne
partager que des `GET` identiques pour tous).
