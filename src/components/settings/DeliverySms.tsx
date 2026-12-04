import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Coins, Lock } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import { previewParts, smsBillingText, templateToText } from "@/lib/deliverySms";
import { settingsService } from "@/services/settingsService";
import { DeliverySmsSettings } from "@/types/settings";
import { SmsPreview } from "./SmsPreview";

// SMS envoyé au client quand le livreur part (GET/PUT /pos/settings/delivery_sms,
// docs/sms-livraison.md). Seul l'envoi se règle ici ; le texte et l'expéditeur
// sont affichés. Sans la livraison premium : visible, bloqué.

export const DeliverySms = () => {
  const [settings, setSettings] = useState<DeliverySmsSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    settingsService.getDeliverySms()
      .then((loaded) => { if (!cancelled) setSettings(loaded); })
      .catch(() => { if (!cancelled) setLoadFailed(true); });
    return () => { cancelled = true; };
  }, []);

  if (loadFailed) {
    return <p className="text-sm text-muted-foreground">Impossible de charger le SMS de livraison. Rechargez la page.</p>;
  }
  if (!settings) {
    return <p className="text-sm text-muted-foreground">Chargement...</p>;
  }
  return <DeliverySmsForm initial={settings} />;
};

export const DeliverySmsForm = ({ initial }: { initial: DeliverySmsSettings }) => {
  const navigate = useNavigate();
  const { canManageSettings } = usePermissions();

  const [enabled, setEnabled] = useState(initial.enabled);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const locked = !initial.premium || !initial.sms_available || !canManageSettings;

  const save = async (next: boolean) => {
    setIsSaving(true);
    try {
      const saved = await settingsService.setDeliverySmsEnabled(next);
      setEnabled(saved.enabled);
      toast({ title: saved.enabled ? "SMS de livraison activé" : "SMS de livraison désactivé" });
    } catch {
      toast({ title: "Erreur", description: "Le changement n'a pas pu être enregistré.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  // Activer engage des frais : on fait confirmer le prix. Désactiver est immédiat.
  const handleToggle = (next: boolean) => {
    if (next) {
      setConfirmOpen(true);
    } else {
      void save(false);
    }
  };

  return (
    <div className="space-y-4">
      {!initial.premium && (
        <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">Réservé à la livraison premium</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {canManageSettings
                  ? "Pour envoyer ce SMS, ajoutez le module « Suivi de livraison » à votre abonnement."
                  : "Pour envoyer ce SMS, demandez à un responsable d'ajouter le module « Suivi de livraison » à l'abonnement."}
              </p>
            </div>
          </div>
          {canManageSettings && (
            <Button className="shrink-0" onClick={() => navigate("/settings/subscription")}>Voir l'abonnement</Button>
          )}
        </div>
      )}

      {initial.premium && !initial.sms_available && (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          L'envoi de SMS est désactivé pour votre établissement. Contactez le support pour l'activer.
        </p>
      )}

      <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
        <div>
          <p className="font-medium text-sm">Prévenir le client par SMS</p>
          <p className="text-sm text-muted-foreground mt-1">
            Le client reçoit ce SMS quand le livreur part, avec un lien pour suivre sa commande.
          </p>
        </div>
        <Switch
          aria-label="Prévenir le client par SMS"
          checked={initial.premium && enabled}
          disabled={locked || isSaving}
          onCheckedChange={handleToggle}
        />
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <Coins className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="text-sm font-medium">SMS facturés en plus de l'abonnement</p>
          <p className="mt-1 text-sm">{smsBillingText(initial.sms_unit_price)}</p>
        </div>
      </div>

      <div className="grid gap-6 rounded-lg border p-4 md:grid-cols-2">
        <div className="space-y-5">
          <div>
            <p className="font-medium text-sm">Message</p>
            <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{templateToText(initial.template)}</p>
          </div>
          <div>
            <p className="font-medium text-sm">Nom de l'expéditeur</p>
            <p className="mt-2 rounded-md bg-muted p-3 text-sm">{initial.sender_name}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Pour changer le nom de l'expéditeur, contactez le support Wello Resto.
            </p>
          </div>
        </div>
        <SmsPreview senderName={initial.sender_name} parts={previewParts(initial.template)} />
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Activer le SMS de livraison ?</AlertDialogTitle>
            <AlertDialogDescription>
              Un SMS partira à chaque départ du livreur vers un client. {smsBillingText(initial.sms_unit_price)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => { void save(true); }}>Activer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
