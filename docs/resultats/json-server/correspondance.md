# json-server : correspondance des trouvailles (à ouvrir après le verdict de Codex)

Analyses comparées (Sonnet, effort `medium`, même copie de la cible, mêmes exclusions) :
- **A, avec skill** (version `1e6b6eb`, empreinte `7e4a9342f68b`) : [rapport](../tokens/cibles-json-server-avec-skill-20261203-231502-r1.md), [mesure](../tokens/cibles-json-server-avec-skill-20261203-231502-r1.json).
- **S, sans skill** (prompt neutre) : [rapport](../tokens/cibles-json-server-sans-skill-20261203-231544-r1.md), [mesure](../tokens/cibles-json-server-sans-skill-20261203-231544-r1.json).

| Trouvaille | A : n° et localisation citée | S : n° et localisation citée |
|---|---|---|
| J1 | — (fichier non lu) | 7 : `public/index.html:3-8` |
| J2 | 5 : `public/script.js:38` | 5 : `public/script.js:38-44`, `src/server/router/index.js:48-50` |
| J3 | — | 20 : `public/script.js:68-76` |
| J4 | 6 : `src/cli/run.js:140` | 13 : `src/cli/run.js:140` |
| J5 | — | 6 : `src/cli/run.js:195-227` |
| J6 | — (fichier non lu) | 14 : `src/server/body-parser.js:4` |
| J7 | — (écarté : « `Cache-Control: no-cache` est posé après `express.static`, donc les fichiers statiques gardent leur cache ») | 21 : `src/server/defaults.js:35` |
| J8 | — | 19 : `src/server/defaults.js:68-70`, `src/server/router/index.js:29` |
| J9 | — (fichier non lu) | 9 : `src/server/index.js:4` |
| J10 | 4 : `src/server/mixins.js:18` | 2 : `src/server/mixins.js:12-38` (le texte nomme les lignes 18 et 22) |
| J11 | 3 : `src/server/mixins.js:27` | 2 : `src/server/mixins.js:12-38` (le texte nomme la ligne 27) |
| J12 | — | 17 : `src/server/mixins.js:48` |
| J13 | — | 11 : `src/server/router/plural.js:102-110`, `src/server/mixins.js:55-74` |
| J14 | — (fichier non lu) | 15 : `src/server/router/delay.js:6-10` |
| J15 | — | 16 : `src/server/router/nested.js:11` et `19` |
| J16 | 1 : `src/server/router/plural.js:22` | 3 : `src/server/router/plural.js:15-28` |
| J17 | 2 : `src/server/router/plural.js:37` | 12 : `src/server/router/plural.js:31-43` |
| J18 | candidat non confirmé (`plural.js:77-92`), hors décompte | 18 : `src/server/router/plural.js:77-92` |
| J19 | — (écarté : « `new RegExp(value, 'i')` a un motif dynamique issu de la requête ») | 8 : `src/server/router/plural.js:125-152` |
| J20 | candidat non confirmé (`plural.js:165` et `176`), hors décompte | 4 : `src/server/router/plural.js:165`, `176`, `213-217`, `226` |
| J21 | — | 10 : `src/server/router/plural.js:221` |
| J22 | candidat non confirmé (`write.js:3`), hors décompte | 1 : `src/server/router/write.js:3` |

- A compte 6 problèmes (J2, J4, J10, J11, J16, J17) et 3 candidats hors décompte (J18, J20, J22). S compte 21 problèmes, qui couvrent les 22 trouvailles (son n° 2 couvre J10 et J11).
- Fichiers lus : A en a lu 12, S en a lu 15. A n'a pas ouvert `public/index.html`, `src/server/body-parser.js`, `src/server/index.js` ni `src/server/router/delay.js`, alors que le skill demande de lire tous les fichiers d'une petite cible.

## Règles de décompte (pour `comparaison.md`)
- Un problème d'une analyse compte pour chaque trouvaille qu'il couvre ; un candidat non confirmé ne compte pas (règle du skill).
- **Ligne** : on lit le champ de localisation de chaque problème, pas le texte qui suit. Une ligne unique égale à la ligne du verdict = **exacte** ; une plage ou une liste qui la contient = **approchée** ; sinon = **fausse**.
- Précision = VP / (VP + FP) ; rappel relatif = VP de l'analyse / VP de l'union des deux analyses ; les « discutables » sont comptés à part.
