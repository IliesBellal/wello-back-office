// Textes du placement automatique par table (réservation lot E).

/** Pourquoi le placement automatique ne peut pas encore être activé (raisons renvoyées par l'API). */
export const readinessMessage = (reasons: string[]): string => {
  if (reasons.includes("no_tables")) {
    return "Dessinez vos tables et leurs places dans le plan de salle pour activer le placement automatique.";
  }
  if (reasons.includes("too_many_tables")) {
    return "Une salle de votre plan compte plus de 300 tables : le placement automatique n'est pas disponible pour ce plan.";
  }
  return "Le placement automatique n'est pas encore disponible pour votre établissement.";
};

/** Récapitulatif de l'activation : réservations à venir sans table, marquées « À placer ». */
export const tableModeActivationMessage = (needsPlacement: number): string => {
  if (needsPlacement <= 0) return "Toutes les réservations à venir ont déjà une table.";
  if (needsPlacement === 1) return "1 réservation à venir n'a pas de table : elle est signalée « À placer ».";
  return `${needsPlacement} réservations à venir n'ont pas de table : elles sont signalées « À placer ».`;
};
