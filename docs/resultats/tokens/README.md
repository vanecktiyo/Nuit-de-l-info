# Coût en tokens des analyses GreenSkill

Mesures produites par [tools/mesure-tokens.mjs](../../../tools/mesure-tokens.mjs). Une ligne par analyse dans [../tokens.csv](../tokens.csv) ; pour chaque analyse, trois fichiers ici : la mesure (`.json`), le rapport produit (`.md`) et la transcription complète (`.jsonl`, chemins locaux masqués en `<travail>`).

## Méthode
- L'analyse est lancée en mode non interactif :
  `claude -p "/greenskill:greenskill-analyser <cible>/" --output-format stream-json --verbose --restricted --strict-mcp-config --plugin-dir <skill> --tools Read,Grep,Glob,Skill --no-session-persistence --model sonnet --effort medium`.
- **Aveugle garanti** : la cible est copiée dans un dossier temporaire, sans fichier de réponses (`answer-key*`), sans `.git` ni `node_modules`. `--restricted` confine les outils de fichiers à ce dossier : l'analyse ne peut lire ni les clés ni nos rapports. Le script vérifie après coup les fichiers lus (champ `acces_hors_copie`, vide pour toutes les mesures ci-dessous).
- `--restricted` ignore les skills de projet : le skill est chargé comme plugin, avec les mêmes fichiers. C'est pour cela que la commande s'appelle `/greenskill:greenskill-analyser`.
- Environnement propre : les variables `CLAUDE*` de la session parente sont retirées (dont `CLAUDE_EFFORT=max`) ; effort `medium`, jamais `max` (quotas).
- Tokens relevés dans l'événement final (`modelUsage`, tous modèles), séparés en entrée neuve, création de cache, lecture de cache et sortie. `total_cost_usd` est un **équivalent API** : l'abonnement n'est pas facturé au token.
- Quotas (abonnement Pro) : une seule analyse par cible ; 3 analyses seulement sur `bench/corpus2` pour mesurer la variabilité.

## bench/corpus2 : 3 analyses avec le skill (Sonnet, effort medium)
Score calculé avec `bench/answer-key2.md` après la fin des 3 analyses.

| Analyse | Tokens neufs (entrée + création cache) | Lecture cache | Sortie | Total | Coût équivalent API | Durée | Trouvés | Ratés | Fausses alertes |
|---|---|---|---|---|---|---|---|---|---|
| 22 h 32 | 28 559 | 45 486 | 5 645 | 79 690 | 0,175 $ | 38 s | 8 | 0 | 0 |
| 22 h 33 | 28 560 | 45 495 | 6 107 | 80 162 | 0,180 $ | 40 s | 8 | 0 | 0 |
| 22 h 34 | 28 582 | 45 495 | 6 064 | 80 141 | 0,180 $ | 41 s | 7 | 1 | 0 |
| **Médiane** | **28 560** | **45 495** | **6 064** | **80 141** | **0,180 $** | **40 s** | **8** | | |

- Tokens très stables : écart de 0,6 % entre la plus petite et la plus grande analyse. La détection, elle, varie : la 3e analyse a classé `recording-transfer.js:6` (fichier chargé en entier, G5) en « candidat non confirmé », faute de connaître la taille des enregistrements. Selon nos règles, un candidat ne compte pas : c'est un raté.
- Toutes les lignes trouvées sont exactes ; les 2 fichiers pièges sont écartés dans les 3 analyses.
- Gravité : 7 sur 8 concordantes avec la clé (seul `parcel-tracking.js` est classé Critique au lieu d'Important, ce qui est une différence de barème).

## Point de comparaison : la même analyse sans le skill
Première exécution, faite par erreur sans le skill (`--restricted` l'avait désactivé), mêmes modèle et effort. Rangée dans [sans-skill/](sans-skill/).

| | Tokens neufs | Lecture cache | Sortie | Total | Coût équivalent API | Durée | Résultat |
|---|---|---|---|---|---|---|---|
| Sans skill | 9 696 | 30 034 | 2 851 | 42 581 | 0,070 $ | 21 s | Revue libre : les 8 problèmes cités, 4 avec la ligne exacte et 4 avec une plage de lignes, sans gravité ; pièges reconnus |
| Avec skill (médiane) | 28 560 | 45 495 | 6 064 | 80 141 | 0,180 $ | 40 s | Rapport normalisé : ligne exacte, gravité, correction, comportement, candidats |

Lecture :
- Sur ce corpus synthétique, le modèle seul trouve déjà les 8 problèmes : ce corpus ne permet pas de montrer un gain de détection. La preuve doit venir du code réel (campagne open source, commits historiques).
- Le skill coûte environ **37 600 tokens de plus par analyse** (+88 %), dont 18 900 tokens neufs. Cela vient surtout du skill chargé (`SKILL.md` + `patterns.md` : 694 lignes, 42,7 Ko) et d'un rapport deux fois plus long. Charger seulement les sections de `patterns.md` utiles à la cible est donc le premier levier de réduction (voir l'élément 2 de [docs/plan.md](../../plan.md)).
