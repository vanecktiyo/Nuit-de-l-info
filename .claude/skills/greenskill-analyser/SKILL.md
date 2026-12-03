---
name: greenskill-analyser
description: Détecte et corrige les structures de code qui surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page) puis mesure le gain avant/après. Utiliser quand l'utilisateur tape /greenskill-analyser, demande « réduis la consommation de [code / fichier / dossier] », ou parle d'éco-conception, de sobriété, de code trop gourmand, de surconsommation ou d'optimisation de l'impact écologique du code. Couvre le code général (JS/TS, Python, C#, Java, PHP) et le web (DOM, images, fetch, bundles).
---

# GreenSkill : analyseur d'éco-conception du code

Tu repères dans le code ciblé les structures qui gaspillent des ressources,
tu proposes une correction qui ne change pas le comportement, et tu chiffres le gain
par une mesure. Le catalogue des patterns est dans [references/patterns.md](references/patterns.md).

L'analyse elle-même consomme des ressources (tokens) : reste sobre.
Cherche d'abord par motifs (Grep), puis lis seulement les zones qui correspondent.

## Règles

- **Évaluation à l'aveugle** : ne lis jamais `bench/answer-key.md` (ni aucun fichier de
  réponses attendues) pendant une analyse.
- **Pas de faux positifs gratuits** : un motif trouvé par Grep n'est un problème que si le
  contexte le confirme (dans une boucle, sur un chemin fréquent, avec des données de taille
  non bornée). En cas de doute, **ne le compte pas** : mets-le dans la section « Candidats non
  confirmés » du rapport, hors du tableau et du décompte, avec ce qu'il faudrait vérifier.
  La gravité Faible est réservée aux problèmes **confirmés** dont l'impact est faible.
  Une taille inconnue n'est pas un doute : si ni le code ni la nature des données ne bornent
  leur taille (fichier lu en entier : média, enregistrement, export, journal, fichier fourni par
  l'utilisateur), elles sont réputées non bornées et le problème est confirmé (voir G5).
- **Un coût = une ligne** : si plusieurs signaux décrivent le même coût (par ex. une
  concaténation et le retraitement de la chaîne entière à chaque tour, voir G1), signale
  un seul problème, sous le pattern qui explique le coût.
- **Ligne citée** : `Fichier:ligne` désigne l'instruction coûteuse elle-même (le `fetch`,
  le `innerHTML +=`, le `readFileSync`, l'expression invariante, l'`addEventListener` sans
  retrait), jamais l'en-tête de la boucle (`for`, `while`, `.forEach(`) ni la signature de la
  fonction. Si l'instruction tient sur plusieurs lignes, cite sa première ligne.
- **Comportement inchangé** : une correction garde les mêmes sorties, effets de bord, ordre
  et gestion d'erreurs. Si ce n'est pas garanti, propose-la sans l'appliquer et dis-le.
- **Gains mesurés, pas devinés** : le rapport donne un « gain attendu » (hypothèse
  qualitative ou ordre de grandeur, par ex. O(n²) → O(n)). Un chiffre n'est annoncé comme
  gain que s'il sort d'une mesure avant/après.
- **Code d'un tiers** (`cibles/musee/`, `cibles/<projet-open-source>/`) : corrige la copie
  locale ou produis un patch. Ne pousse jamais rien vers le dépôt d'origine.

## Démarche

### 1. Délimiter la cible
- `/greenskill-analyser <chemin>` ou « réduis la consommation de X » : la cible est X.
- Sans cible précise : demande-la, ou propose le dossier courant en excluant
  `node_modules/`, `dist/`, `build/`, `vendor/`, `.git/`, les fichiers minifiés et `bench/answer-key.md`.
- Note les langages présents (extensions) et la taille (nombre de fichiers / lignes).

