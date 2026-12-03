# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1–G11, W1–W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | parcel-tracking.js:27 | Critique | Une requête HTTP par colis, en série (N+1). L'API accepte pourtant jusqu'à 100 numéros par requête. | Regrouper les numéros par lots de 100 dans un seul `requestTracking`, puis lire l'état de chaque colis dans la `Map` renvoyée. | N requêtes → ⌈N/100⌉ |
| 2 | W4 | speaker-schedule.js:16 | Élevée | `addEventListener('change')` sur `matchMedia`, une cible durable, à chaque changement de jour. Les écouteurs s'accumulent et jamais retirés. | Poser l'écouteur une seule fois hors de `showDay`. Le retirer dans la fonction de nettoyage renvoyée. | Écouteurs O(changements) → 1 |
| 3 | G5 | recording-transfer.js:6 | Élevée | L'enregistrement, de taille non bornée, est lu entièrement en mémoire par `readFile` puis envoyé tel quel. | Utiliser un flux (`createReadStream` ou `Readable.toWeb`) avec `duplex: 'half'`, et `stat` pour le `content-length`. | Mémoire O(taille) → O(1) |
| 4 | W2 | photo-lightbox.js:8 | Élevée | L'original est affiché dans une vignette de 240 px au maximum, alors qu'une version web existe. | `image.src = web.url`. L'original reste disponible via le lien de téléchargement. | Poids de l'image réduit d'un ordre de grandeur |
| 5 | G8 | workshop-register.js:13 | Élevée | `[...roster, attendee]` copie la liste à chaque inscription : O(n²) par atelier. | `roster.push(attendee)` si la liste existe, sinon créer `[attendee]`. | O(n²) → O(n) |
| 6 | G4 | tide-feed.js:27 | Élevée | `JSON.stringify(message)` est refait pour chaque destinataire, alors que le message est identique. La charge est proportionnelle aux échantillons. | Sérialiser une seule fois avant la boucle et passer la chaîne à `socket.send`. | N sérialisations → 1 |
| 7 | W1 | timeline-ruler.js:7 | Moyenne | Lectures de mise en page (`getBoundingClientRect`) alternées avec des écritures de style (`maxWidth`) : layout thrashing. | Lire d'abord toutes les positions dans un tableau, puis écrire tous les styles dans une seconde boucle. | N recalculs de mise en page → 1 |
| 8 | G8 | language-menu.js:18 | Moyenne | Un `Intl.Collator` est créé à chaque comparaison du tri, soit O(n log n) objets. | Créer le collator une fois dans le constructeur et réutiliser `this.collator.compare`. | O(n log n) créations → 1 |

## Détail
1. **parcel-tracking.js:27** : `loadManifestTracking` attend chaque requête avant de lancer la suivante. Le nombre de colis du manifeste n'est pas borné. Comportement à vérifier : l'ordre des `entries`, l'état `'pending'` par défaut et la propagation des erreurs. Une erreur sur un lot échouerait désormais pour tout le lot. Les numéros en doublon sont à dédupliquer ou à conserver.
2. **speaker-schedule.js:16** : chaque changement de jour ajoute un écouteur de plus, et chacun appelle `setSlotLimit`. À corriger en déplaçant `updateDensity` et l'écouteur hors de `showDay`. L'appel initial doit rester conditionné à l'existence d'un jour valide si ce comportement compte.
3. **recording-transfer.js:6** : avec `fetch` et un flux, `duplex: 'half'` est obligatoire. Vérifier que la destination accepte un envoi en `transfer-encoding: chunked`, ou garder `content-length` via `stat`. Le signal d'annulation doit être transmis au flux.
4. **photo-lightbox.js:8** : l'image affichée fait 240 px au maximum, donc `web.url` suffit. Vérifier que `web` a bien une résolution suffisante pour les écrans à forte densité.
5. **workshop-register.js:13** : la copie croît avec chaque inscription. Les listes sont mutées en place, donc vérifier qu'aucun appelant ne conserve une référence aux anciennes listes.
6. **tide-feed.js:27** : le message ne dépend pas du socket. Les erreurs de `JSON.stringify` surviendraient avant la boucle, donc même si aucun destinataire n'est éligible. À vérifier si c'est acceptable.
7. **timeline-ruler.js:7** : la lecture de `left` d'un marqueur dépend de la mise en page après les écritures précédentes. Les largeurs des étiquettes pourraient décaler les marqueurs. Vérifier que les étiquettes sont en positionnement absolu ou ne changent pas la position des marqueurs. Sinon, la correction change le résultat.
8. **language-menu.js:18** : `this.locale` est fixe, donc le collator est identique à chaque appel. Même résultat de tri.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1
- Élevée : 5
- Moyenne : 2
- Faible : 0
- Faux positifs écartés :
  - `auction-clock.js` : l'intervalle d'une seconde s'arrête à la clôture, la fonction renvoie un nettoyage et l'écriture du DOM est conditionnelle.
  - `patch-labels.js` : les regex sont des littéraux hors de la boucle.
  - `tide-feed.js` : le contrôle de `bufferedAmount` évite déjà l'accumulation de données en attente.
  - `parcel-tracking.js:10` : `requestTracking` est déjà une API groupée et bornée. Le problème est dans la façon dont elle est appelée.

Je n'ai appliqué aucune correction. Dites-moi si vous voulez que je les applique et que je mesure le gain.