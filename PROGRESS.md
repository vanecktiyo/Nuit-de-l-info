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
  http-server 389 réussis, 1 en attente, 7 échecs, tous dans `test/304.test.js`.
  4 analyses mesurées (414971e) :
  - json-server : avec skill 58 546 tokens, 0,149 $, 40 s, 6 problèmes + 3 candidats ;
    sans skill 59 451 tokens, 0,161 $, 65 s, 21 problèmes ;
  - http-server : avec skill 58 575 tokens, 0,138 $, 27 s, 2 problèmes + 3 candidats ;
    sans skill 59 625 tokens, 0,157 $, 63 s, 13 problèmes.
  - Listes fusionnées à l'aveugle pour Codex : `docs/resultats/<projet>/trouvailles.md` (22 et 13
    trouvailles) ; `correspondance.md` à n'ouvrir qu'après le verdict.

## Reste
- Verdict de Codex (`revue-codex.md`), puis `comparaison.md` par projet (trouvés / ratés / fausses
  alertes, précision, rappel relatif, lignes, tokens).
- 2 à 4 corrections sûres par projet, choisies parmi les vrais positifs du verdict, vérifiées par
  `verifier-correction`, mesurées avec le harnais de Codex (`tools/bench/`, pas encore livré).
- 6b : commits « perf » historiques (Codex les choisit), analyse avec et sans skill.
- Constat à arbitrer : sur les deux projets, le skill a lu moins de fichiers que sa règle ne l'exige
  (7 au lieu de tous pour http-server, en annonçant « 15 fichiers lus » ; 12 pour json-server).
  Plusieurs trouvailles du mode sans skill sont dans ces fichiers non lus. Correction possible du
  skill, à valider sur des données neuves (6b, musée), pas sur la campagne.
- Mesurer la part de la définition de l'outil Skill dans le surcoût restant (1 analyse).
- Musée (`cibles/musee/`), `docs/restitution.md`.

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
  par `npx tap --no-esm --no-coverage --reporter=spec test/*.test.js`. `npm ci` refuse le verrou
  (entrée `fsevents` absente, npm 11) : on garde les `node_modules` installés à 23 h 09.
