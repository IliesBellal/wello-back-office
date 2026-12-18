import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, Monitor, Smartphone } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { PageContainer } from "@/components/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { API_BASE_URL } from "@/services/apiClient";
import {
  bookingWidgetService,
  widgetErrorMessage,
  type WidgetSettings,
  type WidgetView,
} from "@/services/bookingWidgetService";
import {
  AUTO_OPEN_OPTIONS,
  DEFAULT_BUTTON_TEXT,
  MAX_BUTTON_TEXT,
  PLATFORM_GUIDES,
  normalizeHex,
  originOf,
  settingsChanged,
  settingsToSave,
  widgetPreviewUrl,
  type PreviewMode,
} from "@/components/reservations/widgetTexts";

// Réservations › Widget (réservation lot F, API : ib-welloresto-api
// docs/reservation-widget.md §6.3) : réglages à gauche, aperçu en direct à
// droite (vrai script, réglages en cours), code à copier en dessous.

const ReservationsWidgetPage = () => {
  const { canManageBookings } = usePermissions();
  if (!canManageBookings) return <Navigate to="/" replace />;
  return <ReservationsWidgetContent />;
};

export default ReservationsWidgetPage;

function ReservationsWidgetContent() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: qk.reservations.widget, queryFn: bookingWidgetService.get });
  const view = query.data;
  // Réglages en cours de modification ; null = ceux enregistrés
  const [edited, setEdited] = useState<WidgetSettings | null>(null);
  const draft = edited ?? view?.settings ?? null;

  const mutation = useMutation({
    mutationFn: (settings: WidgetSettings) => bookingWidgetService.put(settingsToSave(settings)),
    onSuccess: (updated) => {
      queryClient.setQueryData(qk.reservations.widget, updated);
      setEdited(null);
      toast({ title: "Réglages enregistrés", description: "Ils s'appliquent sur votre site sans recoller le code." });
    },
    onError: (error) => {
      toast({ title: "Erreur", description: widgetErrorMessage(error), variant: "destructive" });
    },
  });

  return (
    <DashboardLayout>
      <PageContainer
        header={<h1 className="text-3xl font-bold text-foreground">Widget de réservation</h1>}
        description="Proposez la réservation sur le site de votre restaurant : un bouton, une fenêtre, sans quitter votre site."
      >
        {query.isLoading ? (
          <div className="grid gap-6 xl:grid-cols-5">
            <Skeleton className="h-[520px] xl:col-span-2" />
            <Skeleton className="h-[520px] xl:col-span-3" />
          </div>
        ) : query.isError || !view || !draft ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              Les réglages du widget n'ont pas pu être chargés.
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Réessayer
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <WidgetPageBody
            view={view}
            draft={draft}
            onChange={setEdited}
            saving={mutation.isPending}
            onSave={() => mutation.mutate(draft)}
          />
        )}
      </PageContainer>
    </DashboardLayout>
  );
}

