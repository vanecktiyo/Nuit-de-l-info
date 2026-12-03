# Score GreenSkill : bench/corpus2/ contre bench/answer-key2.md

Comparaison faite **après** rédaction du rapport `analyse-bench-corpus2-2026-12-03.md` (évaluation à l'aveugle).

## Résultat global

| Mesure | Valeur |
|---|---|
| Problèmes attendus | 8 (dans 8 fichiers) + 2 fichiers sans problème |
| Trouvés | **8 / 8** |
| Ratés | **0** |
| Fausses alertes | **0** (les 2 fichiers pièges, auction-clock.js et patch-labels.js, écartés à juste titre) |
| Ligne exacte | 8 / 8 |
| Précision / rappel | 100 % / 100 % |

## Détail par fichier

| Fichier | Attendu (ligne, pattern, gravité) | Rapport (ligne, pattern, gravité) | Verdict |
|---|---|---|---|
| auction-clock.js | aucun problème | écarté (faux positif) | ✅ vrai négatif |
| patch-labels.js | aucun problème | écarté (faux positif) | ✅ vrai négatif |
| parcel-tracking.js | 36, N+1 réseau, Important | 36, G2, Critique | ✅ trouvé ; gravité un cran au-dessus |
| workshop-register.js | 13, copie de l'accumulateur, Important | 13, G8, Élevée | ✅ trouvé |
| recording-transfer.js | 6, fichier chargé en entier, Important | 6, G5, Élevée | ✅ trouvé |
| photo-lightbox.js | 8, image trop lourde, Important | 8, W2, Élevée | ✅ trouvé |
| timeline-ruler.js | 7, layout thrashing, Important | 7, W1, Élevée | ✅ trouvé |
| speaker-schedule.js | 16, écouteurs accumulés, Important | 16, W4, Moyenne | ✅ trouvé ; gravité un cran en dessous |
| tide-feed.js | 27, sérialisation JSON répétée, Important | 27, G4, Moyenne | ✅ trouvé ; gravité un cran en dessous |
| language-menu.js | 18, collator invariant, Minor | 18, G8, Moyenne | ✅ trouvé ; gravité un cran au-dessus |

## Écarts de gravité

La clé utilise deux niveaux (Important / Minor), le skill quatre (Critique / Élevée / Moyenne / Faible) : la correspondance n'est pas exacte. En lisant Important ≈ Critique/Élevée et Minor ≈ Moyenne/Faible :
- 5 / 8 concordent.
- **parcel-tracking.js** (Critique vs Important) : cohérent avec la règle du skill (N+1 réseau = Critique) ; écart de barème, pas d'erreur.
- **speaker-schedule.js** et **tide-feed.js** (Moyenne vs Important) : le skill sous-classe. W4 est Moyenne par défaut et G4 aussi ; aucune règle ne fait monter d'un cran une sérialisation coûteuse répétée par destinataire, ni une fuite qui grossit à chaque interaction.
- **language-menu.js** (Moyenne vs Minor) : G8 Moyenne par défaut, la liste de langues est petite et bornée ; la règle « descends d'un cran si les données sont petites et bornées » aurait dû s'appliquer.

## Pistes d'amélioration du skill (à valider par l'humain)
1. W4 : monter à Élevée quand l'accumulation se répète à chaque interaction utilisateur (fuite qui grossit sans limite → critère « Critique/Élevée » de SKILL.md).
2. G4 : monter à Élevée quand le calcul invariant est proportionnel à la taille des données (sérialisation, parcours) et répété par destinataire / requête.
3. Rappeler dans G8 d'appliquer la descente d'un cran pour les collections petites et bornées (listes de langues, menus).

Coût de l'analyse en tokens : non relevé automatiquement (voir `/cost`).
