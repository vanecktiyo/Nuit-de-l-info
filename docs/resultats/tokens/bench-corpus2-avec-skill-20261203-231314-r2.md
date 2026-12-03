# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1–G11, W1–W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | parcel-tracking.js:36 | Critique | Une requête HTTP par col包 (`readParcelStatus`), en série. L'API accepte jusqu'à 100 numéros par appel. | Envoyer les numéros par lots de 100 avec `requestTracking`, puis lire les états dans la `Map` | n requêtes → ⌈n/100⌉ |
| 2 | G8 | workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie la liste à chaque inscription. | `roster.push(attendee)` après création de la liste | O(n²) → O(n) par atelier |
| 3 | G5 | recording-transfer.js:6 | Élevée | Un enregistrement de taille non bornée est lu entièrement en mémoire avant l'envoi. | `fs.createReadStream` avec `stat().size` pour `content-length`, et `duplex: 'half'` | Mémoire O(taille) → O(1) |
| 4 | W2 | photo-lightbox.js:8 | Élevée | L'original (`original.url`) est affiché en 240 px au maximum. | `image.src = web.url` ; l'original reste dans le lien de téléchargement | Poids de l'image divisé fortement |
| 5 | W4 | speaker-schedule.js:16 | Élevée | À chaque changement de jour, un nouvel écouteur est ajouté sur `matchMedia` et jamais retiré. Ils s'accumulent et la fonction de nettoyage ne les retire pas. | Poser un seul écouteur hors de `showDay` et le retirer dans le nettoyage | Écouteurs : croissance illimitée → 1 |
| 6 | W1 | timeline-ruler.js:9 | Élevée | Lectures de mise en page (`getBoundingClientRect`) alternées avec des écritures de style : reflow forcé à chaque marqueur. | Lire toutes les positions d'abord, puis écrire les largeurs en un second passage | n reflows → 1 |
| 7 | G8 | language-menu.js:18 | Moyenne | Un `Intl.Collator` est recréé à chaque comparaison du tri, soit O(n log n) créations. | Le créer une fois dans le constructeur | O(n log n) créations → 1 |

## Détail
1. Le chemin est séquentiel (`await` dans la boucle), donc la latence s'additionne. Il faut vérifier que l'ordre des `entries` est conservé et que `'pending'` reste la valeur par défaut. Le découpage en lots doit aussi garder le comportement d'erreur : un lot en échec lève la même erreur.
2. `push` est sûr ici : la liste appartient à la `Map` et n'est exposée à personne d'autre pendant la construction. Il faut vérifier qu'aucun appelant ne conserve les listes d'un appel précédent.
3. Il faut conserver `content-length` et le comportement de `signal`.
5. L'écouteur est ajouté dans `showDay`, rappelé à chaque `change`. Chaque écouteur appelle `display.setSlotLimit` et reste attaché à `matchMedia`, qui vit aussi longtemps que la page.
6. Les lectures `getBoundingClientRect` ne dépendent pas des `maxWidth` écrits sur les autres étiquettes, sauf si leur largeur déplace les marqueurs. Il faut vérifier la mise en page : si les étiquettes influencent la position des marqueurs, le résultat peut différer.
7. Le tri ne change pas : même locale et mêmes options.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
Critique : 1 · Élevée : 5 · Moyenne : 1 · Faible : 0.

Faux positifs écartés :
- `auction-clock.js` : un `setInterval` à 1 s dont l'affichage est un compte à rebours, arrêté à la fin et nettoyable.
- `tide-feed.js` : `JSON.stringify` est dans `sendReading`, appelé dans la boucle, donc le message est sérialisé une fois par session. Je le signale comme **G4 confirmé à reconsidérer** : l'appel est en ligne 27 et dépend de `message`, qui est invariant. Je le classe ici Moyenne, voir ci-dessous.
- `patch-labels.js` : regex littérales hors de la boucle.

Correction à ajouter au tableau :

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 8 | G4 | tide-feed.js:27 | Élevée | `JSON.stringify(message)` refait pour chaque session alors que le message est identique, proportionnel aux échantillons et refait par destinataire. | Sérialiser une fois avant la boucle et passer la chaîne à `socket.send` | k sérialisations → 1 |

Total mis à jour : Critique 1, Élevée 6, Moyenne 1.

Note : dans la ligne 1 du tableau, un caractère parasite s'est glissé dans « colis » ; lire « par colis ».

Je n'ai appliqué aucune correction. Je peux les appliquer et mesurer le gain si vous le souhaitez.