# http-server : correspondance des trouvailles (à ouvrir après le verdict de Codex)

Analyses comparées (Sonnet, effort `medium`, même copie de la cible, mêmes exclusions) :
- **A, avec skill** (version `1e6b6eb`, empreinte `7e4a9342f68b`) : [rapport](../tokens/cibles-http-server-avec-skill-20261203-231650-r1.md), [mesure](../tokens/cibles-http-server-avec-skill-20261203-231650-r1.json).
- **S, sans skill** (prompt neutre) : [rapport](../tokens/cibles-http-server-sans-skill-20261203-231718-r1.md), [mesure](../tokens/cibles-http-server-sans-skill-20261203-231718-r1.json).

| Trouvaille | A : n° et localisation citée | S : n° et localisation citée |
|---|---|---|
| H1 | candidat non confirmé (`lib/core/index.js:434-450`), hors décompte | 9 : `lib/core/index.js:64-90`, `432-469` |
| H2 | — | 11 : `lib/core/index.js:183`, `190-191` et `lib/core/show-dir/index.js:32-33` |
| H3 | — (écarté : « le `Object.keys(headers).forEach` par requête porte sur très peu d'éléments ») | 12 : `lib/core/index.js:207-209` |
| H4 | 1 : `lib/core/index.js:241` | 1 : `lib/core/index.js:239-246` |
| H5 | — | 2 : `lib/core/index.js:337-343` |
| H6 | — | 5 : `lib/core/index.js:347-421` et `lib/core/show-dir/index.js:44-55`, `154` |
| H7 | — | 6 : `lib/core/show-dir/index.js:72-75`, `138-139` |
| H8 | — | 7 : `lib/core/show-dir/index.js:80-140` |
| H9 | 2 : `lib/core/show-dir/index.js:124` | 8 : `lib/core/show-dir/index.js:124-126` |
| H10 | — (fichier non lu) | 10 : `lib/core/show-dir/perms-to-string.js:11-20` |
| H11 | candidat non confirmé (`lib/core/show-dir/sort-files.js:21`), hors décompte | 4 : `lib/core/show-dir/sort-files.js:20-35` |
| H12 | — (fichier non lu) | 3 : `lib/core/show-dir/styles.js:13-17` (utilisé par `lib/core/show-dir/index.js:87`) |
| H13 | candidat non confirmé (`public/img/turtle.png`), hors décompte ; `public/index.html` non lu | 13 : `public/index.html:9` |

- A compte 2 problèmes (H4, H9) et 3 candidats hors décompte (H1, H11, H13). S compte 13 problèmes (H1 à H13).
- Fichiers lus : A en a lu 7, S en a lu 10. A n'a ouvert ni `lib/core/show-dir/styles.js`, ni `lib/core/show-dir/perms-to-string.js`, ni `public/index.html`, ni `bin/http-server`, alors que le skill demande de lire tous les fichiers d'une petite cible. Son rapport annonce pourtant « 15 fichiers JS lus » : c'est faux, la transcription montre 7 lectures.
- Les deux analyses signalent hors décompte un défaut sans rapport avec la consommation (`ensureUriEncoded`, `lib/core/index.js:39-40`, code mort) ; S en signale un second (`lib/http-server.js:66-67`). Non comptés.

## Règles de décompte (pour `comparaison.md`)
Mêmes règles que pour json-server (voir [../json-server/correspondance.md](../json-server/correspondance.md)) : un candidat ne compte pas ; ligne lue dans le champ de localisation ; exacte / approchée / fausse ; précision, rappel relatif, discutables à part.
