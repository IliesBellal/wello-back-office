import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { usePermissions } from "@/hooks/usePermissions";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { PageContainer } from "@/components/shared";
import { GoogleReviewRequestSettings } from "@/components/reviews/GoogleReviewRequestSettings";
import { GuaranteeSettingsCard } from "@/components/reservations/GuaranteeSettingsCard";
import { BookingWindowsCard } from "@/components/reservations/BookingWindowsCard";
import { TableModeSettingsCard } from "@/components/reservations/TableModeSettingsCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import {
  createBookingDurationRule,
  deleteBookingDurationRule,
  getBookingSettings,
  listBookingDurationRules,
  patchBookingDurationRule,
  putBookingSettings,
  type BookingSettings,
  type PutBookingSettingsRequest,
} from "@/services/reservationsService";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";


interface EditableDurationRule {
  rule_id: string;
  min_party_size: number;
  max_party_size: number;
  duration_minutes: number;
  enabled: boolean;
  isNew?: boolean;
}

const generalSchema = z.object({
  default_booking_duration: z.number().min(30),
  min_booking_notice_minutes: z.number().min(0),
  max_booking_horizon_days: z.number().min(1),
  reserve_minimum_party_size: z.number().min(1),
  reserve_maximum_party_size: z.number().min(1),
  overbooking_percent: z.number().min(0).max(100),
  auto_accept_reserve_bookings: z.boolean(),
  cancelable_by_customer: z.boolean(),
});

type GeneralFormValues = z.infer<typeof generalSchema>;

const hasOverlap = (rules: Array<Pick<EditableDurationRule, "rule_id" | "min_party_size" | "max_party_size">>): boolean => {
  const sorted = [...rules].sort((left, right) => left.min_party_size - right.min_party_size);

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = sorted[index];
    const next = sorted[index + 1];
    if (current.max_party_size >= next.min_party_size) {
      return true;
    }
  }

  return false;
};

const ReservationsSettingsPage = () => {
  const { canManageBookings } = usePermissions();

  // RBAC lot 10 : gate, redirect if no permission. Kept in this thin
  // wrapper (not inline in the content component below) so the early
  // return never sits between two hook calls of the same component.
  if (!canManageBookings) {
    return <Navigate to="/" replace />;
  }

  return <ReservationsSettingsPageContent />;
};

