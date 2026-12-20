/**
 * Card d'un module à la carte (écran Abonnement & facturation) : nom, courte
 * description, prix, et mini-mockup à droite.
 *
 * Textes et prix publics : moduleOffers.ts ; mockups : ModuleMockup.tsx
 * (tous deux repris du site vitrine). Le prix public n'est affiché que pour
 * un module NON souscrit — un module actif affiche le prix réellement facturé
 * (breakdown de GET /subscriptions/current).
 */
import { ChoiceCard } from "@/components/shared/ChoiceCard";
import { Badge } from "@/components/ui/badge";

import { ModuleMockup } from "./ModuleMockup";
import { MODULE_OFFERS } from "./moduleOffers";

interface ModuleOfferCardProps {
  code: string;
  fallbackLabel: string;
  /** Actuellement souscrit (état serveur). */
  active: boolean;
  /** Sélectionné dans le formulaire (état local, peut différer de `active`). */
  selected: boolean;
  /** Prix réellement facturé si le module est actif, déjà formaté. */
  billedPrice?: string;
  billingCycleSuffix: string;
  onToggle: (checked: boolean) => void;
}

export function ModuleOfferCard({
  code,
  fallbackLabel,
  active,
  selected,
  billedPrice,
  billingCycleSuffix,
  onToggle,
}: ModuleOfferCardProps) {
  const offer = MODULE_OFFERS[code];
  const pending = selected !== active;
  const showBilled = active && billedPrice !== undefined;

  return (
    <ChoiceCard
      checked={selected}
      onCheckedChange={onToggle}
      title={offer?.name ?? fallbackLabel}
      description={offer?.description}
      details={
        <>
          {(active || pending) && (
            <span className="mt-2">
              {pending ? (
                <Badge variant="outline" className="border-primary/40 text-[10px] font-normal text-primary">
                  {selected ? "À ajouter" : "À retirer"}
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px] font-normal">
                  Actif
                </Badge>
              )}
            </span>
          )}
          <span className="mt-auto block pt-3">
            <span className="text-lg font-bold text-foreground">{showBilled ? billedPrice : offer?.publicPrice}</span>{" "}
            <span className="text-xs text-muted-foreground">HT {showBilled ? billingCycleSuffix : "/ mois"}</span>
          </span>
        </>
      }
      trailing={
        offer && (
          <span className="hidden w-36 shrink-0 sm:block">
            <ModuleMockup code={code} />
          </span>
        )
      }
    />
  );
}
