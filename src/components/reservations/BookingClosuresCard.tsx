import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import { isApiHttpError } from "@/services/apiClient";
import {
  createBookingClosure,
  deleteBookingClosure,
  getTablePriority,
  listBookingClosures,
  type BookingClosure,
  type CreateBookingClosureRequest,
} from "@/services/reservationsService";
import { closureDraftError, closureRequest, emptyClosureDraft, type ClosureDraft } from "./closureForm";
import { closureEffectsText, closurePeriodText } from "./placementTexts";

// Fermetures à la réservation d'une salle ou d'une table
// (API : docs/reservation-tables-v2.md §3.3).

const errorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
  }
  return "Impossible d'enregistrer la fermeture.";
};

export function BookingClosuresCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const closuresQuery = useQuery({ queryKey: qk.reservations.closures, queryFn: listBookingClosures });
  const plan = useQuery({ queryKey: qk.reservations.tablePriority, queryFn: getTablePriority });
  const [draft, setDraft] = useState<ClosureDraft | null>(null);
  const [toDelete, setToDelete] = useState<BookingClosure | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: qk.reservations.closures });
    void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
  };

  const create = useMutation({
    mutationFn: (req: CreateBookingClosureRequest) => createBookingClosure(req),
    onSuccess: (result) => {
      setDraft(null);
      refresh();
      toast({ title: `${result.closure?.name ?? "Fermeture"} fermée à la réservation`, description: closureEffectsText(result) });
    },
    onError: (error) => toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteBookingClosure(id),
    onSuccess: (result) => {
      setToDelete(null);
      refresh();
      toast({ title: "Réouverte à la réservation", description: closureEffectsText(result, true) });
    },
    onError: (error) => toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" }),
  });

  const closures = closuresQuery.data ?? [];
  const floors = plan.data?.floors ?? [];
  const draftError = draft ? closureDraftError(draft) : null;
  const update = (patch: Partial<ClosureDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5" aria-hidden />
          Fermetures à la réservation
        </CardTitle>
        <CardDescription>
          Une salle ou une table fermée (terrasse en hiver, table en réparation) reste sur le plan, mais n'est plus
          proposée en ligne ni choisie par le placement automatique. Les réservations placées automatiquement dessus
          sont replacées ; celles placées par l'équipe restent, avec une alerte.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {closures.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune fermeture en cours ou à venir.</p>
        ) : (
          <ul className="space-y-2">
            {closures.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {c.name}{" "}
                    <Badge variant="outline" className="ml-1">
                      {c.floor_id ? "Salle" : "Table"}
                    </Badge>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Fermée {closurePeriodText(c)}
                    {c.label ? ` · ${c.label}` : ""}
                    {c.created_by_name ? ` · par ${c.created_by_name}` : ""}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setToDelete(c)}>
                  <Trash2 className="mr-1 h-4 w-4" />
                  Rouvrir
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" onClick={() => setDraft(emptyClosureDraft())} disabled={floors.length === 0}>
          <Plus className="mr-2 h-4 w-4" />
          Fermer une salle ou une table
        </Button>
      </CardContent>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fermer à la réservation</DialogTitle>
            <DialogDescription>Dates du restaurant, comprises.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label>Salle ou table</Label>
                <Select value={draft.target} onValueChange={(target) => update({ target })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir" />
                  </SelectTrigger>
                  <SelectContent>
                    {floors.map((f) => (
                      <SelectGroup key={f.floor_id}>
                        <SelectLabel>{f.name}</SelectLabel>
                        <SelectItem value={`floor:${f.floor_id}`}>Toute la salle « {f.name} »</SelectItem>
                        {f.tables.map((t) => (
                          <SelectItem key={t.location_id} value={`table:${t.location_id}`}>
                            Table {t.location_name} ({t.seats} places)
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="closure-from">Du</Label>
                  <Input id="closure-from" type="date" value={draft.startsOn} onChange={(e) => update({ startsOn: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="closure-to">Au</Label>
                  <Input
                    id="closure-to"
                    type="date"
                    value={draft.openEnded ? "" : draft.endsOn}
                    disabled={draft.openEnded}
                    onChange={(e) => update({ endsOn: e.target.value })}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={draft.openEnded} onCheckedChange={(v) => update({ openEnded: v === true, yearly: false })} />
                Sans limite (jusqu'à réouverture)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={draft.yearly}
                  disabled={draft.openEnded}
                  onCheckedChange={(v) => update({ yearly: v === true })}
                />
                Chaque année aux mêmes dates (période de moins d'un an)
              </label>
              <div className="space-y-1">
                <Label htmlFor="closure-label">Motif (facultatif)</Label>
                <Input
                  id="closure-label"
                  maxLength={100}
                  value={draft.label}
                  placeholder="Terrasse fermée l'hiver"
                  onChange={(e) => update({ label: e.target.value })}
                />
              </div>
              {draftError && <p className="text-sm text-muted-foreground">{draftError}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>
              Annuler
            </Button>
            <Button disabled={!draft || draftError !== null || create.isPending} onClick={() => draft && create.mutate(closureRequest(draft))}>
              {create.isPending ? "Enregistrement..." : "Fermer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rouvrir « {toDelete?.name} » à la réservation ?</AlertDialogTitle>
            <AlertDialogDescription>
              Elle sera de nouveau proposée en ligne. Les réservations à placer de la période sont replacées si possible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove.mutate(toDelete.id)}>Rouvrir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