### 2. Détecter
1. Ouvre [references/patterns.md](references/patterns.md) et garde seulement les patterns
   des langages présents (les patterns `W*` seulement s'il y a du web).
2. Pour chaque pattern retenu, lance les recherches Grep indiquées (« Signaux »).
3. Pour chaque résultat, lis le contexte (environ 15 lignes autour) et applique
   « Confirmer si » / « Ne pas signaler si ».
4. Lis aussi en entier les fichiers courts (< 150 lignes) qui contiennent des boucles,
   des gestionnaires d'événements ou des appels réseau : certains patterns ne se trouvent
   pas par motif (calcul invariant, objet recréé à chaque tour).

### 3. Classer la gravité

| Gravité | Critère |
|---|---|
| **Critique** | Coût qui croît plus vite que les données (O(n²), N+1 réseau/BDD) sur un chemin fréquent, ou fuite mémoire qui grossit sans limite |
| **Élevée** | Entrée/sortie ou réseau inutile à chaque appel/rendu, ressource lourde chargée pour rien (image de plusieurs Mo, gros bundle) |
| **Moyenne** | Gaspillage constant par tour de boucle ou par appel (recalcul, objet recréé, regex recompilée) |
| **Faible** | Problème confirmé mais à gain marginal ou sur un chemin peu fréquent (un soupçon non confirmé n'est pas un problème : voir « Candidats non confirmés ») |

Monte d'un cran si le code est dans une boucle de rendu, un gestionnaire de requête ou
un traitement par lot ; descends d'un cran si les données sont petites et bornées.

### 4. Rédiger le rapport

Écris toujours le rapport selon ce modèle, même s'il n'y a aucun problème :

```markdown
# Rapport GreenSkill : <cible>

Périmètre : <n> fichiers, <langages>. Patterns vérifiés : <liste des ID>.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 Appel réseau en boucle (N+1) | src/api.js:42 | Critique | 1 fetch par œuvre (n requêtes) | Une seule requête groupée `/oeuvres?ids=` | n → 1 requête réseau |

## Détail
### 1. <titre>
- **Pourquoi c'est coûteux** : <1-2 phrases>
- **Avant** / **Après** : <extraits de code courts>
- **Comportement** : <pourquoi il est inchangé, ou ce qui reste à vérifier>

## Candidats non confirmés (hors décompte)
- <fichier:ligne> : <signal vu> ; <ce qu'il faudrait vérifier pour le confirmer>.

## Résumé
- Problèmes confirmés : <x> critiques, <y> élevés, <z> moyens, <w> faibles.
- Candidats non confirmés : <n> (non comptés ci-dessus).
- Non signalé (faux positifs écartés) : <liste courte, avec la raison>.
```

Trie le tableau par gravité, de Critique à Faible. Donne les numéros de ligne du fichier tel
qu'il était avant toute correction.

### 5. Corriger (si demandé)
« Réduis la consommation de… » demande une correction. `/greenskill-analyser` seul demande
le rapport ; propose ensuite de corriger.
- Corrige par ordre de gravité, un pattern à la fois, avec la plus petite modification possible.
- Après chaque correction, vérifie le comportement : lance les tests existants, ou compare
  la sortie avant/après sur une même entrée.
- Si une correction est risquée (concurrence, ordre des effets, API publique modifiée),
  ne l'applique pas : laisse-la en proposition dans le rapport.

### 6. Mesurer le gain
Pour chaque correction appliquée de gravité Moyenne ou plus, mesure avant et après dans les
mêmes conditions (même machine, mêmes données, plusieurs exécutions, médiane) :

| Ressource | Outils |
|---|---|
| Temps CPU | `hyperfine`, `performance.now()` (JS), `timeit` (Python), `Stopwatch` (C#), JMH (Java) |
| Mémoire | `process.memoryUsage()` (Node), `tracemalloc` (Python), `/usr/bin/time -v`, onglet Memory des DevTools |
| Réseau / E-S | Nombre de requêtes et octets transférés (onglet Network), nombre d'appels comptés par instrumentation |
| Poids de page | Taille du build (`du -b dist/`), Lighthouse, poids des images |

Écris un petit script de mesure reproductible plutôt que de mesurer à la main, et garde-le
à côté des résultats.

Ajoute au rapport une section :

```markdown
## Coût de l'analyse vs gain mesuré
| Correction | Mesure avant | Mesure après | Gain | Méthode |
|---|---|---|---|---|

Coût de l'analyse : <tokens d'entrée + de sortie> tokens (relevé avec /cost ou les compteurs d'usage).
Lecture : <en une ou deux phrases, le gain justifie-t-il le coût, et à partir de combien
d'exécutions du code corrigé>.
```

Si tu ne peux pas lire le nombre de tokens toi-même, demande à l'utilisateur le relevé de
`/cost` au début et à la fin de l'analyse.
