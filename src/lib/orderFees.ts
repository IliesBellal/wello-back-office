// Lignes de frais d'une commande (`fees` de l'API, docs/lignes-de-frais.md de
// l'API) : livraison, non-présentation. Règle d'affichage : `delivery_fees`
// comme avant, puis une ligne par frais dont le type n'est pas `delivery`
// (tant que l'API ne met pas la livraison dans `fees`, la liste ne contient
// que les autres frais ; ensuite, la règle évite de la compter deux fois).

import type { OrderFee } from '@/services/ordersService';

const TYPE_LABELS: Record<string, string> = {
  delivery: 'Frais de livraison',
  no_show: 'Frais de non-présentation',
};

/** Frais à afficher après `delivery_fees` : tous sauf la livraison. */
export const extraOrderFees = (fees: OrderFee[] | null | undefined): OrderFee[] =>
  (Array.isArray(fees) ? fees : []).filter(
    (fee) => fee && fee.type !== 'delivery' && typeof fee.amount === 'number' && fee.amount > 0,
  );

/** Libellé de l'API, sinon un libellé par type. */
export const orderFeeLabel = (fee: OrderFee): string =>
  fee.label?.trim() || TYPE_LABELS[fee.type] || 'Frais';
