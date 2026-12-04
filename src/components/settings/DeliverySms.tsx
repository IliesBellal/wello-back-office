import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import {
  MAX_SENDER_LENGTH,
  ORDER_NUMBER_LABEL,
  TRACKING_LINK_LABEL,
  deliverySmsError,
  previewText,
  templateToText,
  textToTemplate,
} from "@/lib/deliverySms";
import { settingsService } from "@/services/settingsService";
import { DeliverySmsSettings } from "@/types/settings";

// SMS envoyé au client quand le livreur part (GET/PUT /pos/settings/delivery_sms,
// docs/sms-livraison.md). Sans la livraison premium : champs visibles, bloqués.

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [enabled, setEnabled] = useState(initial.enabled);
  const [text, setText] = useState(() => templateToText(initial.template));
  const [senderName, setSenderName] = useState(initial.sender_name);
  const [isSaving, setIsSaving] = useState(false);

  const locked = !initial.premium || !initial.sms_available || !canManageSettings;
  const isDisabled = locked || isSaving;
  const error = locked ? null : deliverySmsError({ enabled, text, senderName });

  const insert = (label: string) => {
    const area = textareaRef.current;
    const start = area?.selectionStart ?? text.length;
    const end = area?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + label + text.slice(end));
    area?.focus();
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const saved = await settingsService.updateDeliverySms({
        enabled,
        template: textToTemplate(text.trim()),
        sender_name: senderName.trim(),
      });
      setEnabled(saved.enabled);
      setText(templateToText(saved.template));
      setSenderName(saved.sender_name);
      toast({ title: "SMS de livraison enregistré" });
    } catch {
      toast({ title: "Erreur", description: "Le SMS de livraison n'a pas pu être enregistré.", variant: "destructive" });
    } finally {
      setIsSaving(false);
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
            Le client reçoit ce SMS quand le livreur part, avec un lien pour suivre sa commande. Chaque SMS est facturé.
          </p>
        </div>
        <Switch
          aria-label="Prévenir le client par SMS"
          checked={initial.premium && enabled}
          disabled={isDisabled}
          onCheckedChange={setEnabled}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="delivery-sms-text">Message</Label>
        <Textarea
          id="delivery-sms-text"
          ref={textareaRef}
          rows={3}
          value={text}
          disabled={isDisabled}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={isDisabled} onClick={() => insert(TRACKING_LINK_LABEL)}>
            Ajouter le lien de suivi
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={isDisabled} onClick={() => insert(ORDER_NUMBER_LABEL)}>
            Ajouter le numéro de commande
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Exemple : {previewText(text)}</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="delivery-sms-sender">Nom d'expéditeur</Label>
        <Input
          id="delivery-sms-sender"
          className="sm:max-w-xs"
          maxLength={MAX_SENDER_LENGTH}
          placeholder="Wello Resto"
          value={senderName}
          disabled={isDisabled}
          onChange={(e) => setSenderName(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          11 caractères maximum, sans accent. Aussi utilisé pour vos SMS de fidélité et vos relances d'ardoise.
        </p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button className="w-full sm:w-auto" onClick={handleSave} disabled={isDisabled || error !== null}>
        {isSaving ? "Enregistrement..." : "Enregistrer le SMS de livraison"}
      </Button>
    </div>
  );
};
