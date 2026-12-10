import { apiClient, isApiHttpError, unwrapErrorData } from '@/services/apiClient';

// Messages et statistiques de la fidélité (Clients › Fidélité).
// API : GET/PUT /customers/loyalty-settings, POST …/test,
// GET /customers/loyalty-stats (ib-welloresto-api
// docs/fidelite-parcours-et-cadeaux.md §11).

const OWN_ERRORS = { suppressErrorToast: true } as const;

interface Envelope<T> {
  id: string;
  data: T;
}

export interface LoyaltyMessageSettings {
  /** « Une récompense vous attend » quand une récompense est émise. */
  announcement_enabled: boolean;
  /** Rappel avant la date de fin d'une récompense non utilisée. */
  reminder_enabled: boolean;
  reminder_days_before: number;
  /** Envoyer par SMS (facturé à l'établissement) plutôt que par e-mail. */
  sms_enabled: boolean;
}

export interface LoyaltyMessageSettingsView extends LoyaltyMessageSettings {
  /** SMS activés pour l'établissement (réglages SMS) : sinon, e-mail seulement. */
  sms_available: boolean;
  sms_sender_name: string;
  email_available: boolean;
}

export interface LoyaltyStatsCounts {
  issued: number;
  used: number;
  expired: number;
  revoked: number;
  /** Centimes. */
  cost_offered: number;
}

export interface LoyaltyReturnRate {
  days: number;
  eligible: number;
  returned: number;
  rate: number;
}

export interface LoyaltyProgramStats extends LoyaltyStatsCounts {
  /** Vide : récompenses offertes par l'équipe depuis la fiche client. */
  program_id: string;
  name: string;
  type: string;
}

export interface LoyaltyStats {
  from: string;
  to: string;
  totals: LoyaltyStatsCounts;
  available: number;
  use_rate: number;
  return_30: LoyaltyReturnRate;
  return_60: LoyaltyReturnRate;
  messages: {
    announcements_sent: number;
    reminders_sent: number;
    sms_sent: number;
    emails_sent: number;
    skipped_no_consent: number;
    skipped_no_contact: number;
    failed: number;
  };
  programs: LoyaltyProgramStats[] | null;
}

export const loyaltyService = {
  async getSettings(): Promise<LoyaltyMessageSettingsView> {
    const response = await apiClient.get<Envelope<LoyaltyMessageSettingsView>>('/customers/loyalty-settings', OWN_ERRORS);
    return response.data;
  },

  async saveSettings(settings: LoyaltyMessageSettings): Promise<LoyaltyMessageSettingsView> {
    const response = await apiClient.put<Envelope<LoyaltyMessageSettingsView>>('/customers/loyalty-settings', settings, OWN_ERRORS);
    return response.data;
  },

  /** Annonce d'exemple envoyée par e-mail à l'utilisateur connecté. */
  async sendTest(): Promise<{ sent_to: string }> {
    const response = await apiClient.post<Envelope<{ sent_to: string }>>('/customers/loyalty-settings/test', undefined, OWN_ERRORS);
    return response.data;
  },

  /** from / to au format AAAA-MM-JJ, to inclus. */
  async getStats(from: string, to: string): Promise<LoyaltyStats> {
    const query = new URLSearchParams({ from, to }).toString();
    const response = await apiClient.get<Envelope<LoyaltyStats>>(`/customers/loyalty-stats?${query}`, OWN_ERRORS);
    return response.data;
  },
};

const MESSAGES: Record<string, string> = {
  invalid_loyalty_settings: 'Le rappel se règle entre 1 et 30 jours avant la fin de la récompense.',
  missing_user_email: "Votre compte n'a pas d'adresse e-mail pour recevoir le test.",
  loyalty_messages_not_configured: "L'envoi d'e-mails n'est pas disponible pour le moment.",
  send_failed: "L'e-mail n'a pas pu partir. Réessayez dans un instant.",
  invalid_request: 'La période demandée est invalide.',
};

/** Message en français pour une erreur des réglages ou des statistiques. */
export const loyaltyErrorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    if (error.status === 403) return "Vous n'avez pas le droit de modifier ces réglages.";
    const body = unwrapErrorData(error.responseBody as Record<string, unknown> | undefined);
    const code = typeof body?.error === 'string' ? body.error : '';
    if (MESSAGES[code]) return MESSAGES[code];
  }
  return 'Une erreur est survenue. Réessayez dans un instant.';
};

/** « 12,5 % » (taux entre 0 et 1). */
export const formatRate = (rate: number): string =>
  `${(Math.round(rate * 1000) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;

/** Période des statistiques : les `days` derniers jours, aujourd'hui inclus. */
export const lastDaysPeriod = (days: number, today = new Date()): { from: string; to: string } => {
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
  return { from: iso(from), to: iso(today) };
};
