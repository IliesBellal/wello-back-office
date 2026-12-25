import { useCallback, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { guaranteeDetailKey } from "@/components/reservations/guaranteeTexts";
import { qk } from "@/lib/queryKeys";
import { bookingGuaranteeService, formatCents, guaranteeErrorMessage } from "@/services/bookingGuaranteeService";
import {
  acceptDayBooking,
  bookingErrorMessage,
  cancelBooking,
  completeBooking,
  denyDayBooking,
  markNoShow,
  seatBooking,
} from "@/services/bookingDayService";
import { getDeletionReasonsForBookings } from "@/services/reservationsService";

/** Ce que les actions doivent savoir d'une réservation. */
export interface ActionBooking {
  booking_id: string;
  status: string;
  name: string;
  guarantee_status?: string;
}

type Confirm = { kind: "deny" | "cancel" | "no_show"; booking: ActionBooking } | null;

export interface BookingActions {
  accept: (b: ActionBooking) => void;
  seat: (b: ActionBooking) => void;
  complete: (b: ActionBooking) => void;
  askDeny: (b: ActionBooking) => void;
  askCancel: (b: ActionBooking) => void;
  askNoShow: (b: ActionBooking) => void;
  /** Réservation en cours d'enregistrement. */
  busyId: string | null;
  /** Fenêtres de confirmation, à rendre une fois dans la page. */
  dialogs: ReactNode;
}

/** Actions de l'équipe sur une réservation, communes à toutes les vues. */
export function useBookingActions(): BookingActions {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const run = useCallback(
    async (b: ActionBooking, action: () => Promise<void>, done: string): Promise<boolean> => {
      setBusyId(b.booking_id);
      try {
        await action();
        toast.success(done);
        return true;
      } catch (error) {
        toast.error(bookingErrorMessage(error));
        return false;
      } finally {
        setBusyId(null);
        void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
      }
    },
    [queryClient],
  );

  const name = (b: ActionBooking) => b.name || "Client";

  return {
    accept: (b) => void run(b, () => acceptDayBooking(b.booking_id), `${name(b)} : réservation acceptée.`),
    seat: (b) => void run(b, () => seatBooking(b.booking_id), `${name(b)} : client installé.`),
    complete: (b) => void run(b, () => completeBooking(b.booking_id), `${name(b)} : service terminé.`),
    askDeny: (booking) => setConfirm({ kind: "deny", booking }),
    askCancel: (booking) => setConfirm({ kind: "cancel", booking }),
    askNoShow: (booking) => setConfirm({ kind: "no_show", booking }),
    busyId,
    dialogs: confirm ? (
      <ConfirmDialog key={`${confirm.kind}-${confirm.booking.booking_id}`} confirm={confirm} run={run} onClose={() => setConfirm(null)} />
    ) : null,
  };
}

const TEXTS = {
  deny: {
    title: (n: string) => `Refuser la demande de ${n} ?`,
    text: "Le client est prévenu que sa demande n'a pas été acceptée.",
    action: "Refuser la demande",
    done: "demande refusée.",
  },
  cancel: {
    title: (n: string) => `Annuler la réservation de ${n} ?`,
    text: "Le client est prévenu et ses places redeviennent libres.",
    action: "Annuler la réservation",
    done: "réservation annulée.",
  },
  no_show: {
    title: (n: string) => `${n} n'est pas venu ?`,
    text: "La réservation est notée « Absent » et sa table redevient libre. Si le client arrive en retard, vous pourrez encore l'installer.",
    action: "Noter absent",
    done: "noté absent.",
  },
} as const;

interface ConfirmDialogProps {
  confirm: NonNullable<Confirm>;
  run: (b: ActionBooking, action: () => Promise<void>, done: string) => Promise<boolean>;
  onClose: () => void;
}

function ConfirmDialog({ confirm, run, onClose }: ConfirmDialogProps) {
  const { kind, booking } = confirm;
  const queryClient = useQueryClient();
  const texts = TEXTS[kind];
  const withReason = kind !== "no_show";
  const [reasonId, setReasonId] = useState("");
  const [bill, setBill] = useState<"no" | "yes" | "">("");
  const [working, setWorking] = useState(false);

  const reasons = useQuery({
    queryKey: qk.reservations.deletionReasons,
    queryFn: getDeletionReasonsForBookings,
    enabled: withReason,
    staleTime: 300_000,
  });
  // Carte enregistrée et délai d'annulation gratuite dépassé : l'équipe choisit
  // de facturer ou non. Jamais prélevé automatiquement après une annulation par
  // le restaurant.
  const guarantee = useQuery({
    queryKey: guaranteeDetailKey(booking.booking_id),
    queryFn: () => bookingGuaranteeService.getDetail(booking.booking_id),
    enabled: kind === "cancel",
    retry: false,
  });
  const detail = kind === "cancel" ? guarantee.data : null;
  const asksBilling = Boolean(detail?.cancel_would_be_late);
  const amount = detail ? formatCents(detail.max_amount_cents) : "";

  const needsReason = withReason && (reasons.data?.length ?? 0) > 0 && !reasonId;
  const loading = (withReason && reasons.isLoading) || (kind === "cancel" && guarantee.isLoading);

  const submit = async () => {
    setWorking(true);
    const late = asksBilling && bill === "yes";
    const reason = reasonId || undefined;
    const ok = await run(
      booking,
      () =>
        kind === "deny"
          ? denyDayBooking(booking.booking_id, reason)
          : kind === "cancel"
            ? cancelBooking(booking.booking_id, reason, late)
            : markNoShow(booking.booking_id),
      `${booking.name || "Client"} : ${texts.done}`,
    );
    if (ok && late && detail) {
      try {
        const result = await bookingGuaranteeService.charge(booking.booking_id, detail.max_amount_cents);
        if (result.status === "charged") toast.success(result.message);
        else toast.warning(result.message);
      } catch (error) {
        toast.error(guaranteeErrorMessage(error));
      }
      void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
    }
    onClose();
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !working && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{texts.title(booking.name || "ce client")}</AlertDialogTitle>
          <AlertDialogDescription>{texts.text}</AlertDialogDescription>
        </AlertDialogHeader>

        {withReason && (reasons.data?.length ?? 0) > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="booking-reason">Motif</Label>
            <Select value={reasonId} onValueChange={setReasonId}>
              <SelectTrigger id="booking-reason">
                <SelectValue placeholder="Choisir un motif" />
              </SelectTrigger>
              <SelectContent>
                {(reasons.data ?? []).map((r) => (
                  <SelectItem key={r.deletion_reason_id} value={r.deletion_reason_id}>
                    {r.label || r.deletion_reason_desc}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {asksBilling && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">Facturer l'annulation ?</p>
            <p>Le délai d'annulation gratuite est dépassé et le client a enregistré sa carte.</p>
            <RadioGroup value={bill} onValueChange={(v) => setBill(v as "no" | "yes")} className="gap-2">
              <label className="flex cursor-pointer items-start gap-2">
                <RadioGroupItem value="no" className="mt-0.5" />
                <span>Ne pas facturer, sa carte est libérée</span>
              </label>
              <label className="flex cursor-pointer items-start gap-2">
                <RadioGroupItem value="yes" className="mt-0.5" />
                <span>Prélever {amount} sur sa carte, il reçoit son ticket par e-mail</span>
              </label>
            </RadioGroup>
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={working}>Retour</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={working || loading || needsReason || (asksBilling && !bill)}
            onClick={() => void submit()}
          >
            {working ? "Un instant…" : bill === "yes" ? `Annuler et prélever ${amount}` : texts.action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
