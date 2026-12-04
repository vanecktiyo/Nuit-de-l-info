# GreenSkill : un skill Claude d'éco-conception du code

Projet de la Nuit de l'Info 2026, défi GreenSkill (Salvia Développement). L'équipe répond au sujet national « Musée des réussites de l'Humanité (2006-2046) ».

`greenskill-analyser` est un skill Claude qui repère le code qui gaspille des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page). Il propose des corrections qui ne changent pas le comportement, puis fait mesurer le gain avant/après. Le projet compare ensuite le coût en tokens de l'analyse au gain mesuré.

> L'équipe reprend le projet en cours de nuit : l'état exact, les priorités jusqu'à 08:01 et les commandes de reprise sont dans **[HANDOFF.md](HANDOFF.md)**.

## Utiliser le skill
Dans Claude Code, à la racine du dépôt (le skill est dans `.claude/skills/greenskill-analyser/`) :
```
/greenskill-analyser <dossier ou fichier>
```
ou en langage naturel : « réduis la consommation de <code> ».
- `/greenskill-analyser` seul produit un rapport : problème, fichier et ligne, gravité, correction proposée, gain attendu.
- « Réduis la consommation de… » corrige aussi, en vérifiant le comportement avant et après.

Le skill couvre 19 patterns : 12 généraux (G1 à G12) et 7 propres au web (W1 à W7). Il ne charge que les fiches utiles à la cible, pour limiter son propre coût en tokens. Après chaque analyse, il enregistre les problèmes hors catalogue dans [patterns-candidats.md](.claude/skills/greenskill-analyser/references/patterns-candidats.md). Un candidat n'entre au catalogue qu'après la revue de Codex et l'accord d'un humain.

## Résultats principaux
- **Corpus piégés** (`bench/`) : 10/10 et 8/8 problèmes trouvés, 0 fausse alerte. Sur `bench/corpus2`, 23 lignes exactes sur 24 avec le skill, contre 14 sur 24 sans.
- **Projets open source** (json-server et http-server), une analyse avec le skill et une sans, jugées à l'aveugle par Codex :
  - **avec le skill** : aucune fausse alerte (précision de 100 %), mais seulement 43 % et 29 % des vrais problèmes trouvés par les deux analyses réunies ;
  - **sans le skill** : 82 % et 64 % de précision.
  
  Ces écarts ont conduit aux versions 2 et 3 du skill, pas encore évaluées.
- **Gains mesurés sur les corrections**, à réponses identiques :
  - json-server : jusqu'à ×13 sur `_embed`, ×26 sur `_expand` et ×38 sur la suppression en cascade (base de 3 000 articles) ;
  - http-server : page de dossier de 5 000 fichiers ×5,9 ; `HEAD` d'un fichier texte de 50 Mo ×20 ;
  - plus aucun fichier laissé ouvert après un téléchargement interrompu.

  Ces chiffres viennent des premières versions des patchs. Les patchs ont été corrigés après la revue de Codex et doivent être remesurés.

Le détail et la méthode sont dans `docs/resultats/`, et l'état de chaque correction dans [HANDOFF.md](HANDOFF.md). La restitution finale sera dans `docs/restitution.md`.

## Organisation du dépôt
| Chemin | Contenu |
|---|---|
| `sujet/` | Énoncé du sujet national et du défi (fait foi) |
| `AGENTS.md` | Règles de travail communes à Claude et Codex, décisions tranchées |
| `HANDOFF.md` | Passation : état, priorités, reprise pas à pas |
| `.claude/skills/greenskill-analyser/` | Le skill : `SKILL.md` (règles, démarche, catalogue) et `references/` (fiches, motifs de recherche, règles de correction, candidats) |
| `bench/` | Corpus de code piégé et réponses attendues (écrits par Codex, lus seulement après une analyse) |
| `tools/mesure-tokens.mjs` | Coût en tokens d'une analyse, avec ou sans skill, à l'aveugle |
| `tools/verifier-correction.mjs` | Vérification d'un patch : tests et test de caractérisation avant/après, refus si le comportement change |
| `tools/bench/mesure.mjs` | Harnais de mesure avant/après (temps, requêtes, octets, mémoire) |
| `tools/gains-csv.mjs`, `tools/rentabilite.mjs` | Gains mesurés et seuil de rentabilité de l'analyse |
| `docs/resultats/` | Mesures de tokens, comparaisons avec et sans skill, verdicts de Codex, patchs et mesures par projet |
| `PROGRESS.md`, `PROGRESS-codex.md` | Avancement de Claude et de Codex |

Les projets analysés sont copiés dans `cibles/`, qui n'est pas versionné. [HANDOFF.md](HANDOFF.md) donne les commandes pour les recréer. Les patchs de `docs/resultats/*/patches/` sont des propositions : rien n'est poussé vers les projets d'origine ni vers le dépôt du musée.

## Méthode de travail
- **Claude** écrit le skill, l'applique et propose les corrections.
- **Codex** écrit les corpus et juge les analyses à l'aveugle ; il relit aussi le skill et conteste les corrections.
- **Un humain** tranche et valide.

Un gain n'est annoncé que s'il a été mesuré, et une correction n'est gardée que si les tests et la caractérisation sont identiques avant et après.
