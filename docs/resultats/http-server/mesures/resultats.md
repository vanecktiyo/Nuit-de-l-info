| Correction | Requête | Mesures × requêtes | Avant (ms/requête) | Après (ms/requête) | Facteur | Pic RSS (Mo) | Octets de réponse |
|---|---|---|---|---|---|---|---|
| prefixe-encodage | GET /grand.txt | 3 × 10 | 286.59 | 332.90 | ×0.86 | 206 → 127 | identiques |
| prefixe-encodage | HEAD /grand.txt | 3 × 30 | 35.77 | 1.75 | ×20.39 | 256 → 56 | identiques |
| prefixe-encodage | GET /grand.txt (Range: bytes=0-99) | 3 × 30 | 34.09 | 2.48 | ×13.73 | 306 → 57 | identiques |
| prefixe-encodage | GET /petit.html | 3 × 30 | 2.27 | 2.10 | ×1.08 | 57 → 57 | identiques |
| tri-collator | GET /noms/ | 3 × 10 | 1093.93 | 1154.34 | ×0.95 | 439 → 448 | identiques |
| date-formateur | GET /noms/ | 3 × 10 | 1193.97 | 203.26 | ×5.87 | 447 → 150 | identiques |
