# Plan GreenSkill : de la preuve sur corpus à la preuve sur code réel

Plan validé par l'humain le 3 décembre (22 h 30), ajustements inclus.

## Contexte
- Le skill obtient 100 % sur nos deux corpus (10/10 puis 8/8, 0 fausse alerte) : ces corpus sont trop faciles pour convaincre.
- L'énoncé (sujet/) demande de **montrer les problèmes détectés dans un ou plusieurs projets open source, avec l'évaluation du coût en tokens face au gain obtenu**. C'est là que se joue la compétition.
- Aujourd'hui, rien n'est mesuré automatiquement : ni les tokens d'une analyse, ni les gains. Le tableau « coût vs gain » est vide.
- Temps restant : ~9 h 30 (fin à 08 h 01, restitution rédigée avant 07 h). Outils présents : Node 24, Python 3.14, CLI `claude` 2.1. Absent : `hyperfine` (inutile : mesures faites en Node).
- **Quotas** : abonnement Pro, risque d'atteindre la limite dans la nuit. Chaque analyse mesurée coûte du quota : on les compte (voir « Budget d'analyses »).

## Vue d'ensemble

| Ordre | # | Élément | Classe | Durée | Qui |
|---|---|---|---|---|---|
| 1 | 1 | Mesure automatique des tokens (`claude -p` en JSON) | **Indispensable** | 1 h | Claude |
| 1 | 3 | Scripts de mesure avant/après, **version minimale** (temps, mémoire, requêtes) | **Indispensable** | 1 h 30 | **Codex** (Claude relit) |
| 2 | 5 | Corrections sûres (tests avant/après, refus si invérifiable) | **Indispensable** | 1 h | Claude + revue adverse Codex |
| 3 | 6 | Campagne open source : **json-server** et **http-server** | **Indispensable** | 3 h | Claude ; Codex présélectionne et conteste |
| 4 | 6b | Rejeu à l'aveugle de commits « perf » historiques | **Important** | 1 h 30 | Codex trouve les commits ; Claude analyse à l'aveugle |
| 4 | 4 | Rentabilité par correction | **Important** | 45 min | Codex |
| 5 | 2 | Tri en deux étapes (pré-filtre sans IA) | **Conditionnel** : seulement si la campagne est en avance à 3 h 30 | 2 h 30 | Claude + Codex |
| 6 | 3+ | Compléments de mesure : disque, allocations, navigateur (Playwright) | Bonus | 1 h 30 | Codex |
| 6 | 6+ | docsify (3e projet open source) | Bonus | 1 h 30 | Claude |

Le code du musée (sujet national) passe par la même chaîne que les projets open source dès que le coéquipier fournit sa copie dans `cibles/musee/`.

## Budget d'analyses (quota Pro)
- **Une seule exécution mesurée par cible.** Exception : **3 exécutions sur `bench/corpus2`** pour montrer la variabilité d'une analyse.
- Effort **`medium`** (normal) pour toutes les mesures, jamais `max`.
- Modèle : `sonnet` par défaut pour ménager le quota (option `--model` du script) ; le modèle et l'effort sont enregistrés avec chaque mesure.
- Analyses prévues : corpus2 ×3, json-server ×1, http-server ×1, commits historiques ×2 au plus, musée ×1 : **8 exécutions** (+3 si le pré-filtre démarre).

## Qui écrit quoi
Règle : Claude et Codex ne modifient **jamais** le même fichier. Chacun lit tout, mais n'écrit que dans ses chemins. Les commits restent faits par l'humain (ou par un agent sur sa demande explicite).

