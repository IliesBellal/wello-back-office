/** Texte affiché par un champ numérique contrôlé : le brouillon tant qu'on le saisit, sinon la valeur. */
export const numberInputText = (value: unknown, draft: string | null): string => {
  if (draft !== null) return draft;
  if (value === undefined || value === null) return "";
  if (typeof value === "number" && Number.isNaN(value)) return "";
  return String(value);
};
