# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1 à G11, W1 à W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | parcel-tracking.js:36 | Critique | Une requête HTTP par colis, en série, alors que l'API accepte jusqu'à 100 numéros. | Découper `manifest.parcels` en lots de 100, appeler `requestTracking` une fois par lot, puis lire l'état dans la `Map`. | n requêtes → ⌈n/100⌉ |
| 2 | G8 | workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie toute la liste à chaque inscription. | `roster.push(attendee)`, ou créer `[attendee]` si le groupe n'existe pas. | O(n²) → O(n) par atelier |
| 3 | G4 | tide-feed.js:27 | Élevée | `JSON.stringify(message)` est refait pour chaque destinataire, alors que le message est identique. | Sérialiser une fois dans `publishTideReading`, puis envoyer la chaîne à chaque socket. | n sérialisations → 1 |
| 4 | W1 | timeline-ruler.js:7 | Élevée | Chaque tour lit la mise en page juste après l'écriture de `maxWidth` du tour précédent, ce qui force un recalcul de la mise en page par marqueur. | Lire tous les `left` dans une première boucle, puis écrire tous les `maxWidth` dans une seconde. | n recalculs → 1 |
| 5 | W2 | photo-lightbox.js:8 | Élevée | L'original est chargé pour un aperçu de 240 px, alors qu'une version web existe. | `image.src = web.url`. L'original reste disponible par le lien de téléchargement. | Poids de l'image divisé par le rapport original/web |
| 6 | W4 | speaker-schedule.js:16 | Élevée | À chaque changement de jour, un nouvel écouteur `change` est ajouté sur `matchMedia`, qui vit toute la page, et n'est jamais retiré. | Poser un seul écouteur hors de `showDay`, le retirer dans la fonction de nettoyage retournée. | Écouteurs : croissance sans limite → 1 |
| 7 | G5 | recording-transfer.js:6 | Élevée | L'enregistrement est lu entièrement en mémoire avant l'envoi, sans limite de taille. | `fs.createReadStream` plus `stat` pour `content-length`, avec `duplex: 'half'` dans `fetch`. | Mémoire O(taille) → O(1) |
| 8 | G8 | language-menu.js:18 | Moyenne | Un `Intl.Collator` est créé à chaque comparaison du tri. | Le créer une fois dans le constructeur et réutiliser `this.collator.compare`. | O(n log n) créations → 1 |

## Détail
1. **parcel-tracking.js** : le code limite déjà une requête à 100 numéros, donc l'API groupée existe. À vérifier : l'ordre des entrées (garder l'ordre de `manifest.parcels`), le repli `'pending'` pour un numéro absent de la réponse, et l'erreur remontée au premier lot en échec. Les erreurs partielles ne sont plus isolées par colis.
2. **workshop-register.js** : la copie est quadratique par atelier. Muter `roster` est sûr, car la liste appartient au registre et n'est exposée qu'à la fin.
3. **tide-feed.js** : l'ordre d'envoi, le filtrage des sockets et le compteur ne changent pas. Seule la sérialisation sort de la boucle, et `sendReading` prend alors une chaîne.
4. **timeline-ruler.js** : `nextLeft` dépend des `left` des marqueurs et pas des largeurs écrites. Séparer lecture et écriture donne donc les mêmes valeurs. Il faut vérifier qu'un `maxWidth` d'étiquette ne déplace pas les marqueurs. Si c'est le cas, les valeurs lues avant les écritures peuvent différer.
5. **photo-lightbox.js** : `width` et `height` sont déjà calculés à partir de `web`, qui correspond à la bonne taille. À vérifier : que l'aperçu n'a pas besoin de la pleine résolution (zoom).
6. **speaker-schedule.js** : `updateDensity` ne dépend pas du jour. Seul `setDay` doit rester dans `showDay`.
7. **recording-transfer.js** : `recording.path` n'est pas borné, et le fichier est transmis tel quel. À vérifier : la taille connue via `stat`, la gestion de `signal`, et le comportement de `fetch` avec un flux (pas de nouvel essai possible après redirection).
8. **language-menu.js** : `this.locale` est fixe. Le collator est donc partageable sans changer l'ordre. Le nombre de langues est borné, d'où la gravité Moyenne.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1 ; Élevée : 6 ; Moyenne : 1 ; Faible : 0. Total : 8.
- Faux positifs écartés :
  - **auction-clock.js** : l'intervalle d'1 s est justifié pour un compte à rebours d'affichage. Il s'arrête à la fin et un nettoyage est fourni. Le texte n'est écrit que s'il change.
  - **patch-labels.js** : les regex sont des littéraux constants hors de la boucle, sans drapeau `g`.

Aucune correction n'a été appliquée. Dites-moi si vous voulez que je les applique et que je mesure le gain.