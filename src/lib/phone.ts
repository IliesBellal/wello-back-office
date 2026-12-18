/**
 * Téléphones : une seule forme est stockée/envoyée à l'API, l'E.164 compact
 * ("+33612345678"). L'API la normalise de la même façon partout
 * (helpers.NormalizePhoneNumber / FormatToE164, customer_search_phone) et
 * aucune colonne ne stocke d'espaces — ils ne servent qu'à l'affichage, et
 * c'est le champ (PhoneField) qui les met.
 */
import { parsePhoneNumber, isValidPhoneNumber, type Country } from "react-phone-number-input";

export const DEFAULT_PHONE_COUNTRY: Country = "FR";

/** Code pays ISO-2 exploitable par le sélecteur, sinon la France. */
export const resolvePhoneCountry = (countryCode?: string | null): Country => {
  const normalized = countryCode?.trim().toUpperCase();
  return normalized && normalized.length === 2 ? (normalized as Country) : DEFAULT_PHONE_COUNTRY;
};

/**
 * Valeur saisie ou lue en base -> E.164 compact ("06 12 34 56 78" et
 * "+33 6 12 34 56 78" donnent "+33612345678"). Une valeur qui ne se laisse pas
 * interpréter est rendue telle quelle (jamais effacée en silence) ; vide -> "".
 */
export const toE164 = (raw: string | null | undefined, country: Country = DEFAULT_PHONE_COUNTRY): string => {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const international = trimmed.startsWith("00") ? `+${trimmed.slice(2)}` : trimmed;
  try {
    return parsePhoneNumber(international, country)?.number ?? trimmed;
  } catch {
    return trimmed;
  }
};

/** Vide (champ optionnel) ou numéro complet et valide pour son pays. */
export const isPhoneValidOrEmpty = (raw: string | null | undefined, country: Country = DEFAULT_PHONE_COUNTRY): boolean => {
  const value = toE164(raw, country);
  return value === "" || isValidPhoneNumber(value);
};
