import * as React from "react";

import { cn } from "@/lib/utils";
import { numberInputText } from "@/lib/numberInputText";

const baseClassName =
  "flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

type InputProps = React.ComponentProps<"input">;

/**
 * Champ numérique contrôlé : pendant la saisie, le champ garde ce que l'utilisateur
 * tape. Sans cela, effacer « 1 » faisait repasser la valeur à son repli (`|| 1`) et le
 * champ ne pouvait pas être vidé pour saisir une autre valeur. Le texte affiché
 * retrouve la valeur du formulaire à la sortie du champ ; le contenu est
 * sélectionné à l'entrée pour être remplacé d'une frappe.
 */
const NumberInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, value, onChange, onFocus, onBlur, ...props }, ref) => {
    const [draft, setDraft] = React.useState<string | null>(null);
    return (
      <input
        type="number"
        className={cn(baseClassName, className)}
        ref={ref}
        value={numberInputText(value, draft)}
        onFocus={(event) => {
          setDraft(numberInputText(value, null));
          if (!props.readOnly) event.currentTarget.select();
          onFocus?.(event);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange?.(event);
        }}
        onBlur={(event) => {
          setDraft(null);
          onBlur?.(event);
        }}
        {...props}
      />
    );
  },
);
NumberInput.displayName = "NumberInput";

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, value, ...props }, ref) => {
  // Champ numérique contrôlé : saisie libre, voir NumberInput. Les champs non
  // contrôlés (react-hook-form `register`, defaultValue) restent natifs.
  if (type === "number" && value !== undefined) {
    return <NumberInput className={className} value={value} ref={ref} {...props} />;
  }
  return <input type={type} className={cn(baseClassName, className)} ref={ref} value={value} {...props} />;
});
Input.displayName = "Input";

export { Input };
