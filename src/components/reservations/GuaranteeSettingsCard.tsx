import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  bookingGuaranteeService,
  guaranteeErrorMessage,
  parseEurosToCents,
  type GuaranteeSettings,
} from "@/services/bookingGuaranteeService";
import { integrationsService } from "@/services/integrationsService";
import { cancellationExplanation, GUARANTEE_SETTINGS_KEY, guaranteePolicyPreview } from "./guaranteeTexts";

// Empreinte bancaire des réservations en ligne : réglages (API : ib-welloresto-api
// docs/reservation-empreinte.md §4). Enregistrement propre à la carte.

export function GuaranteeSettingsCard() {
  const query = useQuery({
    queryKey: GUARANTEE_SETTINGS_KEY,
    queryFn: bookingGuaranteeService.getSettings,
  });

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="py-6">
          <Skeleton className="h-40" />
        </CardContent>
      </Card>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Empreinte bancaire</CardTitle>
          <CardDescription>Ce réglage est indisponible pour le moment. Réessayez dans un instant.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return <GuaranteeSettingsForm settings={query.data} />;
}

const euros = (cents: number | null): string =>
  cents ? (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "";

export function GuaranteeSettingsForm({ settings }: { settings: GuaranteeSettings }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(settings.guarantee_enabled);
  const [amount, setAmount] = useState(euros(settings.guarantee_amount_per_person_cents));
  const [minParty, setMinParty] = useState(String(settings.guarantee_min_party_size || 1));
  const [freeHours, setFreeHours] = useState(String(settings.guarantee_free_cancellation_hours));
  const [autoCharge, setAutoCharge] = useState(settings.guarantee_auto_charge ?? false);
  const [onboarding, setOnboarding] = useState(false);

  useEffect(() => {
    setEnabled(settings.guarantee_enabled);
    setAmount(euros(settings.guarantee_amount_per_person_cents));
    setMinParty(String(settings.guarantee_min_party_size || 1));
    setFreeHours(String(settings.guarantee_free_cancellation_hours));
    setAutoCharge(settings.guarantee_auto_charge ?? false);
  }, [settings]);
  const autoChargeDays = settings.auto_charge_delay_days || 5;

  const amountCents = amount.trim() === "" ? null : parseEurosToCents(amount);
  const minPartySize = Number.parseInt(minParty, 10);
  const freeCancellationHours = Number.parseInt(freeHours, 10);

  const errors = {
    amount:
      amount.trim() !== "" && (amountCents === null || amountCents < 100 || amountCents > 50000)
        ? "Entre 1 € et 500 € par personne."
        : enabled && amountCents === null
          ? "Indiquez le montant par personne."
          : undefined,
    minParty: !Number.isInteger(minPartySize) || minPartySize < 1 ? "Au moins 1 couvert." : undefined,
    freeHours:
      !Number.isInteger(freeCancellationHours) || freeCancellationHours < 0 || freeCancellationHours > 168
        ? "Entre 0 et 168 heures."
        : undefined,
  };
  const valid = !errors.amount && !errors.minParty && !errors.freeHours;

  const dirty =
    enabled !== settings.guarantee_enabled ||
    amountCents !== settings.guarantee_amount_per_person_cents ||
    minPartySize !== settings.guarantee_min_party_size ||
    freeCancellationHours !== settings.guarantee_free_cancellation_hours ||
    autoCharge !== (settings.guarantee_auto_charge ?? false);

  const previewPartySize = Math.max(settings.policy_preview_party_size || 2, Number.isInteger(minPartySize) ? minPartySize : 1);
  const preview = useMemo(
    () =>
      amountCents && amountCents >= 100 && Number.isInteger(freeCancellationHours)
        ? guaranteePolicyPreview(
            amountCents,
            Math.max(0, freeCancellationHours),
            previewPartySize,
            autoCharge ? autoChargeDays : null,
          )
        : "",
    [amountCents, freeCancellationHours, previewPartySize, autoCharge, autoChargeDays],
  );

  const save = useMutation({
    mutationFn: () =>
      bookingGuaranteeService.putSettings({
        guarantee_enabled: enabled,
        guarantee_amount_per_person_cents: amountCents,
        guarantee_min_party_size: minPartySize,
        guarantee_free_cancellation_hours: freeCancellationHours,
        guarantee_auto_charge: autoCharge,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(GUARANTEE_SETTINGS_KEY, next);
      toast({
        title: "Empreinte bancaire enregistrée",
        description: next.guarantee_enabled
          ? "Les clients qui réservent en ligne enregistreront leur carte."
          : "Les réservations en ligne se font sans carte bancaire.",
      });
    },
    onError: (error) => {
      toast({ title: "Enregistrement impossible", description: guaranteeErrorMessage(error), variant: "destructive" });
    },
  });

  const startOnboarding = async () => {
    setOnboarding(true);
    try {
      const { url } = await integrationsService.startScanNOrderOnboarding();
      window.location.href = url;
    } catch {
      setOnboarding(false);
      toast({
        title: "Activation impossible",
        description: "La page d'activation des paiements n'a pas pu s'ouvrir. Réessayez dans un instant.",
        variant: "destructive",
      });
    }
  };

  const cancelLimit = settings.cancel_booking_limit_offset_hours;
  const stripeReady = settings.stripe_ready;
  const switchDisabled = !stripeReady && !enabled;

  return (
    <Card data-testid="guarantee-settings">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-muted-foreground" />
              Empreinte bancaire
            </CardTitle>
            <CardDescription>
              Limitez les absences : le client enregistre sa carte en réservant en ligne. Rien n'est prélevé à la
              réservation ; en cas d'absence ou d'annulation tardive, vous prélevez les frais depuis la caisse ou le
              back-office, ou automatiquement si vous l'activez.
            </CardDescription>
          </div>
          <Badge
            className={
              settings.guarantee_enabled
                ? "shrink-0 border-transparent bg-emerald-100 text-emerald-800"
                : "shrink-0 border-transparent bg-zinc-100 text-zinc-700"
            }
          >
            {settings.guarantee_enabled ? "Activée" : "Désactivée"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {!stripeReady && (
          <Alert className="border-amber-300 bg-amber-50 text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>
              {settings.stripe_status === "unknown"
                ? "Votre compte de paiement n'a pas pu être vérifié"
                : "Paiements en ligne à activer"}
            </AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                {settings.stripe_status === "unknown"
                  ? "Réessayez dans quelques instants."
                  : "L'empreinte bancaire utilise votre compte de paiements en ligne (le même que ScanNOrder). Activez-le pour la proposer à vos clients."}
              </p>
              {settings.stripe_status !== "unknown" && (
                <Button size="sm" variant="outline" onClick={startOnboarding} disabled={onboarding}>
                  {onboarding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Activer les paiements
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <div className="space-y-0.5">
            <Label htmlFor="guarantee-enabled" className="text-sm font-medium">
              Demander une empreinte bancaire
            </Label>
            <p className="text-sm text-muted-foreground">Pour les réservations faites en ligne.</p>
          </div>
          <Switch id="guarantee-enabled" checked={enabled} onCheckedChange={setEnabled} disabled={switchDisabled} />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="guarantee-amount">Frais par personne</Label>
            <div className="relative">
              <Input
                id="guarantee-amount"
                inputMode="decimal"
                placeholder="20"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
            {errors.amount && <p className="text-xs text-destructive">{errors.amount}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="guarantee-min-party">À partir de</Label>
            <div className="relative">
              <Input
                id="guarantee-min-party"
                type="number"
                min={1}
                value={minParty}
                onChange={(e) => setMinParty(e.target.value)}
                className="pr-20"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                couverts
              </span>
            </div>
            {errors.minParty && <p className="text-xs text-destructive">{errors.minParty}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="guarantee-free-hours">Annulation gratuite jusqu'à</Label>
            <div className="relative">
              <Input
                id="guarantee-free-hours"
                type="number"
                min={0}
                max={168}
                value={freeHours}
                onChange={(e) => setFreeHours(e.target.value)}
                className="pr-24"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                h avant
              </span>
            </div>
            {errors.freeHours && <p className="text-xs text-destructive">{errors.freeHours}</p>}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <div className="space-y-0.5">
            <Label htmlFor="guarantee-auto-charge" className="text-sm font-medium">
              Prélever automatiquement
            </Label>
            <p className="text-sm text-muted-foreground" data-testid="guarantee-auto-charge-explanation">
              Absence notée par votre équipe ou annulation tardive faite par le client : les frais sont prélevés{" "}
              {autoChargeDays} jours après la réservation, à 10 h, sans geste de votre part. Le client est prévenu par
              e-mail ; vous pouvez annuler le prélèvement d'ici là, depuis la caisse ou le back-office. Une annulation
              faite par votre équipe n'est jamais prélevée automatiquement : vous choisissez sur le moment. Les
              empreintes déjà enregistrées gardent les conditions acceptées par le client.
            </p>
          </div>
          <Switch id="guarantee-auto-charge" checked={autoCharge} onCheckedChange={setAutoCharge} />
        </div>

        {!errors.freeHours && (
          <p className="text-sm text-muted-foreground" data-testid="guarantee-cancel-explanation">
            {cancellationExplanation(freeCancellationHours, cancelLimit)}
          </p>
        )}

        {preview && (
          <div className="rounded-lg border bg-muted/40 p-4 space-y-2">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" />
              Ce que verra votre client ({previewPartySize} couverts)
            </p>
            <p className="text-sm" data-testid="guarantee-preview">
              {preview}
            </p>
          </div>
        )}

        <Separator />

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">TVA des frais</dt>
            <dd className="font-medium">
              {settings.tva_available
                ? `${settings.tva_rate.toLocaleString("fr-FR")} %`
                : "Non disponible : contactez le support WelloResto"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Délai pour prélever</dt>
            <dd className="font-medium">Jusqu'à {settings.charge_window_days} jours après la réservation</dd>
          </div>
        </dl>

        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={!dirty || !valid || save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
