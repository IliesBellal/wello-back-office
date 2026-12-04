// SMS envoyé au client quand le livreur part (docs/sms-livraison.md).
// L'API garde des marqueurs ({tracking_url}, {order_id}) ; l'écran montre des
// mots simples entre crochets, et un exemple réel dans l'aperçu.

export const templateToText = (template: string): string => template
  .split("{tracking_url}").join("[lien de suivi]")
  .split("{order_id}").join("[numéro de commande]");

export const PREVIEW_LINK = "https://scannorder.welloresto.fr/…";

// Le SMS tel que le client le voit, découpé pour souligner le lien.
export const previewParts = (template: string): { text: string; isLink: boolean }[] => template
  .split("{order_id}").join("17")
  .split(/(\{tracking_url\})/)
  .filter((part) => part !== "")
  .map((part) => (
    part === "{tracking_url}" ? { text: PREVIEW_LINK, isLink: true } : { text: part, isLink: false }
  ));

const euros = (cents: number): string =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} €`;

// Ce que coûte le SMS, en clair. Prix inconnu : on annonce quand même la facturation.
export const smsBillingText = (unitPrice?: number): string => (
  unitPrice === undefined
    ? "Chaque SMS envoyé est facturé à votre établissement."
    : `Chaque SMS envoyé est facturé ${euros(unitPrice)} à votre établissement. Pour 100 livraisons : ${euros(unitPrice * 100)}.`
);
