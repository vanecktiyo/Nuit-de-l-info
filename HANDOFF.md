# Passation : défi GreenSkill (Nuit de l'Info 2026)

Écrit le 4 décembre vers 3 h 15, pour les coéquipiers qui reprennent sans avoir suivi la nuit. Fin du développement : **08:01**.

## 1. Le défi en 5 lignes
- Défi GreenSkill (Salvia Développement), thème éco-conception, attaché au sujet national « Musée des réussites de l'Humanité ».
- Livrable : un skill Claude, `greenskill-analyser`, qui détecte et corrige le code qui gaspille des ressources (mémoire, CPU, entrées/sorties, réseau).
- Il s'appelle par `/greenskill-analyser <cible>` ou par « réduis la consommation de <code> ».
- Il doit être appliqué au code du musée, montré sur 1 ou 2 projets open source (ici json-server et http-server), et la restitution compare le coût en tokens de l'analyse au gain mesuré.
- Énoncé : dossier `sujet/` (il fait foi, ne pas le modifier). Règles de l'équipe et décisions déjà tranchées : `AGENTS.md` (à lire en entier avant de commencer).

## 2. Résultats obtenus

### Corpus de test (code piégé écrit par Codex, réponses dans `bench/answer-key*.md`)
| Corpus | Avec skill | Sans skill |
|---|---|---|
| `bench/corpus` | 10/10 trouvés, 10 lignes exactes, 0 fausse alerte | non mesuré |
| `bench/corpus2` (3 analyses par mode, médiane) | 8/8, 23 lignes exactes sur 24, 0 fausse alerte, 45 388 tokens, 0,085 $, 22 s | 8/8, 14 lignes exactes sur 24, 0 fausse alerte, 24 569 tokens, 0,070 $, 32 s |

Le skill sobre coûte +85 % de tokens et +22 % de coût par rapport à une analyse sans skill (le skill complet coûtait +226 % et +158 %). Détail : `docs/resultats/tokens/README.md`.