| Chemin | Écrit par | Remarque |
|---|---|---|
| `.claude/skills/greenskill-analyser/**` | Claude | dont `references/signals.json` si le pré-filtre démarre |
| `tools/mesure-tokens.mjs`, `tools/verifier-correction.mjs` | Claude | |
| `tools/bench/**` | Codex | harnais de mesure, scénarios et fixtures de vérification sur le corpus |
| `tools/rentabilite.mjs`, `tools/prefiltre.mjs` | Codex | le pré-filtre seulement s'il démarre |
| `bench/corpus*/`, `bench/answer-key*.md` | Codex | Claude ne lit une clé qu'après avoir fini l'analyse |
| `bench/historique/**` | Codex | `cibles.md` (lisible par Claude) et `answer-key-historique.md` (aveugle) |
| `cibles/**`, `.gitignore` | Claude | clones épinglés et corrections locales ; Codex lit seulement |
| `docs/resultats/selection-projets.md` | Codex | présélection des projets |
| `docs/resultats/gains/**` | Codex | mesures de vérification du harnais (corpus) |
| `docs/resultats/tokens/**`, `docs/resultats/tokens.csv` | Claude | écrits par `tools/mesure-tokens.mjs` |
| `docs/resultats/<projet>/**` | Claude | rapport, `patches/`, `mesures/` (scénarios et résultats) |
| `docs/resultats/<projet>/revue-codex.md` | Codex | verdict vrai / faux positif, revue adverse des corrections |
| `docs/resultats/rentabilite.md` | Codex | généré par `tools/rentabilite.mjs` |
| `docs/resultats/analyse-*.md`, `docs/resultats/score-*.md` | Claude | rapports et scores des corpus |
| `docs/restitution.md` | Claude | Codex relit et envoie ses remarques par message, pas par édition |
| `docs/plan.md`, `AGENTS.md` | Claude, sur demande de l'humain | |
| `PROGRESS.md` | Claude | |
| `PROGRESS-codex.md` | Codex | |
| `sujet/` | personne | |

