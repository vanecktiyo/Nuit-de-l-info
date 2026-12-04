# json-server : analyse avec et sans skill, jugée à l'aveugle

Cible : json-server v0.17.4, commit `78ea71375666d49145734689c097654c54f90686`. 31 fichiers copiés, dont 23 de code (tests, fixtures, `lib/` compilé et documentation exclus). Une analyse par mode (règle des quotas), Sonnet, effort `medium`, mêmes exclusions.
- **A, avec skill** (version `1e6b6eb`, empreinte `7e4a9342f68b`) ; **S, sans skill** (prompt neutre, mêmes champs demandés).
- Verdicts : [revue-codex.md](revue-codex.md). Codex a jugé les 22 trouvailles de la liste fusionnée ([trouvailles.md](trouvailles.md)) sans savoir quelle analyse les avait signalées. Rattachement aux rapports : [correspondance.md](correspondance.md). Règles de décompte : celles de la correspondance, fixées avant le verdict.

## Score

| | A : avec skill | S : sans skill |
|---|---|---|
| Problèmes comptés | 6 | 21 (22 trouvailles) |
| Vrais positifs (VP) | 6 | 14 |
| Faux positifs (FP) | 0 | 3 |
| Discutables | 0 | 5 |
| **Précision** VP / (VP + FP) | **100 %** | **82 %** |
| **Rappel relatif** (VP / 14 VP de l'union) | **43 %** | **100 %** |
| Candidats hors décompte | 3, tous VP (J18, J20, J22) | aucun |
| Lignes des VP : exactes / approchées / fausses | 3 / 0 / 3 | 3 / 11 / 0 |
| Tokens (total) | 58 546 | 59 451 |
| dont création de cache / lecture de cache / sortie | 22 840 / 30 226 / 5 474 | 16 890 / 33 585 / 8 968 |
| Coût équivalent API | 0,149 $ | 0,161 $ |
| Durée | 40 s | 65 s |
| Fichiers de code lus | 12 sur 23 | 15 sur 23 |
| Tokens par vrai positif | 9 758 | 4 247 |

Codex signale en plus un problème hors liste (`src/server/router/plural.js:318` : chaque orphelin est recherché puis retiré un par un), raté par les deux analyses.

**Lignes.** Les 3 lignes « fausses » de A sont toutes la première ligne d'une instruction écrite sur plusieurs lignes, comme le demande la règle du skill, alors que Codex cite la ligne de l'appel coûteux, 1 ou 2 lignes plus bas : `script.js:38` (`window`) au lieu de 39 (`.fetch('db')`), `plural.js:22` au lieu de 24 (`.filter(query)`), `plural.js:37` au lieu de 39 (`.getById(...)`). C'est la même instruction, mais la règle de décompte la classe fausse. Les 11 lignes « approchées » de S sont des plages de 5 à 33 lignes (pour J20, une liste de 4 endroits) qui contiennent la bonne ligne sans la désigner.

## Détail

| # | Verdict de Codex | A : avec skill | S : sans skill |
|---|---|---|---|
| J1 | VP | non vu : fichier non lu | approchée |
| J2 | VP | compté, ligne fausse (même instruction) | approchée |
| J3 | FP | non signalé | compté |
| J4 | VP | compté, ligne exacte | exacte |
| J5 | VP | non vu | approchée |
| J6 | Discutable | non vu : fichier non lu | compté |
| J7 | Discutable | écarté | compté |
| J8 | FP | non signalé | compté |
| J9 | Discutable | non vu : fichier non lu | compté |
| J10 | VP | compté, ligne exacte | approchée |
| J11 | VP | compté, ligne exacte | approchée |
| J12 | Discutable | non signalé | compté |
| J13 | Discutable | non signalé | compté |
| J14 | VP | non vu : fichier non lu | approchée |
| J15 | FP | non signalé | compté |
| J16 | VP | compté, ligne fausse (même instruction) | approchée |
| J17 | VP | compté, ligne fausse (même instruction) | approchée |
| J18 | VP | candidat non confirmé | approchée |
| J19 | VP | **écarté à tort** (« motif dynamique issu de la requête ») | approchée |
| J20 | VP | candidat non confirmé | approchée |
| J21 | VP | non vu | exacte |
| J22 | VP | candidat non confirmé | exacte |

## Lecture
- **Le skill ne signale que de vrais problèmes** (0 FP, 0 discutable, contre 8 éléments à trier dans S), mais il en rate 8 sur 14 pour le même nombre de tokens. Il coûte donc 2,3 fois plus de tokens par vrai problème trouvé.
- Causes des 8 ratés, dans l'ordre :
  1. **Trop prudent** : J18, J20, J22 sont rangés en candidats non confirmés, et ce sont trois VP. Ce sont des traitements par requête proportionnels à toute la collection ou à toute la base.
  2. **Fichiers non lus** : J1, J14 (et les discutables J6, J9). Le skill demande de lire tous les fichiers d'une petite cible ; A en a lu 12 sur 23.
  3. **Écarté à tort** : J19. L'expression régulière `_like` dépend de la requête, mais elle est la même pour tous les éléments de la boucle : elle peut être compilée une fois avant la boucle.
  4. **Non vus** : J5 (relecture de toute la base en mode `--watch`), J21 (copie profonde de chaque élément d'une liste). Ils ne relèvent pas directement d'un pattern du catalogue.
- Les trois corrections proposées et mesurées ([patches/](patches/README.md)) portent sur J10, J11, J16 et J17, trouvés par les deux analyses.
