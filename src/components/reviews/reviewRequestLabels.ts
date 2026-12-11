/** « 3 demandes envoyées ces 30 derniers jours. » */
export const reviewRequestsSentLabel = (count: number): string =>
  count > 0
    ? `${count} demande${count > 1 ? 's' : ''} envoyée${count > 1 ? 's' : ''} ces 30 derniers jours.`
    : 'Aucune demande envoyée ces 30 derniers jours.';
