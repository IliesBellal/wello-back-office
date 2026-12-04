import { useEffect, useState } from 'react';
import { Loader2, Mail, MessageSquare, Send } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import {
  loyaltyErrorMessage,
  loyaltyService,
  type LoyaltyMessageSettings,
  type LoyaltyMessageSettingsView,
} from '@/services/loyaltyService';

/**
 * Messages de fidélité envoyés aux clients consentants : annonce d'une
 * récompense émise et rappel avant sa fin, par e-mail ou par SMS
 * (ib-welloresto-api docs/fidelite-parcours-et-cadeaux.md §11).
 */
export function LoyaltyMessagesSettings() {
  const { toast } = useToast();
  const [view, setView] = useState<LoyaltyMessageSettingsView | null>(null);
  const [form, setForm] = useState<LoyaltyMessageSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loyaltyService
      .getSettings()
      .then((v) => {
        setView(v);
        setForm(pickSettings(v));
      })
      .catch((err) => setError(loyaltyErrorMessage(err)));
  }, []);

  if (error && !view) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (!view || !form) {
    return <Skeleton className="h-72 rounded-lg" />;
  }

  const dirty = JSON.stringify(form) !== JSON.stringify(pickSettings(view));
  const update = (patch: Partial<LoyaltyMessageSettings>) => setForm({ ...form, ...patch });

  const save = async () => {
    setSaving(true);
    try {
      const saved = await loyaltyService.saveSettings(form);
      setView(saved);
      setForm(pickSettings(saved));
      toast({ title: 'Réglages enregistrés' });
    } catch (err) {
      toast({ title: 'Erreur', description: loyaltyErrorMessage(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const { sent_to } = await loyaltyService.sendTest();
      toast({ title: 'E-mail de test envoyé', description: `Envoyé à ${sent_to}.` });
    } catch (err) {
      toast({ title: 'Erreur', description: loyaltyErrorMessage(err), variant: 'destructive' });
    } finally {
      setTesting(false);
    }
  };

  const smsEffective = form.sms_enabled && view.sms_available;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Messages aux clients</CardTitle>
        <CardDescription>
          Envoyés seulement aux clients qui ont accepté de recevoir vos offres, du lundi au samedi de 9 h à 20 h. Chaque
          e-mail contient un lien pour ne plus en recevoir ; un client qui ne veut plus de SMS se retire depuis sa fiche
          (accord pour les offres).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <SettingRow
          id="loyalty-announcement"
          title="Annoncer les récompenses"
          description="« Merci ! À votre prochaine visite : dessert offert. » Envoyé dans le quart d'heure qui suit l'émission d'une récompense : programme, parcours ou cadeau de l'équipe."
          checked={form.announcement_enabled}
          onCheckedChange={(v) => update({ announcement_enabled: v })}
        />

        <div className="space-y-3">
          <SettingRow
            id="loyalty-reminder"
            title="Rappeler avant la fin"
            description="Prévient le client qu'une récompense non utilisée arrive à sa fin. Au plus un message de fidélité par client tous les 7 jours."
            checked={form.reminder_enabled}
            onCheckedChange={(v) => update({ reminder_enabled: v })}
          />
          {form.reminder_enabled && (
            <div className="flex items-center gap-2 pl-1">
              <Label htmlFor="loyalty-reminder-days" className="text-sm font-normal">
                Envoyer
              </Label>
              <Input
                id="loyalty-reminder-days"
                type="number"
                min={1}
                max={30}
                className="w-20"
                value={form.reminder_days_before}
                onChange={(e) => update({ reminder_days_before: Number.parseInt(e.target.value, 10) || 1 })}
              />
              <span className="text-sm text-muted-foreground">jours avant la fin</span>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-lg border border-border p-4">
          <SettingRow
            id="loyalty-sms"
            title="Envoyer par SMS"
            description="Plus lu qu'un e-mail, mais facturé à votre établissement (un SMS par message, sans lien). Sans mobile, le client reçoit un e-mail."
            checked={form.sms_enabled}
            onCheckedChange={(v) => update({ sms_enabled: v })}
          />
          {form.sms_enabled && !view.sms_available && (
            <Alert>
              <AlertDescription>
                Les SMS sont coupés pour votre établissement : les messages partiront par e-mail tant qu'ils ne sont
                pas activés dans vos réglages SMS.
              </AlertDescription>
            </Alert>
          )}
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {smsEffective ? <MessageSquare className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
            {smsEffective
              ? `Par SMS${view.sms_sender_name ? ` (expéditeur « ${view.sms_sender_name} »)` : ''}, sinon par e-mail.`
              : 'Par e-mail.'}
          </p>
        </div>

        {!view.email_available && (
          <Alert>
            <AlertDescription>L'envoi d'e-mails n'est pas disponible pour le moment.</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={sendTest} disabled={testing || !view.email_available}>
            {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            M'envoyer un e-mail de test
          </Button>
          <Button onClick={save} disabled={!dirty || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function pickSettings(v: LoyaltyMessageSettingsView): LoyaltyMessageSettings {
  return {
    announcement_enabled: v.announcement_enabled,
    reminder_enabled: v.reminder_enabled,
    reminder_days_before: v.reminder_days_before,
    sms_enabled: v.sms_enabled,
  };
}

interface SettingRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function SettingRow({ id, title, description, checked, onCheckedChange }: SettingRowProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor={id} className="text-sm font-medium">
          {title}
        </Label>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
