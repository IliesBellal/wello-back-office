# SMS de livraison (2026-12-04)

Carte « SMS de livraison », Établissement › Livraison
(`src/components/settings/DeliverySms.tsx`). Règles d'envoi et API :
`ib-welloresto-api/docs/sms-livraison.md`.

- Réglages : envoi oui/non, message, nom d'expéditeur. Enregistrement propre à
  la carte (`GET/PUT /pos/settings/delivery_sms`).
- Le message montre « [lien de suivi] » et « [numéro de commande] » ; ils sont
  traduits en `{tracking_url}` et `{order_id}` à l'enregistrement
  (`src/lib/deliverySms.ts`, mêmes contrôles que l'API).
- Sans la livraison premium : champs visibles, bloqués, avec un bouton vers
  `/settings/subscription` (demande d'Ilies). Le bouton n'apparaît que pour qui
  a `settings.manage`, sinon la page d'abonnement lui est fermée.
- Envoi de SMS désactivé pour l'établissement (`sms_available` faux) : champs
  bloqués et renvoi vers le support.