### Projets open source : une analyse avec skill (v1) et une sans, jugées à l'aveugle par Codex
| | json-server avec skill | json-server sans skill | http-server avec skill | http-server sans skill |
|---|---|---|---|---|
| Vrais problèmes trouvés | 6 | 14 | 2 | 7 |
| Fausses alertes | 0 | 3 (+5 discutables) | 0 | 4 (+2 discutables) |
| Précision | 100 % | 82 % | 100 % | 64 % |
| Rappel relatif (sur l'union) | 43 % | 100 % | 29 % | 100 % |
| Lignes exactes des vrais problèmes | 3 sur 6 | 3 sur 14 | 1 sur 2 | 0 sur 7 |
| Tokens | 58 546 | 59 451 | 58 575 | 59 625 |
| Coût équivalent API | 0,149 $ | 0,161 $ | 0,138 $ | 0,157 $ |
| Durée | 40 s | 65 s | 27 s | 63 s |
| Tokens par vrai problème | 9 758 | 4 247 | 29 288 | 8 518 |

Lecture : le skill v1 ne donne aucune fausse alerte et cite mieux les lignes, mais rate beaucoup (fichiers non ouverts, prudence excessive, problèmes hors catalogue). Il coûte 2,3 à 3,4 fois plus de tokens par vrai problème. Ces causes ont donné les versions v2 et v3 du skill, **pas encore testées** (décision : les tester seulement sur des données neuves, le musée ou les commits historiques). Détail : `docs/resultats/<projet>/comparaison.md`, verdicts de Codex dans `docs/resultats/<projet>/revue-codex.md`.

### Gains mesurés par correction
Harnais de Codex (`tools/bench/mesure.mjs`), même machine, mêmes données, médiane de 3 mesures, réponses identiques avant et après.

| Projet | Correction | Mesure | État |
|---|---|---|---|
| json-server | `relations-index` (`_embed` J16 et `_expand` J17) | v1 : `_embed` ×1,1 / ×4,0 / ×13,2 et `_expand` ×1,6 / ×9,3 / ×26,3 (bases de 100 / 1 000 / 3 000 articles) | v1 **bloquée par Codex** ; v2 écrite et vérifiée, **à remesurer** et à faire relire par Codex (second tour) |
| json-server | `suppression-cascade` (J10, J11) | v1 : ×1,9 / ×9,8 / ×37,8 | idem |
| http-server | `encodage-et-flux` (H4 + H5, un seul lot) | versions séparées précédentes : `HEAD` d'un texte de 50 Mo ×20,4, `Range` ×13,7, pic mémoire 256-306 → 56 Mo ; téléchargement complet 16 % plus lent mais pic 206 → 127 Mo ; 50 téléchargements interrompus : 50 → 0 fichiers restés ouverts | `prefixe-encodage` seul **bloqué par Codex** ; lot vérifié, **à remesurer** et second tour de Codex |
| http-server | `date-formateur` (trouvé en mesurant, raté par les deux analyses) | v1 : page de dossier de 5 000 fichiers 1 194 → 203 ms (×5,9), pic 447 → 150 Mo | v2 vérifiée après une remarque importante de Codex, **à remesurer** et second tour |
| http-server | `tri-collator` (H9) | aucun gain mesurable | validée par les tests, **non proposée** |

Aucune correction n'est classée « proposée, non appliquée » pour l'instant. Une remarque de Codex a été rejetée et attend l'arbitrage humain : réouverture du fichier dans `encodage-et-flux` (voir la fin de `docs/resultats/http-server/patches/README.md`).

Les patchs ne sont poussés nulle part : ce sont des propositions (`docs/resultats/<projet>/patches/`, chacun avec son verdict `.verification.json`).

## 3. En cours au moment de la passation
- **Patchs json-server bloqués par Codex** : corrigés. `embed-index` et `expand-index` sont fusionnés dans `relations-index.patch`, et `suppression-cascade.patch` est réécrit. Les deux ne construisent un index que sur des données sans accesseur ni proxy, et seulement à partir du 4ᵉ élément d'une liste. Les 3 cas bloquants sont dans la caractérisation, qui échouait avec la v1. Tests 129/129 avant et après, caractérisation identique. **Reste** : remesurer (`node docs/resultats/json-server/mesures/lancer.mjs`), puis second et dernier tour de Codex.
- **Lot `encodage-et-flux`** (remplace `prefixe-encodage` + `flux-detruit`) : vérifié, 395 tests avant et après. Il ferme aussi les flux des réponses `Range` et ceux d'un client parti pendant le `stat` : avec la version précédente, 20 fichiers sur 20 restaient ouverts dans ces deux cas ; avec le lot, 0. **Reste** : remesurer (`node docs/resultats/http-server/mesures/lancer.mjs --correction encodage-et-flux --correction date-formateur`), relancer `abandons.mjs` (commandes dans la fiche), produire `micro-mesures.txt` (`micro-date.cjs`, `micro-tri.cjs`), puis second tour de Codex.
- **Patterns candidats** (`.claude/skills/greenskill-analyser/references/patterns-candidats.md`, verdicts de Codex à la fin) : Codex accepte C1, G12, G11, G3, G8 et G6 sous conditions, et refuse l'ajout de W5.
  - **L'ajout W5 est déjà retiré du catalogue** (commit `82ccc02`, empreinte du skill `1bdc38b30a2d`). Il l'a été avant la consigne « après la fin des mesures », mais aucune campagne de mesure du skill ne tournait alors : seules des vérifications de patchs étaient en cours. La règle « ne jamais modifier le skill pendant une campagne » est donc respectée.
  - G12, G11, G3, G8 et G6 étaient déjà au catalogue (v2) et y restent.
  - **C1** (retraits un par un dans un tableau) attend l'accord humain. S'il est donné : ajouter une ligne G13 au catalogue de `SKILL.md`, une fiche `references/patterns/G13.md` et ses motifs dans `references/signaux.md`, en dehors de toute campagne de mesure.
- **Rentabilité** : `tools/rentabilite.mjs` (Codex) est prêt. Il lit `docs/resultats/tokens.csv` et `docs/resultats/gains.csv`, et donne par correction le coût de l'analyse et le seuil de rentabilité (nombre d'exécutions pour amortir sa durée). `gains.csv` est généré par `node tools/gains-csv.mjs` à partir des `resultats.json` ; il contient **les mesures des versions précédentes** (le nom de chaque correction le précise) et doit être régénéré après la nouvelle mesure. Exemple : `node tools/rentabilite.mjs --charge "HEAD /grand.txt"` donne un seuil de 392 requêtes ; `--charge "DELETE /posts/1 (base grande)"` donne 2. Le coût d'une analyse est partagé entre les corrections proposées de sa cible (tri-collator, non proposée, n'est pas dans le fichier).

