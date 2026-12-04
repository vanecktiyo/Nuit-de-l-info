# http-server : corrections proposées

Cible : http-server v14.1.1, commit `af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f`. Les patchs s'appliquent sur ce commit (`git apply`), chacun seul ou ensemble. Ils n'ont été poussés nulle part : ce sont des propositions.

Corrections et tests faits dans des copies séparées (`cibles/http-server-avant`, clone local du commit épinglé, et un worktree par patch), jamais dans `cibles/http-server`.

| Patch | Trouvaille | Changement | Vérification |
|---|---|---|---|
| [prefixe-encodage.patch](prefixe-encodage.patch) | H4 : pour chaque requête sur un fichier texte, tout le fichier est lu en mémoire, de façon synchrone, pour détecter son encodage (y compris pour `HEAD`, `Range` et 304) | Au-delà de 1 Mio, seuls les 4 premiers Ko sont lus pour la détection, puis le fichier est servi en flux par le `createReadStream` déjà présent ; jusqu'à 1 Mio, rien ne change | [acceptée](prefixe-encodage.patch.verification.json) (tests sans keep-alive, voir plus bas) |
| [date-formateur.patch](date-formateur.patch) | Trouvée en mesurant H9, hors analyse : `last-modified-to-string.js:6` crée un `Intl.DateTimeFormat` pour chaque ligne d'une page de dossier (G8) | Un formateur créé une fois, recréé si `process.env.TZ` change ; date invalide : appel d'origine | [acceptée](date-formateur.patch.verification.json) |
| [flux-detruit.patch](flux-detruit.patch) | H5 : si le client coupe un téléchargement, le flux de lecture n'est pas détruit et son descripteur reste ouvert | Le flux est détruit à la fermeture de la réponse HTTP brute (`(res.response \|\| res).on('close', …)`), à la place de `stream.on('close', …)`, qui ne faisait rien | [acceptée](flux-detruit.patch.verification.json) |
| [tri-collator.patch](tri-collator.patch) | H9 : les comparateurs du tri des pages de dossier appellent `localeCompare` à chaque comparaison | Un `Intl.Collator` créé une fois au chargement du module | [acceptée](tri-collator.patch.verification.json), **sans gain mesurable : non proposée** |

## Gains mesurés

| Correction | Requête | Avant → après (ms par requête) | Facteur | Pic RSS du serveur |
|---|---|---|---|---|
| date-formateur | `GET /noms/` (dossier de 5 000 fichiers) | 1 194 → 203 | ×5,9 | 447 → 150 Mo |
| prefixe-encodage | `HEAD /grand.txt` (texte de 50 Mo) | 35,8 → 1,75 | ×20,4 | 256 → 56 Mo |
| prefixe-encodage | `GET /grand.txt`, `Range: bytes=0-99` | 34,1 → 2,48 | ×13,7 | 306 → 57 Mo |
| prefixe-encodage | `GET /grand.txt` complet | 287 → 333 | ×0,86 (plus lent) | 206 → 127 Mo |
| prefixe-encodage | `GET /petit.html` (1,8 Ko) | 2,27 → 2,10 | ×1,08 (inchangé) | 57 → 57 Mo |
| tri-collator | `GET /noms/` | 1 094 → 1 154 | ×0,95 (bruit) | 439 → 448 Mo |

Téléchargements interrompus ([mesures/abandons.mjs](../mesures/abandons.mjs)) : 50 `GET` coupés par le client dès le premier morceau reçu, puis 1 s d'attente ; on compte les fichiers que le serveur a ouverts et pas encore fermés.

| Correction | Fichier | Fichiers restés ouverts, avant → après | RSS en fin de test |
|---|---|---|---|
| flux-detruit | `grand.bin` (10 Mo, non texte : déjà servi en flux) | 50 → 0 | 67 → 63 Mo |
| prefixe-encodage seul | `grand.txt` (50 Mo, texte) | 0 → 50 | 111 → 66 Mo |
| prefixe-encodage + flux-detruit | `grand.txt` | 0 → 0 | 216 → 64 Mo |

