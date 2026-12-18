import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";

import { cn } from "@/lib/utils";
import { resolvePhoneCountry, toE164 } from "@/lib/phone";

interface PhoneFieldProps {
  id?: string;
  /** Peut être une ancienne valeur non normalisée ("06 12 34 56 78") : le champ la convertit. */
  value: string | null | undefined;
  /** Reçoit l'E.164 compact ("+33612345678"), ou "" quand le champ est vidé. */
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Pays pré-sélectionné (ISO-2), France par défaut. */
  defaultCountry?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

/**
 * Champ téléphone commun : l'indicatif est posé automatiquement (pays par
 * défaut, modifiable), la saisie est affichée avec des espaces
 * ("+33 6 12 34 56 78") et la valeur remontée est l'E.164 sans espace, que
 * l'API stocke et compare telle quelle.
 */
export function PhoneField({ id, value, onChange, onBlur, defaultCountry, placeholder, disabled, autoFocus, className }: PhoneFieldProps) {
  const country = resolvePhoneCountry(defaultCountry);
  const e164 = toE164(value, country);
  const invalid = e164 !== "" && !isValidPhoneNumber(e164);

  return (
    <div>
      <PhoneInput
        id={id}
        international
        withCountryCallingCode
        countryCallingCodeEditable={false}
        defaultCountry={country}
        value={e164 || undefined}
        onChange={(next) => onChange(next ?? "")}
        onBlur={onBlur}
        disabled={disabled}
        autoFocus={autoFocus}
        className={cn(
          "flex rounded-md border border-input bg-background px-3 py-2 text-sm",
          invalid && "border-destructive",
          className,
        )}
        numberInputProps={{
          className: "flex-1 bg-transparent outline-none placeholder:text-muted-foreground",
          placeholder,
        }}
      />
      {invalid && (
        <p className="mt-1 text-xs text-destructive">Numéro incomplet ou invalide pour le pays sélectionné.</p>
      )}
    </div>
  );
}
