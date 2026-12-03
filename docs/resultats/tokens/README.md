# Coût en tokens des analyses GreenSkill

Mesures produites par [tools/mesure-tokens.mjs](../../../tools/mesure-tokens.mjs). Une ligne par analyse dans [../tokens.csv](../tokens.csv) ; pour chaque analyse, trois fichiers ici : la mesure (`.json`, avec l'empreinte du skill mesuré), le rapport produit (`.md`) et la transcription complète (`.jsonl`, chemins locaux masqués en `<travail>`).

Les transcriptions `cibles-*.jsonl` contiennent des extraits du code analysé : json-server (© typicode, licence MIT) et http-server (© ses contributeurs, licence MIT).

## Méthode
- **Avec skill** : `claude -p "/greenskill:greenskill-analyser <cible>/" --output-format stream-json --verbose --restricted --strict-mcp-config --plugin-dir <skill> --tools Read,Grep,Glob,Skill --no-session-persistence --model sonnet --effort medium`.
- **Sans skill** (`--sans-skill`) : mêmes options, sans plugin ni outil Skill, avec un prompt neutre qui demande les mêmes informations que le rapport du skill : « Analyse le code de `<cible>` : repère les structures qui surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page). Pour chaque problème, donne le fichier, la ligne, la gravité, le problème, la correction proposée et le gain attendu. Ne modifie aucun fichier. » Le script arrête l'analyse si le skill est chargé quand il ne doit pas l'être, ou absent quand il doit l'être.
- **Aveugle garanti** : la cible est copiée dans un dossier temporaire, sans fichier de réponses (`answer-key*`), sans `.git` ni `node_modules`. `--restricted` confine les outils de fichiers à ce dossier : l'analyse ne peut lire ni les clés ni nos rapports. Le script vérifie après coup les fichiers lus (champ `acces_hors_copie`, vide pour toutes les mesures ci-dessous).
- `--restricted` ignore les skills de projet : le skill est chargé comme plugin, avec les mêmes fichiers. C'est pour cela que la commande s'appelle `/greenskill:greenskill-analyser`.
- Environnement propre : les variables `CLAUDE*` de la session parente sont retirées (dont `CLAUDE_EFFORT=max`) ; effort `medium`, jamais `max` (quotas).
- Tokens relevés dans l'événement final (`modelUsage`, tous modèles), séparés en entrée neuve, création de cache, lecture de cache et sortie. `total_cost_usd` est un **équivalent API** : l'abonnement n'est pas facturé au token. Ce coût pondère chaque catégorie par son prix : la lecture de cache coûte une petite fraction de l'entrée, la sortie est la catégorie la plus chère.
- Score calculé avec `bench/answer-key*.md`, seulement après la fin des analyses.

## Résultat : version finale du skill contre sans skill, sur `bench/corpus2` (3 analyses chacune)
Version finale : commit `1e6b6eb`, empreinte `7e4a9342f68b`. C'est la version gelée pour la campagne open source.

| Analyse | Entrée neuve | Création cache | Lecture cache | Sortie | Total | Coût éq. API | Durée | Trouvés | Lignes exactes | Fausses alertes |
|---|---|---|---|---|---|---|---|---|---|---|
| Avec skill, 23 h 12 | 6 | 12 199 | 29 903 | 3 519 | 45 627 | 0,087 $ | 24 s | 8/8 | 8/8 | 0 |
| Avec skill, 23 h 13 | 6 | 12 216 | 29 907 | 2 949 | 45 078 | 0,081 $ | 21 s | 8/8 | 7/8 | 0 |
| Avec skill, 23 h 13 | 6 | 12 199 | 29 903 | 3 280 | 45 388 | 0,085 $ | 22 s | 8/8 | 8/8 | 0 |
| **Avec skill, médiane** | | **12 199** | **29 903** | **3 280** | **45 388** | **0,085 $** | **22 s** | **8/8** | **8/8** | **0** |
| Sans skill, 22 h 59 | 6 | 6 464 | 13 430 | 4 669 | 24 569 | 0,074 $ | 31 s | 8/8 | 6/8 (+ 2 plages) | 0 |
| Sans skill, 23 h 09 | 6 | 5 118 | 14 783 | 4 484 | 24 391 | 0,067 $ | 32 s | 8/8 | 2/8 (+ 6 plages) | 0 |
| Sans skill, 23 h 10 | 6 | 5 118 | 14 783 | 4 757 | 24 664 | 0,070 $ | 32 s | 8/8 | 6/8 (+ 2 plages) | 0 |
| **Sans skill, médiane** | | **5 118** | **14 783** | **4 669** | **24 569** | **0,070 $** | **32 s** | **8/8** | **6/8** | **0** |

