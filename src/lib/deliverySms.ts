// SMS envoyé au client quand le livreur part (docs/sms-livraison.md).
// L'API garde des marqueurs ({tracking_url}, {order_id}) ; l'écran montre des
// mots simples entre crochets.

export const TRACKING_LINK_LABEL = "[lien de suivi]";
export const ORDER_NUMBER_LABEL = "[numéro de commande]";

export const MAX_TEMPLATE_LENGTH = 160;
export const MAX_SENDER_LENGTH = 11;

export const templateToText = (template: string): string => template
  .split("{tracking_url}").join(TRACKING_LINK_LABEL)
  .split("{order_id}").join(ORDER_NUMBER_LABEL);

export const textToTemplate = (text: string): string => text
  .split(TRACKING_LINK_LABEL).join("{tracking_url}")
  .split(ORDER_NUMBER_LABEL).join("{order_id}");

export const previewText = (text: string): string => text
  .split(TRACKING_LINK_LABEL).join("https://scannorder.welloresto.fr/…")
  .split(ORDER_NUMBER_LABEL).join("17");

// Premier problème à montrer, ou null. Mêmes règles que l'API ; rien n'est
// exigé quand le SMS est éteint.
export const deliverySmsError = (settings: { enabled: boolean; text: string; senderName: string }): string | null => {
  if (!settings.enabled) return null;

  const template = textToTemplate(settings.text.trim());
  if (!template.includes("{tracking_url}")) {
    return "Ajoutez le lien de suivi dans le message.";
  }
  if (Array.from(template).length > MAX_TEMPLATE_LENGTH) {
    return "Le message est trop long.";
  }
  if (/[{}]/.test(template.split("{tracking_url}").join("").split("{order_id}").join(""))) {
    return "Retirez les accolades { } du message.";
  }
  const sender = settings.senderName.trim();
  if (sender && !/^[A-Za-z0-9 ]{1,11}$/.test(sender)) {
    return "Le nom d'expéditeur : 11 caractères maximum, lettres sans accent, chiffres et espaces.";
  }
  if (sender && !/[A-Za-z]/.test(sender)) {
    return "Le nom d'expéditeur doit contenir au moins une lettre.";
  }
  return null;
};
