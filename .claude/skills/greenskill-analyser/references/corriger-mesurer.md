# Corriger et mesurer

À lire seulement si une correction est demandée : « réduis la consommation de… » demande une
correction ; `/greenskill-analyser` seul demande le rapport (propose ensuite de corriger).
Lis aussi, dans le même tour, la fiche `patterns/<ID>.md` de chaque pattern à corriger : elle
donne les précautions propres à sa correction.

## Corriger
- Corrige par ordre de gravité, un pattern à la fois, avec la plus petite modification possible.
- Après chaque correction, vérifie le comportement : lance les tests existants, ou compare
  la sortie avant/après sur une même entrée.
- Si une correction est risquée (concurrence, ordre des effets, API publique modifiée),
  ne l'applique pas : laisse-la en proposition dans le rapport.
- Code d'un tiers (`cibles/…`) : corrige la copie locale ou produis un patch, ne pousse jamais
  rien vers le dépôt d'origine.

## Mesurer le gain
Pour chaque correction appliquée de gravité Moyenne ou plus, mesure avant et après dans les
mêmes conditions (même machine, mêmes données, plusieurs exécutions, médiane) :

| Ressource | Outils |
|---|---|
| Temps CPU | `hyperfine`, `performance.now()` (JS), `timeit` (Python), `Stopwatch` (C#), JMH (Java) |
| Mémoire | `process.memoryUsage()` (Node), `tracemalloc` (Python), `/usr/bin/time -v`, onglet Memory des DevTools |
| Réseau / E-S | Nombre de requêtes et octets transférés (onglet Network), nombre d'appels comptés par instrumentation |
| Poids de page | Taille du build (`du -b dist/`), Lighthouse, poids des images |

Écris un petit script de mesure reproductible plutôt que de mesurer à la main, et garde-le
à côté des résultats.

Ajoute au rapport une section :

```markdown
## Coût de l'analyse vs gain mesuré
| Correction | Mesure avant | Mesure après | Gain | Méthode |
|---|---|---|---|---|

Coût de l'analyse : <tokens d'entrée + de sortie> tokens (relevé avec /cost ou les compteurs d'usage).
Lecture : <en une ou deux phrases, le gain justifie-t-il le coût, et à partir de combien
d'exécutions du code corrigé>.
```

Si tu ne peux pas lire le nombre de tokens toi-même, écris « à compléter (relevé /cost) » :
ne l'estime jamais.