« Plage » : l'analyse cite plusieurs lignes (`parcel-tracking.js:35-38`) qui contiennent la bonne, sans la désigner. La ligne ratée par l'analyse de 23 h 13 avec skill est `timeline-ruler.js:9` (l'écriture) au lieu de 7 (la lecture qui force le recalcul de mise en page).

Lecture :
- **Détection** : égale. Le modèle seul trouve déjà les 8 problèmes et écarte les 2 fichiers pièges. Ce corpus synthétique ne permet pas de montrer un gain de détection : la preuve doit venir du code réel (campagne json-server et http-server, commits « perf » historiques).
- **Ce que le skill apporte ici** : la ligne exacte (23 sur 24 contre 14 sur 24), une échelle de gravité stable (Critique 1, Élevée 6, Moyenne 1 dans les 3 analyses ; sans skill, l'échelle est libre et varie d'une analyse à l'autre), un rapport plus court (sortie −30 %) et une analyse plus rapide (22 s contre 32 s).
- **Surcoût** : +20 819 tokens par analyse (+85 %), mais **+0,015 $ en coût équivalent API (+22 %)**. Les tokens ajoutés sont surtout des lectures de cache, peu chères, et le skill économise des tokens de sortie, les plus chers.
- **D'où vient le surcoût restant** : les deux modes font 3 appels au modèle (liste des fichiers, lecture des 10 fichiers en un tour, rapport). Avec le skill, chaque appel porte environ 7 400 tokens de contexte en plus, relus 3 fois. Ce contexte comprend `SKILL.md` (9,4 Ko) et la définition de l'outil Skill, présente dans l'invite du mode « avec » seulement, alors que le skill, injecté par la commande, ne l'appelle jamais. La part de chacun reste à mesurer.

## Comment le surcoût a été réduit (versions successives, `bench/corpus2`)

| Version | Commit | Empreinte | Analyses | Tokens (médiane) | Surcoût / sans skill | Coût éq. API | Durée | Trouvés | Lignes exactes | Fausses alertes |
|---|---|---|---|---|---|---|---|---|---|---|
| Sans skill (prompt neutre) | | | 3 | 24 569 | | 0,070 $ | 32 s | 8, 8, 8 | 6, 2, 6 | 0 |
| Skill complet (`patterns.md` entier, 42,7 Ko) | `86c8b23` | | 3 | 80 141 | +55 572 (+226 %) | 0,180 $ (+158 %) | 40 s | 8, 8, 7 | 8, 8, 7 | 0 |
| Skill sobre, 1re passe (catalogue compact, fiches à la demande) | `def32f6` | `0334574e9c22` | 1 | 54 800 | +30 231 (+123 %) | 0,111 $ | 31 s | 8 | 8 | 0 |
| Skill sobre, 2e passe (`SKILL.md` allégé) | `2f156df` | `2c367eb0cca4` | 1 | 45 639 | +21 070 (+86 %) | 0,089 $ | 25 s | 8 | 7 | 0 |
| Règle de ligne intermédiaire | `6598fa1` | `89322baa457a` | 3 | 45 540 | +20 971 (+85 %) | 0,087 $ | 23 s | 8, 8, 8 | 6, 6, 7 | 0 |
| **Version finale** (ligne citée selon la famille du pattern) | `1e6b6eb` | `7e4a9342f68b` | 3 | **45 388** | **+20 819 (+85 %)** | **0,085 $ (+22 %)** | **22 s** | **8, 8, 8** | **8, 7, 8** | **0** |

- Le surcoût en tokens a baissé de **63 %** (55 572 → 20 819) et le surcoût en coût équivalent API de **86 %** (0,110 $ → 0,015 $), sans perte de détection.
- Leviers : le catalogue des 18 patterns tient dans un tableau de `SKILL.md` ; les fiches détaillées (`references/patterns/<ID>.md`), les motifs de recherche (`references/signaux.md`, pour les grandes cibles) et les règles de correction (`references/corriger-mesurer.md`) ne sont lus qu'en cas de besoin.
- Les deux versions font 3 appels au modèle. Le skill complet lisait `patterns.md` au 1er appel : ses ≈ 17 300 tokens étaient écrits en cache au 2e appel puis relus au 3e, soit environ 35 000 tokens, près des deux tiers du surcoût.

### Pourquoi le chiffre de « +88 % » annoncé plus tôt a changé
Le premier point de comparaison (42 581 tokens, rangé dans [sans-skill/](sans-skill/)) venait d'une analyse lancée par erreur sans le skill : le modèle recevait la commande `/greenskill-analyser` sans son contenu et faisait une revue libre, avec un prompt différent. Comparé à lui, le skill complet coûtait +88 %. Le point de comparaison retenu est désormais le prompt neutre ci-dessus, qui demande les mêmes informations que le skill et coûte 24 569 tokens. Comparé à lui, le skill complet coûtait +226 % et la version finale coûte +85 % (+22 % en coût équivalent API).

## `bench/corpus` (10 problèmes, version finale)

| Version | Tokens | Coût éq. API | Durée | Trouvés | Lignes exactes | Fausses alertes |
|---|---|---|---|---|---|---|
| Skill sobre, 1re passe | 55 302 | 0,115 $ | 33 s | 9/10 (`exhibition-grid.js:20` raté) | 8/9 | 0 |
| Skill sobre, 2e passe | 46 003 | 0,091 $ | 27 s | 10/10 | 10/10 | 0 |
| **Version finale** | **46 793** | **0,097 $** | **30 s** | **10/10** | **10/10** | **0** |

## Historique : le skill complet sur `bench/corpus2` (3 analyses, 22 h 32-22 h 34)

| Analyse | Tokens neufs (entrée + création cache) | Lecture cache | Sortie | Total | Coût éq. API | Durée | Trouvés | Ratés | Fausses alertes |
|---|---|---|---|---|---|---|---|---|---|
| 22 h 32 | 28 559 | 45 486 | 5 645 | 79 690 | 0,175 $ | 38 s | 8 | 0 | 0 |
| 22 h 33 | 28 560 | 45 495 | 6 107 | 80 162 | 0,180 $ | 40 s | 8 | 0 | 0 |
| 22 h 34 | 28 582 | 45 495 | 6 064 | 80 141 | 0,180 $ | 41 s | 7 | 1 | 0 |

La 3e analyse a classé `recording-transfer.js:6` (fichier chargé en entier, G5) en « candidat non confirmé », faute de connaître la taille des enregistrements. Depuis, la règle G5 dit qu'un fichier de taille non bornée (média, enregistrement, export, journal, fichier fourni par l'utilisateur) lu en entier est signalé : les 8 analyses suivantes avec skill l'ont trouvé.
