# Plan GreenSkill : de la preuve sur corpus à la preuve sur code réel

Plan validé par l'humain le 3 décembre (22 h 30), ajusté à 22 h 50 après la première mesure des tokens.

## Contexte
- Le skill obtient 100 % sur nos deux corpus (10/10 puis 8/8, 0 fausse alerte) : ces corpus sont trop faciles pour convaincre.
- L'énoncé (sujet/) demande de **montrer les problèmes détectés dans un ou plusieurs projets open source, avec l'évaluation du coût en tokens face au gain obtenu**. C'est là que se joue la compétition.
- **Première mesure (élément 1, fait)** : sur `bench/corpus2`, l'analyse avec skill coûte 80 141 tokens (médiane de 3) contre 42 581 sans skill, soit **+88 %**, pour une détection équivalente sur ce corpus synthétique (le modèle seul cite aussi les 8 problèmes). Détail : [resultats/tokens/README.md](resultats/tokens/README.md).
- D'où la nouvelle priorité : **comparer avec et sans skill sur du code réel** (preuve principale) et **réduire nettement le surcoût du skill**.
- Temps restant : ~9 h (fin à 08 h 01, restitution rédigée avant 07 h). Outils : Node 24, Python 3.14, CLI `claude` 2.1.
- **Quotas** : abonnement Pro, risque d'atteindre la limite dans la nuit. Chaque analyse mesurée est comptée (voir « Budget d'analyses »).

## Vue d'ensemble

| Ordre | # | Élément | Classe | Durée | Qui |
|---|---|---|---|---|---|
| ✔ | 1 | Mesure automatique des tokens (`claude -p` en JSON) | Indispensable | fait | Claude |
| 1 | 2a | **Skill sobre** : ne charger que les sections utiles du catalogue + règle G5 | **Indispensable** | 1 h 30 | Claude |
| 1 | 3 | Scripts de mesure avant/après, **version minimale** (temps, mémoire, requêtes) | **Indispensable** | 1 h 30 | **Codex** (Claude relit) |
| 2 | 6 | Campagne open source **avec et sans skill** : json-server et http-server | **Indispensable** (preuve principale) | 3 h | Claude ; Codex présélectionne et juge à l'aveugle |
| 2 | 5 | Corrections sûres (tests avant/après, refus si invérifiable) | **Indispensable** | 1 h | Claude + revue adverse Codex |
| 3 | 6b | Rejeu à l'aveugle de commits « perf » historiques, avec et sans skill | **Important** | 1 h 30 | Codex trouve les commits ; Claude analyse |
| 3 | 4 | Rentabilité par correction | **Important** | 45 min | Codex |
| 4 | 2b | Pré-filtre sans IA (candidats repérés par script, le modèle ne lit qu'eux) | Si le temps le permet (point d'étape à 3 h 30) | 2 h | Codex (script) + Claude (skill) |
| 5 | 3+ | Compléments de mesure : disque, allocations, navigateur (Playwright) | Bonus | 1 h 30 | Codex |
| 5 | 6+ | docsify (3e projet open source) | Bonus | 1 h 30 | Claude |

Le code du musée (sujet national) passe par la même chaîne que les projets open source dès que le coéquipier fournit sa copie dans `cibles/musee/`.

## Budget d'analyses (quota Pro)
- Pour chaque cible open source : **une analyse avec skill et une sans skill**, mêmes modèle, effort et options. Pas de répétition (la variabilité est mesurée une fois pour toutes sur `bench/corpus2` : 3 exécutions, faites).
- Effort **`medium`** pour toutes les mesures, jamais `max`. Modèle `sonnet` par défaut (option `--model`), noté dans chaque mesure.
- Analyses prévues (déjà faites : 4) :

