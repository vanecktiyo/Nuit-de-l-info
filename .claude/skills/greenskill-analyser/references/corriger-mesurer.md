# Corriger et mesurer

À lire seulement si une correction est demandée : « réduis la consommation de… » demande une
correction ; `/greenskill-analyser` seul demande le rapport (propose ensuite de corriger).
Lis aussi, dans le même tour, la fiche `patterns/<ID>.md` de chaque pattern à corriger : elle
donne les précautions propres à sa correction.

## Corriger sans changer le comportement
Une correction n'est appliquée que si son comportement est vérifié avant et après. Sinon, elle reste
« proposée, non appliquée » dans le rapport, avec la raison.
1. **Référence** : avant toute modification, lance les tests du projet et note le résultat (réussis,
   échoués). Un test déjà en échec est noté, pas imputé à la correction.
2. **Couverture** : désigne le test existant qui exécute le code touché. S'il n'y en a pas, écris un
   test de caractérisation : un script qui reçoit la racine du code en argument, l'exécute sur des
   entrées fixes et écrit une sortie déterministe (résultats, effets de bord, erreurs). Il doit
   réussir sur le code d'origine.
3. **Correction** : par ordre de gravité, un pattern à la fois, la plus petite modification possible,
   sous forme de patch (`git diff`).
4. **Vérification** : après correction, les tests doivent donner le même résultat et la
   caractérisation la même sortie ; sinon, retour arrière. Si le dépôt fournit
   `tools/verifier-correction.mjs`, utilise-le : il applique le patch dans un arbre séparé, compare
   et refuse tout écart.
   `node tools/verifier-correction.mjs --projet <dépôt> --patch <fichier.patch> --tests "npm test" --caracterisation <script.mjs>`
   (ou `--couvert-par <fichier de test>`).
5. **Refus** : si le comportement ne peut pas être vérifié (DOM réel sans test, concurrence, ordre
   des effets, API publique modifiée, réseau non simulable), n'applique pas la correction.
- Code d'un tiers (`cibles/…`) : un patch par correction, dans `docs/resultats/<projet>/patches/` ;
  ne pousse jamais rien vers le dépôt d'origine.
- Chaque correction appliquée passe en relecture adverse (dans ce dépôt : `/codex:adversarial-review`,
  deux tours au plus).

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
à côté des résultats. Si le dépôt fournit un harnais (`tools/bench/`), utilise-le : « avant » =
le dépôt d'origine, « après » = l'arbre gardé par le vérificateur.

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