- Avant correction, chaque téléchargement interrompu d'un fichier non texte laisse son fichier ouvert jusqu'à l'arrêt du serveur. Avec prefixe-encodage seul, les fichiers texte de plus de 1 Mio auraient le même défaut : les deux patchs sont à proposer ensemble. Le RSS de fin varie d'une exécution à l'autre (ramasse-miettes) : indicatif seulement.
- Temps par requête vu du client, médiane de 3 mesures de 10 à 30 requêtes séquentielles. Les octets reçus sont identiques avant et après dans tous les cas.
- **date-formateur** : l'essentiel du temps d'une page de dossier venait de la création d'un `Intl.DateTimeFormat` par ligne. Micro-mesure isolée : 723 ms → 17 ms pour 5 000 dates.
- **prefixe-encodage** : le gain porte sur les requêtes qui n'envoient pas tout le fichier (`HEAD`, `Range` ; les 304 aussi, non mesurés) : avant, elles lisaient quand même les 50 Mo en mémoire, de façon synchrone. Pour un téléchargement complet, le fichier est envoyé par morceaux de 64 Ko au lieu d'un seul tampon : 16 % plus lent vu d'un client seul, mais un pic de mémoire plus bas de 79 Mo, et la lecture ne bloque plus la boucle d'événements (`readFileSync` le faisait ; effet sur les autres clients non mesuré). Un fichier texte de plus de 1 Mio passe maintenant par le flux de lecture : voir flux-detruit, à proposer avec.
- **tri-collator** : aucun gain. V8 garde déjà en cache le collateur par défaut de `localeCompare` ; le tri ne pèse qu'environ 55 ms sur 1,1 s (micro-mesure : 55,5 → 44,5 ms avec un collateur partagé, 19,7 ms en calculant les clés une seule fois). L'écart mesuré est du bruit. Correction non proposée.
- Méthode : harnais de Codex ([tools/bench/mesure.mjs](../../../../tools/bench/mesure.mjs)) piloté par [mesures/lancer.mjs](../mesures/lancer.mjs) ; données générées par [mesures/donnees.mjs](../mesures/donnees.mjs). Machine : AMD Ryzen 7 7730U, 16 Go, Windows 11, Node 24.12.0. Détail : [mesures/resultats.md](../mesures/resultats.md) et [mesures/resultats.json](../mesures/resultats.json).

## Comportement conservé
- **prefixe-encodage, fichiers jusqu'à 1 Mio** : code d'origine inchangé (une lecture complète, envoi depuis la mémoire). La première version du patch traitait tous les fichiers texte de la même façon ; mesurée, elle ralentissait les petits fichiers (2,43 → 2,93 ms pour un HTML de 1,8 Ko, le fichier étant ouvert deux fois) : d'où le seuil.
- **prefixe-encodage, encodage détecté identique** : `html-encoding-sniffer` 3.0.0 ne lit que les 1 024 premiers octets (`Math.min(longueur, 1024)`, toutes ses boucles bornées), plus au plus 5 octets d'avance : son indice maximal est 1 028. Avec un préfixe de 4 096 octets, il voit exactement les mêmes octets et la même borne qu'avec le fichier entier.
- **prefixe-encodage, mêmes en-têtes et même corps** : `content-type` (avec `charset`), `content-length` (taille du `stat`), `last-modified`, `etag`, 304 et `Range` sont calculés comme avant ; le corps est le contenu du fichier, envoyé en flux au lieu d'un tampon en mémoire. Un fichier illisible lève la même exception, au même endroit (lecture synchrone du préfixe).
- **prefixe-encodage, différences possibles, non vérifiables par test** : si le fichier change entre la détection et l'envoi, le corps envoyé est le nouveau contenu (avant : l'instantané lu en mémoire), comme pour tous les fichiers non texte. Si le client coupe la connexion, un fichier texte de plus de 1 Mio resterait ouvert (défaut H5, déjà présent pour tous les autres fichiers) : à proposer avec flux-detruit, qui le ferme (mesuré ci-dessus).
- **date-formateur** : ECMA-402 définit `Date.prototype.toLocaleString(locales, options)` comme le `format` d'un `Intl.DateTimeFormat(locales, options)` neuf ; mêmes arguments, donc même résultat (vérifié sur 5 000 dates en locale fr-FR). Une date invalide garde l'appel d'origine (« Invalid Date », alors que `format` lèverait une erreur). Le formateur est recréé si `process.env.TZ` change, comme le serait un formateur neuf.
- **flux-detruit** : `close` sur la réponse HTTP arrive après la fin normale de l'envoi, quand le flux est déjà fermé (`destroy()` ne fait alors rien), ou dès que le client coupe : le fichier est alors fermé. Aucun octet envoyé ne change. Sous `union` (le serveur de http-server), `res` est une enveloppe qui ne relaie pas `close` : on écoute la réponse brute, `res.response` ; utilisé comme simple middleware, `res` est déjà la réponse brute.
- **tri-collator** : ECMA-402 définit `String.prototype.localeCompare(that)` sans arguments comme `new Intl.Collator(undefined, undefined).compare` ; le collateur est créé une fois avec la même locale par défaut.

