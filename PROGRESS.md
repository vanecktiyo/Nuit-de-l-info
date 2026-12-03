# Avancement

## Fait
- Skill `greenskill-analyser` créé (MVP points 1 à 3) :
  - `.claude/skills/greenskill-analyser/SKILL.md` : déclenchement, règles (aveugle, pas de faux
    positifs gratuits, comportement inchangé, gains mesurés), démarche en 6 étapes, échelle de
    gravité, modèle de rapport (problème, fichier:ligne, gravité, correction, gain attendu),
    protocole de mesure et tableau coût en tokens vs gain.
  - `references/patterns.md` : 18 patterns (11 généraux G1-G11, 7 web W1-W7), chacun avec
    ressource, langages, signaux Grep, critères de confirmation / d'exclusion, correction, mesure.

## Reste
- Corpus `bench/corpus/` + `bench/answer-key.md` (Codex).
- Lancer le skill sur le corpus à l'aveugle, puis calculer le score (trouvés / ratés / faux positifs).
- Relecture du skill par Codex (`/codex:review`) : la commande n'est pas installée dans la session Claude Code.
- Copier le code du musée dans `cibles/musee/`, l'analyser, proposer les corrections, mesurer.
- Choisir et analyser 1-2 projets open source (`cibles/<nom>/`).
- Rédiger `docs/restitution.md`.

## Décisions
- 4 patterns ajoutés aux 14 exigés : G9 recherche linéaire répétée, G10 E/S synchrones
  bloquantes, G11 données chargées en trop, W7 événements haute fréquence non limités.
- Gravité sur 4 niveaux : Critique / Élevée / Moyenne / Faible.
- La concaténation `+=` en JavaScript et les regex Python (`re.*`) sont classées Faible :
  les moteurs les optimisent déjà. Cela évite des faux positifs.
- `/greenskill-analyser` seul produit le rapport ; « réduis la consommation de… » produit aussi les corrections.
