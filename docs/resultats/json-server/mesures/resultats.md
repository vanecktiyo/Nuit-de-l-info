| Correction | Requête | Base | Mesures × requêtes | Avant (ms/requête) | Après (ms/requête) | Facteur | Pic RSS (Mo) | Octets de réponse |
|---|---|---|---|---|---|---|---|---|
| embed-index | GET /posts?_embed=comments | petit | 3 × 30 | 27.6 | 25.5 | ×1.1 | 74 → 73 | identiques |
| expand-index | GET /comments?_expand=post | petit | 3 × 30 | 49.5 | 31.0 | ×1.6 | 74 → 76 | identiques |
| suppression-cascade | DELETE /posts/1 | petit | 5 × 1 | 91.4 | 48.3 | ×1.9 | 66 → 65 | identiques |
| embed-index | GET /posts?_embed=comments | moyen | 3 × 10 | 211.8 | 52.8 | ×4.0 | 80 → 84 | identiques |
| expand-index | GET /comments?_expand=post | moyen | 3 × 10 | 1109.5 | 119.5 | ×9.3 | 105 → 103 | identiques |
| suppression-cascade | DELETE /posts/1 | moyen | 5 × 1 | 1437.6 | 147.3 | ×9.8 | 75 → 71 | identiques |
| embed-index | GET /posts?_embed=comments | grand | 3 × 3 | 1650.1 | 124.9 | ×13.2 | 86 → 92 | identiques |
| expand-index | GET /comments?_expand=post | grand | 3 × 3 | 8869.7 | 337.5 | ×26.3 | 115 → 115 | identiques |
| suppression-cascade | DELETE /posts/1 | grand | 5 × 1 | 9256.9 | 244.9 | ×37.8 | 78 → 77 | identiques |