## 4. Reste à faire, par priorité (limite 08:01)
Estimations pour une personne qui découvre le projet, après l'installation (section 5, environ 30 min). Elles supposent un code du musée de taille modeste (quelques dizaines de fichiers).

| # | Tâche | Estimation | Échéance |
|---|---|---|---|
| 1 | Analyse du code du musée | 1 h 30 | à lancer en premier |
| 2 | `docs/restitution.md` | 1 h | commencer au plus tard à 5 h 45, fini avant 7 h |
| 3 | Patchs json-server (et lot http-server) : remesure et second tour de Codex | 1 h | décision à 5 h |
| 4 | `gains.csv` et tableau de rentabilité | 20 min | après la tâche 3, avant la restitution |
| 5 | Verdicts de Codex sur les patterns candidats | 15 min (5 min sans C1) | hors de toute campagne de mesure |
| 6 | Dépôt du rendu par le chef d'équipe | 15 min | avant 08:01 |

1. **Analyse du code du musée, priorité 1 (exigée par l'énoncé), environ 1 h 30.**
   - Récupérer la copie auprès du coéquipier dans `cibles/musee/` (ne jamais pousser dans son dépôt).
   - Une seule analyse par mode, en effort `medium` (5 min) : `node tools/mesure-tokens.mjs cibles/musee` (skill v3), puis `node tools/mesure-tokens.mjs cibles/musee --sans-skill`.
   - Codex juge à l'aveugle la liste fusionnée des trouvailles, comme pour les projets open source (30 min).
   - Une à trois corrections sûres, vérifiées par `tools/verifier-correction.mjs`, gains mesurés (45 min). Les candidats hors catalogue sont reportés dans `patterns-candidats.md` (règle de `AGENTS.md`).
2. **`docs/restitution.md` avant 7 h, environ 1 h** : skill, scores des corpus, comparaison avec et sans skill, musée, gains, rentabilité, limites. Chaque gain annoncé vient d'une mesure. Commencer au plus tard à 5 h 45, même si les tâches 3 et 4 ne sont pas finies (reprendre alors les chiffres des versions précédentes en le disant).
3. **Les 3 patchs json-server bloqués par Codex, environ 1 h, décision à 5 h.**
   - Ils sont déjà corrigés en deux fichiers : `relations-index.patch` remplace `embed-index` et `expand-index`, et `suppression-cascade.patch` est réécrit. Les deux sont vérifiés (129 tests, caractérisation identique).
   - Remesurer (15 min) : `node docs/resultats/json-server/mesures/lancer.mjs`. Faire de même pour le lot http-server : `node docs/resultats/http-server/mesures/lancer.mjs --correction encodage-et-flux --correction date-formateur`, puis `abandons.mjs`.
   - Second et dernier tour de revue de Codex, avec correction des points acceptés (45 min).
   - **Règle des 5 h** : un patch encore jugé non sûr à 5 h (remarque bloquante non résolue, ou comportement non vérifiable) est classé « proposé, non appliqué », avec la raison dans sa fiche `patches/README.md` et dans la restitution. On ne le corrige plus après cette heure.
4. **`gains.csv` et tableau de rentabilité, environ 20 min.** Après la nouvelle mesure : `node tools/gains-csv.mjs` (penser à mettre à jour, dans ce script, les noms de version des patchs mesurés), puis `node tools/rentabilite.mjs --charge "<charge>"` pour chaque charge de la colonne `charge` de `docs/resultats/gains.csv`. Reporter les tableaux dans la restitution. Sans nouvelle mesure, le `gains.csv` actuel (versions précédentes) reste utilisable en le disant.
5. **Verdicts de Codex sur les patterns candidats, environ 15 min.**
   - Codex accepte C1, G12, G11, G3, G8 et G6 sous conditions et **refuse l'ajout W5** (fin de `patterns-candidats.md`).
   - **W5 est déjà retiré** du catalogue (commit `82ccc02`). G12, G11, G3, G8 et G6 sont déjà au catalogue (v2) et y restent.
   - Reste la décision humaine sur C1 (5 min). Si C1 est accepté : ligne G13 dans le catalogue de `SKILL.md`, fiche `references/patterns/G13.md`, motifs dans `references/signaux.md` (10 min). Jamais pendant une campagne de mesure : faire cet ajout **après** les deux analyses du musée, pour que la mesure porte sur une seule version du skill.
6. **Dépôt du rendu par le chef d'équipe avant 08:01, environ 15 min** : dernier commit et push, lien du dépôt et `docs/restitution.md` déposés selon les consignes de l'énoncé (`sujet/`).
7. Seulement s'il reste du temps : rejeu de commits « perf » historiques (`bench/historique/`), prévu mais pas commencé.

## 5. Comment reprendre

### Outils
```bash
npm install -g @anthropic-ai/claude-code      # Claude Code, puis `claude` pour se connecter
npm install -g @openai/codex
codex login
```
Dans Claude Code **lancé dans un terminal** (pas dans l'extension VS Code) :
```
/plugin marketplace add openai/codex-plugin-cc
/plugin install codex@openai-codex
```

### Projet et copies des cibles (`cibles/` n'est pas versionné)
Commandes pour Git Bash sous Windows, depuis la racine du dépôt :
```bash
git clone https://github.com/vanecktiyo/Nuit-de-l-info.git && cd Nuit-de-l-info

# json-server v0.17.4
git clone https://github.com/typicode/json-server.git cibles/json-server
git -C cibles/json-server checkout --detach 78ea71375666d49145734689c097654c54f90686
git clone cibles/json-server cibles/json-server-avant
git -C cibles/json-server-avant checkout --detach 78ea71375666d49145734689c097654c54f90686
(cd cibles/json-server-avant && npm ci && npm test)            # 129 tests

# http-server v14.1.1
git clone https://github.com/http-party/http-server.git cibles/http-server
git -C cibles/http-server checkout --detach af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f
git clone cibles/http-server cibles/http-server-avant
git -C cibles/http-server-avant checkout --detach af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f
(cd cibles/http-server-avant && npx -y npm@10 ci)             # npm 11 refuse le verrou
(cd cibles/http-server-avant && TZ=UTC npx tap --no-coverage --no-esm -j1 --reporter=classic test/*.test.js)   # 395 réussis, 1 ignoré
```
Pourquoi cette commande de test pour http-server :
- `npm test` plante sous Node 24 (chargeur `esm` de tap 14) ;
- `TZ=UTC` : la locale française casse `If-Modified-Since` ;
- `-j1` : conflit de port 8001.

En PowerShell, remplacer `TZ=UTC` par `$env:TZ='UTC';` devant la commande.

Données de mesure, puis arbres « après » (un worktree par patch, avec `node_modules` partagé par une jonction) :
```bash
node docs/resultats/json-server/mesures/donnees.mjs
node docs/resultats/http-server/mesures/donnees.mjs
P=docs/resultats/json-server/patches
node tools/verifier-correction.mjs --projet cibles/json-server-avant --patch $P/relations-index.patch --tests "npm test" --caracterisation $P/caracterisation.mjs --apres cibles/json-server-apres-relations-index
node tools/verifier-correction.mjs --projet cibles/json-server-avant --patch $P/suppression-cascade.patch --tests "npm test" --caracterisation $P/caracterisation.mjs --apres cibles/json-server-apres-suppression-cascade
P=docs/resultats/http-server/patches
TZ=UTC node tools/verifier-correction.mjs --projet cibles/http-server-avant --patch $P/encodage-et-flux.patch --tests "npx tap --no-coverage --no-esm -j1 --reporter=classic --node-arg=--require=../../$P/sans-keepalive.cjs test/*.test.js" --caracterisation $P/caracterisation.mjs --apres cibles/http-server-apres-encodage-et-flux
TZ=UTC node tools/verifier-correction.mjs --projet cibles/http-server-avant --patch $P/date-formateur.patch --tests "npx tap --no-coverage --no-esm -j1 --reporter=classic test/*.test.js" --caracterisation $P/caracterisation.mjs --apres cibles/http-server-apres-date-formateur
```
Avec Git Bash, préfixer par `MSYS_NO_PATHCONV=1` toute commande qui passe un chemin d'URL (`--chemin /grand.bin`), sinon il devient un chemin Windows.

**Attention** : ne jamais supprimer à la main un arbre `cibles/*-apres-*` qui contient la jonction `node_modules` : cela vide les `node_modules` de la copie « avant ». Retirer d'abord la jonction (`node -e "require('fs').unlinkSync('cibles/<arbre>/node_modules')"`), puis `git -C cibles/<projet>-avant worktree remove --force <chemin absolu de l'arbre>`.

### Cycle de travail
1. **Claude** analyse et corrige : patch dans `docs/resultats/<projet>/patches/`, vérifié par `tools/verifier-correction.mjs` (tests et caractérisation avant/après, refus si le comportement n'est pas vérifiable), gains mesurés.
2. **Codex** relit (`/codex:review`, `/codex:adversarial-review`) : au plus 5 remarques, classées bloquant / important / mineur.
3. **L'humain** tranche et commit. Deux tours de relecture au plus par tâche.

Règles à ne pas oublier (détail dans `AGENTS.md`) :
- ne jamais lire `bench/answer-key*.md` avant la fin d'une analyse ;
- un gain annoncé vient toujours d'une mesure ;
- Claude et Codex ne modifient jamais le même fichier ;
- aucun secret ni nom d'utilisateur dans les fichiers versionnés ;
- mesures en effort `medium`.

## 6. Fichiers importants
| Fichier | Rôle |
|---|---|
| `AGENTS.md` (lu par `CLAUDE.md`) | Règles communes à Claude et Codex, décisions tranchées |
| `docs/plan.md` | Plan de la nuit, priorités, qui écrit quoi |
| `PROGRESS.md` / `PROGRESS-codex.md` | Avancement de Claude / de Codex (Fait, Reste, Décisions) |
| `.claude/skills/greenskill-analyser/SKILL.md` | Le skill : règles, démarche, catalogue des patterns |
| `.claude/skills/greenskill-analyser/references/` | Fiches par pattern (`patterns/<ID>.md`), motifs de recherche (`signaux.md`), règles de correction (`corriger-mesurer.md`), candidats (`patterns-candidats.md`) |
| `bench/corpus*`, `bench/answer-key*.md` | Corpus piégés et réponses (écrits par Codex) |
| `tools/mesure-tokens.mjs` | Coût en tokens d'une analyse, avec ou sans skill, à l'aveugle (`claude -p`) |
| `tools/verifier-correction.mjs` | Vérifie un patch : tests et caractérisation avant/après dans un worktree séparé |
| `tools/bench/mesure.mjs` | Harnais de mesure avant/après de Codex (temps, requêtes, octets, mémoire) |
| `tools/gains-csv.mjs`, `docs/resultats/gains.csv` | Gains mesurés au format de `rentabilite.mjs`, construits à partir des `resultats.json` |
| `tools/rentabilite.mjs` | Coût de l'analyse et seuil de rentabilité par correction (Codex) |
| `docs/resultats/tokens/`, `docs/resultats/tokens.csv` | Mesures de tokens (les `.jsonl` sont les transcriptions de mesure, nom d'utilisateur masqué) |
| `docs/resultats/<projet>/` | `trouvailles.md`, `correspondance.md`, `revue-codex.md`, `comparaison.md`, `patches/` (patchs, verdicts, caractérisation, README), `mesures/` (scripts et résultats) |

## 7. Notes sur l'état du dépôt
- Le commit `82ccc02` (retrait de W5) contient aussi, par erreur de préparation, la suppression des anciens patchs (`embed-index`, `expand-index`, `prefixe-encodage`, `flux-detruit`). Leurs remplaçants arrivent dans le commit de passation : entre les deux, les fiches pointaient vers des fichiers absents. Les anciennes versions restent dans l'historique (commits `76e7aef` et `5d8e085`).
- `docs/preselection.md` (Codex) n'est pas commité : il contient un chemin Windows avec un nom d'utilisateur. À masquer (`C:\Users\<utilisateur>\…`) par son auteur avant de le versionner.
- `docs/resultats/*/mesures/resultats.{json,md}` et les `abandons-*.json` existants correspondent aux versions précédentes des patchs ; les scripts `lancer.mjs` et `abandons.mjs` sont déjà adaptés aux nouvelles versions.
