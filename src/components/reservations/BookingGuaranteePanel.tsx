import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CreditCard, Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  bookingGuaranteeService,
  formatCents,
  GUARANTEE_STATUS_LABELS,
  guaranteeErrorMessage,
  parseEurosToCents,
  type GuaranteeDetail,
  type GuaranteeHistoryItem,
} from "@/services/bookingGuaranteeService";
import { GUARANTEES_TO_PROCESS_KEY, guaranteeDetailKey, guaranteeStatusClassName } from "./guaranteeTexts";

// Empreinte bancaire d'une réservation : état, historique et actions du
// personnel (API : ib-welloresto-api docs/reservation-empreinte.md §7).


const EVENT_LABELS: Record<string, string> = {
  guarantee_requested: "Carte demandée à la réservation en ligne",
  guarantee_saved: "Carte enregistrée par le client",
  guarantee_unavailable: "Réservation confirmée sans carte (paiement indisponible)",
  guarantee_charge_attempted: "Prélèvement demandé",
  guarantee_charged: "Frais prélevés",
  guarantee_charge_failed: "Prélèvement refusé",
  guarantee_payment_link_sent: "Lien de paiement envoyé",
  guarantee_released: "Carte libérée",
  guarantee_expired: "Délai de prélèvement dépassé",
  guarantee_refund_requested: "Remboursement demandé",
  guarantee_refunded: "Frais remboursés",
  guarantee_disputed: "Paiement contesté par le client",
  guarantee_dispute_closed: "Contestation close",
  guarantee_receipt_email_failed: "Ticket non envoyé par e-mail",
  guarantee_late_cancellation: "Annulation tardive",
};

const SOURCE_LABELS: Record<string, string> = {
  pos: "depuis la caisse",
  backoffice: "depuis le back-office",
  // Événements du client : le libellé le dit déjà.
  public: "",
  system: "automatiquement",
  sms: "par SMS",
};

const formatDateTime = (value?: string): string => {
  if (!value) return "-";
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? "-" : format(parsed, "dd/MM/yyyy 'à' HH:mm", { locale: fr });
};

function historyLine(item: GuaranteeHistoryItem): string {
  const label = EVENT_LABELS[item.event_type] ?? item.event_type;
  const amount = typeof item.metadata?.amount_cents === "number" ? ` ${formatCents(item.metadata.amount_cents)}` : "";
  const channel =
    item.event_type === "guarantee_payment_link_sent" && typeof item.metadata?.channel === "string"
      ? item.metadata.channel === "sms"
        ? " par SMS"
        : " par e-mail"
      : "";
  const source = item.source && SOURCE_LABELS[item.source] ? ` ${SOURCE_LABELS[item.source]}` : "";
  return `${label}${amount}${channel}${source}`;
}

type PendingAction =
  | { kind: "charge"; cents: number }
  | { kind: "release" }
  | { kind: "refund"; cents: number }
  | null;

export function BookingGuaranteePanel({ bookingId }: { bookingId: string }) {
  const query = useQuery({
    queryKey: guaranteeDetailKey(bookingId),
    queryFn: () => bookingGuaranteeService.getDetail(bookingId),
  });

  if (query.isLoading) return <Skeleton className="h-32" />;
  if (query.isError) {
    return (
      <div className="rounded-md border p-4 text-sm text-muted-foreground">
        L'empreinte bancaire n'a pas pu être chargée. Réessayez dans un instant.
      </div>
    );
  }
  if (!query.data) return null;
  return <GuaranteeDetailView bookingId={bookingId} detail={query.data} />;
}

