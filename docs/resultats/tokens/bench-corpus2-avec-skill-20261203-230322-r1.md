# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1 à G11, W1 à W7 (pertinents).

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | corpus2/parcel-tracking.js:36 | Critique | Une requête HTTP séquentielle par colis, alors que l'API accepte jusqu'à 100 numéros | Lots de 100 numéros avec `requestTracking`, puis lecture dans la `Map` | n requêtes → ⌈n/100⌉ |
| 2 | W1 | corpus2/timeline-ruler.js:7 | Élevée | Lecture de `getBoundingClientRect` alternée avec l'écriture de `style.maxWidth` : recalcul de mise en page forcé à chaque tour | Lire tous les `left` dans un tableau, puis écrire toutes les largeurs | n recalculs de mise en page → 1 |
| 3 | W2 | corpus2/photo-lightbox.js:8 | Élevée | L'image `original` est chargée pour un affichage de 240 px de large maximum | `image.src = web.url` (le lien de téléchargement de l'original reste inchangé) | Poids téléchargé divisé par le rapport original/web |
| 4 | G8 | corpus2/workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie la liste à chaque inscription | `roster.push(attendee)` ; créer le tableau seulement s'il n'existe pas | O(n²) → O(n) |
| 5 | W4 | corpus2/speaker-schedule.js:16 | Élevée | Chaque changement de jour ajoute un écouteur sur `matchMedia`, jamais retiré, et la fonction de nettoyage ne le retire pas | Poser l'écouteur une fois, hors de `showDay`, avec `updateDensity` stable, et le retirer dans le nettoyage | Écouteurs cumulés → 1 |
| 6 | G4 | corpus2/tide-feed.js:19 | Élevée | `JSON.stringify(message)` refait pour chaque destinataire alors que le message est identique | Sérialiser une fois avant la boucle et passer la chaîne à `socket.send` | n sérialisations → 1 |
| 7 | G5 | corpus2/recording-transfer.js:6 | Élevée | L'enregistrement est lu entièrement en mémoire avant l'envoi, sans plafond de taille | `fs.stat` pour `content-length`, puis `createReadStream` comme corps avec `duplex: 'half'` | Mémoire O(taille) → O(1) |
| 8 | G8 | corpus2/language-menu.js:18 | Moyenne | `Intl.Collator` recréé à chaque comparaison du tri | Créer le collator une fois dans le constructeur | O(n log n) créations → 1 |

## Détail
1. **parcel-tracking** : `readParcelStatus` appelle `requestTracking` avec un seul numéro, à l'intérieur d'une boucle `await`. À vérifier :
   - l'ordre des `entries` doit rester celui du manifeste ;
   - l'état par défaut doit rester `'pending'` ;
   - l'erreur sur un statut HTTP non OK et le `signal` doivent être conservés ;
   - la limite de 100 s'applique par requête, donc il faut découper en lots.
2. **timeline-ruler** : la lecture des positions se fait de droite à gauche. Les écritures de `maxWidth` ne changent pas le `left` des marqueurs si les libellés sont en dehors du flux. Sinon, les valeurs lues avant écriture pourraient différer de celles lues pendant la boucle. Il faut vérifier ce point avant de grouper les lectures.
3. **photo-lightbox** : les dimensions sont calculées à partir de `web`, ce qui confirme que c'est la rendition web qui correspond à l'affichage.
4. **workshop-register** : le gain est surtout net pour les ateliers très inscrits. Le comportement est identique, car `register` est déjà muté (`set`).
5. **speaker-schedule** : en changeant de jour, l'ancien `updateDensity` reste actif. Il appelle alors `setSlotLimit` plusieurs fois à chaque changement de taille de fenêtre.
6. **tide-feed** : l'ordre des envois et le filtrage `bufferedAmount` ne changent pas.
7. **recording-transfer** : il faut conserver l'annulation par `signal` et la même erreur de rejet. Un corps en flux n'est pas rejouable en cas de redirection 307/308.
8. **language-menu** : le tri par libellé garde le même résultat.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1. Élevée : 6. Moyenne : 1. Faible : 0.
- Faux positifs écartés :
  - `corpus2/auction-clock.js` : le minuteur d'une seconde pilote un compte à rebours visible, il s'arrête à la clôture, la fonction de nettoyage est renvoyée et l'écriture dans le DOM est conditionnée. Ce n'est ni du G7 ni du W4.
  - `corpus2/patch-labels.js` : ce sont des littéraux regex JS compilés une fois au niveau du module, donc pas de G6.

Je n'ai appliqué aucune correction. Dites-moi si vous voulez que je les applique et que je mesure le gain.