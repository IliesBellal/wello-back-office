import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Settings2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import { isApiHttpError } from "@/services/apiClient";
import { getBookingHours, putBookingHours, type BookingHour, type BookingHourPatch } from "@/services/reservationsService";

// Créneaux de réservation (API : ib-welloresto-api docs/reservation-tables-v2.md §1).
// Les plages viennent des horaires d'ouverture et ne se créent, ne se
// suppriment ni ne changent d'heures ici : on règle seulement, pour chacune,
// si elle accepte des réservations, la première et la dernière heure de
// réservation et le nombre de places.

const DAY_LABELS: Record<number, string> = {
  1: "Lundi",
  2: "Mardi",
  3: "Mercredi",
  4: "Jeudi",
  5: "Vendredi",
  6: "Samedi",
  7: "Dimanche",
};

type EditableWindow = {
  id: string;
  dayFrom: number;
  dayTo: number;
  hourFrom: string; // HH:MM
  hourTo: string; // HH:MM
  bookingsEnabled: boolean;
  first: string; // HH:MM, "" = début de la plage
  last: string; // HH:MM, "" = fin de la plage
  capacity: number;
};

const hhmm = (value?: string | null): string => (value ? value.slice(0, 5) : "");

const toEditable = (hour: BookingHour): EditableWindow => ({
  id: hour.id,
  dayFrom: hour.day_of_week_from,
  dayTo: hour.day_of_week_to,
  hourFrom: hhmm(hour.hour_from),
  hourTo: hhmm(hour.hour_to),
  bookingsEnabled: hour.bookings_enabled !== false,
  first: hhmm(hour.first_booking_time),
  last: hhmm(hour.last_booking_time),
  capacity: hour.booking_capacity ?? 0,
});

const daysLabel = (from: number, to: number): string => {
  if (from === to || to < 1 || to > 7) return DAY_LABELS[from] ?? `Jour ${from}`;
  return `${DAY_LABELS[from] ?? from} → ${DAY_LABELS[to] ?? to}`;
};

const minutes = (value: string): number => {
  const [h, m] = value.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Position dans la plage d'ouverture (une plage qui passe minuit est un seul
// service : 00:30 vient après 23:00). null = hors de la plage.
const positionInRange = (window: EditableWindow, value: string): number | null => {
  const from = minutes(window.hourFrom);
  let span = (minutes(window.hourTo) - from + 1440) % 1440;
  if (span === 0) span = 1440;
  const rel = (minutes(value) - from + 1440) % 1440;
  return rel > span ? null : rel;
};

const validate = (window: EditableWindow): string | null => {
  const label = `${daysLabel(window.dayFrom, window.dayTo)} ${window.hourFrom}–${window.hourTo}`;
  const first = window.first ? positionInRange(window, window.first) : 0;
  const last = window.last ? positionInRange(window, window.last) : 0;
  if (first === null || last === null) {
    return `Les heures de réservation doivent être comprises dans la plage d'ouverture (${label}).`;
  }
  if (window.first && window.last && first > last) {
    return `La première heure de réservation doit précéder la dernière (${label}).`;
  }
  if (window.capacity < 0) {
    return `Le nombre de places ne peut pas être négatif (${label}).`;
  }
  return null;
};

const sameWindow = (a: EditableWindow, b: EditableWindow): boolean =>
  a.bookingsEnabled === b.bookingsEnabled && a.first === b.first && a.last === b.last && a.capacity === b.capacity;

const toPatch = (window: EditableWindow): BookingHourPatch => ({
  id: window.id,
  bookings_enabled: window.bookingsEnabled,
  first_booking_time: window.first ? `${window.first}:00` : "",
  last_booking_time: window.last ? `${window.last}:00` : "",
  booking_capacity: window.capacity,
});

const errorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
  }
  return "Impossible d'enregistrer les créneaux de réservation.";
};

interface BookingWindowsCardProps {
  /** Mode « tables » : places calculées à partir des tables (lecture seule) ; null en mode couverts. */
  tableSeats?: number | null;
}

