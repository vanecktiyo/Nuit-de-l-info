# Revue à l’aveugle de http-server 14.1.1

Les chemins sont relatifs à `cibles/http-server/`, au commit `af0ac3e4b9bd5fff55337aee32bf37f6116c7b4f`.

| # | Verdict | Ligne exacte | Raison |
|---|---|---|---|
| H1 | Discutable | `lib/core/index.js:65` | Lorsque la CLI active gzip et que le client l’accepte, la vérification ajoute une ouverture de la variante `.gz`, tandis que les vérifications à chaque requête permettent de suivre les changements sur disque. |
| H2 | FP | `lib/core/show-dir/index.js:32` | L’affichage réanalyse et redécode l’URL, pour un coût négligeable devant les accès disque et la génération de la page. |
| H3 | FP | `lib/core/index.js:207` | La CLI ne fournit pas d’en-têtes personnalisés à ce middleware et, quand des en-têtes sont configurés, chaque réponse doit les recevoir, l’énumération des clés restant marginale. |
| H4 | VP | `lib/core/index.js:241` | La détection d’encodage lit et alloue le fichier texte entier en bloquant la boucle d’événements, avant même le traitement de `Range`, `HEAD` ou `304`. |
| H5 | VP | `lib/core/index.js:337` | Quand un téléchargement est interrompu, la fermeture de la connexion ne détruit pas le flux de lecture, dont le descripteur et les tampons peuvent rester retenus. |
| H6 | VP | `lib/core/show-dir/index.js:44` | L’affichage refait un `stat` sur le dossier déjà vérifié, tandis que les fichiers de repli servent une fonctionnalité et que la lecture intégrale d’une page 404 personnalisée relève de H4. |
| H7 | VP | `lib/core/show-dir/index.js:139` | La revalidation d’un dossier inchangé reconstruit et retransmet toute la page, et une réponse 304 fiable devrait prendre en compte les métadonnées des entrées affichées. |
| H8 | Discutable | `lib/core/show-dir/index.js:112` | Accumuler le HTML mobilise une mémoire proportionnelle au nombre d’entrées, surtout visible pour les grands dossiers, et la compression à la volée ajouterait son propre coût CPU. |
| H9 | VP | `lib/core/show-dir/index.js:125` | Le tri des fichiers reconvertit les tuples entiers en chaînes à chaque comparaison, un coût qui s’ajoute à celui de `localeCompare` et que la réutilisation d’un collateur laisserait en place. |
| H10 | FP | `lib/core/show-dir/perms-to-string.js:11` | La petite table fixe est recréée par chiffre, avec un coût marginal devant la lecture des métadonnées et le rendu de chaque ligne. |
| H11 | VP | `lib/core/show-dir/sort-files.js:21` | Les métadonnées affichées justifient un `stat` par entrée, tandis que les soumettre tous d’un coup fait grossir la file d’E/S et ses allocations avec la taille du dossier. |
| H12 | VP | `lib/core/show-dir/index.js:87` | Les icônes embarquées dans le CSS alourdissent chaque page consultée, tandis qu’une feuille commune permettrait au navigateur de réutiliser ces octets entre deux dossiers. |
| H13 | FP | `public/index.html:9` | L’unique image de démonstration pèse 55 202 octets et se trouve juste sous le titre, où la différer ne présente pas d’économie établie, tandis que déclarer ses dimensions stabiliserait la mise en page. |

## Surconsommation hors liste

- `lib/core/show-dir/index.js:143` — Une requête `HEAD` déclenche le relevé des métadonnées des entrées et le rendu complet de la page, alors que la réponse ne contient aucun corps.

## Revue adverse des corrections

### `prefixe-encodage.patch`

- **Bloquant en application seule** `patches/prefixe-encodage.patch:37` et `cibles/http-server/lib/core/index.js:333`. Un GET complet de texte de plus de 1 Mio utilise désormais le flux disque. Après 50 téléchargements interrompus de `grand.txt`, le compteur passe de 0 à 50 descripteurs encore ouverts après une seconde (`mesures/abandons-prefixe-encodage.json:12` et `mesures/abandons-prefixe-encodage.json:20`). Avec `flux-detruit`, le même scénario donne 0 dans les deux variantes (`mesures/abandons-prefixe-et-flux.json:12` et `mesures/abandons-prefixe-et-flux.json:20`).
- **Important** `patches/prefixe-encodage.patch:18` et `cibles/http-server/lib/core/index.js:333`. Le descripteur utilisé pour le préfixe est fermé, puis le chemin est rouvert pour le corps du GET complet. Si le fichier est remplacé entre les deux ouvertures, le corps peut provenir de la nouvelle version tandis que le `charset` et la longueur annoncée correspondent à l’ancienne. Avant, le corps et le `charset` venaient du même tampon. Ce scénario est déduit du code. Le rappel `cache(pathname)` entre les deux lectures fournit un point de synchronisation pour le caractériser (`cibles/http-server/lib/core/index.js:264`).

### `flux-detruit.patch`

Aucun point bloquant relevé.

- **Important** `cibles/http-server/lib/core/index.js:288` et `patches/flux-detruit.patch:13`. La branche `Range` retourne avant le nouvel écouteur. Elle écoute toujours `close` sur l’enveloppe `union`, qui ne relaie pas cet événement. Le défaut de fermeture subsiste donc pour une réponse partielle dont la lecture est encore en cours. La mesure 50 → 0 couvre des réponses 200 (`mesures/abandons.mjs:45`).
- **Important** `cibles/http-server/lib/core/index.js:349` et `patches/flux-detruit.patch:13`. Si la réponse se ferme pendant le `fs.stat` asynchrone, l’écouteur peut être installé après `close`. Aucun contrôle de l’état de la réponse brute ne couvre cet ordre. C’est un cas possible d’après le code. Le scénario mesuré coupe la connexion au premier morceau reçu, après la pose de l’écouteur (`mesures/abandons.mjs:49`).
- **Mineur** `mesures/abandons.mjs:32` et `mesures/abandons.mjs:69`. Le compteur retire un descripteur dès l’appel à `fs.close`, avant de connaître le résultat. Le 50 → 0 atteste les demandes de fermeture. Le relevé à une seconde ne suffit pas à établir que les 50 descripteurs du témoin restent ouverts jusqu’à l’arrêt du serveur, comme l’indique `patches/README.md:33`.

### `date-formateur.patch`

Aucun point bloquant relevé.

- **Important** `patches/date-formateur.patch:19`. Dans un Worker qui reçoit une copie de l’environnement, un changement de `TZ` dans le thread principal peut changer le fuseau d’un nouveau formateur `Intl` sans changer `process.env.TZ` dans le Worker. Vérifié sous Node 24.12.0 avec les deux versions du module. Pour le 1er février 2025 à 01 h UTC, après passage du principal à `America/Los_Angeles`, l’original affiche « janv. » et le patch garde « févr. ». La caractérisation utilise un fuseau fixe (`patches/README.md:50`, `patches/caracterisation.mjs:54`).
- **Mineur** `patches/README.md:35`. La micro-mesure 723 → 17 ms sur 5 000 dates figure sans protocole ni données brutes dans le dépôt. Le gain HTTP de ×5,87 pour le dossier de 5 000 fichiers dispose de trois paires de mesures (`mesures/resultats.json:410`).