| Cible | Avec skill | Sans skill | Pourquoi |
|---|---|---|---|
| `bench/corpus2` | 1 | 1 | vérifier le skill sobre (2a) ; ligne de base sans skill avec le prompt neutre |
| `bench/corpus` | 1 | — | vérifier le skill sobre sur les patterns web et les pièges |
| json-server | 1 | 1 | preuve principale |
| http-server | 1 | 1 | preuve principale |
| commits historiques (6b), 2 au plus | 2 | 2 | rappel sur des problèmes réels ; les « sans » sont les premiers supprimés si le quota manque |
| musée | 1 | 1 si le quota le permet | sujet national |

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
| `docs/preselection.md` | Codex | présélection des projets ; Claude ne le modifie pas |
| `cibles/**`, `.gitignore` | Claude | clones épinglés et corrections locales ; Codex lit seulement |
| `docs/resultats/gains/**` | Codex | mesures de vérification du harnais (corpus) |
| `docs/resultats/tokens/**`, `docs/resultats/tokens.csv` | Claude | écrits par `tools/mesure-tokens.mjs` |
| `docs/resultats/<projet>/**` | Claude | `trouvailles.md`, `correspondance.md`, `comparaison.md`, rapport, `patches/`, `mesures/` |
| `docs/resultats/<projet>/revue-codex.md` | Codex | verdicts à l'aveugle (vrai / faux positif, bonne ligne) et revue adverse des corrections |
| `docs/resultats/rentabilite.md` | Codex | généré par `tools/rentabilite.mjs` |
| `docs/resultats/analyse-*.md`, `docs/resultats/score-*.md` | Claude | rapports et scores des corpus |
| `docs/restitution.md` | Claude | Codex relit et envoie ses remarques par message, pas par édition |
| `docs/plan.md`, `AGENTS.md` | Claude, sur demande de l'humain | |
| `PROGRESS.md` | Claude | |
| `PROGRESS-codex.md` | Codex | |
| `sujet/` | personne | |

## 1. Mesure automatique des tokens (fait)
- `tools/mesure-tokens.mjs <cible>` : analyse dans un dossier temporaire sans clés de réponses ; `claude -p --restricted` confine les lectures à ce dossier ; skill chargé en plugin (`/greenskill:greenskill-analyser`) ; tokens séparés (neufs, création de cache, lecture de cache, sortie), fichiers lus contrôlés, transcription versionnée (chemins locaux masqués).
- **À ajouter** : option `--sans-skill`, mêmes options sans le plugin, avec ce prompt neutre (mêmes champs que le rapport du skill, pour que la comparaison porte sur le skill et pas sur la consigne) :
  > Analyse le code de `<cible>/` : repère les structures qui surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page). Pour chaque problème, donne le fichier, la ligne, la gravité, le problème, la correction proposée et le gain attendu. Ne modifie aucun fichier.
- Le CSV gagne une colonne `mode` (`avec-skill` / `sans-skill`).

## 2a. Skill sobre (indispensable, avant la campagne)
**Diagnostic** (transcriptions du corpus 2) : l'analyse avec skill ne fait que 3 appels au modèle, les lectures sont déjà groupées. Le surcoût vient de `patterns.md` : **17 300 tokens** chargés au 2e appel puis relus depuis le cache au 3e, soit ~80 % des 37 600 tokens de surcoût. Le rapport, deux fois plus long, fait l'essentiel du reste.

**Correction** :
- `SKILL.md` contient un **catalogue compact** : une ligne par pattern (à repérer, confirmer si, ne pas signaler si, gravité, correction en une phrase avec sa précaution). Il suffit à l'analyse et au rapport.
- Les fiches détaillées passent dans `references/patterns/<ID>.md` (contenu actuel de `patterns.md`, découpé) et ne sont lues **que si elles servent** : pour appliquer une correction, ou en cas de doute sur un cas précis, toutes dans le même tour.
- Les regex Grep passent dans `references/signaux.md`, lu seulement pour une grande cible (on lit alors par motifs au lieu de tout lire).
- Les étapes « corriger » et « mesurer » passent dans `references/corriger-mesurer.md`, lu seulement si une correction est demandée.
- Règles de sobriété dans `SKILL.md` : ne pas ajouter d'appel au modèle pour charger une fiche dont on peut se passer (chaque appel relit tout le contexte) ; tableau et détails concis.
- **Règle G5** (décision humaine) : un fichier lu en entier dont la taille n'est bornée ni par le code ni par sa nature (média, enregistrement, export, journal, fichier fourni par l'utilisateur, chemin reçu en paramètre) est **signalé**, pas mis en candidat faute de connaître sa taille.