export function BookingWindowsCard({ tableSeats = null }: BookingWindowsCardProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const hoursQuery = useQuery({ queryKey: qk.reservations.hours, queryFn: getBookingHours });
  const [windows, setWindows] = useState<EditableWindow[]>([]);

  const original = useMemo(() => (hoursQuery.data ?? []).map(toEditable), [hoursQuery.data]);

  useEffect(() => {
    setWindows(original);
  }, [original]);

  const sorted = useMemo(
    () => [...windows].sort((a, b) => a.dayFrom - b.dayFrom || a.hourFrom.localeCompare(b.hourFrom) || a.id.localeCompare(b.id)),
    [windows],
  );

  const changed = windows.filter((window) => {
    const before = original.find((item) => item.id === window.id);
    return !before || !sameWindow(before, window);
  });

  const mutation = useMutation({
    mutationFn: (payload: BookingHourPatch[]) => putBookingHours(payload),
    onSuccess: (hours) => {
      queryClient.setQueryData(qk.reservations.hours, hours);
      toast({ title: "Créneaux de réservation enregistrés" });
    },
    onError: (error) => {
      toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" });
    },
  });

  const update = (id: string, patch: Partial<EditableWindow>) => {
    setWindows((previous) => previous.map((window) => (window.id === id ? { ...window, ...patch } : window)));
  };

  const save = () => {
    for (const window of changed) {
      const error = validate(window);
      if (error) {
        toast({ title: "Validation", description: error, variant: "destructive" });
        return;
      }
    }
    if (changed.length === 0) {
      toast({ title: "Aucune modification à enregistrer" });
      return;
    }
    mutation.mutate(changed.map(toPatch));
  };

  return (
    <Card id="creneaux" className="scroll-mt-24">
      <CardHeader>
        <CardTitle>Créneaux de réservation</CardTitle>
        <CardDescription>
          Les plages viennent de vos horaires d'ouverture. Ici, vous choisissez seulement si chacune accepte des
          réservations, entre quelles heures et pour combien de couverts présents en même temps.
        </CardDescription>
        <div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/settings/establishment?tab=hours">
              <Settings2 className="mr-2 h-4 w-4" />
              Modifier les horaires d'ouverture
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {hoursQuery.isLoading && <Skeleton className="h-32 w-full" />}

        {!hoursQuery.isLoading && sorted.length === 0 && (
          <Alert>
            <AlertDescription>
              Aucun horaire d'ouverture : ajoutez vos plages dans les horaires d'ouverture pour pouvoir prendre des
              réservations.
            </AlertDescription>
          </Alert>
        )}

        {sorted.map((window) => (
          <div key={window.id} className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{daysLabel(window.dayFrom, window.dayTo)}</span>
                <span className="text-sm text-muted-foreground">
                  ouvert {window.hourFrom}–{window.hourTo}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor={`bookings-${window.id}`} className="text-sm">
                  Réservations acceptées
                </Label>
                <Switch
                  id={`bookings-${window.id}`}
                  checked={window.bookingsEnabled}
                  onCheckedChange={(checked) => update(window.id, { bookingsEnabled: checked })}
                />
              </div>
            </div>

            {window.bookingsEnabled ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Première réservation</Label>
                  <Input
                    type="time"
                    value={window.first}
                    placeholder={window.hourFrom}
                    onChange={(event) => update(window.id, { first: event.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">Vide : dès {window.hourFrom}</p>
                </div>
                <div className="space-y-1">
                  <Label>Dernière réservation</Label>
                  <Input
                    type="time"
                    value={window.last}
                    placeholder={window.hourTo}
                    onChange={(event) => update(window.id, { last: event.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">Vide : selon la durée du repas</p>
                </div>
                <div className="space-y-1">
                  <Label>Places</Label>
                  {tableSeats === null ? (
                    <>
                      <Input
                        type="number"
                        min={0}
                        value={window.capacity}
                        onChange={(event) => update(window.id, { capacity: Number(event.target.value || 0) })}
                      />
                      <p className="text-xs text-muted-foreground">Couverts présents en même temps</p>
                    </>
                  ) : (
                    <>
                      <Input type="number" value={tableSeats} readOnly disabled aria-readonly="true" />
                      <p className="text-xs text-muted-foreground">
                        Calculé à partir de vos tables ouvertes à la réservation
                      </p>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ouvert, mais aucune réservation en ligne sur cette plage. L'équipe peut encore en saisir une à la main.
              </p>
            )}
          </div>
        ))}

        {sorted.length > 0 && (
          <div className="flex justify-end">
            <Button onClick={save} disabled={mutation.isPending || changed.length === 0}>
              {mutation.isPending ? "Enregistrement..." : "Enregistrer les créneaux"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
