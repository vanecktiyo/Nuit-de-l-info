# Avancement Codex

## Fait

- Campagne open source jugée à l’aveugle sur les commits épinglés, sans consulter l’attribution des trouvailles. json-server compte 14 VP, 3 FP et 5 discutables. http-server compte 7 VP, 4 FP et 2 discutables. Chaque revue indique la ligne exacte et une surconsommation hors liste.
- `tools/bench/mesure.mjs` compare deux copies d’un projet avec les mêmes données et le même scénario HTTP. Il rapporte en JSON la durée hors chauffe, le nombre de requêtes HTTP achevées, les octets reçus et la RSS du serveur (début, fin et pic depuis son démarrage).
- Harnais vérifié avec Node 24.12.0 sur les versions épinglées utilisées des deux côtés. Essais réussis sur `_embed`, `_expand`, la suppression en cascade, le listing de dossier, `HEAD` et `Range`. Un module manquant et un statut HTTP inattendu ont fait échouer la mesure comme prévu.

## Reste

- Sur des copies avec corrections validées par des tests avant/après, mesurer `_embed` et `_expand`, la suppression en cascade, la lecture des fichiers texte et le tri des dossiers. Aucun gain mesuré à ce stade.
- Rapprocher les verdicts de la correspondance avec et sans skill pour calculer les scores par analyse et la précision des lignes.

## Décisions

- Le harnais charge les points d’entrée JavaScript des projets dans deux processus Node successifs. Les scénarios json-server utilisent l’adaptateur mémoire pour isoler le coût des algorithmes, avec une seule requête et zéro chauffe pour `DELETE`. Le nombre de requêtes correspond au trafic HTTP du scénario.
- Pour le tri, utiliser un dossier sans page d’index ni page 404 personnalisée qui intercepte le repli, par exemple `cibles/http-server/test/fixtures/root`. Pour la lecture partielle, utiliser `--entete 'Range: bytes=0-4' --statut 206`.