**Vérification** : `bench/corpus2` avec skill sobre ×1 et sans skill (prompt neutre) ×1 ; `bench/corpus` avec skill sobre ×1. Objectif : surcoût au moins divisé par deux par rapport à +88 %, sans perte de détection (corpus 2 : 8/8 ; corpus 1 : 10/10, 0 fausse alerte). Sinon : retour à la version précédente et décision humaine.

## 2b. Pré-filtre sans IA (si le temps le permet, point d'étape à 3 h 30)
- `tools/prefiltre.mjs <cible>` (Codex) applique les signaux de `references/signals.json` (Claude, tiré de `signaux.md`) et une heuristique « dans une boucle / un gestionnaire » ; sort `candidats.json` (fichier, ligne, pattern supposé, extrait de ±15 lignes).
- Nouveau mode du skill : ne lire que les extraits candidats. Utile surtout pour les grandes cibles, où la lecture du code domine.
- Comparaison avec / sans pré-filtre sur un projet open source : tokens, trouvés / ratés / fausses alertes.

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
Règles dans `references/corriger-mesurer.md` du skill, et script `tools/verifier-correction.mjs` :
1. **Avant** de corriger : lancer les tests du projet et noter le résultat de référence (les tests déjà en échec sont notés, pas imputés à la correction).
2. Si aucun test ne couvre le code touché : écrire un **test de caractérisation** (même entrée → même sortie, mêmes effets de bord et erreurs) sur le code d'origine ; il doit passer avant correction.
3. **Après** : mêmes tests + caractérisation, résultats identiques ; sinon retour arrière automatique.
4. **Refus** si le comportement ne peut pas être vérifié (DOM réel sans test, concurrence, API publique, réseau non simulable) : la correction reste « proposée, non appliquée » dans le rapport, avec la raison.
5. Chaque correction appliquée passe en revue adverse Codex, au plus 2 tours (règle AGENTS.md).
- Les corrections vont dans `docs/resultats/<projet>/patches/*.patch`, jamais dans le dépôt d'origine.

## 6. Campagne open source avec et sans skill (indispensable, preuve principale)
Projets : **json-server** et **http-server**. Présélection par Codex dans `docs/preselection.md` (version et commit épinglé, licence, taille, tests sous Windows / Node 24, dossier source à analyser). docsify remplace un projet rejeté, sinon reste un bonus.

**Méthode, par projet** :
1. `git clone` dans `cibles/<projet>/` au commit épinglé ; `cibles/*/` ajouté à `.gitignore` (on ne versionne que nos rapports et patchs). `npm ci` puis tests de référence.
2. Deux analyses mesurées sur la même copie, mêmes modèle et effort : `tools/mesure-tokens.mjs cibles/<projet>` et `tools/mesure-tokens.mjs cibles/<projet> --sans-skill`.
3. **Liste fusionnée à l'aveugle** : Claude regroupe les trouvailles des deux rapports dans `trouvailles.md` (une ligne par problème distinct : fichier, ligne citée, description neutre), **sans indiquer quel rapport l'a trouvée**. La correspondance est dans `correspondance.md`, que Codex n'ouvre pas avant son verdict, pas plus que les rapports bruts.
4. **Verdict de Codex** dans `revue-codex.md` : pour chaque trouvaille, vrai positif / faux positif / discutable (raison en une phrase) et la ligne exacte de l'instruction coûteuse. L'humain arbitre les désaccords.
5. **Comparaison** (`comparaison.md`), par analyse : trouvés (vrais positifs), fausses alertes, ratés (vrais positifs de l'union non trouvés par cette analyse), précision = VP / (VP + FP), rappel relatif = VP / VP de l'union, **lignes exactes** (part des VP dont la ligne citée est celle du verdict), tokens (total, neufs, sortie), coût équivalent API, durée. Les « discutables » sont comptés à part.
6. 2 à 4 corrections, les plus graves et vérifiables, appliquées selon 5, mesurées avec le harnais de 3, rentabilité selon 4. Rapport et patchs dans `docs/resultats/<projet>/`.

## 6b. Rejeu de commits « perf » historiques (important, avec et sans skill)
La meilleure réponse à « vos corpus sont trop faciles » : retrouver des problèmes que les mainteneurs ont eux-mêmes corrigés.
1. Codex cherche dans l'historique de json-server et http-server (puis d'autres petits projets JS si besoin) des commits qui corrigent un problème de performance (`perf`, `optimize`, `speed up`, `memory leak`, `cache`…), localisés (≤ 3 fichiers source). **2 commits au plus** (quota).
2. Il écrit `bench/historique/cibles.md` : dépôt, SHA du commit **parent**, dossier à analyser (le dossier source entier, pas le fichier, pour ne rien souffler). Et `bench/historique/answer-key-historique.md` : commit, fichier, ligne, problème corrigé.
3. Claude analyse à l'aveugle la version parent avec et sans skill (`tools/mesure-tokens.mjs`, une exécution chacune), puis seulement lit la clé : trouvé / raté pour chaque analyse.
- Limite à signaler : le modèle a pu voir ces projets à l'entraînement ; un commit récent réduit ce biais.