const ReservationsSettingsPageContent = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [durationRules, setDurationRules] = useState<EditableDurationRule[]>([]);

  const settingsQuery = useQuery({
    queryKey: qk.reservations.settings,
    queryFn: getBookingSettings,
  });

  const rulesQuery = useQuery({
    queryKey: qk.reservations.durationRules,
    queryFn: listBookingDurationRules,
  });

  const form = useForm<GeneralFormValues>({
    resolver: zodResolver(generalSchema),
    defaultValues: {
      default_booking_duration: 90,
      min_booking_notice_minutes: 0,
      max_booking_horizon_days: 30,
      reserve_minimum_party_size: 1,
      reserve_maximum_party_size: 10,
      overbooking_percent: 0,
      auto_accept_reserve_bookings: false,
      cancelable_by_customer: true,
    },
  });

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }

    form.reset({
      default_booking_duration: settingsQuery.data.default_booking_duration,
      min_booking_notice_minutes: settingsQuery.data.min_booking_notice_minutes,
      max_booking_horizon_days: settingsQuery.data.max_booking_horizon_days,
      reserve_minimum_party_size: settingsQuery.data.reserve_minimum_party_size,
      reserve_maximum_party_size: settingsQuery.data.reserve_maximum_party_size,
      overbooking_percent: settingsQuery.data.overbooking_percent,
      auto_accept_reserve_bookings: settingsQuery.data.auto_accept_reserve_bookings,
      cancelable_by_customer: settingsQuery.data.cancelable_by_customer,
    });
  }, [form, settingsQuery.data]);

  useEffect(() => {
    if (!rulesQuery.data) {
      return;
    }

    const mappedRules: EditableDurationRule[] = [...rulesQuery.data]
      .sort((left, right) => left.min_party_size - right.min_party_size)
      .map((rule) => ({ ...rule }));
    setDurationRules(mappedRules);
  }, [rulesQuery.data]);

  const settingsMutation = useMutation({
    mutationFn: (payload: PutBookingSettingsRequest) => putBookingSettings(payload),
    onSuccess: (updated) => {
      toast({ title: "Paramètres enregistrés" });
      queryClient.setQueryData(qk.reservations.settings, updated);
    },
    onError: () => {
      toast({
        title: "Erreur",
        description: "Impossible d'enregistrer les paramètres généraux.",
        variant: "destructive",
      });
    },
  });

  const isLoading = settingsQuery.isLoading || rulesQuery.isLoading;

  // Lien « Modifier les créneaux de réservation » des horaires d'ouverture.
  const { hash } = useLocation();
  useEffect(() => {
    if (isLoading || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, isLoading]);

  const capacityWarning = settingsQuery.data?.capacity_warning ?? false;
  const physicalCapacity = settingsQuery.data?.physical_capacity ?? 0;

  const canSaveGeneral = !settingsMutation.isPending && Boolean(settingsQuery.data);

  const saveGeneral = (values: GeneralFormValues) => {
    if (!settingsQuery.data) {
      return;
    }

    if (values.reserve_minimum_party_size > values.reserve_maximum_party_size) {
      form.setError("reserve_minimum_party_size", {
        type: "manual",
        message: "La taille minimale doit être inférieure ou égale à la taille maximale.",
      });
      return;
    }

    const payload: PutBookingSettingsRequest = {
      enabled: settingsQuery.data.enabled,
      code: settingsQuery.data.code,
      slot_interval_minutes: settingsQuery.data.slot_interval_minutes,
      last_booking_offset_minutes: settingsQuery.data.last_booking_offset_minutes,
      cancel_booking_limit_offset_hours: settingsQuery.data.cancel_booking_limit_offset_hours,
      pending_expiration_hours: settingsQuery.data.pending_expiration_hours,
      sms_enabled: settingsQuery.data.sms_enabled,
      waitlist_enabled: settingsQuery.data.waitlist_enabled,
      waitlist_max_size: settingsQuery.data.waitlist_max_size,
      waitlist_slot_expiry_minutes: settingsQuery.data.waitlist_slot_expiry_minutes,
      default_booking_duration: values.default_booking_duration,
      min_booking_notice_minutes: values.min_booking_notice_minutes,
      max_booking_horizon_days: values.max_booking_horizon_days,
      reserve_minimum_party_size: values.reserve_minimum_party_size,
      reserve_maximum_party_size: values.reserve_maximum_party_size,
      overbooking_percent: values.overbooking_percent,
      auto_accept_reserve_bookings: values.auto_accept_reserve_bookings,
      cancelable_by_customer: values.cancelable_by_customer,
    };

    settingsMutation.mutate(payload);
  };

  const channelMutation = useMutation({
    mutationFn: (payload: PutBookingSettingsRequest) => putBookingSettings(payload),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: qk.reservations.settings });
      const previous = queryClient.getQueryData<BookingSettings>(qk.reservations.settings);
      if (previous) {
        queryClient.setQueryData(qk.reservations.settings, {
          ...previous,
          sms_enabled: payload.sms_enabled,
          email_enabled: payload.email_enabled ?? previous.email_enabled,
        });
      }
      return { previous };
    },
    onSuccess: (updated) => {
      toast({ title: "Canaux de communication enregistrés" });
      queryClient.setQueryData(qk.reservations.settings, updated);
    },
    onError: (_error, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(qk.reservations.settings, context.previous);
      }
      toast({
        title: "Erreur",
        description: "Impossible d'enregistrer les canaux de communication.",
        variant: "destructive",
      });
    },
  });

  const saveChannels = (channels: { sms_enabled?: boolean; email_enabled?: boolean }) => {
    const current = settingsQuery.data;
    if (!current) {
      return;
    }

    channelMutation.mutate({
      enabled: current.enabled,
      code: current.code,
      auto_accept_reserve_bookings: current.auto_accept_reserve_bookings,
      slot_interval_minutes: current.slot_interval_minutes,
      default_booking_duration: current.default_booking_duration,
      reserve_maximum_party_size: current.reserve_maximum_party_size,
      reserve_minimum_party_size: current.reserve_minimum_party_size,
      last_booking_offset_minutes: current.last_booking_offset_minutes,
      min_booking_notice_minutes: current.min_booking_notice_minutes,
      max_booking_horizon_days: current.max_booking_horizon_days,
      overbooking_percent: current.overbooking_percent,
      cancelable_by_customer: current.cancelable_by_customer,
      cancel_booking_limit_offset_hours: current.cancel_booking_limit_offset_hours,
      pending_expiration_hours: current.pending_expiration_hours,
      sms_enabled: channels.sms_enabled ?? current.sms_enabled,
      email_enabled: channels.email_enabled ?? current.email_enabled,
      waitlist_enabled: current.waitlist_enabled,
      waitlist_max_size: current.waitlist_max_size,
      waitlist_slot_expiry_minutes: current.waitlist_slot_expiry_minutes,
    });
  };

  const addRule = () => {
    const newRule: EditableDurationRule = {
      rule_id: `new-${Date.now()}`,
      min_party_size: 1,
      max_party_size: 1,
      duration_minutes: 90,
      enabled: true,
      isNew: true,
    };

    setDurationRules((previous) => [...previous, newRule].sort((a, b) => a.min_party_size - b.min_party_size));
  };

  const updateRuleDraft = (
    ruleId: string,
    field: keyof Omit<EditableDurationRule, "rule_id" | "isNew">,
    value: number | boolean,
  ) => {
    setDurationRules((previous) => previous.map((rule) => {
      if (rule.rule_id !== ruleId) {
        return rule;
      }
      return {
        ...rule,
        [field]: value,
      };
    }));
  };

  const saveRule = async (rule: EditableDurationRule) => {
    if (rule.min_party_size <= 0 || rule.max_party_size <= 0 || rule.duration_minutes <= 0 || rule.min_party_size > rule.max_party_size) {
      toast({
        title: "Validation",
        description: "Vérifiez min/max couverts et durée.",
        variant: "destructive",
      });
      return;
    }

    const rulesWithoutCurrent = durationRules
      .filter((item) => item.rule_id !== rule.rule_id)
      .map((item) => ({
        rule_id: item.rule_id,
        min_party_size: item.min_party_size,
        max_party_size: item.max_party_size,
      }));

    const overlap = hasOverlap([...rulesWithoutCurrent, {
      rule_id: rule.rule_id,
      min_party_size: rule.min_party_size,
      max_party_size: rule.max_party_size,
    }]);

    if (overlap) {
      toast({
        title: "Validation",
        description: "Les tranches de durée ne doivent pas se chevaucher.",
        variant: "destructive",
      });
      return;
    }

    try {
      if (rule.isNew) {
        const created = await createBookingDurationRule({
          min_party_size: rule.min_party_size,
          max_party_size: rule.max_party_size,
          duration_minutes: rule.duration_minutes,
        });

        setDurationRules((previous) => previous
          .map((item) => item.rule_id === rule.rule_id ? { ...created } : item)
          .sort((a, b) => a.min_party_size - b.min_party_size));
      } else {
        const updated = await patchBookingDurationRule(rule.rule_id, {
          min_party_size: rule.min_party_size,
          max_party_size: rule.max_party_size,
          duration_minutes: rule.duration_minutes,
        });

        setDurationRules((previous) => previous
          .map((item) => item.rule_id === rule.rule_id ? { ...updated } : item)
          .sort((a, b) => a.min_party_size - b.min_party_size));
      }

      await queryClient.invalidateQueries({ queryKey: qk.reservations.durationRules });
      await queryClient.invalidateQueries({ queryKey: qk.reservations.settings });
      toast({ title: "Règle enregistrée" });
    } catch {
      toast({
        title: "Erreur",
        description: "Impossible d'enregistrer cette règle.",
        variant: "destructive",
      });
    }
  };

  const deleteRule = async (rule: EditableDurationRule) => {
    if (rule.isNew) {
      setDurationRules((previous) => previous.filter((item) => item.rule_id !== rule.rule_id));
      return;
    }

    try {
      await deleteBookingDurationRule(rule.rule_id);
      setDurationRules((previous) => previous.filter((item) => item.rule_id !== rule.rule_id));
      await queryClient.invalidateQueries({ queryKey: qk.reservations.durationRules });
      await queryClient.invalidateQueries({ queryKey: qk.reservations.settings });
      toast({ title: "Règle supprimée" });
    } catch {
      toast({
        title: "Erreur",
        description: "Impossible de supprimer cette règle.",
        variant: "destructive",
      });
    }
  };


  if (isLoading) {
    return (
      <DashboardLayout>
        <PageContainer
          header={<h1 className="text-3xl font-bold text-foreground">Paramètres réservations</h1>}
          description="Configurez les règles de réservation"
        >
          <div className="space-y-4">
            {[1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-40" />
            ))}
          </div>
        </PageContainer>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageContainer
        header={<h1 className="text-3xl font-bold text-foreground">Paramètres réservations</h1>}
        description="Configurez les règles de réservation pour l'équipe et le canal web"
      >
        <div className="space-y-6">
          {capacityWarning && (
            <Alert className="border-amber-300 bg-amber-50 text-amber-900">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Capacité supérieure à la capacité physique</AlertTitle>
              <AlertDescription>
                La capacité configurée dépasse la capacité physique des tables ({physicalCapacity} couverts).
                Vous pouvez enregistrer, mais il est recommandé d'ajuster les paramètres.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Général</CardTitle>
              <CardDescription>Règles globales de prise de réservation.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form className="space-y-4" onSubmit={form.handleSubmit(saveGeneral)}>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <FormField
                      control={form.control}
                      name="default_booking_duration"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Durée de table par défaut (minutes)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={30}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="min_booking_notice_minutes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Préavis minimum (minutes)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="max_booking_horizon_days"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Fenêtre maximum (jours)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="reserve_minimum_party_size"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Taille groupe min</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="reserve_maximum_party_size"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Taille groupe max</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="overbooking_percent"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Overbooking (%)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              value={field.value}
                              onChange={(event) => field.onChange(Number(event.target.value || 0))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="auto_accept_reserve_bookings"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-md border px-4 py-3">
                          <div>
                            <FormLabel>Acceptation automatique</FormLabel>
                            <p className="text-sm text-muted-foreground">Accepter automatiquement les demandes web.</p>
                          </div>
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="cancelable_by_customer"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-md border px-4 py-3">
                          <div>
                            <FormLabel>Annulation par le client</FormLabel>
                            <p className="text-sm text-muted-foreground">Autoriser l'annulation depuis le canal client.</p>
                          </div>
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={!canSaveGeneral}>
                      {settingsMutation.isPending ? "Enregistrement..." : "Enregistrer"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          <Card className="self-start">
            <CardHeader>
              <CardTitle>Canaux de communication</CardTitle>
              <CardDescription>Gestion des notifications client.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-md border px-4 py-3">
                <div>
                  <p className="font-medium">Email</p>
                  <p className="text-sm text-muted-foreground">Confirmations, rappels et annulations envoyés par email.</p>
                </div>
                <Switch
                  checked={settingsQuery.data?.email_enabled ?? true}
                  onCheckedChange={(checked) => saveChannels({ email_enabled: checked })}
                  disabled={channelMutation.isPending || !settingsQuery.data}
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between rounded-md border px-4 py-3">
                <div>
                  <p className="font-medium">SMS</p>
                  <p className="text-sm text-muted-foreground">L'activation du SMS peut entraîner une surfacturation.</p>
                </div>
                <Switch
                  checked={settingsQuery.data?.sms_enabled ?? false}
                  onCheckedChange={(checked) => saveChannels({ sms_enabled: checked })}
                  disabled={channelMutation.isPending || !settingsQuery.data}
                />
              </div>
            </CardContent>
          </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Durées par tranche</CardTitle>
              <CardDescription>
                Définissez les règles de durée par taille de groupe. Les plages ne doivent pas se chevaucher.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {durationRules.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune règle configurée.</p>
              )}

              {durationRules.map((rule) => (
                <div key={rule.rule_id} className="grid gap-3 rounded-md border p-3 md:grid-cols-12 md:items-end">
                  <div className="md:col-span-2">
                    <Label>Min</Label>
                    <Input
                      type="number"
                      min={1}
                      value={rule.min_party_size}
                      onChange={(event) => updateRuleDraft(rule.rule_id, "min_party_size", Number(event.target.value || 0))}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label>Max</Label>
                    <Input
                      type="number"
                      min={1}
                      value={rule.max_party_size}
                      onChange={(event) => updateRuleDraft(rule.rule_id, "max_party_size", Number(event.target.value || 0))}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <Label>Durée (minutes)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={rule.duration_minutes}
                      onChange={(event) => updateRuleDraft(rule.rule_id, "duration_minutes", Number(event.target.value || 0))}
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2 pb-2">
                    <Switch
                      checked={rule.enabled}
                      onCheckedChange={(checked) => updateRuleDraft(rule.rule_id, "enabled", checked)}
                    />
                    <Badge variant={rule.enabled ? "default" : "secondary"}>{rule.enabled ? "Active" : "Inactive"}</Badge>
                  </div>
                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                    <Button variant="outline" onClick={() => void saveRule(rule)}>Enregistrer</Button>
                    <Button variant="ghost" size="icon" onClick={() => void deleteRule(rule)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}

              <Button variant="outline" onClick={addRule}>
                <Plus className="mr-2 h-4 w-4" />
                Ajouter une tranche
              </Button>
            </CardContent>
          </Card>

          <BookingWindowsCard />

          <TableModeSettingsCard />

          <GuaranteeSettingsCard />

          <GoogleReviewRequestSettings />
        </div>
      </PageContainer>
    </DashboardLayout>
  );
};

export default ReservationsSettingsPage;
