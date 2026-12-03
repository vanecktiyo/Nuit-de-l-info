# Plan GreenSkill : de la preuve sur corpus à la preuve sur code réel

## Contexte
- Le skill obtient 100 % sur nos deux corpus (10/10 puis 8/8, 0 fausse alerte) : ces corpus sont trop faciles pour convaincre.
- L'énoncé (sujet/) demande de **montrer les problèmes détectés dans un ou plusieurs projets open source, avec l'évaluation du coût en tokens face au gain obtenu**. C'est là que se joue la compétition.
- Aujourd'hui, rien n'est mesuré automatiquement : ni les tokens d'une analyse, ni les gains. Le tableau « coût vs gain » est vide.
- Temps restant : ~9 h (fin à 08h01, restitution rédigée avant 07h). Outils présents : Node 24, Python 3.14, CLI `claude`. Absents : `hyperfine` (inutile : mesures faites en Node).

## Vue d'ensemble

| # | Élément | Classe | Durée | Qui |
|---|---|---|---|---|
| 1 | Mesure automatique des tokens (`claude -p` en JSON) | **Indispensable** | 1 h | Claude |
| 3 | Scripts de mesure avant/après (temps, mémoire, réseau, disque) | **Indispensable** | 2 h | **Codex** (Claude relit) |
| 5 | Corrections sûres (tests avant/après, refus si invérifiable) | **Indispensable** | 1 h | Claude (règles du skill) + Codex (revue adverse des corrections) |
| 6 | Campagne open source (3 projets JS) | **Indispensable** | 3 h 30 | Claude analyse/corrige ; **Codex** présélectionne les projets et conteste les corrections |
| 4 | Calcul de rentabilité par correction | Important | 45 min | **Codex** (script) ; Claude remplit le tableau |
| 2 | Tri en deux étapes (pré-filtre sans IA) + comparaison des tokens | Important | 2 h 30 | Claude (règles du skill) + **Codex** (script du pré-filtre et score de rappel) |
| 6b | Rejeu de commits « perf » historiques (rappel sur code réel) | Bonus | 1 h | **Codex** trouve les commits ; Claude analyse à l'aveugle |
| 3b | Mesure navigateur (reflows, poids de page) avec Playwright | Bonus | 1 h 30 | Codex |

Pourquoi 2 n'est pas indispensable : sans 1, 3, 5 et 6, il n'y a aucune preuve à montrer ; le pré-filtre n'améliore qu'une colonne du tableau. C'est en revanche le meilleur levier pour se distinguer sur le coût : il passe juste après le socle.

