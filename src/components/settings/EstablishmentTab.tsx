import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Store, ShoppingCart, Clock, Calendar, Utensils, Package, Truck, Lock, Sparkles, ImagePlus, Users, Smartphone, Monitor, MapPin, CreditCard, MessageSquare } from "lucide-react";
import { useEstablishmentSettings, useVacationPeriods } from "@/hooks/useSettings";
import { TabSystem } from "@/components/shared/TabSystem";
import { SettingsSection } from "./SettingsSection";
import { OpeningHours } from "./OpeningHours";
import { VacationPeriods } from "./VacationPeriods";
import { EstablishmentSettings, HourOfOperationPayload, DEFAULT_CUSTOMER_FORM_REQUIREMENTS } from "@/types/settings";
import {
  establishmentInfoFields,
  establishmentTimingsFields,
  establishmentOrderingFields,
  establishmentSecurityFields,
  establishmentProductionDisplayFields
} from "@/config/settingsConfig";
import { DeliveryZoneSettings } from "./DeliveryZoneSettings";
import { DeliveryHours } from "./DeliveryHours";
import { DeliverySms } from "./DeliverySms";

import { isValidPhoneNumber, parsePhoneNumber } from "react-phone-number-input";
import { toast } from "@/hooks/use-toast";
import { AddressAutocomplete, ParsedAddress } from "@/components/shared/AddressAutocomplete";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Même exigence que l'API (PATCH /pos/settings) : une adresse seule, avec un domaine.
const EMAIL_PATTERN = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;
// Colonne merchant.web_site : varchar(100), mêmes règles que l'API.
const MAX_WEBSITE_LENGTH = 100;

/** Ajoute https:// si le schéma est omis ; renvoie null si l'URL est invalide. */
const normalizeWebsite = (raw: string): string | null => {
  const value = raw.trim();
  if (!value) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  if (withScheme.length > MAX_WEBSITE_LENGTH) return null;
  try {
    const url = new URL(withScheme);
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    return isWeb && url.hostname.includes(".") ? withScheme : null;
  } catch {
    return null;
  }
};

const nameSiretFields = establishmentInfoFields.filter((field) => field.key === "name" || field.key === "siret");
const otherInfoFields = establishmentInfoFields.filter((field) => field.key !== "name" && field.key !== "siret");

const CUSTOMER_FORM_FIELDS: { key: string; label: string }[] = [
  { key: 'first_name', label: 'Prénom' },
  { key: 'name', label: 'Nom' },
  { key: 'phone', label: 'Téléphone' },
  { key: 'postal_address', label: 'Adresse postale' },
  { key: 'email', label: 'Email' },
];

const CUSTOMER_FORM_MODES: { key: 'dine_in' | 'take_away' | 'delivery'; label: string }[] = [
  { key: 'dine_in', label: 'Sur place' },
  { key: 'take_away', label: 'À emporter' },
  { key: 'delivery', label: 'Livraison' },
];

