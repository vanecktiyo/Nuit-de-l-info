# Rapport GreenSkill : corpus2/
Périmètre : 10 fichiers, JavaScript. Patterns vérifiés : G1 à G11, W1 à W7.

| # | Pattern | Fichier:ligne | Gravité | Problème | Correction proposée | Gain attendu |
|---|---|---|---|---|---|---|
| 1 | G2 | `parcel-tracking.js:36` | Critique | Un appel HTTP séquentiel par colis, alors que l'API accepte jusqu'à 100 numéros par requête | Découper `manifest.parcels` en lots de 100 et appeler `requestTracking` une fois par lot | N requêtes → ⌈N/100⌉ |
| 2 | G8 | `workshop-register.js:13` | Élevée | `[...roster, attendee]` recopie toute la liste à chaque inscription | `roster.push(attendee)` si la liste existe, sinon `register.set(code, [attendee])` | O(n²) → O(n) |
| 3 | G4 | `tide-feed.js:27` | Élevée | `JSON.stringify(message)` refait pour chaque session, alors que le message est identique | Sérialiser une fois avant la boucle et envoyer la même chaîne | k sérialisations → 1 |
| 4 | G5 | `recording-transfer.js:6` | Élevée | L'enregistrement est lu en entier en mémoire avant l'envoi, sans borne de taille | `createReadStream` + `stat` pour `content-length`, `duplex: 'half'` | Mémoire O(taille) → O(tampon) |
| 5 | W1 | `timeline-ruler.js:7` | Élevée | `getBoundingClientRect` lu après une écriture `style.maxWidth` au tour précédent, ce qui force un recalcul de mise en page à chaque tour | Lire toutes les positions d'abord, puis écrire toutes les largeurs | n recalculs → 1 |
| 6 | W2 | `photo-lightbox.js:8` | Élevée | L'original est chargé pour une vignette de 240 px au plus, alors qu'une rendition web existe | `image.src = web.url` (ou `srcset`) ; l'original reste en téléchargement | Poids d'image divisé par la différence original/web |
| 7 | W4 | `speaker-schedule.js:16` | Élevée | Un écouteur `change` est ajouté sur `matchMedia` à chaque changement de jour, jamais retiré, et la fonction de nettoyage ne le retire pas non plus | Poser un seul écouteur hors de `showDay`, le retirer dans la fonction retournée | Écouteurs cumulés → 1 |
| 8 | G8 | `language-menu.js:18` | Moyenne | Un `Intl.Collator` est recréé à chaque comparaison du tri | Le créer une fois dans le constructeur | O(n log n) créations → 1 |

## Détail
- **1** : l'ordre des entrées et l'erreur `RangeError` doivent rester identiques. Il faut conserver `'pending'` pour un numéro absent de la réponse. Une erreur sur un lot interrompt toujours tout le chargement. Le comportement partiel diffère légèrement : les lots suivants ne sont pas lancés.
- **3** : `sendReading` reçoit le même `message` pour toutes les sessions. Calculer la chaîne une fois, paresseusement si aucune session n'est ciblée, pour garder le coût nul dans ce cas.
- **4** : à vérifier : `fetch` avec corps en flux impose `duplex: 'half'` et ne suit pas les redirections 307/308. Une erreur de lecture se produira pendant l'envoi et non avant.
- **5** : sortie identique. Le calcul des `maxWidth` ne dépend que des positions des marqueurs, qui ne sont pas modifiées par `maxWidth` sur les libellés, sauf si les libellés influencent la mise en page des marqueurs. Dans ce cas, le résultat peut différer.
- **6** : la taille réelle de l'original n'est pas connue, mais l'affichage est limité à 240 px de large.
- **7** : une seule inscription au `matchMedia` suffit. `updateDensity` doit rester appelé après chaque `setDay` pour garder la limite d'affichage.

## Candidats non confirmés (hors décompte)
Aucun.

## Résumé
- Critique : 1. Élevée : 6. Moyenne : 1. Faible : 0.
- Faux positifs écartés :
  - `auction-clock.js` : intervalle d'1 s pour un compte à rebours, arrêté à la fin et nettoyé par la fonction retournée. L'écriture dans le DOM est conditionnée à un changement de valeur.
  - `patch-labels.js` : les regex sont des littéraux constants, déclarés hors de la fonction.