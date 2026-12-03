# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1 à G11, W1 à W7 (seuls G2, G4, G5, G8, W1, W2 et W4 ont donné des problèmes).

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | parcel-tracking.js:10 | Critique | `readParcelStatus` appelle `requestTracking` (un `fetch`) pour chaque colis, en séquence dans la boucle de `loadManifestTracking`. | Un seul appel par lot de 100 numéros maximum (`MAX_TRACKING_NUMBERS`), puis `map.get` pour chaque colis. | n requêtes → ⌈n/100⌉ |
| 2 | G5 | recording-transfer.js:6 | Élevée | `readFile` charge tout l'enregistrement (taille non bornée) en mémoire avant l'envoi. | `fs.stat` pour `content-length`, puis `createReadStream` comme corps du `fetch`, avec `duplex: 'half'`. | Mémoire O(taille) → O(1) |
| 3 | G8 | workshop-register.js:13 | Élevée | `[...roster, attendee]` recopie toute la liste à chaque inscription. | `roster.push(attendee)` après création de la liste au premier élément. | O(n²) → O(n) |
| 4 | W2 | photo-lightbox.js:8 | Élevée | L'original est chargé (`original.url`) pour un aperçu de 240 px, alors que la rendition `web` existe. | `image.src = web.url`. | Poids de l'image divisé par le rapport original/web |
| 5 | G4 | tide-feed.js:27 | Élevée | `JSON.stringify(message)` est refait pour chaque destinataire, alors que le message est identique. | Sérialiser une fois avant la boucle et envoyer la chaîne à chaque socket. | n sérialisations → 1 |
| 6 | W4 | speaker-schedule.js:16 | Élevée | À chaque changement de jour, un nouvel écouteur `change` s'ajoute sur `viewport` (`matchMedia`, cible durable), sans retrait. Ils s'accumulent et appellent tous `setSlotLimit`. | Définir `updateDensity` et son `addEventListener` une seule fois hors de `showDay`, et le retirer dans la fonction de nettoyage retournée. | Écouteurs O(clics) → 1 |
| 7 | W1 | timeline-ruler.js:9 | Élevée | Dans la boucle, `getBoundingClientRect()` (ligne 7) alterne avec `style.maxWidth` (ligne 9). Chaque lecture force un recalcul de mise en page. | Lire d'abord tous les `left` dans un tableau, puis écrire tous les `maxWidth` dans une seconde boucle. | n recalculs → 1 |
| 8 | G8 | language-menu.js:18 | Moyenne | `new Intl.Collator` est recréé à chaque comparaison du tri, soit O(n log n) créations. | Créer le collator dans le constructeur (`this.collator`) et appeler `this.collator.compare`. | O(n log n) créations → 1 |

## Détail
- **#1** : la requête groupée est déjà supportée par `requestTracking`. Il faut découper `manifest.parcels` en lots de 100 maximum. Il faut aussi conserver l'ordre des `entries`, l'état `'pending'` par défaut et la propagation de l'erreur et du `signal`. À vérifier : une erreur en milieu de boucle interrompait jusqu'ici les appels suivants, et les lots feraient de même.
- **#2** : à vérifier : les erreurs de lecture arriveraient pendant l'envoi et non avant. `fetch` avec un flux comme corps exige `duplex: 'half'`. Selon le serveur, `content-length` doit rester fixé, ce que `stat` permet.
- **#6** : à vérifier que `display.setSlotLimit` ne doit être appelé qu'au changement de taille d'écran et à l'affichage d'un jour.
- **#7** : l'ordre de calcul (de droite à gauche, avec `nextLeft`) est conservé. Seules les lectures sont regroupées avant les écritures.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
Critique : 1. Élevée : 6. Moyenne : 1. Faible : 0. Total : 8.

Faux positifs écartés :
- **auction-clock.js** : l'intervalle de 1 s est justifié par un compte à rebours affiché à la seconde. Il n'existe pas d'événement équivalent, le timer s'arrête à la clôture et il est nettoyable.
- **patch-labels.js** : les regex sont des littéraux définis au niveau du module, donc compilées une seule fois.
- **language-menu.js:4** : `Intl.DisplayNames` est créé une seule fois dans le constructeur.
- **parcel-tracking.js** : `MAX_TRACKING_NUMBERS` est un plafond d'API et non une boucle.