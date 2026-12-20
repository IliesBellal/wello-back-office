import { useId, type ReactNode } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

// Teinte posée par-dessus bg-card (et non à sa place) : un bg-primary/5 seul
// laisserait voir le gris de la page au travers.
const CHECKED_TINT =
  'bg-[linear-gradient(hsl(var(--primary)/0.05),hsl(var(--primary)/0.05))] dark:bg-[linear-gradient(hsl(var(--primary)/0.12),hsl(var(--primary)/0.12))]';

interface ChoiceCardProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Icône ou logo entre la case et le titre. */
  icon?: ReactNode;
  /** Contenu sous la description (badges, prix…). Cliquable avec la carte : rien d'interactif ici. */
  details?: ReactNode;
  /** Contenu à droite (résumé, aperçu…). Cliquable avec la carte : rien d'interactif ici. */
  trailing?: ReactNode;
  /** Bouton à droite de l'en-tête, hors de la zone qui coche. */
  action?: ReactNode;
  /** Champs liés au choix, affichés sous l'en-tête quand la carte est ouverte. */
  children?: ReactNode;
  /** Par défaut la carte s'ouvre quand elle est cochée. */
  expanded?: boolean;
  /** Un champ lié est en erreur : la carte passe en rouge et reste ouverte, même décochée. */
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Option d'un choix multiple : case à gauche, toute la surface est cliquable.
 * C'est la présentation de référence du back-office pour « plusieurs choix
 * possibles, pris en compte à l'enregistrement ». Pour un réglage isolé ou à
 * effet immédiat, garder un Switch ; pour des tags, SelectableChip.
 *
 * Les champs liés (`children`) sont démontés quand la carte est repliée : leur
 * valeur doit vivre chez le parent, qui la conserve si l'option est décochée.
 */
export const ChoiceCard = ({
  checked,
  onCheckedChange,
  title,
  description,
  icon,
  details,
  trailing,
  action,
  children,
  expanded = checked,
  invalid = false,
  disabled = false,
  className,
}: ChoiceCardProps) => {
  const id = useId();
  const open = Boolean(children) && (expanded || invalid);

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col rounded-xl border bg-card transition-colors',
        checked ? cn('border-primary ring-1 ring-primary/30', CHECKED_TINT) : 'border-border',
        disabled ? 'bg-muted/50' : !checked && 'hover:border-primary/50',
        invalid && 'border-destructive bg-none dark:bg-none ring-0 hover:border-destructive',
        className,
      )}
    >
      <div className="flex flex-1 items-start">
        <label
          className={cn(
            'flex min-w-0 flex-1 items-start gap-3 self-stretch p-3',
            disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          )}
        >
          <Checkbox
            checked={checked}
            disabled={disabled}
            onCheckedChange={(value) => onCheckedChange(value === true)}
            aria-labelledby={`${id}-title`}
            aria-describedby={description ? `${id}-description` : undefined}
            className="h-5 w-5 rounded-[6px] border-muted-foreground/60 bg-card data-[state=checked]:border-primary"
          />
          {icon && <span className="flex h-5 shrink-0 items-center text-muted-foreground">{icon}</span>}
          <span className="flex min-w-0 flex-1 flex-col self-stretch">
            <span id={`${id}-title`} className="text-sm font-semibold leading-5 text-foreground">
              {title}
            </span>
            {description && (
              <span id={`${id}-description`} className="mt-0.5 text-sm text-muted-foreground">
                {description}
              </span>
            )}
            {details}
          </span>
          {trailing}
        </label>
        {action && <div className="shrink-0 p-2">{action}</div>}
      </div>
      {open && <div className="px-3 pb-3 pl-11">{children}</div>}
    </div>
  );
};
