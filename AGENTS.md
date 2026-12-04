# Nuit de l'Info 2026 : défi GreenSkill (Salvia Développement)

Ce fichier contient les règles communes à tous les agents (Claude Code et Codex).
Lis-le en entier au début de chaque session.

## Contexte
- L'équipe répond au sujet national n°1 : « Musée des réussites de l'Humanité (2006-2046) ».
- **Le site du musée est développé par un autre membre de l'équipe. Ce n'est pas notre travail ici.**
- Notre travail : le **défi GreenSkill**, un skill Claude qui détecte et corrige le code
  qui surconsomme des ressources. Ce skill doit ensuite être appliqué au code du musée.

## Documents de référence : dossier sujet/
- Le sujet national (PDF) et les images de l'énoncé du défi GreenSkill sont dans `sujet/`.
- En cas de doute sur une exigence, relis ces documents. Ils font foi.
- Ne modifie jamais le contenu de `sujet/`.

## Le défi GreenSkill (thème : éco-conception)
Livrer un skill Claude `greenskill-analyser` qui détecte et corrige les structures de code
qui surconsomment des ressources (mémoire, CPU, entrées/sorties, réseau).
- Il s'active avec `/greenskill-analyser` ou quand on demande « réduis la consommation de [code] ».
- Il doit être appliqué au code du musée (sujet national).
- Il doit être démontré sur 1 ou 2 projets open source.
- La restitution montre les problèmes détectés et compare le coût en tokens de l'analyse
  au gain mesuré sur la consommation du code.

## MVP (rien d'autre sans validation humaine)
1. `.claude/skills/greenskill-analyser/SKILL.md` + catalogue des patterns dans `references/`
   (pour chaque pattern : détection, correction, langages concernés). Skill sobre : il ne charge
   que les sections du catalogue utiles à la cible.
2. Au moins 12 patterns, dont :
   - général : concaténation de chaînes en boucle, appels réseau/BDD en boucle (N+1),
     lectures de fichier répétées, calculs invariants dans une boucle, fichier chargé en entier
     au lieu d'être lu en flux, regex recompilées, polling actif, objets créés inutilement en boucle
   - web (le musée est un site web) : manipulations du DOM dans une boucle, images trop lourdes
     ou non dimensionnées, `fetch` répétés pour les mêmes données, écouteurs d'événements jamais
     retirés, données rechargées à chaque page, bundles JS inutilement gros