## Vérification
`TZ=UTC node tools/verifier-correction.mjs --projet cibles/http-server-avant --patch <patch> --tests "npx tap --no-coverage --no-esm -j1 --reporter=classic test/*.test.js" --caracterisation docs/resultats/http-server/patches/caracterisation.mjs`

- Tests du projet avant et après : même résultat exigé (`npm test` plante sous Node 24 à cause du chargeur `esm` de tap 14 ; `TZ=UTC` et `-j1` : voir `PROGRESS.md`).
- [caracterisation.mjs](caracterisation.mjs) : dossier temporaire au contenu et aux dates fixes (HTML avec `meta charset` au début, à cheval sur l'octet 1 024 et au-delà, BOM UTF-8 / UTF-16LE / UTF-16BE, chacun aussi en variante de plus de 1 Mio, fichier vide, CSS, JS, JSON de 1,4 Mo, PNG, dossier de 17 entrées aux noms accentués et en casse mixte), 33 requêtes (`GET`, `HEAD`, `Range`, 416, 304 par etag et par date, 404, pages de dossier) : statut, type, longueur, empreinte du corps et ordre des entrées identiques exigés avant et après. Les variantes de plus de 1 Mio ont été ajoutées pour la seconde version de prefixe-encodage ; tri-collator et date-formateur, qui ne touchent pas à la détection d'encodage, ont été vérifiés avec la version précédente (23 requêtes).

**prefixe-encodage, premier passage refusé** ([verdict gardé](prefixe-encodage.patch.verification-keepalive.json)) : 394 tests réussis au lieu de 395. Le test `304_not_modified_weak_compare` (`test/304.test.js`) recevait 200 au lieu de 304 à sa troisième requête. Diagnostic :
- rejouées hors de tap, ses trois requêtes donnent 200, 304, 304 avec et sans le patch ;
- les sous-tests de ce fichier prennent tour à tour le même port et ferment leur serveur avec `server.close()`, qui laisse ouvertes les connexions encore actives ; depuis Node 19, l'agent HTTP global garde les connexions ouvertes (keep-alive). Une connexion du sous-test précédent, dont le serveur était configuré avec `weakCompare: false`, resservait au sous-test suivant : un etag faible y donne 200. Le patch change seulement le moment où l'envoi se termine, donc quelle connexion est encore active à la fermeture ;
- avec un agent sans keep-alive ([sans-keepalive.cjs](sans-keepalive.cjs), préchargé par `--node-arg=--require=../../docs/resultats/http-server/patches/sans-keepalive.cjs`), le fichier passe 12/12 avec et sans le patch.

La vérification a donc été refaite avec ce préchargement, pour l'avant comme pour l'après : 395 tests réussis des deux côtés, caractérisation identique. La seconde version (seuil de 1 Mio) a été vérifiée de la même façon, avec la caractérisation étendue.

**flux-detruit, première version acceptée mais inefficace** ([verdict gardé](flux-detruit.patch.verification-v1.json)) : elle écoutait `res.on('close')`. Tests et caractérisation identiques, mais la mesure des téléchargements interrompus donnait toujours 50 fichiers ouverts sur 50 : l'enveloppe de `union` ne relaie pas l'événement, le gestionnaire ne s'exécutait jamais. Les tests vérifient que le comportement ne change pas, pas que la correction agit : seule la mesure l'a montré. La seconde version écoute la réponse brute ; elle passe les mêmes tests (395 avant et après) et ferme les 50 fichiers.