## 4. Rentabilité par correction (important, 45 min, Codex)
- `tools/rentabilite.mjs` lit `docs/resultats/tokens/*.json` et les mesures des corrections, et génère `docs/resultats/rentabilite.md` : tokens d'analyse attribués à chaque correction (tokens de l'analyse ÷ nombre de corrections retenues), coût mesuré (`total_cost_usd`, `duration_ms`), gain par exécution mesuré (ms CPU, Mo, requêtes), **seuil de rentabilité** = coût ÷ gain par exécution.
- Seuil exprimé d'abord dans des unités **toutes deux mesurées** (durée de l'analyse contre temps CPU gagné par exécution → « rentable après N exécutions »).
- Le surcoût du skill (avec − sans) est aussi rapporté au gain : c'est lui que les corrections doivent rembourser.
- Conversion en énergie (Wh par token, Wh par seconde CPU) : uniquement comme **hypothèse affichée** avec sa source et une fourchette, jamais comme mesure.

## Calendrier (à partir de 22 h 50)

| Créneau | Claude | Codex |
|---|---|---|
| 22 h 50-23 h 20 | Plan et AGENTS.md ; règle G5 ; option `--sans-skill` | Présélection (`docs/preselection.md`) |
| 23 h 20-00 h 20 | 2a Skill sobre (catalogue compact, fiches à la demande) | Harnais minimal (3) |
| 00 h 20-00 h 45 | Vérification de 2a : 3 analyses (corpus 2 avec / sans, corpus 1 avec), score | Harnais : fin et vérification sur le corpus 2 |
| 00 h 45-03 h 30 | 6 Campagne : 4 analyses, listes fusionnées, puis corrections (5) et mesures | Verdicts à l'aveugle ; 6b recherche des commits ; `rentabilite.mjs` ; revue adverse des corrections |
| **03 h 30** | **Point d'étape** : campagne en avance → pré-filtre (2b) ; sinon on continue | |
| 03 h 30-05 h | 6b analyses avec / sans ; musée si fourni ; [2b si en avance] | Compléments du harnais ; [pré-filtre si en avance] |
| 05 h-06 h | Consolidation, tableaux coût / gain et avec / sans skill | Revue adverse finale ; `rentabilite.md` |
| 06 h-07 h | `docs/restitution.md` | Relecture (remarques par message) |

Point d'arrêt : à 05 h, ce qui n'est pas mesuré n'entre pas dans la restitution (pas d'estimation présentée comme gain).

## Vérification de bout en bout
1. Skill sobre : corpus 2 et corpus 1 sans perte de détection, surcoût au moins divisé par deux.
2. Harnais sur `workshop-register.js` avant/après : courbe quadratique contre linéaire ; correction volontairement fausse refusée.
3. `tools/verifier-correction.mjs` sur une correction volontairement fausse : retour arrière déclenché.
4. Chaque projet open source : deux analyses (avec / sans), liste fusionnée jugée à l'aveugle, tableau de comparaison ; tests verts avant et après chaque patch, gain mesuré, ligne de rentabilité calculée.
5. 6b : trouvé / raté pour chaque commit historique et chaque analyse, publié tel quel même si c'est raté.
