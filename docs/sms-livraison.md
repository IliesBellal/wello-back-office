# SMS de livraison (2026-12-04)

Carte « SMS de livraison », Établissement › Livraison
(`src/components/settings/DeliverySms.tsx`). Règles d'envoi et API :
`ib-welloresto-api/docs/sms-livraison.md`.

- **Un seul réglage** (décision d'Ilies) : envoyer ou non le SMS. Il est
  enregistré dès qu'on touche l'interrupteur (`PUT /pos/settings/delivery_sms`,
  `{ enabled }`).
- **Message et expéditeur en lecture seule.** Pour changer l'expéditeur : support.
  Les marqueurs `{tracking_url}` et `{order_id}` s'affichent en mots simples.
- **Aperçu façon iPhone** (`SmsPreview.tsx`) à droite du message, en dessous sur
  téléphone : nom de l'expéditeur et bulle du SMS avec un exemple.
- **Facturation** (décision d'Ilies) : éteint par défaut, prix d'un SMS affiché
  (`sms_unit_price`, centimes), confirmation avec ce prix à l'activation. La page
  d'abonnement dit aussi que les SMS sont en plus.
- **Sans la livraison premium** : visible, bloqué, avec un bouton vers
  `/settings/subscription` pour qui a `settings.manage`.
- **SMS désactivés pour l'établissement** (`sms_available` faux) : bloqué, renvoi
  vers le support.

L'API doit être déployée avant cette version : l'ancienne API refuse l'activation
sans le texte du message.