export const EstablishmentTab = () => {
  const {
    settings,
    isLoading,
    isSaving,
    updateSettings,
    uploadLogo,
    createHourOfOperation,
    updateHourOfOperation,
    deleteHourOfOperation,
    refreshHoursOfOperations,
  } = useEstablishmentSettings();
  const {
    vacationPeriods,
    isSaving: isSavingVacations,
    createVacationPeriod,
    updateVacationPeriod,
    deleteVacationPeriod,
  } = useVacationPeriods();
  const [formData, setFormData] = useState<EstablishmentSettings | null>(null);
  const [activeTab, setActiveTab] = useState<string>("general");
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const securityDelayField = establishmentSecurityFields.find((field) => field.key === 'pos_auto_lock_delay_minutes');
  const securityDelayMin = securityDelayField?.min ?? 5;
  const securityDelayMax = securityDelayField?.max ?? 240;

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  // Mise à jour fonctionnelle : plusieurs appels enchaînés dans le même
  // événement (ex. latitude puis longitude d'origine) se cumulent au lieu que
  // le dernier écrase les précédents.
  const handleFieldChange = (group: keyof EstablishmentSettings, key: string, value: unknown) => {
    setFormData((prev) =>
      prev
        ? {
            ...prev,
            [group]: {
              ...prev[group],
              [key]: value,
            },
          }
        : prev,
    );
  };

  const handleCustomerFormChange = (fieldKey: string, modeKey: 'dine_in' | 'take_away' | 'delivery', value: boolean) => {
    if (!formData) return;
    const currentRequirements = formData.customer_form_requirements ?? DEFAULT_CUSTOMER_FORM_REQUIREMENTS;
    setFormData({
      ...formData,
      customer_form_requirements: {
        ...currentRequirements,
        [fieldKey]: {
          ...(currentRequirements[fieldKey] ?? { dine_in: false, take_away: false, delivery: false }),
          [modeKey]: value,
        },
      },
    });
  };

  const getSecurityDelayError = (value: number): string | null => {
    if (value < securityDelayMin || value > securityDelayMax) {
      return `Le délai doit être compris entre ${securityDelayMin} et ${securityDelayMax} minutes.`;
    }
    return null;
  };

  const handleAddressSelect = (parsed: ParsedAddress) => {
    if (!formData) return;
    setFormData({
      ...formData,
      info: {
        ...formData.info,
        address: parsed.address,
        street: parsed.street,
        city: parsed.city,
        postal_code: parsed.postal_code,
        country: parsed.country,
        lat: parsed.lat,
        lng: parsed.lng,
      },
    });
  };

  useEffect(() => {
    return () => {
      if (logoPreview) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  const handleLogoButtonClick = () => {
    logoInputRef.current?.click();
  };

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      toast({
        title: "Format invalide",
        description: "Le logo doit être une image JPEG, PNG ou WebP.",
        variant: "destructive"
      });
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast({
        title: "Fichier trop volumineux",
        description: "Le logo doit faire moins de 5 Mo.",
        variant: "destructive"
      });
      return;
    }

    if (logoPreview) {
      URL.revokeObjectURL(logoPreview);
    }
    setPendingLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!formData) return;

    const trimmedPhone = formData.info.phone?.trim();
    if (trimmedPhone && !isValidPhoneNumber(trimmedPhone)) {
      toast({
        title: "Numéro invalide",
        description: "Le numéro de téléphone est incomplet pour le pays sélectionné.",
        variant: "destructive"
      });
      return;
    }

    const trimmedEmail = formData.info.email?.trim() ?? "";
    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      toast({
        title: "E-mail invalide",
        description: "L'e-mail de l'établissement n'est pas une adresse valide.",
        variant: "destructive"
      });
      return;
    }

    const normalizedWebsite = normalizeWebsite(formData.info.website ?? "");
    if (normalizedWebsite === null) {
      toast({
        title: "Site web invalide",
        description: `Saisissez une adresse complète (ex. https://www.restaurant.fr), ${MAX_WEBSITE_LENGTH} caractères maximum.`,
        variant: "destructive"
      });
      return;
    }

    const securityDelayError = getSecurityDelayError(formData.security.pos_auto_lock_delay_minutes);
    if (securityDelayError) {
      toast({
        title: "Délai invalide",
        description: securityDelayError,
        variant: "destructive"
      });
      return;
    }

    let logoUrl = formData.info.logo_url;
    if (pendingLogoFile) {
      const uploadedUrl = await uploadLogo(pendingLogoFile);
      if (!uploadedUrl) return;
      logoUrl = uploadedUrl;
      if (logoPreview) {
        URL.revokeObjectURL(logoPreview);
      }
      setPendingLogoFile(null);
      setLogoPreview(null);
    }

    const normalizedPhone = trimmedPhone
      ? parsePhoneNumber(trimmedPhone)?.number || trimmedPhone
      : trimmedPhone;

    updateSettings({
      ...formData,
      info: {
        ...formData.info,
        phone: normalizedPhone,
        email: trimmedEmail,
        website: normalizedWebsite,
        logo_url: logoUrl
      }
    });
  };

  if (isLoading || !formData) {
    return <div className="text-center py-8">Chargement...</div>;
  }

  const renderTabContent = (tabId: string) => {
    if (tabId === "general") {
      return (
        <div className="space-y-6">
          {/* Status Card */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-semibold text-foreground">Statut</span>
                    <Badge variant={formData.info.is_open ? "default" : "destructive"} className="text-sm">
                      {formData.info.is_open ? "🟢 Ouvert" : "🔴 Fermé"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formData.info.is_open 
                      ? "Selon horaires d'ouverture" 
                      : "Fermeture forcée"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={formData.info.is_open}
                    onCheckedChange={(checked) => handleFieldChange('info', 'is_open', checked)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Identity Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Store className="h-5 w-5" />
                Identité
              </CardTitle>
              <CardDescription>Informations générales</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleLogoChange}
                  />
                  <button
                    type="button"
                    onClick={handleLogoButtonClick}
                    disabled={isSaving}
                    className="group relative h-36 w-36 flex-shrink-0 overflow-hidden rounded-lg border border-input bg-muted"
                  >
                    {logoPreview || formData.info.logo_url ? (
                      <img
                        src={logoPreview ?? formData.info.logo_url}
                        alt="Logo de l'établissement"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <ImagePlus className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-colors group-hover:bg-black/40 group-hover:opacity-100">
                      <ImagePlus className="h-5 w-5 text-white" />
                    </div>
                  </button>

                  <div className="flex-1 space-y-4">
                    <SettingsSection
                      fields={nameSiretFields}
                      values={formData.info}
                      onChange={(key, value) => handleFieldChange('info', key, value)}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground -mt-2">
                  Logo : JPG, PNG ou WebP. Max 5 Mo.
                </p>

                <SettingsSection
                  fields={otherInfoFields}
                  values={formData.info}
                  onChange={(key, value) => handleFieldChange('info', key, value)}
                  defaultPhoneCountry={formData.info.country_code}
                />
                <AddressAutocomplete
                  label="Adresse"
                  value={formData.info.address ?? ''}
                  onSelect={handleAddressSelect}
                  placeholder="Rechercher l'adresse de l'établissement..."
                />
              </div>
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto bg-gradient-primary">
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      );
    }

    if (tabId === "ordering") {
      return (
        <div className="space-y-6">
          {/* Modes de commandes */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Utensils className="h-5 w-5" />
                Modes de commandes
              </CardTitle>
              <CardDescription>Activez ou désactivez les modes de service</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Sur Place */}
                <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex-1">
                    <p className="font-medium text-foreground flex items-center gap-2">
                      <Utensils className="h-4 w-4" />
                      Sur Place
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">Les clients peuvent manger sur place</p>
                  </div>
                  <Switch
                    checked={formData.ordering.active_on_site}
                    onCheckedChange={(checked) => handleFieldChange('ordering', 'active_on_site', checked)}
                  />
                </div>

                {/* A Emporter */}
                <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex-1">
                    <p className="font-medium text-foreground flex items-center gap-2">
                      <Package className="h-4 w-4" />
                      A Emporter
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">Les clients peuvent retirer leur commande</p>
                  </div>
                  <Switch
                    checked={formData.ordering.active_takeaway}
                    onCheckedChange={(checked) => handleFieldChange('ordering', 'active_takeaway', checked)}
                  />
                </div>

                {/* Livraison */}
                <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex-1">
                    <p className="font-medium text-foreground flex items-center gap-2">
                      <Truck className="h-4 w-4" />
                      Livraison
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">Livraison disponible aux clients</p>
                  </div>
                  <Switch
                    checked={formData.ordering.active_delivery}
                    onCheckedChange={(checked) => handleFieldChange('ordering', 'active_delivery', checked)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Prise de commande */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShoppingCart className="h-5 w-5" />
                Prise de commande
              </CardTitle>
              <CardDescription>Comportement du POS pendant la saisie d'une commande</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Encaissement sur mobile */}
                <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex-1">
                    <p className="font-medium text-foreground flex items-center gap-2">
                      <Smartphone className="h-4 w-4" />
                      Encaissement sur mobile
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Affiche les boutons de paiement rapide et la calculatrice sur les téléphones. Sans effet sur les
                      tablettes
                    </p>
                  </div>
                  <Switch
                    checked={formData.ordering.mobile_payment_enabled !== false}
                    onCheckedChange={(checked) => handleFieldChange('ordering', 'mobile_payment_enabled', checked)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Vente additionnelle */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="h-5 w-5" />
                Vente additionnelle
              </CardTitle>
              <CardDescription>Suggestions d'articles complémentaires sur le POS</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                <div className="flex-1">
                  <p className="font-medium text-foreground flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    Suggestions de vente additionnelle
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Afficher des suggestions d'articles complémentaires lors de la prise de commande sur le POS
                  </p>
                </div>
                <Switch
                  checked={formData.ordering.upsell_enabled}
                  onCheckedChange={(checked) => handleFieldChange('ordering', 'upsell_enabled', checked)}
                />
              </div>
            </CardContent>
          </Card>

          {/* Formulaire client */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Utensils className="h-5 w-5" />
                Formulaire client
              </CardTitle>
              <CardDescription>Définissez ce qui est demandé lors de la prise de commande, pour chaque mode de commande</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left font-medium text-muted-foreground py-2"></th>
                      {CUSTOMER_FORM_MODES.map((mode) => (
                        <th key={mode.key} className="text-center font-medium text-muted-foreground py-2 px-2">
                          {mode.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {CUSTOMER_FORM_FIELDS.map((field) => {
                      const fieldRequirements = formData.customer_form_requirements?.[field.key]
                        ?? DEFAULT_CUSTOMER_FORM_REQUIREMENTS[field.key];
                      return (
                        <tr key={field.key} className="border-t">
                          <td className="py-3 font-medium text-foreground">{field.label}</td>
                          {CUSTOMER_FORM_MODES.map((mode) => (
                            <td key={mode.key} className="text-center py-3 px-2">
                              <Switch
                                checked={fieldRequirements[mode.key]}
                                onCheckedChange={(checked) => handleCustomerFormChange(field.key, mode.key, checked)}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                    {/* Mêmes réglages et même disposition que le popup « Formulaire client » du POS. */}
                    <tr className="border-t">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-foreground flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          Nombre de couverts
                        </p>
                        <p className="text-muted-foreground mt-1">
                          Demande le nombre de couverts à la création d'une commande sur place, après le choix de la
                          table, pré-rempli avec ses places
                        </p>
                      </td>
                      <td className="text-center py-3 px-2">
                        <Switch
                          checked={!!formData.ordering.covers_count_required}
                          onCheckedChange={(checked) => handleFieldChange('ordering', 'covers_count_required', checked)}
                        />
                      </td>
                      {/* Le nombre de couverts n'existe qu'en sur place. */}
                      <td className="text-center py-3 px-2 text-muted-foreground">—</td>
                      <td className="text-center py-3 px-2 text-muted-foreground">—</td>
                    </tr>
                    <tr className="border-t">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-foreground flex items-center gap-2">
                          <CreditCard className="h-4 w-4" />
                          Alerte commande sans paiement
                        </p>
                        <p className="text-muted-foreground mt-1">
                          Demande une confirmation sur le POS avant de créer une commande pour laquelle aucun paiement
                          n'a été saisi
                        </p>
                      </td>
                      {/* Un seul réglage pour tous les modes de commande. */}
                      <td colSpan={CUSTOMER_FORM_MODES.length} className="text-center py-3 px-2">
                        <Switch
                          checked={formData.ordering.unpaid_order_warning !== false}
                          onCheckedChange={(checked) => handleFieldChange('ordering', 'unpaid_order_warning', checked)}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto bg-gradient-primary">
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      );
    }

    if (tabId === "production") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Clock className="h-5 w-5" />
                Temps d'attente
              </CardTitle>
              <CardDescription>Configurez les délais de livraison</CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsSection
                fields={establishmentTimingsFields}
                values={formData.timings}
                onChange={(key, value) => handleFieldChange('timings', key, value)}
              />
            </CardContent>
          </Card>

          {/* Affichage en production */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Monitor className="h-5 w-5" />
                Affichage en production
              </CardTitle>
              <CardDescription>Choisissez comment les commandes s'affichent sur les écrans de production</CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsSection
                fields={establishmentProductionDisplayFields}
                values={formData.ordering}
                onChange={(key, value) => handleFieldChange('ordering', key, value)}
              />
            </CardContent>
          </Card>

          {/* Cuisine */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShoppingCart className="h-5 w-5" />
                Cuisine
              </CardTitle>
              <CardDescription>Paramètres de gestion des commandes</CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsSection
                fields={establishmentOrderingFields}
                values={formData.ordering}
                onChange={(key, value) => handleFieldChange('ordering', key, value)}
              />
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto bg-gradient-primary">
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      );
    }

    if (tabId === "security") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Lock className="h-5 w-5" />
                Sécurité
              </CardTitle>
              <CardDescription>
                La caisse (POS) se verrouille automatiquement après une période d'inactivité.
                Ce verrouillage ne s'applique pas à l'application mobile.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsSection
                fields={establishmentSecurityFields}
                values={formData.security}
                onChange={(key, value) => handleFieldChange('security', key, value)}
                errors={
                  getSecurityDelayError(formData.security.pos_auto_lock_delay_minutes)
                    ? { pos_auto_lock_delay_minutes: getSecurityDelayError(formData.security.pos_auto_lock_delay_minutes)! }
                    : undefined
                }
              />
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto bg-gradient-primary">
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      );
    }

    if (tabId === "delivery-zone") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5" />
                Zones de livraison
              </CardTitle>
              <CardDescription>
                Découpez votre zone de livraison en secteurs pour préparer un futur pilotage par zone
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeliveryZoneSettings
                values={formData.delivery_zone}
                onChange={(key, value) => handleFieldChange('delivery_zone', key, value)}
                establishmentCoords={{ lat: formData.info.lat ?? null, lng: formData.info.lng ?? null }}
              />
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto bg-gradient-primary">
            {isSaving ? "Enregistrement..." : "Enregistrer"}
          </Button>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Clock className="h-5 w-5" />
                Horaires de livraison
              </CardTitle>
              <CardDescription>
                Livrez sur des horaires plus courts que vos heures d'ouverture. S'applique aux commandes
                en ligne ; la caisse peut toujours enregistrer une livraison.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeliveryHours />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MessageSquare className="h-5 w-5" />
                SMS de livraison
              </CardTitle>
              <CardDescription>
                Le message reçu par le client quand le livreur part.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DeliverySms />
            </CardContent>
          </Card>
        </div>
      );
    }

    if (tabId === "hours") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calendar className="h-5 w-5" />
                Horaires d'ouvertures
              </CardTitle>
              <CardDescription>Définissez vos plages horaires pour chaque jour de la semaine.</CardDescription>
            </CardHeader>
            <CardContent>
              <OpeningHours
                hours={formData.hours_of_operations}
                isSaving={isSaving}
                onCreateHour={(payload: HourOfOperationPayload) => createHourOfOperation(payload)}
                onUpdateHour={(hourId: string, payload: HourOfOperationPayload) => updateHourOfOperation(hourId, payload)}
                onDeleteHour={(hourId: string) => deleteHourOfOperation(hourId)}
                onSaved={refreshHoursOfOperations}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calendar className="h-5 w-5" />
                Vacances
              </CardTitle>
              <CardDescription>
                Définissez des périodes de fermeture (vacances). L'établissement sera automatiquement
                affiché comme fermé sur ces créneaux, en plus des horaires d'ouverture habituels.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <VacationPeriods
                periods={vacationPeriods}
                isSaving={isSavingVacations}
                onCreatePeriod={createVacationPeriod}
                onUpdatePeriod={updateVacationPeriod}
                onDeletePeriod={deleteVacationPeriod}
              />
            </CardContent>
          </Card>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="w-full space-y-6 px-4 sm:px-6 md:px-8 py-6">
      <TabSystem
        tabs={[
          { id: "general", label: "Général" },
          { id: "ordering", label: "Prise de commande" },
          { id: "production", label: "Production" },
          { id: "delivery-zone", label: "Livraison" },
          { id: "security", label: "Sécurité" },
          { id: "hours", label: "Horaires d'ouvertures" }
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        renderContent={renderTabContent}
      />
    </div>
  );
};