function WidgetPageBody({
  view,
  draft,
  onChange,
  saving,
  onSave,
}: {
  view: WidgetView;
  draft: WidgetSettings;
  onChange: (s: WidgetSettings) => void;
  saving: boolean;
  onSave: () => void;
}) {
  const dirty = settingsChanged(draft, view.settings);
  const hasAddress = !!view.slug;
  // Mode d'affichage montré dans l'aperçu : il détermine les réglages utiles
  const [mode, setMode] = useState<PreviewMode>("button");

  return (
    <div className="space-y-6">
      {!hasAddress && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Votre page de réservation en ligne n'a pas encore d'adresse : le widget ne peut pas s'afficher.</span>
            <Link to="/reservations/settings" className="font-medium text-primary underline-offset-4 hover:underline">
              Ouvrir les paramètres
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {hasAddress && !view.booking_enabled && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>La réservation en ligne est fermée : le widget n'apparaîtra pas sur votre site tant qu'elle reste fermée.</span>
            <Link to="/reservations/settings" className="font-medium text-primary underline-offset-4 hover:underline">
              Ouvrir les paramètres
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!view.available && (
        <Alert>
          <AlertDescription>
            L'enregistrement des réglages sera bientôt disponible. En attendant, le widget s'affiche avec les réglages
            par défaut.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <SettingsCard
          view={view}
          draft={draft}
          mode={mode}
          onChange={onChange}
          dirty={dirty}
          saving={saving}
          onSave={onSave}
          onReset={() => onChange(view.settings)}
        />
        <PreviewCard view={view} draft={draft} mode={mode} onModeChange={setMode} />
      </div>

      {hasAddress && <InstallCard view={view} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

function SettingsCard({
  view,
  draft,
  mode,
  onChange,
  dirty,
  saving,
  onSave,
  onReset,
}: {
  view: WidgetView;
  draft: WidgetSettings;
  mode: PreviewMode;
  onChange: (s: WidgetSettings) => void;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  const set = (patch: Partial<WidgetSettings>) => onChange({ ...draft, ...patch });
  const custom = draft.color !== null;
  const [hexInput, setHexInput] = useState(draft.color ?? view.merchant_color);

  useEffect(() => {
    if (draft.color) setHexInput(draft.color);
  }, [draft.color]);

  const hexValid = !custom || normalizeHex(hexInput) !== null;

  // Réglages sans effet selon le mode : grisés et expliqués, jamais cachés
  const inline = mode === "inline";
  const noFloatingButton = inline || !draft.show_button;
  const buttonLookReason = inline
    ? "Sans effet dans une page : le formulaire s'affiche directement, sans bouton."
    : !draft.show_button
      ? "Sans effet : le bouton flottant est masqué."
      : null;

  return (
    <Card className="xl:col-span-2">
      <CardHeader>
        <CardTitle>Réglages</CardTitle>
        <CardDescription>Ils s'appliquent sur votre site dès l'enregistrement.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between gap-4 rounded-md border px-4 py-3">
          <div className="space-y-1">
            <Label htmlFor="widget-enabled" className="font-medium">
              Widget activé
            </Label>
            <p className="text-sm text-muted-foreground">
              {draft.enabled
                ? inline
                  ? "Le formulaire s'affiche sur votre site."
                  : "Le bouton s'affiche sur votre site."
                : inline
                  ? "Le formulaire n'apparaît plus sur votre site, même si le code y reste collé."
                  : "Le bouton n'apparaît plus sur votre site, même si le code y reste collé."}
            </p>
          </div>
          <Switch id="widget-enabled" checked={draft.enabled} onCheckedChange={(enabled) => set({ enabled })} />
        </div>

        <div className="space-y-3">
          <Label className="font-medium">Couleur</Label>
          <RadioGroup
            value={custom ? "custom" : "merchant"}
            onValueChange={(v) =>
              set({ color: v === "custom" ? normalizeHex(hexInput) ?? view.merchant_color.toUpperCase() : null })
            }
            className="space-y-2"
          >
            <div className="flex items-center gap-3">
              <RadioGroupItem value="merchant" id="widget-color-merchant" />
              <Label htmlFor="widget-color-merchant" className="flex items-center gap-2 font-normal">
                <span
                  className="h-5 w-5 rounded-full border"
                  style={{ backgroundColor: view.merchant_color }}
                  aria-hidden
                />
                Couleur de l'établissement
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <RadioGroupItem value="custom" id="widget-color-custom" />
              <Label htmlFor="widget-color-custom" className="font-normal">
                Couleur personnalisée
              </Label>
            </div>
          </RadioGroup>
          {custom && (
            <div className="flex items-center gap-3 pl-7">
              <input
                type="color"
                aria-label="Choisir la couleur"
                value={normalizeHex(hexInput) ?? "#212529"}
                onChange={(e) => {
                  const hex = e.target.value.toUpperCase();
                  setHexInput(hex);
                  set({ color: hex });
                }}
                className="h-9 w-12 cursor-pointer rounded-md border bg-background p-1"
              />
              <Input
                aria-label="Code de la couleur"
                value={hexInput}
                maxLength={7}
                onChange={(e) => {
                  setHexInput(e.target.value);
                  const hex = normalizeHex(e.target.value);
                  if (hex) set({ color: hex });
                }}
                className={cn("w-28 font-mono uppercase", !hexValid && "border-destructive")}
              />
            </div>
          )}
          {!hexValid && <p className="pl-7 text-sm text-destructive">Saisissez une couleur au format #RRGGBB.</p>}
        </div>

        <div className={cn("space-y-2", noFloatingButton && "opacity-60")}>
          <Label htmlFor="widget-text" className="font-medium">
            Texte du bouton
          </Label>
          <Input
            id="widget-text"
            value={draft.button_text ?? ""}
            placeholder={DEFAULT_BUTTON_TEXT}
            maxLength={MAX_BUTTON_TEXT}
            disabled={noFloatingButton}
            onChange={(e) => set({ button_text: e.target.value })}
          />
          <p className="text-sm text-muted-foreground">
            {buttonLookReason ?? `Laissé vide : « ${DEFAULT_BUTTON_TEXT} ».`}
          </p>
        </div>

        <div className={cn("space-y-2", noFloatingButton && "opacity-60")}>
          <Label className="font-medium">Position du bouton</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            disabled={noFloatingButton}
            value={draft.position}
            onValueChange={(v) => v && set({ position: v as WidgetSettings["position"] })}
            className="justify-start"
          >
            <ToggleGroupItem value="bottom-left">En bas à gauche</ToggleGroupItem>
            <ToggleGroupItem value="bottom-right">En bas à droite</ToggleGroupItem>
          </ToggleGroup>
          {buttonLookReason && <p className="text-sm text-muted-foreground">{buttonLookReason}</p>}
        </div>

        <div className={cn("flex items-center justify-between gap-4 rounded-md border px-4 py-3", inline && "opacity-60")}>
          <div className="space-y-1">
            <Label htmlFor="widget-show-button" className="font-medium">
              Bouton flottant
            </Label>
            <p className="text-sm text-muted-foreground">
              {inline
                ? "Sans effet dans une page : le formulaire s'affiche directement, sans bouton."
                : draft.show_button
                  ? "Affiché en bas de chaque page de votre site."
                  : "Masqué : la réservation s'ouvre seulement depuis vos propres boutons."}
            </p>
          </div>
          <Switch
            id="widget-show-button"
            disabled={inline}
            checked={draft.show_button}
            onCheckedChange={(show_button) => set({ show_button })}
          />
        </div>

        <div className={cn("space-y-2", inline && "opacity-60")}>
          <Label className="font-medium">Ouverture automatique</Label>
          <Select
            disabled={inline}
            value={String(draft.auto_open_seconds)}
            onValueChange={(v) => set({ auto_open_seconds: Number(v) })}
          >
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {withCurrentOption(draft.auto_open_seconds).map((o) => (
                <SelectItem key={o.value} value={String(o.value)}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">
            {inline
              ? "Sans effet dans une page : il n'y a pas de fenêtre à ouvrir."
              : "La fenêtre s'ouvre seule quand un visiteur arrive sur votre site, une fois par visite."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 border-t pt-4">
          <Button onClick={onSave} disabled={!dirty || saving || !hexValid || !view.available}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={onReset} disabled={saving}>
              Annuler les modifications
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Liste des délais, avec la valeur enregistrée si elle n'en fait pas partie. */
function withCurrentOption(current: number) {
  if (AUTO_OPEN_OPTIONS.some((o) => o.value === current)) return AUTO_OPEN_OPTIONS;
  return [...AUTO_OPEN_OPTIONS, { value: current, label: `Après ${current} secondes` }].sort((a, b) => a.value - b.value);
}

// ---------------------------------------------------------------------------
// Aperçu en direct
// ---------------------------------------------------------------------------

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

function PreviewCard({
  view,
  draft,
  mode,
  onModeChange,
}: {
  view: WidgetView;
  draft: WidgetSettings;
  mode: PreviewMode;
  onModeChange: (m: PreviewMode) => void;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const url = useDebounced(widgetPreviewUrl(view.preview_url, view.slug, draft, mode), 600);

  return (
    <Card className="xl:col-span-3">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Aperçu</CardTitle>
          <CardDescription>Votre site, avec le widget tel que vos clients le verront.</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <ToggleGroup type="single" size="sm" variant="outline" value={mode} onValueChange={(v) => v && onModeChange(v as PreviewMode)}>
            <ToggleGroupItem value="button">Bouton</ToggleGroupItem>
            <ToggleGroupItem value="inline">Dans une page</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={device}
            onValueChange={(v) => v && setDevice(v as "desktop" | "mobile")}
          >
            <ToggleGroupItem value="desktop" aria-label="Ordinateur">
              <Monitor className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="mobile" aria-label="Mobile">
              <Smartphone className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border bg-muted/40 p-3">
          <div
            className={cn(
              "mx-auto overflow-hidden rounded-lg border bg-background shadow-sm transition-[max-width] duration-300",
              device === "mobile" ? "max-w-[390px]" : "max-w-full",
            )}
          >
            <div className="flex items-center gap-1.5 border-b bg-muted/60 px-3 py-2" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
              <span className="ml-3 truncate rounded bg-background px-2 py-0.5 text-xs text-muted-foreground">
                votre-restaurant.fr
              </span>
            </div>
            {url ? (
              <iframe
                key={url}
                src={url}
                title="Aperçu du widget sur votre site"
                className="block h-[560px] w-full border-0"
                allow="payment"
              />
            ) : (
              <div className="flex h-[560px] items-center justify-center p-6 text-center text-sm text-muted-foreground">
                L'aperçu s'affichera quand votre page de réservation aura une adresse.
              </div>
            )}
          </div>
        </div>
        {!draft.enabled && (
          <p className="mt-3 text-sm text-muted-foreground">
            Widget désactivé : il est montré ici pour l'aperçu, mais n'apparaît pas sur votre site.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Code à copier
// ---------------------------------------------------------------------------

function CopyBlock({ code, label }: { code: string; label: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers refusé : le code est sélectionné pour une copie manuelle
      const node = preRef.current;
      const selection = window.getSelection();
      if (node && selection) {
        const range = document.createRange();
        range.selectNodeContents(node);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      toast({ title: "Copie impossible", description: "Le code est sélectionné : copiez-le avec Ctrl+C (ou Cmd+C)." });
    }
  };

  return (
    <div className="relative rounded-lg border bg-muted/50">
      <pre
        ref={preRef}
        aria-label={label}
        className="overflow-x-auto whitespace-pre-wrap break-all p-4 pr-28 font-mono text-[13px] leading-relaxed text-foreground"
      >
        {code}
      </pre>
      <Button
        type="button"
        size="sm"
        variant={copied ? "secondary" : "outline"}
        className="absolute right-2 top-2 gap-1.5"
        onClick={copy}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copié" : "Copier"}
      </Button>
    </div>
  );
}

function InstallCard({ view }: { view: WidgetView }) {
  const bookingOrigin = originOf(view.script_url);
  const apiOrigin = originOf(API_BASE_URL);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Installer le widget sur votre site</CardTitle>
        <CardDescription>
          Collez ce code une seule fois : le bouton apparaît sur toutes vos pages. Vos réglages s'appliquent ensuite sans
          recoller le code.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <CopyBlock code={view.snippets.script} label="Code du widget" />

        <Tabs defaultValue={PLATFORM_GUIDES[0].id}>
          <TabsList className="flex h-auto flex-wrap justify-start">
            {PLATFORM_GUIDES.map((p) => (
              <TabsTrigger key={p.id} value={p.id}>
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {PLATFORM_GUIDES.map((p) => (
            <TabsContent key={p.id} value={p.id} className="pt-2">
              <ol className="space-y-3">
                {p.steps.map((step, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-foreground">{step}</span>
                  </li>
                ))}
              </ol>
              {p.note && <p className="mt-3 text-sm text-muted-foreground">{p.note}</p>}
            </TabsContent>
          ))}
        </Tabs>

        <div className="space-y-3">
          <h3 className="text-base font-semibold text-foreground">Ouvrir la réservation depuis vos boutons</h3>
          <p className="text-sm text-muted-foreground">
            Un bouton « Réserver » déjà présent sur votre site peut ouvrir la fenêtre : ajoutez-lui{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[13px]">data-wr-action="open"</code>, ou faites pointer
            un lien vers <code className="rounded bg-muted px-1 py-0.5 text-[13px]">#wr-reservation</code>.
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            <CopyBlock code={view.snippets.button} label="Exemple de bouton" />
            <CopyBlock code={view.snippets.link} label="Exemple de lien" />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-semibold text-foreground">Afficher la réservation dans une page</h3>
          <p className="text-sm text-muted-foreground">
            Pour une page « Réserver » : le formulaire s'affiche directement à l'endroit choisi, sans bouton ni fenêtre.
            Collez ce code à la place du code ci-dessus sur cette page.
          </p>
          <CopyBlock code={view.snippets.inline} label="Code de la réservation dans une page" />
        </div>

        <p className="text-sm text-muted-foreground">Le widget ne dépose aucun cookie sur votre site.</p>

        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" className="group -ml-3 gap-1.5 text-muted-foreground">
              <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
              Pour votre prestataire web
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {bookingOrigin && (
                <li>
                  Politique de sécurité du site (CSP) : autoriser <code>{bookingOrigin}</code> dans{" "}
                  <code>script-src</code> et <code>frame-src</code>
                  {apiOrigin && (
                    <>
                      , et <code>{apiOrigin}</code> dans <code>connect-src</code>
                    </>
                  )}
                  .
                </li>
              )}
              <li>
                Attributs facultatifs de la balise, prioritaires sur les réglages de cette page :{" "}
                <code>data-color</code> (#RRGGBB), <code>data-position</code> (bottom-right, bottom-left),{" "}
                <code>data-button-text</code>, <code>data-hide-button="true"</code>, <code>data-auto-open</code>{" "}
                (secondes), <code>data-source</code> (origine des visites, ex. instagram), <code>data-lang</code>.
              </li>
              <li>
                API JavaScript : <code>WelloResto.open()</code>, <code>WelloResto.close()</code>,{" "}
                <code>WelloResto.toggle()</code>.
              </li>
              <li>
                Réservation enregistrée : événement <code>welloresto:booking-confirmed</code> sur <code>window</code>{" "}
                (party_size, date, status) et, si Google Tag Manager est présent, <code>welloresto_booking_confirmed</code>{" "}
                dans <code>dataLayer</code>. Aucune donnée personnelle n'est transmise.
              </li>
              {view.booking_url && (
                <li>
                  Page de réservation sans widget : <code className="break-all">{view.booking_url}</code>
                </li>
              )}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
