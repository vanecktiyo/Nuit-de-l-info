# Avancement

## Fait
- Skill `greenskill-analyser` (MVP 1 à 3) : 18 patterns (G1-G11, W1-W7), règles (aveugle, candidats
  hors décompte, un coût = une ligne, ligne citée, comportement inchangé, gains mesurés), rapport normalisé.
  Relecture adverse de Codex : 5 remarques acceptées. Gravités W4, G4, G8 ajustées (décision humaine).
- G5 : un fichier de taille non bornée lu en entier est signalé (fa9f8f5).
- **Skill sobre** (élément 2a) : catalogue compact dans `SKILL.md`, fiches `references/patterns/<ID>.md`,
  motifs `references/signaux.md` et règles `references/corriger-mesurer.md` lus seulement si besoin
  (def32f6, 2f156df). Ligne citée selon la famille du pattern (1e6b6eb). **Version gelée pour la
  campagne : `1e6b6eb`, empreinte `7e4a9342f68b`.**
- **Mesure des tokens** (élément 1) : `tools/mesure-tokens.mjs` (aveugle, `--restricted`, skill en
  plugin, `--sans-skill` avec prompt neutre, `--exclure`, empreinte du skill). Résultats
  (`docs/resultats/tokens/README.md`), `bench/corpus2`, 3 analyses par mode :
  - avec skill : 8/8 à chaque fois, 23 lignes exactes sur 24, 0 fausse alerte, médiane 45 388 tokens,
    0,085 $ éq. API, 22 s ;
  - sans skill : 8/8, 14 lignes exactes sur 24, 0 fausse alerte, 24 569 tokens, 0,070 $, 32 s ;
  - surcoût : +85 % en tokens, +22 % en coût (skill complet : +226 % et +158 %).
  - `bench/corpus` : 10/10, 10 lignes exactes, 0 fausse alerte.
- **Corrections sûres** (élément 5) : `tools/verifier-correction.mjs` (worktree séparé, tests avant/après,
  caractérisation, refus si invérifiable, retour arrière) et règles dans `corriger-mesurer.md` (601bfc9).
  Testé : bon patch accepté ; patch fautif, patch invérifiable et patch qui passe les tests mais change
  la sortie de caractérisation refusés.
- **Campagne open source** (élément 6) : clones aux commits épinglés par Codex (json-server v0.17.4
  `78ea713`, http-server v14.1.1 `af0ac3e`). Tests de référence : json-server 129/129 (jest) ;
  http-server 395 réussis, 1 ignoré (Windows), 0 échec avec la commande ci-dessous (les échecs de
  `test/304.test.js` venaient de la locale française, voir Décisions).
  Copies vérifiées : 31 fichiers json-server = fichiers suivis au SHA hors exclusions (pas de relance).
  La copie http-server contenait en plus `.nyc_output/` (restes de couverture, listés par Glob, non
  lus) : écart négligeable, pas de relance (quota) ; dossier supprimé.
  4 analyses mesurées (414971e) :
  - json-server : avec skill 58 546 tokens, 0,149 $, 40 s, 6 problèmes + 3 candidats ;
    sans skill 59 451 tokens, 0,161 $, 65 s, 21 problèmes ;
  - http-server : avec skill 58 575 tokens, 0,138 $, 27 s, 2 problèmes + 3 candidats ;
    sans skill 59 625 tokens, 0,157 $, 63 s, 13 problèmes.
  - Listes fusionnées à l'aveugle pour Codex : `docs/resultats/<projet>/trouvailles.md` (22 et 13
    trouvailles) ; `correspondance.md` à n'ouvrir qu'après le verdict.
- **Verdict de Codex et comparaison avec / sans skill** (78f2e35, `docs/resultats/<projet>/comparaison.md`) :
  - json-server : avec skill 6 VP, 0 FP (précision 100 %, rappel relatif 43 %) ; sans skill 14 VP, 3 FP,
    5 discutables (82 %, 100 %). Lignes des VP exactes : 3 sur 6 contre 3 sur 14.
  - http-server : avec skill 2 VP, 0 FP (100 %, 29 %) ; sans skill 7 VP, 4 FP, 2 discutables (64 %, 100 %).
  - Tokens équivalents : avec skill, 2,3 à 3,4 fois plus de tokens par vrai problème trouvé. Causes :
    fichiers non ouverts, candidats trop prudents (4 VP sur 6 candidats), J19 écarté à tort, problèmes
    hors catalogue. Les 3 lignes « fausses » de A sur json-server sont la première ligne d'appels chaînés.
- **Corrections json-server** (76e7aef, gains 1534894) : 3 patchs acceptés (129/129 tests, caractérisation
  identique). Gains mesurés avec le harnais de Codex, réponses identiques octet pour octet :
  `_embed` ×1,1 / ×4,0 / ×13,2, `_expand` ×1,6 / ×9,3 / ×26,3, suppression en cascade ×1,9 / ×9,8 / ×37,8
  (bases de 100 / 1 000 / 3 000 articles, 10 commentaires par article).
