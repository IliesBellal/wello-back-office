import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { scannorderSeoService, seoErrorMessage } from '@/services/scannorderSeoService';
import { GoogleReviewLinkSteps, ReviewRequestRules } from './ReviewRequestHelp';
import { reviewRequestsSentLabel } from './reviewRequestLabels';

// Demande d'avis Google par e-mail, réglable depuis Réservations › Paramètres
// (même réglage que ScanNOrder › Référencement : une seule valeur par
// établissement). Enregistrement propre à la carte, par la route limitée au
// lien d'avis et à l'activation (ib-welloresto-api docs/reservation-client-commande.md §5.2).

export interface ReviewRequestValues {
  reviewUrl: string;
  enabled: boolean;
  sent30d: number;
}

export function GoogleReviewRequestSettings() {
  const query = useQuery({
    queryKey: ['scannorder-seo', 'review-request'],
    queryFn: () => scannorderSeoService.getOrNull(),
  });

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="py-6">
          <Skeleton className="h-32" />
        </CardContent>
      </Card>
    );
  }
  if (query.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Demande d'avis Google</CardTitle>
          <CardDescription>Ce réglage est indisponible pour le moment. Réessayez dans un instant.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const settings = query.data;
  return (
    <GoogleReviewRequestForm
      initial={{
        reviewUrl: settings?.google.review_url ?? '',
        enabled: settings?.review_request_enabled ?? false,
        sent30d: settings?.review_requests_sent_30d ?? 0,
      }}
    />
  );
}

export function GoogleReviewRequestForm({ initial }: { initial: ReviewRequestValues }) {
  const { toast } = useToast();
  const [saved, setSaved] = useState(initial);
  const [reviewUrl, setReviewUrl] = useState(initial.reviewUrl);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const urlDraft = reviewUrl.trim();
  const enabledDraft = enabled && urlDraft !== '';
  const dirty = urlDraft !== saved.reviewUrl.trim() || enabledDraft !== saved.enabled;
  // Le test part avec le lien enregistré : il faut l'avoir enregistré.
  const canTest = saved.reviewUrl !== '' && urlDraft === saved.reviewUrl.trim();

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await scannorderSeoService.updateReviewRequest({
        google_review_url: urlDraft,
        review_request_enabled: enabledDraft,
      });
      const next = {
        reviewUrl: result.google.review_url,
        enabled: result.review_request_enabled,
        sent30d: result.review_requests_sent_30d,
      };
      setSaved(next);
      setReviewUrl(next.reviewUrl);
      setEnabled(next.enabled);
      toast({ title: 'Demande d\'avis enregistrée' });
    } catch (error) {
      toast({ title: 'Enregistrement impossible', description: seoErrorMessage(error), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const { sent_to } = await scannorderSeoService.sendReviewTest();
      toast({ title: 'E-mail de test envoyé', description: `Envoyé à ${sent_to}.` });
    } catch (error) {
      toast({ title: 'Envoi impossible', description: seoErrorMessage(error), variant: 'destructive' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Demande d'avis Google</CardTitle>
        <CardDescription>
          Plus d'avis Google, c'est plus de visibilité sur Google Maps. Après chaque commande ou réservation, le client
          reçoit un e-mail à votre nom et à vos couleurs avec un bouton « Laisser un avis sur Google ». Ce réglage est
          le même que celui de ScanNOrder › Référencement.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="review-request-url">Lien pour laisser un avis</Label>
          <div className="flex gap-2">
            <Input
              id="review-request-url"
              type="url"
              inputMode="url"
              value={reviewUrl}
              placeholder="https://g.page/r/…/review"
              onChange={(e) => setReviewUrl(e.target.value)}
            />
            {urlDraft && (
              <Button variant="outline" size="icon" aria-label="Tester le lien d'avis" asChild>
                <a href={urlDraft} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
          <GoogleReviewLinkSteps />
        </div>

        <div className="flex items-start justify-between gap-4 rounded-md border px-4 py-3">
          <div className="space-y-1">
            <Label htmlFor="review-request-enabled" className="text-sm font-medium">
              Demander un avis après chaque commande ou réservation
            </Label>
            {!urlDraft && <p className="text-xs text-muted-foreground">Renseignez d'abord le lien pour laisser un avis.</p>}
          </div>
          <Switch
            id="review-request-enabled"
            checked={enabledDraft}
            disabled={!urlDraft}
            onCheckedChange={setEnabled}
          />
        </div>

        <ReviewRequestRules />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">{reviewRequestsSentLabel(saved.sent30d)}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={testing || !canTest}
              title={!canTest ? "Enregistrez d'abord le lien pour laisser un avis" : undefined}
            >
              {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
              M'envoyer un e-mail de test
            </Button>
            <Button onClick={handleSave} disabled={saving || !dirty}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
