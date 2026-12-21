import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import { isApiHttpError } from "@/services/apiClient";
import {
  getBookingSettings,
  putTableFillMode,
  putTableMode,
  type BookingSettings,
  type TableFillMode,
  type TableMode,
} from "@/services/reservationsService";
import { FILL_MODES, fillModeOf } from "./placementTexts";
import { readinessMessage, tableModeActivationMessage } from "./tableModeTexts";

// Placement automatique par table (API : ib-welloresto-api docs/reservation-tables.md §8).
// Mêmes réglages que le reste de la page (cache partagé), enregistrement propre à la carte.

const errorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
  }
  return "Impossible d'enregistrer le placement automatique. Réessayez dans un instant.";
};

export function TableModeSettingsCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [activationSummary, setActivationSummary] = useState<string | null>(null);

  const settingsQuery = useQuery({ queryKey: qk.reservations.settings, queryFn: getBookingSettings });
  const settings = settingsQuery.data;

  const mutation = useMutation({
    mutationFn: ({ current, mode }: { current: BookingSettings; mode: TableMode }) => putTableMode(current, mode),
    onSuccess: (updated, { mode }) => {
      queryClient.setQueryData(qk.reservations.settings, updated);
      if (mode === "tables") {
        const summary = tableModeActivationMessage(updated.table_mode_activation?.needs_placement ?? 0);
        setActivationSummary(summary);
        toast({ title: "Placement automatique activé", description: summary });
      } else {
        setActivationSummary(null);
        toast({ title: "Placement automatique désactivé" });
      }
    },
    onError: (error) => {
      toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" });
    },
  });

  const fillMutation = useMutation({
    mutationFn: ({ current, fill }: { current: BookingSettings; fill: TableFillMode }) => putTableFillMode(current, fill),
    onSuccess: (updated) => {
      queryClient.setQueryData(qk.reservations.settings, updated);
      void queryClient.invalidateQueries({ queryKey: qk.reservations.tablePriority });
      toast({ title: "Type de remplissage enregistré", description: "Il s'applique aux prochaines réservations placées." });
    },
    onError: (error) => {
      toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" });
    },
  });

  // Ancienne API (sans le mode) : rien à afficher.
  if (!settings || settings.table_mode === undefined) return null;

  const enabled = settings.table_mode === "tables";
  const readiness = settings.table_mode_readiness;
  const ready = readiness?.ready ?? false;
  const notReadyMessage = !enabled && !ready ? readinessMessage(readiness?.reasons ?? []) : null;

  const change = (mode: TableMode) => mutation.mutate({ current: settings, mode });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutGrid className="h-5 w-5" aria-hidden />
          Placement automatique par table
        </CardTitle>
        <CardDescription>
          Chaque réservation confirmée est placée sur une table libre, ou sur des tables rapprochées pour un grand
          groupe, selon le type de remplissage. En ligne, seuls les créneaux où une table est libre sont proposés ;
          si besoin, des réservations des jours suivants sont déplacées pour faire de la place (jamais le jour même,
          jamais une table choisie par l'équipe).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-md border px-4 py-3">
          <div className="space-y-1">
            <Label htmlFor="table-mode-switch" className="font-medium">
              Placer les réservations sur les tables du plan de salle
            </Label>
            <p className="text-sm text-muted-foreground">
              {enabled
                ? "Une réservation sans table libre reste acceptée par l'équipe et apparaît « À placer »."
                : "Désactivé : les réservations sont comptées en couverts, l'équipe attribue les tables."}
            </p>
          </div>
          <Switch
            id="table-mode-switch"
            checked={enabled}
            disabled={mutation.isPending || (!enabled && !ready)}
            onCheckedChange={(checked) => (checked ? setConfirmOpen(true) : change("covers"))}
          />
        </div>

        {notReadyMessage && (
          <Alert>
            <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{notReadyMessage}</span>
              <Link to="/locations" className="font-medium text-primary underline-offset-4 hover:underline">
                Ouvrir le plan de salle
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {enabled && readiness && (
          <p className="text-sm text-muted-foreground">
            {readiness.active_tables_with_seats} table{readiness.active_tables_with_seats > 1 ? "s" : ""} et{" "}
            {readiness.combinations} combinaison{readiness.combinations > 1 ? "s" : ""} de tables utilisées.{" "}
            <Link to="/locations" className="font-medium text-primary underline-offset-4 hover:underline">
              Modifier le plan de salle
            </Link>
          </p>
        )}

        {enabled && (
          <div className="space-y-2">
            <Label className="font-medium">Type de remplissage</Label>
            <RadioGroup
              value={fillModeOf(settings.table_fill_mode)}
              onValueChange={(value) => fillMutation.mutate({ current: settings, fill: value as TableFillMode })}
              disabled={fillMutation.isPending}
              className="gap-2"
            >
              {FILL_MODES.map((mode) => (
                <label
                  key={mode.value}
                  htmlFor={`fill-${mode.value}`}
                  className="flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3"
                >
                  <RadioGroupItem id={`fill-${mode.value}`} value={mode.value} className="mt-1" />
                  <span className="space-y-1">
                    <span className="block text-sm font-medium">{mode.label}</span>
                    <span className="block text-sm text-muted-foreground">{mode.description}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
            <p className="text-xs text-muted-foreground">
              Un changement vaut pour les prochaines réservations placées ; rien n'est déplacé.
            </p>
          </div>
        )}

        {enabled && activationSummary && (
          <Alert>
            <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{activationSummary}</span>
              <Link to="/reservations/list" className="font-medium text-primary underline-offset-4 hover:underline">
                Voir les réservations
              </Link>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Activer le placement automatique ?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Les nouvelles réservations seront placées sur les tables de votre plan de salle, et les créneaux
                  proposés en ligne tiendront compte des tables libres.
                </p>
                <p>
                  Aucune réservation déjà enregistrée n'est déplacée. Celles à venir qui n'ont pas de table seront
                  signalées « À placer » pour que l'équipe leur en attribue une.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                change("tables");
              }}
            >
              Activer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