## 1. Mesure automatique des tokens (indispensable, 1 h)
- `tools/mesure-tokens.mjs <cible> [--runs 1] [--model sonnet] [--effort medium] [--budget <USD>]` :
  - copie le skill et la cible dans un dossier temporaire, **sans** fichier de réponses (`answer-key*`), sans `.git` ni `node_modules` ;
  - lance depuis ce dossier `claude -p "/greenskill-analyser <cible>/" --output-format stream-json --verbose --restricted --strict-mcp-config --tools Read,Grep,Glob,Skill --no-session-persistence --model … --effort … --max-budget-usd …`. `--restricted` confine les outils de fichiers au dossier temporaire : l'analyse ne peut pas lire les clés de réponses, ni nos rapports ;
  - relève dans l'événement final : `usage` (entrée neuve, création de cache, lecture de cache, sortie), `total_cost_usd` (équivalent API : l'abonnement n'est pas facturé au token), `duration_ms`, `num_turns`, `modelUsage`, et le rapport (`result`) ; liste aussi les fichiers lus par l'analyse (contrôle de l'aveugle) ;
  - écrit `docs/resultats/tokens/<cible>-<horodatage>.{json,md,jsonl}` (mesure, rapport, transcription) et ajoute une ligne à `docs/resultats/tokens.csv`.
- On rapporte les tokens **séparés** (entrée neuve / cache / sortie) : un token lu en cache ne coûte pas autant qu'un token neuf.
- Vérification : 1 exécution sur `bench/corpus2/`, contrôle du rapport et des fichiers lus, puis les 2 autres exécutions ; médiane et écart min-max des 3.

## 3. Scripts de mesure avant/après (indispensable, délégué à Codex)
**Version minimale d'abord (1 h 30)** : `tools/bench/mesure.mjs --scenario <fichier.mjs> --avant <dossier> --apres <dossier> [--taille 1000] [--runs 20] [--sortie <fichier.json>]`, Node 24 sans dépendance :
- le scénario exporte `prepare({ taille, racine })` (données générées de façon déterministe), `run(ctx)` (une exécution, renvoie un résultat) et `teardown(ctx)` (facultatif) ;
- chaque variante tourne dans son propre processus, en alternance avant / après / avant / après ; 3 tours de chauffe, 20 mesures, **médiane** et quartiles ;
- **temps** : `performance.now()` (mur) et `process.cpuUsage()` (CPU) ;
- **mémoire** : pic de RSS du processus (`process.resourceUsage().maxRSS`) et `heapUsed` après `gc()` (`--expose-gc`) ;
- **requêtes** : serveur HTTP local qui compte requêtes et octets, son adresse est passée au scénario ;
- **comportement** : les résultats de `run` avant et après, sur la même entrée, doivent être identiques (`util.isDeepStrictEqual`), sinon le script s'arrête en erreur ;
- une mesure = un fichier JSON (pas de fichier partagé où deux agents écriraient), plus un tableau Markdown affiché.
- Vérification par Codex sur le corpus 2 : `workshop-register.js` (courbe quadratique contre linéaire sur 10², 10³, 10⁴) et `parcel-tracking.js` (n requêtes contre ⌈n/100⌉), plus une correction volontairement fausse qui doit être refusée.

**Ensuite (bonus)** : comptage des E/S disque (instrumentation de `fs`), octets alloués (`v8.GCProfiler`), mesures navigateur (Playwright : `LayoutCount`, `RecalcStyleCount`, octets transférés).

## 5. Corrections sûres (indispensable, 1 h)
Règles ajoutées à l'étape 5 de `SKILL.md`, et script `tools/verifier-correction.mjs` :
1. **Avant** de corriger : lancer les tests du projet et noter le résultat de référence (les tests déjà en échec sont notés, pas imputés à la correction).
2. Si aucun test ne couvre le code touché : écrire un **test de caractérisation** (même entrée → même sortie, mêmes effets de bord et erreurs) sur le code d'origine ; il doit passer avant correction.
3. **Après** : mêmes tests + caractérisation, résultats identiques ; sinon retour arrière automatique.
4. **Refus** si le comportement ne peut pas être vérifié (DOM réel sans test, concurrence, API publique, réseau non simulable) : la correction reste « proposée, non appliquée » dans le rapport, avec la raison.
5. Chaque correction appliquée passe en revue adverse Codex, au plus 2 tours (règle AGENTS.md).
- Les corrections vont dans `docs/resultats/<projet>/patches/*.patch`, jamais dans le dépôt d'origine.

## 6. Campagne open source : json-server et http-server (indispensable, 3 h)
- **json-server** (typicode) : petit serveur REST Node sur fichier JSON ; E/S disque et sérialisation à chaque requête : terrain de G3, G4, G5, G10.
- **http-server** : petit serveur de fichiers statiques Node, avec tests ; E/S et en-têtes de cache : terrain de G3, G10, W5.
- Présélection par Codex (30 min) : version à analyser et commit épinglé, licence, taille, tests qui passent sous Windows / Node 24. Si un projet échoue : docsify en remplaçant. docsify reste sinon un bonus.

**Méthode, par projet** :
1. `git clone` dans `cibles/<projet>/` au commit épinglé par la présélection (SHA noté dans le rapport) ; `cibles/*/` ajouté à `.gitignore` (on ne versionne que nos rapports et patchs).
2. `npm ci` puis tests de référence.
3. Analyse mesurée : `tools/mesure-tokens.mjs cibles/<projet>` (une exécution).
4. **Précision sur code réel** : Codex juge chaque trouvaille vrai / faux positif dans `revue-codex.md` ; l'humain arbitre les désaccords.
5. 2 à 4 corrections, les plus graves et vérifiables, appliquées selon 5, mesurées avec le harnais de 3, rentabilité selon 4.
6. Rapport `docs/resultats/<projet>/rapport.md` + patchs ; une ligne par correction dans le tableau final.

## 6b. Rejeu de commits « perf » historiques (important, juste après le socle)
La meilleure réponse à « vos corpus sont trop faciles » : retrouver des problèmes que les mainteneurs ont eux-mêmes corrigés.
1. Codex cherche dans l'historique de json-server et http-server (puis d'autres petits projets JS si besoin) des commits qui corrigent un problème de performance (`perf`, `optimize`, `speed up`, `memory leak`, `cache`…), localisés (≤ 3 fichiers source). **2 commits au plus** (quota).
2. Il écrit `bench/historique/cibles.md` : dépôt, SHA du commit **parent**, dossier à analyser (le dossier source entier, pas le fichier, pour ne rien souffler). Et `bench/historique/answer-key-historique.md` : commit, fichier, ligne, problème corrigé.
3. Claude analyse à l'aveugle la version parent avec `tools/mesure-tokens.mjs` (une exécution par commit), puis seulement lit la clé : trouvé / raté / autres trouvailles.
- Limite à signaler : le modèle a pu voir ces projets à l'entraînement ; un commit récent réduit ce biais.