## 1. Mesure automatique des tokens (indispensable, 1 h)
- `tools/mesure-tokens.mjs <cible> [--mode complet|tri] [--runs 3]` :
  - copie la cible dans un dossier temporaire **sans** fichier de réponses (`answer-key*.md`), pour garantir l'aveugle ;
  - lance `claude -p "/greenskill-analyser <copie>" --output-format json --model <fixe> --allowedTools "Read,Grep,Glob" --max-budget-usd <plafond>` ;
  - lit dans le JSON : `usage.input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `total_cost_usd`, `num_turns`, `duration_ms`, et `result` (le rapport) ;
  - écrit `docs/resultats/tokens/<cible>-<mode>-<horodatage>.json` + le rapport `.md`, et ajoute une ligne à `docs/resultats/tokens.csv`.
- 3 exécutions par cible, on garde la **médiane** (les analyses ne sont pas déterministes) et l'écart min-max.
- On rapporte les tokens **séparés** (entrée neuve / cache / sortie) : additionner un token en cache et un token neuf fausse la comparaison.
- Vérification : exécuter sur `bench/corpus2/`, contrôler que le rapport produit contient les 8 problèmes et que le CSV est rempli.

## 2. Tri en deux étapes (important, 2 h 30)
- **Étape 1, sans IA** : `tools/prefiltre.mjs <cible>` :
  - lit les signaux depuis un fichier machine `references/signals.json` (ID du pattern → regex, langages), tiré de `patterns.md` (source unique : un test vérifie que chaque pattern de `patterns.md` a ses signaux) ;
  - parcourt les fichiers (exclut `node_modules`, `dist`, `build`, fichiers minifiés, tests) et applique une heuristique « dans une boucle / un gestionnaire » (boucle ou `addEventListener` / handler dans les ~15 lignes au-dessus) ;
  - sort `candidats.json` : fichier, ligne, pattern supposé, extrait de ±15 lignes. Il ne trie pas, il ne fait que réduire.
- **Étape 2, modèle** : nouveau mode dans `SKILL.md` : « si `candidats.json` est fourni, ne lis que ces extraits, et ne charge de `patterns.md` que les sections des patterns présents ». Pour cela, découper `patterns.md` par pattern (un fichier par famille ou des ancres) afin de ne pas charger les 550 lignes à chaque analyse.
- Les patterns invisibles aux motifs (G4 calcul invariant, G8 objet recréé) restent couverts par une règle simple du pré-filtre : tout corps de boucle contenant un appel (`new X(`, `JSON.`, `.map(`/`.filter(`, `getBoundingClientRect`…) devient candidat.
- **Comparaison** : avec `tools/mesure-tokens.mjs --mode complet|tri` sur corpus 1, corpus 2 et un projet open source, tableau : tokens (médiane), durée, trouvés / ratés / fausses alertes. Le score des corpus est calculé par Codex avec les clés (Claude ne les lit pas avant la fin de l'analyse).
- Décision attendue : on garde le tri si le rappel reste ≥ 90 % et que les tokens baissent d'au moins 30 % ; sinon on le présente comme expérience, chiffres à l'appui.

## 3. Scripts de mesure avant/après (indispensable, 2 h, délégable à Codex)
- `tools/bench/mesure.mjs --avant <dossier> --apres <dossier> --scenario <fichier.mjs> --runs 20` :
  - le scénario exporte `prepare()` (données générées, taille paramétrable : 10², 10³, 10⁴) et `run(module)` ;
  - mêmes données pour avant et après, 3 tours de chauffe, 20 mesures, **médiane** et écart interquartile ;
  - **temps** : `performance.now()` + `process.cpuUsage()` ;
  - **mémoire** : `node --expose-gc`, `gc()` avant chaque tour, pic de `heapUsed` échantillonné et `process.resourceUsage().maxRSS` (un processus par variante pour isoler le RSS) ;
  - **réseau** : serveur HTTP local qui compte requêtes et octets, `globalThis.fetch` pointé dessus ;
  - **disque** : instrumentation de `fs` / `fs.promises` (nombre d'appels, octets lus/écrits) ;
  - sortie JSON + ligne CSV dans `docs/resultats/gains.csv`, script de scénario gardé à côté du résultat (reproductible).
- « Avant » et « après » = deux arbres : `git worktree` du projet au commit d'origine vs copie corrigée.
- Code navigateur (W1, W2) : temps de rendu avec `jsdom` quand c'est pertinent ; reflows réels et poids de page en bonus 3b (Playwright + métriques CDP `LayoutCount`, `RecalcStyleCount`, octets transférés).
- Vérification : rejouer sur 2 corrections du corpus 2 dont le gain est connu dans son sens (`workshop-register.js` O(n²) → O(n), `parcel-tracking.js` n → ⌈n/100⌉ requêtes) : la courbe et le nombre de requêtes doivent le confirmer.

## 4. Rentabilité par correction (important, 45 min, délégable à Codex)
- `tools/rentabilite.mjs` lit `tokens.csv` et `gains.csv`, et produit le tableau par correction :
  tokens d'analyse attribués (tokens de l'analyse ÷ nombre de corrections retenues, ou mesure dédiée), coût mesuré (`total_cost_usd`, `duration_ms`), gain par exécution mesuré (ms CPU, Mo, requêtes, octets), **seuil de rentabilité** = coût ÷ gain par exécution.
- Seuil exprimé d'abord dans des unités **toutes deux mesurées** (ex. durée de l'analyse vs temps CPU gagné par exécution → « rentable après N exécutions »).
- Conversion en énergie (Wh par token, Wh par seconde CPU) : uniquement comme **hypothèse affichée** avec sa source et une fourchette, jamais comme mesure (règle « gain mesuré, pas deviné »).
- Lecture en une phrase par correction : rentable dès N exécutions, ce qui correspond à X jours d'usage réaliste du projet.

## 5. Corrections sûres (indispensable, 1 h)
Règles ajoutées à l'étape 5 de `SKILL.md`, et script `tools/verifier-correction.mjs` :
1. **Avant** de corriger : lancer les tests du projet et noter le résultat de référence (les tests déjà en échec sont notés, pas imputés à la correction).
2. Si aucun test ne couvre le code touché : écrire un **test de caractérisation** (même entrée → sortie, effets de bord et erreurs enregistrés) sur le code d'origine ; il doit passer avant correction.
3. **Après** : mêmes tests + caractérisation, résultats identiques ; sinon retour arrière automatique.
4. **Refus** si le comportement ne peut pas être vérifié (DOM réel sans test, concurrence, API publique, réseau non simulable) : la correction reste « proposée, non appliquée » dans le rapport, avec la raison.
5. Chaque correction appliquée passe en revue adverse Codex (`/codex:adversarial-review`), au plus 2 tours (règle AGENTS.md).
- Les corrections vont dans `docs/resultats/<projet>/patches/*.patch`, jamais dans le dépôt d'origine.

## 6. Campagne open source (indispensable, 3 h 30)
**Projets proposés** (à faire valider par Codex en 20 min : taille < 15 000 lignes, tests qui passent sous Windows/Node 24, licence libre, code non déjà ultra-optimisé) :
1. **json-server** (typicode) : petit serveur REST Node sur fichier JSON ; E/S disque et sérialisation sur chaque requête : terrain de G3, G4, G5, G10.
2. **docsify** : générateur de documentation côté navigateur, taille moyenne, tests Jest ; rendu et DOM : terrain de W1, W3, W4, W7.
3. **http-server** : petit serveur de fichiers statiques Node, tests ; E/S et en-têtes de cache : terrain de G3, G10, W5.
- Remplaçants si un projet échoue à la présélection : **Eleventy** (lourd en E/S de fichiers), **Uptime Kuma** (polling, requêtes SQL en boucle).
- On évite les bibliothèques déjà très optimisées (markdown-it, marked) : peu de trouvailles, mauvais rapport coût/gain.

**Méthode, par projet** :
1. `git clone` dans `cibles/<projet>/` à un commit **épinglé** (SHA noté dans le rapport) ; `cibles/*/` ajouté à `.gitignore` (on ne versionne que nos rapports et patchs).
2. `npm ci` puis tests de référence.
3. Analyse mesurée : `tools/mesure-tokens.mjs cibles/<projet>` en mode complet (et en mode tri si 2 est prêt).
4. **Précision sur code réel** : chaque trouvaille est jugée vrai/faux positif par Codex puis arbitrée par l'humain si désaccord (pas de clé de réponses ici).
5. 2 à 4 corrections, les plus graves et vérifiables, appliquées selon 5, mesurées selon 3, rentabilité selon 4.
6. Rapport `docs/resultats/<projet>/rapport.md` + patchs ; une ligne par correction dans le tableau final.
- Bonus 6b, **rappel sur code réel** : Codex cherche dans l'historique des projets des commits « perf » / « optimize » ; Claude analyse à l'aveugle la version **avant** ce commit et on regarde si le problème corrigé par les mainteneurs est trouvé. C'est la meilleure réponse à « vos corpus sont trop faciles ».
- Le code du musée (prévu vers 3-4 h) passe par exactement la même chaîne, dès que le coéquipier fournit sa copie dans `cibles/musee/`.

## Calendrier (début ~23 h)

| Créneau | Claude | Codex |
|---|---|---|
| 23 h-00 h | 1 Mesure des tokens | Présélection des 3 projets (6) ; démarrage de 3 |
| 00 h-01 h | 5 Règles de correction sûre + `verifier-correction` | 3 Scripts de mesure |
| 01 h-03 h 30 | 6 Campagne : projet 1 puis 2 (analyse, corrections, mesures) | 4 Rentabilité ; revue adverse des corrections ; 6b commits perf |
| 03 h 30-05 h | 2 Pré-filtre + comparaison des tokens ; musée | Script du pré-filtre ; score de rappel du mode tri |
| 05 h-06 h | Projet 3 si le temps le permet ; sinon consolidation | Revue adverse finale |
| 06 h-07 h | `docs/restitution.md` (tableaux tokens / gains / rentabilité) | Relecture de la restitution |

Point d'arrêt : à 05 h, ce qui n'est pas mesuré n'entre pas dans la restitution (pas d'estimation présentée comme gain).

## Fichiers concernés
- Nouveaux : `tools/mesure-tokens.mjs`, `tools/prefiltre.mjs`, `tools/bench/mesure.mjs` + scénarios, `tools/rentabilite.mjs`, `tools/verifier-correction.mjs`, `.claude/skills/greenskill-analyser/references/signals.json`, `docs/resultats/{tokens.csv,gains.csv,<projet>/}`, `docs/restitution.md`.
- Modifiés : `.claude/skills/greenskill-analyser/SKILL.md` (mode tri, étape 5 renforcée), `references/patterns.md` (découpage), `.gitignore`, `PROGRESS.md`.

## Vérification de bout en bout
1. `tools/mesure-tokens.mjs bench/corpus2` ×3 : CSV rempli, rapport à 8/8.
2. `tools/bench/mesure.mjs` sur `workshop-register.js` avant/après : courbe quadratique contre linéaire visible.
3. `tools/verifier-correction.mjs` sur une correction volontairement fausse : retour arrière déclenché.
4. Mode tri vs complet sur corpus 1+2 : tokens et score dans un tableau.
5. Sur chaque projet open source : tests verts avant et après chaque patch, gain mesuré, ligne de rentabilité calculée.