- **Skill v2** (c08bea3, empreinte `02adbef02cf1`) : corrections tirées du verdict (ouvrir tous les
  fichiers d'une petite cible et dire combien ; travail proportionnel aux données refait par requête =
  confirmé ; G6 motif constant dans la boucle ; ligne de l'appel coûteux sur des appels chaînés ;
  « Autre » hors catalogue ; nouveau G12 ressource non libérée ; compléments G3, G8, G11, W5).
  **Pas encore testé** : seulement sur données neuves (6b, musée), décision humaine.
- **Corrections http-server** (`docs/resultats/http-server/patches/README.md`) : 4 patchs acceptés
  (395 tests avant et après, caractérisation identique), 3 proposés. Gains mesurés avec le harnais de
  Codex, octets identiques :
  - date-formateur (raté par les deux analyses, trouvé en mesurant H9) : page de 5 000 fichiers
    1 194 → 203 ms (×5,9), pic RSS 447 → 150 Mo ;
  - prefixe-encodage (H4, v2 avec seuil de 1 Mio) : `HEAD` ×20,4, `Range` ×13,7, pic RSS 256-306 → 56 Mo ;
    `GET` complet de 50 Mo 16 % plus lent mais pic RSS 206 → 127 Mo ; petit fichier inchangé ;
  - flux-detruit (H5, v2) : 50 téléchargements interrompus laissaient 50 fichiers ouverts, 0 après.
    La v1 passait tous les tests mais n'agissait pas (`union` ne relaie pas `close`) : vue par la mesure ;
  - tri-collator (H9) : sans gain (V8 garde le collateur en cache), non proposé.
  - prefixe-encodage seul laisserait ouverts les gros fichiers texte interrompus : à proposer avec flux-detruit.