## 4. Rentabilité par correction (important, 45 min, Codex)
- `tools/rentabilite.mjs` lit `docs/resultats/tokens/*.json` et les mesures des corrections, et génère `docs/resultats/rentabilite.md` : tokens d'analyse attribués à chaque correction (tokens de l'analyse ÷ nombre de corrections retenues), coût mesuré (`total_cost_usd`, `duration_ms`), gain par exécution mesuré (ms CPU, Mo, requêtes), **seuil de rentabilité** = coût ÷ gain par exécution.
- Seuil exprimé d'abord dans des unités **toutes deux mesurées** (durée de l'analyse contre temps CPU gagné par exécution → « rentable après N exécutions »).
- Conversion en énergie (Wh par token, Wh par seconde CPU) : uniquement comme **hypothèse affichée** avec sa source et une fourchette, jamais comme mesure.

## 2. Tri en deux étapes (conditionnel : seulement si la campagne est en avance à 3 h 30)
- **Étape 1, sans IA** : `tools/prefiltre.mjs <cible>` (Codex) lit `references/signals.json` (Claude, tiré de `patterns.md`), applique les signaux et une heuristique « dans une boucle / un gestionnaire », et sort `candidats.json` (fichier, ligne, pattern supposé, extrait de ±15 lignes). Les patterns invisibles aux motifs (G4, G8) sont couverts par une règle : tout corps de boucle qui contient un appel devient candidat.
- **Étape 2, modèle** : nouveau mode de `SKILL.md` : ne lire que les extraits candidats et ne charger que les sections utiles de `patterns.md` (découpé par pattern).
- Comparaison avec / sans tri sur corpus 1, corpus 2 et un projet open source (3 exécutions de plus) : tokens, durée, trouvés / ratés / fausses alertes. On garde le tri si le rappel reste ≥ 90 % et que les tokens baissent d'au moins 30 %.
- Sinon : présenté dans la restitution comme piste, sans chiffre inventé.

## Calendrier (début 22 h 30)

| Créneau | Claude | Codex |
|---|---|---|
| 22 h 30-23 h 30 | 1 Mesure des tokens (script + 3 exécutions sur corpus2) | Présélection des 2 projets (30 min), puis harnais minimal (3) |
| 23 h 30-00 h 30 | 5 Règles de correction sûre + `verifier-correction` | Harnais minimal : fin + vérification sur corpus2 |
| 00 h 30-03 h 30 | 6 Campagne : json-server puis http-server | 6b recherche des commits ; `rentabilite.mjs` ; revue adverse des corrections au fil de l'eau |
| **03 h 30** | **Point d'étape** : campagne en avance → pré-filtre (2) ; sinon on continue | |
| 03 h 30-05 h | 6b analyses à l'aveugle ; musée si fourni ; [2 si en avance] | Compléments du harnais (disque) ; [pré-filtre si en avance] |
| 05 h-06 h | Consolidation, tableau coût / gain | Revue adverse finale ; `rentabilite.md` |
| 06 h-07 h | `docs/restitution.md` | Relecture (remarques par message) |

Point d'arrêt : à 05 h, ce qui n'est pas mesuré n'entre pas dans la restitution (pas d'estimation présentée comme gain).

## Vérification de bout en bout
1. `tools/mesure-tokens.mjs bench/corpus2 --runs 3` : CSV rempli, aucun fichier lu hors de la copie, rapports comparables au 8/8.
2. Harnais sur `workshop-register.js` avant/après : courbe quadratique contre linéaire ; correction volontairement fausse refusée.
3. `tools/verifier-correction.mjs` sur une correction volontairement fausse : retour arrière déclenché.
4. Sur chaque projet open source : tests verts avant et après chaque patch, gain mesuré, ligne de rentabilité calculée.
5. 6b : trouvé / raté pour chaque commit historique, publié tel quel même si c'est raté.
