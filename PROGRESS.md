# Avancement

## Fait
- Skill `greenskill-analyser` créé (MVP points 1 à 3) :
  - `.claude/skills/greenskill-analyser/SKILL.md` : déclenchement, règles (aveugle, pas de faux
    positifs gratuits, comportement inchangé, gains mesurés), démarche en 6 étapes, échelle de
    gravité, modèle de rapport (problème, fichier:ligne, gravité, correction, gain attendu),
    protocole de mesure et tableau coût en tokens vs gain.
  - `references/patterns.md` : 18 patterns (11 généraux G1-G11, 7 web W1-W7), chacun avec
    ressource, langages, signaux Grep, critères de confirmation / d'exclusion, correction, mesure.

- Corpus `bench/corpus/` + `bench/answer-key.md` (Codex), commités.
- Skill v1 lancé à l'aveugle sur le corpus : 10/10 trouvés, 0 raté, 1 fausse alerte de gravité
  Faible (`subscriber-list.js:19`, `csv +=`). Écarts : `exhibition-grid.js:20` trouvé mais classé
  Faible (W1) ; `export-jobs.js` signalé ligne 36 au lieu de 37.
- Relecture adverse du skill par Codex : aucun bloquant, 5 remarques importantes, toutes
  acceptées et corrigées (skill v2) :
  - W3 : la promesse rejetée est retirée du cache (nouvel essai possible) ; partage limité aux
    lectures `GET` identiques pour tous, jamais de cache par URL seule de réponses personnalisées.
  - G7 : une seule chaîne de planification, état de l'onglet relu après chaque chargement,
    une erreur réseau n'arrête plus le rafraîchissement.
  - W1 : l'exemple fait un ajout groupé (`insertAdjacentHTML("beforeend", …)`) au lieu de
    `replaceChildren`, qui effaçait le contenu existant.
  - G6 : les regex JavaScript `g` / `y` ne sont plus sorties de la boucle (`lastIndex` partagé).
  - SKILL.md : les soupçons vont dans « Candidats non confirmés », hors tableau et hors décompte ;
    Faible = problème confirmé à faible impact.
- 3 améliorations issues du score sur le corpus :
  - W1 : critère de gravité (insertions répétées dans un nœud déjà affiché = vrai problème,
    Critique pour `innerHTML +=` non borné, Élevée sinon, jamais Faible).
  - G1 : concaténation + retraitement de la chaîne entière dans la même boucle = un seul
    problème G1 (pas de G4 en plus) ; `+=` seul en JavaScript n'est plus signalé.
  - Règle de ligne : citer l'instruction coûteuse, jamais l'en-tête de la boucle.
- Exemples G6 et W3 vérifiés avec Node (`lastIndex`, nouvel essai après panne).
- Skill v2 lancé à l'aveugle sur `bench/corpus2/` : 8/8 trouvés, 0 raté, 0 fausse alerte,
  8/8 lignes exactes ; gravité concordante 5/8 (rapport et score dans `docs/resultats/`).
- 3 corrections de gravité issues de ce score (acceptées par l'humain) :
  - W4 : Élevée si un écouteur s'ajoute à chaque interaction sur une cible durable.
  - G4 : Élevée si le calcul répété est proportionnel aux données (ex. sérialisation par destinataire).
  - G8 : copie d'accumulateur = O(n²) ; objet recréé sur une collection petite et bornée → Faible.
- Plan de fin de nuit validé et ajusté (`docs/plan.md`, AGENTS.md : MVP, décisions, table
  « Qui écrit quoi »).
- Élément 1 du plan : `tools/mesure-tokens.mjs` (analyse `claude -p` à l'aveugle dans un dossier
  temporaire, `--restricted`, skill chargé en plugin, tokens séparés neufs / cache / sortie).
  3 analyses de `bench/corpus2` (Sonnet, effort medium) : 8, 8, 7 trouvés, 0 fausse alerte ;
  médiane 80 141 tokens (écart 0,6 %), 40 s, 0,18 $ en équivalent API. Sans skill : 42 581 tokens,
  8 problèmes cités en revue libre. Détail : `docs/resultats/tokens/README.md`.

## Reste
- Suivre `docs/plan.md` : élément 5 (corrections sûres) puis campagne json-server et
  http-server dès la présélection de Codex ; ensuite commits « perf » historiques.
- Codex : présélection des projets, harnais de mesure minimal (`tools/bench/`).
- À valider par l'humain : règle G5 « médias, enregistrements et fichiers fournis par
  l'utilisateur = taille non bornée » (la 3e analyse a mis `recording-transfer.js:6` en candidat).
- Copier le code du musée dans `cibles/musee/`, l'analyser, proposer les corrections, mesurer.
- Rédiger `docs/restitution.md`.

## Décisions
- 4 patterns ajoutés aux 14 exigés : G9 recherche linéaire répétée, G10 E/S synchrones
  bloquantes, G11 données chargées en trop, W7 événements haute fréquence non limités.
- Gravité sur 4 niveaux : Critique / Élevée / Moyenne / Faible.
- Les regex Python (`re.*`) sont classées Faible : le moteur les met en cache.
- La concaténation `+=` seule en JavaScript n'est pas signalée (les moteurs l'optimisent) ;
  elle l'est sous G1 seulement si la chaîne est retraitée en entier à chaque tour.
- Les 5 remarques de la relecture adverse de Codex sont acceptées (décision humaine).
- `/greenskill-analyser` seul produit le rapport ; « réduis la consommation de… » produit aussi les corrections.
- Mesure des tokens : `--restricted` garantit l'aveugle mais ignore les skills de projet ; le skill
  est donc chargé en plugin (`/greenskill:greenskill-analyser`, mêmes fichiers).
- Modèle des mesures : `sonnet` par défaut pour ménager le quota Pro (choix de Claude, à confirmer).
