# Nuit de l'Info 2026 : Musée des réussites de l'Humanité + défi GreenSkill

Ce fichier contient les règles communes à tous les agents (Claude Code et Codex).
Lis-le en entier au début de chaque session.

## Documents de référence : dossier sujet/
- Le sujet national (PDF) se trouve dans le dossier `sujet/`.
- Le même dossier contient les images (captures d'écran) de l'énoncé du défi GreenSkill.
- En cas de doute sur une exigence, relis ces documents avant de décider. Ils font foi.
- Ne modifie jamais le contenu de `sujet/`.

## Deux projets liés
1. **Sujet national** : le site web du musée (projet principal).
2. **Défi GreenSkill** (Salvia Développement) : un skill Claude qui détecte et corrige
   le code qui surconsomme des ressources. Il doit être appliqué au code du musée.

---

## 1. Sujet national : Musée des réussites de l'Humanité (2006-2046)
Un site web qui présente les inventions, découvertes, innovations et aventures humaines
de 2006 à 2046 : réelles jusqu'à 2026, imaginées de 2026 à 2046.
Le musée est ouvert à toutes et tous : l'accessibilité est obligatoire.
Ton : inspirant, donner envie de construire l'avenir.

### MVP musée (rien d'autre sans validation humaine)
1. Hall d'accueil : présentation du musée + plan des salles
2. 4 salles thématiques (ex. Santé, Climat & énergie, Espace, Société & numérique)
3. Fiche par œuvre : titre, année, auteurs, histoire courte, image légère + texte alternatif
4. Visite guidée : parcours pas à pas (précédent / suivant) à travers 8 à 10 œuvres clés
5. Exposition éphémère : une salle mise en avant, qui change selon la date
6. Accessibilité : navigation au clavier, contrastes suffisants, textes alternatifs,
   taille de texte réglable, structure de titres correcte

### Stack
- HTML / CSS / JavaScript avec Vite, sans framework (site léger, cohérent avec l'éco-conception).
- Données dans `data/collections.json`. Pas de backend.
- Images compressées (WebP), dimensions fixées, chargement différé (`loading="lazy"`).
- Lancer : `npm run dev` · Builder : `npm run build`

### Contrat d'interface : data/collections.json
```json
{
  "salles": [ { "id": "", "nom": "", "description": "" } ],
  "oeuvres": [ { "id": "", "salleId": "", "titre": "", "annee": 2006, "auteurs": "",
                 "resume": "", "histoire": "", "image": "", "alt": "", "futur": false } ],
  "visiteGuidee": [ "idOeuvre" ],
  "expoEphemere": { "salleId": "", "titre": "", "du": "AAAA-MM-JJ", "au": "AAAA-MM-JJ" }
}
```
Toute modification de ce contrat doit être validée par l'humain et notée dans « Décisions tranchées ».

---

## 2. Défi GreenSkill (thème : éco-conception)
Livrer un skill Claude `greenskill-analyser` qui détecte et corrige les structures de code
qui surconsomment des ressources (mémoire, CPU, entrées/sorties, réseau).
- Il s'active avec `/greenskill-analyser` ou quand on demande « réduis la consommation de [code] ».
- Il doit être appliqué au code du musée (sujet national).
- Il doit être démontré sur 1 ou 2 projets open source.
- La restitution montre les problèmes détectés et compare le coût en tokens de l'analyse
  au gain mesuré sur la consommation du code.

### MVP skill
1. `.claude/skills/greenskill-analyser/SKILL.md`
   + `references/patterns.md` (pour chaque pattern : détection, correction, langages concernés)
2. Au moins 12 patterns, dont :
   - général : concaténation de chaînes en boucle, appels réseau/BDD en boucle (N+1),
     lectures de fichier répétées, calculs invariants dans une boucle, fichier chargé en entier
     au lieu d'être lu en flux, regex recompilées, polling actif, objets créés inutilement en boucle
   - web : manipulations du DOM dans une boucle, images trop lourdes ou non dimensionnées,
     `fetch` répétés pour les mêmes données, écouteurs d'événements jamais retirés,
     données rechargées à chaque page, bundles JS inutilement gros
3. Corpus de test : `bench/corpus/` (code piégé) + `bench/answer-key.md` (écrit par Codex)
4. Mesures : coût en tokens d'une analyse vs gain mesuré (temps, mémoire, poids de page) avant/après
5. Restitution : `docs/restitution.md`

### Checklist de restitution GreenSkill
- [ ] Skill appelable par /greenskill-analyser et par « réduis la consommation de… »
- [ ] Appliqué au code du musée : problèmes détectés, corrigés, mesurés
- [ ] Démo sur 1-2 projets open source
- [ ] Tableau : coût en tokens de l'analyse vs gain mesuré
- [ ] Score de détection sur le corpus (trouvés / ratés / faux positifs)
- [ ] Rendu déposé par le chef d'équipe

---

## Rôles
- **Claude** : le site du musée (pages, navigation, accessibilité), puis le skill GreenSkill.
- **Codex (GPT)** : le contenu (`data/collections.json`, environ 30 œuvres), le corpus de test
  du skill, les relectures (`/codex:review`) et la contestation des choix (`/codex:adversarial-review`).
- **Humain** : découpe les tâches, arbitre les désaccords, valide et commit.
- Claude et Codex travaillent sur des fichiers différents. Seul le contrat d'interface les relie.

## Règles de travail
- Une tâche = un petit changement + un commit. Ne pas toucher aux fichiers hors de la tâche.
- Aucune nouvelle dépendance ni fonctionnalité hors MVP sans validation humaine.
- Aucun secret (clé API, mot de passe) dans le code.
- Ne jamais lire `bench/answer-key.md` avant d'avoir fini une analyse (évaluation à l'aveugle).
- Une correction ne doit pas changer le comportement : vérifier avant/après.
- Chaque gain annoncé vient d'une mesure, jamais d'une estimation.
- Relecture : au plus 5 problèmes réels, classés bloquant / important / mineur, avec fichier,
  ligne et raison. Si rien n'est bloquant, le dire au lieu d'inventer des problèmes.
- Remarques reçues : accepter ou rejeter chacune en une phrase, corriger seulement les acceptées.
- Deux tours de relecture au maximum par tâche ; au-delà, l'humain tranche.
- « Fini » = ça build, la page s'affiche, le comportement attendu est vérifié.
- En fin de tâche, mettre à jour `PROGRESS.md` (Fait / Reste / Décisions).

## Échéances
- Fin du développement au lever du soleil (vendredi 4 décembre, 08h01).
- Le site doit être déposé sur le « site pérenne » et visitable par le jury.
- Viser une première version en ligne vers 2-3 h du matin, puis améliorer.

## Décisions tranchées (ne pas rouvrir)
- Stack : HTML/CSS/JS + Vite, sans framework, sans backend.
