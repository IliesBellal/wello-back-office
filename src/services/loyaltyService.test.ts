import { describe, expect, it } from 'vitest';

import { formatRate, lastDaysPeriod, loyaltyErrorMessage } from './loyaltyService';

const httpError = (status: number, body: unknown) =>
  Object.assign(new Error(`HTTP error ${status}`), { name: 'ApiHttpError', status, responseBody: body });

describe('loyaltyService', () => {
  it('traduit les erreurs de l’API, enveloppe { id, data } comprise', () => {
    expect(loyaltyErrorMessage(httpError(400, { id: 'x', data: { error: 'invalid_loyalty_settings' } }))).toContain(
      'entre 1 et 30 jours',
    );
    expect(loyaltyErrorMessage(httpError(400, { error: 'missing_user_email' }))).toContain("pas d'adresse e-mail");
    expect(loyaltyErrorMessage(httpError(403, {}))).toContain("pas le droit");
    expect(loyaltyErrorMessage(new Error('réseau'))).toBe('Une erreur est survenue. Réessayez dans un instant.');
  });

  it('formate un taux en pourcentage français', () => {
    expect(formatRate(0.5)).toBe('50 %');
    expect(formatRate(0.1234)).toBe('12,3 %');
    expect(formatRate(0)).toBe('0 %');
  });

  it('période des N derniers jours, aujourd’hui inclus', () => {
    expect(lastDaysPeriod(30, new Date(2026, 10, 30))).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(lastDaysPeriod(1, new Date(2026, 0, 1))).toEqual({ from: '2026-01-01', to: '2026-01-01' });
  });
});
