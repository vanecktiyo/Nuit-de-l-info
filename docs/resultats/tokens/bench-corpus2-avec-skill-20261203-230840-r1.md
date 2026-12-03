# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1 à G11, W1 à W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | parcel-tracking.js:10 | Critique | Une requête HTTP par colis, en séquence (`readParcelStatus` appelée à chaque tour). L'API accepte pourtant jusqu'à 100 numéros par requête. | Découper `manifest.parcels` en lots de 100, appeler `requestTracking` une fois par lot, puis lire l'état dans la `Map` renvoyée. | n requêtes → ⌈n/100⌉ |
| 2 | G8 | workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie toute la liste à chaque inscription confirmée. | `roster.push(attendee)` ; créer le tableau si absent. | O(n²) → O(n) |
| 3 | G4 | tide-feed.js:27 | Élevée | `JSON.stringify(message)` refait pour chaque abonné, alors que le message est identique. | Sérialiser une fois avant la boucle et envoyer la chaîne. | k sérialisations → 1 |
| 4 | G5 | recording-transfer.js:6 | Élevée | L'enregistrement (taille non bornée) est lu en entier en mémoire avant l'envoi. | `stat` pour `content-length`, puis `createReadStream` comme corps (`duplex: 'half'`). | Mémoire O(taille) → O(1) |
| 5 | W4 | speaker-schedule.js:16 | Élevée | Un écouteur `change` est ajouté sur `matchMedia` à chaque changement de jour. Aucun n'est retiré, y compris dans la fonction de nettoyage. | Poser l'écouteur une seule fois dans `mountSpeakerSchedule` et le retirer dans la fonction renvoyée. | Écouteurs cumulés → 1 |
| 6 | W2 | photo-lightbox.js:8 | Élevée | L'original est chargé alors que l'image s'affiche en 240 px de large au plus. | `image.src = web.url`. Le lien de téléchargement de l'original reste inchangé. | Poids de l'image divisé par la taille de l'original sur celle de la version web |
| 7 | W1 | timeline-ruler.js:9 | Élevée | Lecture de `getBoundingClientRect` (ligne 7) puis écriture de `style.maxWidth` à chaque tour : reflow forcé à chaque marqueur. | Lire toutes les positions dans une première boucle, puis écrire dans une seconde. | n reflows → 1 |
| 8 | G8 | language-menu.js:18 | Moyenne | Un `Intl.Collator` est recréé à chaque comparaison du tri. | Le créer une fois dans le constructeur et le réutiliser. | O(n log n) créations → 1 |

## Détail
1. **parcel-tracking.js** : le `await` dans la boucle sérialise la latence réseau. Comportement à vérifier : l'état par défaut `'pending'` pour un numéro absent de la réponse, l'ordre des `entries` et la propagation de `signal`. Les erreurs doivent rester celles d'une requête qui échoue.
2. **workshop-register.js** : le `reduce` est correct mais quadratique par atelier. L'ordre des inscrits est conservé avec `push`. Vérifier que personne ne garde une référence à l'ancien tableau.
3. **tide-feed.js** : le filtrage par `stations`, `readyState` et `bufferedAmount` reste dans la boucle. Seule la chaîne est calculée une fois. Si `JSON.stringify` lève une erreur, elle se produira avant tout envoi au lieu du premier envoi.
4. **recording-transfer.js** : avec un flux, `fetch` côté Node exige `duplex: 'half'`. Une lecture qui échoue en cours d'envoi donne une erreur différente de celle de `readFile`. À vérifier.
5. **speaker-schedule.js** : l'appel `updateDensity()` doit rester dans `showDay` pour que le comportement soit identique. Seul l'écouteur est sorti de la fonction.
6. **photo-lightbox.js** : les dimensions calculées à partir de `web.width` et `web.height` restent cohérentes avec `web.url`.
7. **timeline-ruler.js** : les lectures de position doivent toutes précéder les écritures. Les largeurs de `labels` n'influencent pas la position des marqueurs. Si c'était le cas, le résultat différerait et il faudrait le vérifier.
8. **language-menu.js** : le coût est constant par comparaison, sur une liste de langues bornée. C'est une gravité Moyenne.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1
- Élevée : 6
- Moyenne : 1
- Faux positifs écartés :
  - `auction-clock.js` : l'intervalle de 1 s est justifié par l'affichage en secondes, il s'arrête à la clôture et il est nettoyé.
  - `patch-labels.js` : les regex sont des littéraux définis au niveau du module, sans recompilation.