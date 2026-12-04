# http-server : analyse avec et sans skill, jugée à l'aveugle

Cible : http-server v14.1.1, commit `af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f`. 27 fichiers copiés, dont 15 de code (tests, documentation et captures exclus). Une analyse par mode (règle des quotas), Sonnet, effort `medium`, mêmes exclusions.
- **A, avec skill** (version `1e6b6eb`, empreinte `7e4a9342f68b`) ; **S, sans skill** (prompt neutre, mêmes champs demandés).
- Verdicts : [revue-codex.md](revue-codex.md). Codex a jugé les 13 trouvailles de la liste fusionnée ([trouvailles.md](trouvailles.md)) sans savoir quelle analyse les avait signalées. Rattachement aux rapports : [correspondance.md](correspondance.md). Règles de décompte : celles de la correspondance, fixées avant le verdict.

## Score

| | A : avec skill | S : sans skill |
|---|---|---|
| Problèmes comptés | 2 | 13 |
| Vrais positifs (VP) | 2 | 7 |
| Faux positifs (FP) | 0 | 4 |
| Discutables | 0 | 2 |
| **Précision** VP / (VP + FP) | **100 %** | **64 %** |
| **Rappel relatif** (VP / 7 VP de l'union) | **29 %** | **100 %** |
| Candidats hors décompte | 3 : H11 (VP), H1 (discutable), H13 (FP) | aucun |
| Lignes des VP : exactes / approchées / fausses | 1 / 0 / 1 | 0 / 7 / 0 |
| Tokens (total) | 58 575 | 59 625 |
| dont création de cache / lecture de cache / sortie | 24 690 / 30 307 / 3 572 | 17 164 / 33 957 / 8 496 |
| Coût équivalent API | 0,138 $ | 0,157 $ |
| Durée | 27 s | 63 s |
| Fichiers de code lus | 7 sur 15 (le rapport en annonce 15) | 10 sur 15 |
| Tokens par vrai positif | 29 288 | 8 518 |

Codex signale en plus un problème hors liste (`lib/core/show-dir/index.js:143` : une requête `HEAD` sur un dossier relève les métadonnées et construit toute la page pour ne rien envoyer), raté par les deux analyses.

**Trouvé après coup, en mesurant la correction de H9** : `lib/core/show-dir/last-modified-to-string.js:6` appelle `toLocaleString('default', { month: 'short' })` pour chaque ligne de la page de dossier. Avec des options, cet appel crée un nouveau `Intl.DateTimeFormat` à chaque fois (pattern G8 du catalogue, signal `\.toLocaleString\(.*\{`). La micro-mesure donne 723 ms pour 5 000 lignes, contre 17 ms avec un formateur créé une fois : c'est l'essentiel du temps d'une page de dossier. Les deux analyses l'ont raté, car aucune n'a ouvert ce fichier de 10 lignes. Il n'entre pas dans les scores ci-dessus (trouvé hors analyse, non jugé à l'aveugle). Correction : [date-formateur.patch](patches/README.md).

**Lignes.** La ligne « fausse » de A est voisine : `show-dir/index.js:124` (tri des dossiers) au lieu de 125 (tri des fichiers). Les trois tris ont le même défaut, mais Codex retient celui des fichiers, qui convertit en plus des tuples entiers en chaînes à chaque comparaison. Les 7 lignes « approchées » de S sont des plages de 2 à 75 lignes qui contiennent la bonne ligne sans la désigner.

## Détail

| # | Verdict de Codex | A : avec skill | S : sans skill |
|---|---|---|---|
| H1 | Discutable | candidat non confirmé | compté |
| H2 | FP | non signalé | compté |
| H3 | FP | écarté à raison | compté |
| H4 | VP | compté, ligne exacte | approchée |
| H5 | VP | non vu | approchée |
| H6 | VP | non vu | approchée |
| H7 | VP | non vu | approchée |
| H8 | Discutable | non signalé | compté |
| H9 | VP | compté, ligne voisine (124 au lieu de 125) | approchée |
| H10 | FP | non signalé (fichier non lu) | compté |
| H11 | VP | candidat non confirmé | approchée |
| H12 | VP | non vu : fichier non lu | approchée |
| H13 | FP | candidat non confirmé | compté |

## Lecture
- Même constat que sur json-server, en plus marqué : **aucune fausse alerte**, contre 6 éléments à trier dans S, mais **5 vrais problèmes ratés sur 7**. Le skill coûte 3,4 fois plus de tokens par vrai problème trouvé.
- Le rapport de A annonce « 15 fichiers JS lus » alors que la transcription n'en montre que 7 : le périmètre déclaré n'est pas vérifié.
- Causes des 5 ratés :
  1. **Fichier non lu** : H12 (icônes encodées en base64 dans le CSS de chaque page de dossier, `styles.js`).
  2. **Trop prudent** : H11 (un `stat` lancé pour chaque entrée du dossier, tous à la fois) rangé en candidat non confirmé.
  3. **Non vus** : H5 (flux de lecture non détruit quand le client coupe la connexion), H6 (`stat` refait sur un dossier déjà vérifié), H7 (page de dossier reconstruite et renvoyée en entier, sans réponse 304). Aucun ne correspond directement à un pattern du catalogue.
- Corrections ([patches/](patches/README.md)) : H4, trouvé par les deux analyses ; H5, trouvé seulement sans skill ; le formateur de date recréé pour chaque ligne, raté par les deux. H9 a été corrigé sans gain mesurable : la correction n'est pas proposée.