- `tools/verifier-correction.mjs` (a1b92d5) : en cas de refus, la jonction `node_modules` est retirée par
  `unlink` avant `git worktree remove` (le `rm` d'avant échouait sans bruit sous Node 24).
- **Skill v3 : apprentissage** (ce2fbd8, empreinte `247f7d4b4385`) : rubrique « Autres problèmes (hors
  catalogue) » dans le rapport ; étape 6 « Apprendre » : après chaque analyse, chaque problème hors
  catalogue est ajouté à `references/patterns-candidats.md` (non lu pendant l'analyse). Entrée au
  catalogue après revue adverse de Codex et accord humain seulement. Règle ajoutée à `AGENTS.md`.
  - Candidat C1 « retraits un par un dans un tableau » (json-server `plural.js:318`, hors liste de Codex).
  - Le hors-liste http-server (`show-dir/index.js:143`, `HEAD` qui construit la page) est déjà couvert par
    l'extension de G11 en v2 : pas de nouveau candidat.
  - Les ajouts de la v2 (G12, compléments G3, G6, G8, G11, W5) sont entrés au catalogue avant cette règle :
    listés dans `patterns-candidats.md` pour validation a posteriori.
  - Détection inchangée depuis la v2 (seuls la place des hors-catalogue dans le rapport et l'étape 6
    changent) : la v3 remplace la v2 pour les tests sur données neuves.
- **Validation a posteriori des ajouts de la v2** (82ccc02, empreinte `1bdc38b30a2d`) : Codex valide G12 et
  les extensions de G3, G6, G8, G11 (gardées) ; il refuse l'extension de W5 (retirée, texte de la v1).
  C1 accepté par Codex : en attente de l'accord humain pour entrer au catalogue (G13).
- **Revue adverse des corrections, premier tour** (Codex) : 16 remarques (9 json-server, 7 http-server), 15 acceptées, 1 rejetée
  (réponses dans les deux `patches/README.md`). Pour chaque remarque acceptée : cas reproduit d'abord
  (caractérisation ou mesure des abandons, en échec avec l'ancien patch), puis patch corrigé, vérifié et
  remesuré.
  - json-server : `embed-index` et `expand-index` fusionnés en `relations-index.patch` (ils ne
    s'appliquaient pas ensemble) ; index seulement à partir du 4ᵉ élément et sur des données sans
    accesseur ni proxy ; même garde pour `suppression-cascade`. Les 3 cas bloquants (accesseurs) sont
    dans la caractérisation. 129 tests avant et après, caractérisation identique.
  - http-server : `prefixe-encodage` et `flux-detruit` réunis en un seul lot, `encodage-et-flux.patch`,
    qui ferme aussi le flux d'une réponse `Range` et celui d'un client parti pendant le `stat` ;
    `date-formateur` garde le formateur le temps d'un rendu synchrone seulement (cas du Worker dont le
    fuseau change). Rejetée : la réouverture du fichier entre détection et envoi (le code d'origine n'est
    déjà pas cohérent en cas de modification concurrente, et l'éviter imposerait de relire tout le fichier).
  - Vérifiés : `relations-index` et `suppression-cascade` (129 tests avant et après, caractérisation
    identique), `encodage-et-flux` et `date-formateur` v2 (395 tests, caractérisation identique).
    Abandons du lot dans un arbre de travail (20 abandons) : 0 fichier ouvert dans les 4 cas, dont `Range`
    et client parti pendant le `stat` (20 avec l'ancien `flux-detruit`). **Pas encore remesurés** avec le
    harnais : les chiffres des fiches sont ceux des versions précédentes.
- **Passation** (4 décembre vers 3 h 15) : `HANDOFF.md` décrit l'état, la reprise et les priorités.

## Reste (voir `HANDOFF.md`, limite 08:01)
- Musée (`cibles/musee/`, à récupérer auprès du coéquipier) : analyse avec skill v3 et sans skill,
  corrections, gains, candidats reportés.
- Remesurer les 4 patchs corrigés (`lancer.mjs` des deux projets, `abandons.mjs` avec `--range` et
  `--retard-stat`, micro-mesures), puis second et dernier tour de revue de Codex ; au-delà, l'humain tranche.
- Arbitrage humain sur la remarque rejetée (réouverture du fichier dans `encodage-et-flux`).
- Accord humain sur C1 (entrée au catalogue sous G13, hors campagne de mesure).
- Rentabilité : `tools/rentabilite.mjs` (Codex) prêt ; `docs/resultats/gains.csv` généré par `tools/gains-csv.mjs` depuis les mesures des versions précédentes, à régénérer après la nouvelle mesure.
- `docs/restitution.md` avant 7 h ; dépôt du rendu par le chef d'équipe avant 08:01.
- Si le temps le permet : 6b (commits « perf » historiques) ; part de l'outil Skill dans le surcoût.

## Décisions
- Gravité sur 4 niveaux ; `+=` seul en JavaScript non signalé ; regex Python au plus Faible.
- `/greenskill-analyser` seul produit le rapport ; « réduis la consommation de… » corrige aussi.
- Mesures : Sonnet, effort `medium` ; `--restricted` impose de charger le skill en plugin
  (`/greenskill:greenskill-analyser`).
- Point de comparaison sans skill : prompt neutre qui demande les mêmes informations que le rapport du
  skill (l'analyse « sans skill » accidentelle à 42 581 tokens n'est plus la référence).
- Skill gelé pendant la campagne : aucune retouche d'après ses résultats sans validation sur des
  données neuves.
- Périmètre analysé : le code livré (json-server `src/` et `public/` ; http-server `bin/`, `lib/` et
  `public/`), sans tests, fixtures, code compilé, documentation ni verrou npm ; même copie pour les
  deux modes.
- Ligne : lue dans le champ de localisation du problème (exacte, approchée si plage ou liste, fausse).
- http-server : `npm test` (tap 14) plante sous Node 24 à cause du chargeur `esm` ; les tests passent
  par `TZ=UTC npx tap --no-coverage --no-esm -j1 --reporter=classic test/*.test.js` (`TZ=UTC` : la
  locale française met une apostrophe typographique dans `If-Modified-Since` ; `-j1` : conflit de port
  8001). `npm ci` refuse le verrou avec npm 11 (`fsevents` absent) : `npx -y npm@10 ci`.
- json-server : `npm test` ; un échec isolé dans `__tests__/cli` se relance avant de conclure.
- Skill v2 : testé seulement sur des données neuves (décision humaine) ; les résultats de la campagne
  restent ceux de la v1 (`1e6b6eb`, `7e4a9342f68b`).
- Comparaison : règles de décompte fixées avant le verdict, appliquées telles quelles (une ligne de la
  même instruction mais pas celle du verdict compte « fausse », avec une note).
- Une correction acceptée mais sans gain mesurable n'est pas proposée aux mainteneurs.
- Une correction acceptée par les tests doit encore être mesurée : les tests prouvent que le
  comportement ne change pas, pas que la correction agit (flux-detruit v1).
- Tests http-server de prefixe-encodage : agent HTTP sans keep-alive préchargé avant et après
  (`sans-keepalive.cjs`) : sinon `test/304.test.js` réutilise la connexion d'un sous-test précédent.
- Ne jamais supprimer à la main un worktree qui contient la jonction `node_modules` : retirer la jonction
  d'abord (comme le fait `verifier-correction`), sinon le contenu de la cible est effacé (arrivé à 1 h 27
  sur `cibles/http-server-avant`, restauré par robocopy depuis `cibles/http-server`, lu seulement).
- Ajouts de la v2 (G12, compléments G3, G6, G8, G11, W5) : gardés au catalogue pendant leur validation
  a posteriori par Codex (décision humaine) ; ceux qu'il refuse en sont retirés.
- Patterns candidats (décision humaine) : un hors-catalogue est enregistré à chaque analyse, n'entre au
  catalogue qu'après revue de Codex et accord humain, jamais pendant une campagne. Pendant une mesure
  (`claude -p` sans écriture), je reporte moi-même les candidats depuis le rapport. Le fichier des
  candidats cite des lignes de json-server et http-server : si 6b porte sur ces projets, l'exclure de
  la copie du skill mesurée.
