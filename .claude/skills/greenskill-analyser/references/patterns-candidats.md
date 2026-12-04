# Patterns candidats

Gaspillages vus sur du code réel qui n'entrent dans aucun pattern du catalogue. Ce fichier n'est
jamais lu pendant une analyse : on y ajoute à la fin, après le rapport.

- **Entrée** : courte (une détection, une correction, un exemple), sans doublonner un pattern existant
  ni un candidat déjà listé (sinon, ajouter seulement la nouvelle occurrence sous « Vu »).
- **Validation** : revue adverse par Codex (`/codex:adversarial-review`), puis accord humain. Le
  candidat entre alors au catalogue de `SKILL.md` avec le premier code libre (G13, W8…) et une fiche
  `patterns/<ID>.md`. Avant : il reste ici, statut « en attente ».
- **Jamais pendant une campagne de mesure** : un candidat validé s'applique à l'analyse suivante.

## En attente

### C1. Retraits un par un dans un tableau
- **Détection** : `splice`, `removeById`, `remove(x)` (Python `list.remove`, C# `List.Remove`) appelé
  dans une boucle sur une collection non bornée : chaque retrait cherche l'élément puis décale la
  suite du tableau, O(n) par retrait, O(n × k) au total. Proche de G9 pour la recherche, mais le coût
  du décalage reste même si l'élément est trouvé par index.
- **Correction** : marquer les éléments à retirer (`Set` d'identifiants), puis une seule passe de
  filtrage qui garde l'ordre des autres ; un même élément listé deux fois n'est retiré qu'une fois.
- **Exemple** :
  ```js
  // Avant : une recherche et un décalage par élément retiré
  for (const id of aRetirer) {
    const i = liste.findIndex((d) => d.id === id)
    if (i !== -1) liste.splice(i, 1)
  }
  // Après (identifiants uniques) : une seule passe
  const ids = new Set(aRetirer)
  liste = liste.filter((d) => !ids.has(d.id))
  ```
  Si `liste` est partagée (référence gardée ailleurs), la modifier en place au lieu de la remplacer.
- **Vu** : json-server 0.17.4, `src/server/router/plural.js:318` (cascade de suppression après
  `getRemovable`), hors liste de la revue à l'aveugle de Codex, 2026-12-04. Raté par les deux analyses.
- **Statut** : en attente de la revue Codex.

## Ajouts de la v2 entrés au catalogue avant cette règle

Faits en v2 (commit c08bea3) à partir des ratés de la campagne, sans revue adverse ni accord humain.
À valider a posteriori de la même façon ; s'ils sont refusés, ils sortent du catalogue.

| Ajout au catalogue | Ratés qui l'ont motivé | Statut |
|---|---|---|
| G12 Ressource non libérée (nouveau pattern, fiche et signaux) | http-server H5, `lib/core/index.js:337` | en attente |
| G11 : corps calculé pour une réponse sans corps (`HEAD`, 304) | http-server, hors liste de Codex, `lib/core/show-dir/index.js:143` | en attente |
| G3 : même `stat` / `readdir` refait dans une requête | http-server H6, `lib/core/show-dir/index.js:44` | en attente |
| W5 : réponse générée renvoyée en entier sans `ETag` / 304 | http-server H7, `lib/core/show-dir/index.js:139` | en attente |
| G8 : copie profonde de données non modifiées | json-server J21, `src/server/router/plural.js:221` | en attente |
| G6 : motif constant venu de la requête ou d'un paramètre | json-server J19, `src/server/router/plural.js:146` | en attente |