3. Le skill produit un rapport : problème, fichier, ligne, gravité, correction proposée, gain attendu.
4. Corpus de test : `bench/corpus/` (code piégé) + `bench/answer-key.md` (écrit par Codex)
5. Mesures : coût en tokens d'une analyse avec et sans skill (`tools/mesure-tokens.mjs`,
   `claude -p` en JSON) vs gain mesuré avant/après (`tools/bench/` : temps, mémoire, requêtes d'abord)
6. Corrections sûres : tests avant/après obligatoires ; refus de corriger si le comportement
   ne peut pas être vérifié
7. Campagne open source : json-server et http-server dans `cibles/`, chacun analysé avec et sans
   skill (preuve principale : trouvés / ratés / fausses alertes, précision des lignes, tokens),
   puis rejeu à l'aveugle de commits « perf » historiques (`bench/historique/`)
8. Restitution : `docs/restitution.md`

Le détail, les priorités (indispensable / important / conditionnel / bonus) et la répartition
des fichiers entre agents sont dans `docs/plan.md`.

## Code du musée
- Le code du musée appartient à notre coéquipier. Il est copié dans `cibles/musee/` pour l'analyse.
- Ne pousse jamais de modification dans son dépôt : on lui propose les corrections,
  c'est lui qui les intègre.
- Les projets open source analysés vont dans `cibles/<nom-du-projet>/`.

## Rôles
- **Claude** : écrit et améliore le skill, l'applique aux cibles, propose les corrections.
- **Codex (GPT)** : écrit le corpus de test et la liste des réponses (évaluation à l'aveugle),
  relit le skill (`/codex:review`), conteste les corrections (`/codex:adversarial-review`).
- **Humain** : découpe les tâches, arbitre les désaccords, valide et commit.

## Règles de travail
- Une tâche = un petit changement + un commit. Ne pas toucher aux fichiers hors de la tâche.
- Ne jamais lire `bench/answer-key.md` avant d'avoir fini une analyse (évaluation à l'aveugle).
- Une correction ne doit pas changer le comportement : vérifier avant/après.
- Chaque gain annoncé vient d'une mesure, jamais d'une estimation.
- Relecture : au plus 5 problèmes réels, classés bloquant / important / mineur, avec fichier,
  ligne et raison. Si rien n'est bloquant, le dire au lieu d'inventer des problèmes.
- Remarques reçues : accepter ou rejeter chacune en une phrase, corriger seulement les acceptées.
- Deux tours de relecture au maximum par tâche ; au-delà, l'humain tranche.
- Aucun secret (clé API, mot de passe) dans le code.
- En fin de tâche, mettre à jour son fichier d'avancement (Fait / Reste / Décisions) :
  `PROGRESS.md` pour Claude, `PROGRESS-codex.md` pour Codex.

## Checklist de restitution
- [ ] Skill appelable par /greenskill-analyser et par « réduis la consommation de… »
- [ ] Score de détection sur le corpus (trouvés / ratés / faux positifs)
- [ ] Appliqué au code du musée : problèmes détectés, corrections proposées, gains mesurés
- [ ] Démo sur 1-2 projets open source
- [ ] Tableau : coût en tokens de l'analyse vs gain mesuré
- [ ] Rendu déposé par le chef d'équipe

## Échéances
- Fin du développement au lever du soleil (vendredi 4 décembre, 08h01).
- Skill fonctionnel sur le corpus vers 1 h, appliqué au musée vers 3-4 h, restitution rédigée avant 7 h.

## Décisions tranchées (ne pas rouvrir)
- On ne développe pas le site du musée : on l'analyse.
- Chaque agent n'écrit que dans ses propres fichiers (table « Qui écrit quoi » de `docs/plan.md`) :
  Claude et Codex ne modifient jamais le même fichier.
- Quotas (abonnement Pro) : par cible, une analyse avec skill et une sans skill (mêmes modèle,
  effort et options), sans répétition ; la variabilité est mesurée sur `bench/corpus2` seulement
  (3 exécutions). Mesures en effort normal (`medium`), jamais `max`.
- Preuve principale : sur chaque projet open source, comparaison avec / sans skill (trouvés /
  ratés / fausses alertes jugés à l'aveugle par Codex, précision des lignes, tokens).
- Projets open source : json-server et http-server. docsify est un bonus.
- Le rejeu de commits « perf » historiques est Important : il passe juste après le socle.
- Skill sobre indispensable : il ne charge que les sections du catalogue utiles à la cible, pour
  réduire nettement le surcoût mesuré (+88 % sur `bench/corpus2`). Le pré-filtre sans IA vient
  en plus, seulement si le temps le permet (point d'étape à 3 h 30).
- Un fichier lu en entier dont la taille n'est pas bornée (média, enregistrement, export, journal,
  fichier fourni par l'utilisateur) est signalé (G5), pas mis en candidat faute de connaître sa taille.
- Scripts de mesure : version minimale d'abord (temps, mémoire, requêtes), le reste ensuite.
- Le skill apprend de chaque code analysé : le rapport a une rubrique « Autres problèmes (hors
  catalogue) », et à la fin de chaque analyse chaque problème hors catalogue est ajouté à
  `references/patterns-candidats.md` (description, exemple avant/après, projet et fichier:ligne, date).
  Un candidat n'entre au catalogue (avec un code G13, W8…) qu'après revue adverse de Codex
  (`/codex:adversarial-review`) puis accord humain. Chaque ajout est court (une détection, une
  correction, un exemple) et ne doublonne pas un pattern existant. Le skill n'est jamais modifié
  pendant une campagne de mesure : les ajouts s'appliquent à l'analyse suivante.