export function GuaranteeDetailView({ bookingId, detail }: { bookingId: string; detail: GuaranteeDetail }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const g = detail.guarantee;
  const [amount, setAmount] = useState(() => (detail.max_amount_cents / 100).toFixed(2).replace(".", ","));
  const [refundAmount, setRefundAmount] = useState(() => (detail.refundable_cents / 100).toFixed(2).replace(".", ","));
  const [channel, setChannel] = useState<"email" | "sms">("email");
  const [pending, setPending] = useState<PendingAction>(null);

  useEffect(() => {
    setAmount((detail.max_amount_cents / 100).toFixed(2).replace(".", ","));
    setRefundAmount((detail.refundable_cents / 100).toFixed(2).replace(".", ","));
  }, [detail.max_amount_cents, detail.refundable_cents]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: guaranteeDetailKey(bookingId) });
    queryClient.invalidateQueries({ queryKey: GUARANTEES_TO_PROCESS_KEY });
  };

  const fail = (title: string) => (error: unknown) => {
    toast({ title, description: guaranteeErrorMessage(error), variant: "destructive" });
    refresh();
  };

  const charge = useMutation({
    mutationFn: (cents: number) => bookingGuaranteeService.charge(bookingId, cents),
    onSuccess: (res) => {
      const titles: Record<string, string> = {
        charged: "Frais prélevés",
        charge_pending: "Prélèvement en cours",
        charge_failed: "Prélèvement refusé",
        requires_action: "Validation demandée par la banque",
      };
      toast({
        title: titles[res.status] ?? "Prélèvement",
        description: res.message,
        variant: res.status === "charge_failed" ? "destructive" : undefined,
      });
      refresh();
    },
    onError: fail("Prélèvement impossible"),
  });

  const link = useMutation({
    mutationFn: (cents: number) => bookingGuaranteeService.sendPaymentLink(bookingId, cents, channel),
    onSuccess: (res) => {
      toast({
        title: "Lien de paiement envoyé",
        description: `Le client a jusqu'au ${formatDateTime(res.expires_at)} pour régler.`,
      });
      refresh();
    },
    onError: fail("Envoi impossible"),
  });

  const release = useMutation({
    mutationFn: () => bookingGuaranteeService.release(bookingId),
    onSuccess: () => {
      toast({ title: "Carte libérée", description: "Plus aucun frais ne pourra être prélevé." });
      refresh();
    },
    onError: fail("Libération impossible"),
  });

  const refund = useMutation({
    mutationFn: (cents: number) => bookingGuaranteeService.refund(bookingId, cents),
    onSuccess: () => {
      toast({ title: "Remboursement demandé", description: "Le client sera remboursé sous quelques jours." });
      refresh();
    },
    onError: fail("Remboursement impossible"),
  });

  const busy = charge.isPending || link.isPending || release.isPending || refund.isPending;
  const amountCents = parseEurosToCents(amount);
  const amountValid = amountCents !== null && amountCents >= 1 && amountCents <= detail.max_amount_cents;
  const refundCents = parseEurosToCents(refundAmount);
  const refundValid = refundCents !== null && refundCents >= 1 && refundCents <= detail.refundable_cents;
  const card = detail.card ? `la carte ${detail.card}` : "la carte du client";

  const confirm = () => {
    if (!pending) return;
    if (pending.kind === "charge") charge.mutate(pending.cents);
    if (pending.kind === "release") release.mutate();
    if (pending.kind === "refund") refund.mutate(pending.cents);
    setPending(null);
  };

  return (
    <div className="space-y-4 rounded-md border p-4" data-testid="booking-guarantee">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <CreditCard className="h-4 w-4 text-muted-foreground" />
          Empreinte bancaire
        </h3>
        <Badge className={guaranteeStatusClassName(g.status)}>{GUARANTEE_STATUS_LABELS[g.status] ?? g.status}</Badge>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Carte</dt>
          <dd className="font-medium">{detail.card ?? "-"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Frais prévus</dt>
          <dd className="font-medium">
            {formatCents(detail.max_amount_cents)}
            {g.party_size > 1 && (
              <span className="font-normal text-muted-foreground">
                {" "}
                ({formatCents(g.amount_per_person_cents)} × {g.party_size})
              </span>
            )}
          </dd>
        </div>
        {g.charged_amount_cents ? (
          <div>
            <dt className="text-xs uppercase text-muted-foreground">Prélevé</dt>
            <dd className="font-medium">
              {formatCents(g.charged_amount_cents)}
              {g.refunded_amount_cents > 0 && (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  (dont {formatCents(g.refunded_amount_cents)} remboursés)
                </span>
              )}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Prélèvement possible jusqu'au</dt>
          <dd className="font-medium">{formatDateTime(g.charge_deadline)}</dd>
        </div>
        {detail.late_cancellation && (
          <div>
            <dt className="text-xs uppercase text-muted-foreground">Annulation</dt>
            <dd className="font-medium">Tardive</dd>
          </div>
        )}
      </dl>

      {g.policy_text && <p className="text-xs text-muted-foreground">Conditions acceptées : {g.policy_text}</p>}

      {(detail.can_charge || detail.can_send_link) && (
        <div className="space-y-3 rounded-md bg-muted/40 p-3">
          <div className="space-y-1.5">
            <Label htmlFor="guarantee-charge-amount">
              {detail.fee_label ?? "Frais"} (au plus {formatCents(detail.max_amount_cents)})
            </Label>
            <div className="relative max-w-[200px]">
              <Input
                id="guarantee-charge-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
            {!amountValid && (
              <p className="text-xs text-destructive">
                Montant entre 0,01 € et {formatCents(detail.max_amount_cents)}.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {detail.can_charge && (
              <Button
                disabled={!amountValid || busy}
                onClick={() => amountCents && setPending({ kind: "charge", cents: amountCents })}
              >
                {charge.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Prélever
              </Button>
            )}
            {detail.can_send_link && (
              <>
                <Select value={channel} onValueChange={(v) => setChannel(v as "email" | "sms")}>
                  <SelectTrigger className="w-[130px]" aria-label="Envoi du lien">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">Par e-mail</SelectItem>
                    <SelectItem value="sms">Par SMS</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  disabled={!amountValid || busy}
                  onClick={() => amountCents && link.mutate(amountCents)}
                >
                  {link.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Envoyer un lien de paiement
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {detail.can_refund && (
        <div className="flex flex-wrap items-end gap-2 rounded-md bg-muted/40 p-3">
          <div className="space-y-1.5">
            <Label htmlFor="guarantee-refund-amount">À rembourser (au plus {formatCents(detail.refundable_cents)})</Label>
            <div className="relative max-w-[200px]">
              <Input
                id="guarantee-refund-amount"
                inputMode="decimal"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            disabled={!refundValid || busy}
            onClick={() => refundCents && setPending({ kind: "refund", cents: refundCents })}
          >
            {refund.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Rembourser
          </Button>
        </div>
      )}

      {detail.can_release && (
        <Button variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => setPending({ kind: "release" })}>
          {release.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Libérer la carte
        </Button>
      )}

      {detail.history.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase text-muted-foreground">Historique</h4>
          <ul className="space-y-1.5 text-sm">
            {[...detail.history].reverse().map((item, index) => (
              <li key={`${item.event_type}-${item.created_at}-${index}`} className="flex gap-3">
                <span className="shrink-0 tabular-nums text-muted-foreground">{formatDateTime(item.created_at)}</span>
                <span>{historyLine(item)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.kind === "charge" && `Prélever ${formatCents(pending.cents)} ?`}
              {pending?.kind === "refund" && `Rembourser ${formatCents(pending.cents)} ?`}
              {pending?.kind === "release" && "Libérer la carte ?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.kind === "charge" &&
                `${detail.fee_label ?? "Les frais"} seront prélevés sur ${card}. Le client recevra son ticket par e-mail.`}
              {pending?.kind === "refund" && "Le remboursement part sur la carte du client ; un avoir est créé."}
              {pending?.kind === "release" && "Plus aucun frais ne pourra être prélevé sur cette réservation."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirm}>Confirmer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
